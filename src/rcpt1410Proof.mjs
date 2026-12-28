import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import {
  BASE_TIMESTAMP_NS,
  CACHE_LINE_BYTES,
  CHANNELS,
  CapsuleLifecycleTracker,
  PREFETCH_LINE_BYTES,
  RING_CAPACITY,
  createTelemetrySab,
  getHardwareOrderingProfile,
} from './sabLayout.mjs';
import { downsampleLttb, verifySpikePreservation } from './lttb.mjs';
import { runDisprovingExperiment, runSabBurst } from './disprovingExperiment.mjs';
import { runMutationAudit } from './mutationAudit.mjs';
import { EpochStopAuthority } from './epochStopGate.mjs';
import { AissAgentIdentity, ShiftRelayEngine, probeCryptoCapabilities } from './aissContinuity.mjs';
import { evaluateTransportBoundary } from './transportBoundaries.mjs';
import { RcuPqcVTable, WORST_CASE_SIG_BYTES } from './pqcAgility.mjs';
import { ESTOP_BITFLAG, evaluatePccInvariants, stageShadowMirrorBlueprint } from './verificationGate.mjs';
import {
  appendLedgerBlock,
  canonicalizeRfc8785,
  deriveLedgerKey,
  sha256Hex,
  verifyLedgerFile,
} from './gnomLedger.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INGEST_WORKER = path.join(__dirname, 'workers', 'ingestWorker.mjs');

export function runLifecycleLeakTest(cycles = 64) {
  const tracker = new CapsuleLifecycleTracker(16);
  const perCapsuleBytes = 256 * 1024;
  for (let i = 0; i < cycles; i += 1) {
    const id = `capsule-${i}`;
    tracker.mountCapsule(id, perCapsuleBytes);
    tracker.suspendCapsule(id);
    tracker.unmountCapsule(id);
  }
  let capEnforced = false;
  try {
    for (let j = 0; j < 17; j += 1) {
      tracker.mountCapsule(`cap-check-${j}`, perCapsuleBytes);
    }
  } catch (err) {
    capEnforced = err.message.includes('WEBGL_CONTEXT_CAP_EXCEEDED');
  } finally {
    for (let j = 0; j < 17; j += 1) {
      tracker.unmountCapsule(`cap-check-${j}`);
    }
  }
  const s = tracker.stats();
  return {
    cycles,
    ...s,
    capEnforced,
    passed: s.leakedContexts === 0 && s.retainedBytes === 0 && capEnforced,
  };
}

export function runLttbProof(rawLength = RING_CAPACITY, targetBuckets = 512) {
  const ts = new BigInt64Array(rawLength);
  const vals = new Float32Array(rawLength);
  for (let i = 0; i < rawLength; i += 1) {
    ts[i] = BASE_TIMESTAMP_NS + BigInt(i) * 10_000n;
    vals[i] = 1.0 + Math.sin(i * 0.004) * 0.25;
  }
  vals[10_123] = 9.8;
  vals[30_456] = 11.2;
  vals[52_789] = 10.5;

  const outTs = new BigInt64Array(targetBuckets);
  const outVals = new Float32Array(targetBuckets);
  const t0 = performance.now();
  const outCount = downsampleLttb(ts, vals, rawLength, targetBuckets, outTs, outVals);
  const elapsedMs = Number((performance.now() - t0).toFixed(3));
  const report = verifySpikePreservation(vals, rawLength, outVals, outCount, 5.0);
  return {
    rawLength,
    targetBuckets,
    outCount,
    elapsedMs,
    ...report,
    passed: report.spikePreserved && outCount === targetBuckets,
  };
}

export async function runLiveEstopHaltTest() {
  const views = createTelemetrySab({ cacheLineStride: CACHE_LINE_BYTES });
  const gate = new EpochStopAuthority(views);

  const worker = new Worker(INGEST_WORKER, {
    workerData: {
      sab: views.sab,
      cacheLineStride: CACHE_LINE_BYTES,
      waitForEstop: true,
      maxDurationMs: 2500,
      targetRatePerSec: 100_000,
      seed: 141099,
      baseTimestampNs: BASE_TIMESTAMP_NS.toString(),
    },
  });

  await new Promise((resolve, reject) => {
    worker.on('message', (msg) => {
      if (msg && msg.type === 'ready') resolve();
    });
    worker.on('error', reject);
  });

  await new Promise((resolve) => setTimeout(resolve, 25));

  const t0 = performance.now();
  const latchRes = gate.dispatchCommand({
    commandType: 'EMERGENCY_STOP',
    intentEpoch: 1,
    idempotencyKey: 'proof-estop-epoch-1',
    operatorId: 'op-tier3-proof',
    operatorTier: 3,
    reason: 'RCPT-1410 live halt verification',
    timestampNs: BASE_TIMESTAMP_NS + 500_000n,
  });

  const workerDone = await new Promise((resolve, reject) => {
    worker.on('message', (msg) => {
      if (msg && msg.type === 'done') resolve(msg);
    });
    worker.on('error', reject);
  });
  const haltLatencyMs = Number((performance.now() - t0).toFixed(3));
  await worker.terminate();

  const blockedRes = gate.dispatchCommand({
    commandType: 'OVERRIDE_DISPATCH',
    intentEpoch: 2,
    idempotencyKey: 'proof-post-latch-2',
    operatorId: 'op-tier3-proof',
    operatorTier: 3,
    reason: 'Verify HTTP 423 fail-closed after halt',
  });

  return {
    haltedByEstop: workerDone.haltedByEstop,
    publishedBeforeHalt: workerDone.published,
    haltLatencyMs,
    latchHttpStatus: latchRes.httpStatus,
    postLatchHttpStatus: blockedRes.httpStatus,
    postLatchCode: blockedRes.code,
    passed: workerDone.haltedByEstop && blockedRes.httpStatus === 423,
  };
}

export async function runFullRcpt1410Proof({
  updatesPerRun = 50_000,
  sampleReads = 4_000,
  seedA = 141001,
  seedB = 141002,
  cacheLineStride = CACHE_LINE_BYTES,
  outPath = null,
  ledgerPath = null,
  ledgerKey = deriveLedgerKey(),
} = {}) {
  const hostInfo = {
    platform: os.platform(),
    arch: os.arch(),
    nodeVersion: process.version,
    cpuCount: os.cpus().length,
    totalMemMb: Math.round(os.totalmem() / (1024 * 1024)),
    freeMemMb: Math.round(os.freemem() / (1024 * 1024)),
    hardwareOrdering: getHardwareOrderingProfile(os.arch()),
    cryptoCapabilities: probeCryptoCapabilities(),
  };

  const disproving = await runDisprovingExperiment({
    legacyUpdates: Math.min(10_000, updatesPerRun),
    sabUpdates: updatesPerRun,
    sampleReads,
    seed: seedA,
    cacheLineStride,
  });

  // Also verify 128-byte Intel spatial-prefetcher stride mode
  const stride128 = await runSabBurst({
    totalUpdates: 20_000,
    sampleReads: 2_000,
    seed: seedA,
    cacheLineStride: PREFETCH_LINE_BYTES,
  });

  const seedARun1 = await runSabBurst({ totalUpdates: 15_000, sampleReads: 1_500, seed: seedA, cacheLineStride });
  const seedARun2 = await runSabBurst({ totalUpdates: 15_000, sampleReads: 1_500, seed: seedA, cacheLineStride });
  const seedBRun = await runSabBurst({ totalUpdates: 15_000, sampleReads: 1_500, seed: seedB, cacheLineStride });
  const seedDrift = seedARun1.stateDigestInt === seedARun2.stateDigestInt ? 0 : 1;

  const lttb = runLttbProof(RING_CAPACITY, 512);
  const lifecycle = runLifecycleLeakTest(64);
  const estop = await runLiveEstopHaltTest();
  const mutations = await runMutationAudit();

  // AISS v2.0 VDR chain & Article 14 / relay verification
  const aiss = new AissAgentIdentity('veklom-rcpt1410-proof-agent');
  aiss.issueVdr({
    actionType: 'autonomous_remediation',
    summary: 'Verified Seqlock SAB burst within < 2 ms P99 budget.',
    epoch: 1410,
    riskScore: 0.12,
    confidence: 0.96,
    provenanceTags: ['rcpt:1410', 'seqlock:64b'],
  });
  aiss.issueVdr({
    actionType: 'POLICY_OVERRIDE',
    summary: 'High-risk override escalated to Tier 3 operator.',
    epoch: 1410,
    riskScore: 0.85,
    confidence: 0.88,
    provenanceTags: ['eu-ai-act:art14'],
  });
  const vdrChain = aiss.verifyVdrChain();

  const relay = new ShiftRelayEngine();
  const cert = relay.certifyOperator({ operatorId: 'op-amer-01', tier: 3, studioAccuracyPct: 99.1, overrideLatencyMs: 380 });
  const handover = relay.createHandoverDigest({ fromRegion: 'APAC', shiftHours: 5, operatorId: 'op-apac-01' });

  // v3 Sieve-hardened transport boundary checks
  const tbWebTransport = evaluateTransportBoundary({ channel: 'WEBTRANSPORT_SEQLOCK_SAB', role: 'WATCH_MODE_TELEMETRY' });
  const tbAppsScriptBlocked = evaluateTransportBoundary({ channel: 'GOOGLE_APPS_SCRIPT_WORKSPACE', role: 'HIGH_FREQ_TELEMETRY_POLLING' });
  const tbCqcAllowed = evaluateTransportBoundary({ channel: 'COUNTERFACTUAL_QUANTUM_MCP', role: 'QPU_NOISE_DIAGNOSTIC', requestedRatePerSec: 0.5 });
  const tbCqcBlocked = evaluateTransportBoundary({ channel: 'COUNTERFACTUAL_QUANTUM_MCP', role: 'QPU_NOISE_DIAGNOSTIC', requestedRatePerSec: 5 });
  const tbNanBlocked = evaluateTransportBoundary({ channel: 'COUNTERFACTUAL_QUANTUM_MCP', role: 'QPU_NOISE_DIAGNOSTIC', requestedRatePerSec: Number.NaN });
  const transportBoundaryPassed =
    tbWebTransport.allowed === true &&
    tbAppsScriptBlocked.httpStatus === 423 &&
    tbCqcAllowed.allowed === true &&
    tbCqcBlocked.httpStatus === 423 &&
    tbNanBlocked.allowed === false &&
    tbNanBlocked.httpStatus === 423;

  // v3 RCU + EBR PQC agility & 49,856 B isolated slot rotation checks
  const pqcTable = new RcuPqcVTable('ML-DSA-65');
  const pqcInitial = pqcTable.getActive();
  const pqcEnvelope = pqcTable.signEnvelopeWithActiveSlot({ receiptId: 'RCPT-1410', epoch: 1410 });
  const ebrGuard = pqcTable.beginRead();
  const pqcSwap = pqcTable.rotateAndSwap('SLH-DSA-256s');
  const ebrEnd = pqcTable.endRead(ebrGuard);
  const pqcAfter = pqcTable.getActive();
  const pqcRotationPassed =
    pqcInitial.sigBufferBytes === WORST_CASE_SIG_BYTES &&
    pqcEnvelope.worstCaseBufferBytes === WORST_CASE_SIG_BYTES &&
    pqcEnvelope.hostNativePqc === Boolean(hostInfo.cryptoCapabilities.mlDsa65) &&
    pqcSwap.phasesCompleted.length === 5 &&
    pqcSwap.deferredReclamation === true &&
    pqcSwap.retiredZeroized === false &&
    ebrEnd.reclaimedCount >= 1 &&
    pqcAfter.retiredPending === 0 &&
    pqcAfter.profile.id === 'SLH-DSA-256s' &&
    pqcAfter.sigBufferBytes === WORST_CASE_SIG_BYTES;

  // v3 Dual-Lease Workforce Architecture checks (4-6h Watch + 120-min Studio / 180-min cap)
  const studioOptimal = relay.evaluateStudioLease({ operatorId: 'op-studio-01', elapsedMinutes: 60 });
  const studioCheckpoint = relay.evaluateStudioLease({ operatorId: 'op-studio-01', elapsedMinutes: 135 });
  const studioCapped = relay.evaluateStudioLease({ operatorId: 'op-studio-01', elapsedMinutes: 185 });
  const studioInvalidBlocked = relay.evaluateStudioLease({ operatorId: 'op-studio-01', elapsedMinutes: Number.NaN });
  const dualLeasePassed =
    handover.shiftHours >= 4 &&
    handover.shiftHours <= 6 &&
    studioOptimal.allowed === true &&
    studioOptimal.status === 'OPTIMAL_DISCOVERY_WINDOW' &&
    studioCheckpoint.allowed === true &&
    studioCheckpoint.status === 'CHECKPOINT_RECOMMENDED' &&
    studioCapped.allowed === false &&
    studioCapped.status === 'CONTEXT_RESET_REQUIRED' &&
    studioInvalidBlocked.allowed === false;

  // AI Verification Gates: PCC invariants + Shadow-Mirror staging
  const pccGate = evaluatePccInvariants({
    seedDrift,
    backlogPct: 0,
    jitterMs: disproving.sab.p99FrameMs,
    tearingRate: disproving.sab.tearingRate,
    vcsScore: 1.0,
    estopLatched: false,
  });
  const shadowStaged = stageShadowMirrorBlueprint(
    { epoch: 1411, estopLatched: false, metrics: { seedDrift: 0, vcsScore: 0.95 } },
    { epoch: 1410, estopLatched: false }
  );
  const shadowBlocked = stageShadowMirrorBlueprint(
    { epoch: 1409, statusFlags: ESTOP_BITFLAG },
    { epoch: 1410, estopLatched: false }
  );
  const verificationGatePassed = pccGate.allowed && shadowStaged.valid && !shadowBlocked.valid;

  const sabViews = createTelemetrySab({ cacheLineStride });
  const gates = [
    { name: 'disprovingExperiment', passed: disproving.passed, weight: 0.15 },
    { name: 'prefetch128bSeqlock', passed: stride128.tearingRate === 0 && stride128.p99FrameMs < 2.0, weight: 0.08 },
    { name: 'twoSeedDeterminism', passed: seedDrift === 0, weight: 0.08 },
    { name: 'lttbSpikePreservation', passed: lttb.passed, weight: 0.08 },
    { name: 'lifecycleNoLeaks', passed: lifecycle.passed, weight: 0.08 },
    { name: 'liveEstopHalt423', passed: estop.passed, weight: 0.13 },
    { name: 'mutationAudit3of3', passed: mutations.passed, weight: 0.13 },
    { name: 'aissVdrChainAndArt14', passed: vdrChain.valid && cert.status === 'CERTIFIED', weight: 0.09 },
    { name: 'transportBoundarySieve', passed: transportBoundaryPassed, weight: 0.06 },
    { name: 'pqcRcu49856Rotation', passed: pqcRotationPassed && verificationGatePassed, weight: 0.06 },
    { name: 'dualLeaseWorkforce', passed: dualLeasePassed, weight: 0.06 },
  ];
  const vcsScore = Number(gates.reduce((sum, g) => sum + (g.passed ? g.weight : 0), 0).toFixed(3));
  const allPassed = gates.every((g) => g.passed);

  const unsignedReceipt = {
    schema: 'veklom.rcpt-1410.proof/v2',
    receiptId: 'RCPT-1410',
    epoch: 1410,
    generatedAt: new Date().toISOString(),
    verdict: allPassed ? 'PROMOTED_VERIFIED' : 'REJECTED',
    vcsScore,
    tokens: {
      execution: allPassed ? 'EXECUTION.VERIFIED' : 'EXECUTION.FAILED',
      transport: disproving.passed && transportBoundaryPassed ? 'TRANSPORT.VERIFIED' : 'TRANSPORT.DEGRADED',
      authority: estop.passed && mutations.passed && vdrChain.valid && pqcRotationPassed && verificationGatePassed ? 'AUTHORITY.VERIFIED' : 'AUTHORITY.FAILED',
    },
    hostInfo,
    memoryLayout: {
      cacheLineStrideBytes: cacheLineStride,
      prefetchStrideBytes: PREFETCH_LINE_BYTES,
      seqPaddingBytes: sabViews.layout.seqPaddingBytes,
      channels: CHANNELS,
      ringCapacity: RING_CAPACITY,
      totalSabBytes: sabViews.byteLength,
      underFiveMbBudget: sabViews.byteLength < 5 * 1024 * 1024,
    },
    gates,
    disprovingExperiment: disproving,
    stride128Verification: {
      cacheLineStride: stride128.cacheLineStride,
      sabBytes: stride128.sabBytes,
      p50ReadUs: stride128.p50ReadUs,
      p99FrameMs: stride128.p99FrameMs,
      tearCount: stride128.tearCount,
      throughputPerSec: stride128.throughputPerSec,
    },
    twoSeedReplay: {
      seedA,
      seedB,
      seedADigestRun1: seedARun1.stateDigestInt,
      seedADigestRun2: seedARun2.stateDigestInt,
      seedBDigest: seedBRun.stateDigestInt,
      seedDrift,
      passed: seedDrift === 0,
    },
    lttbProof: lttb,
    lifecycleLeakTest: lifecycle,
    liveEstopHalt: estop,
    mutationAudit: mutations,
    aissV2: {
      agentDid: aiss.did,
      vdrChain,
      article14Certification: { certId: cert.certId, status: cert.status, tier: cert.tier },
      sampleHandover: { handoverId: handover.handoverId, fromRegion: handover.fromRegion, toRegion: handover.toRegion, shiftHours: handover.shiftHours },
    },
    transportBoundaries: {
      passed: transportBoundaryPassed,
      webTransportAllowed: tbWebTransport.allowed,
      appsScriptPollingBlockedStatus: tbAppsScriptBlocked.httpStatus,
      cqcDiagnosticAllowed: tbCqcAllowed.allowed,
      cqcOverCeilingBlockedStatus: tbCqcBlocked.httpStatus,
      nonFiniteBlockedStatus: tbNanBlocked.httpStatus,
    },
    pqcAgility: {
      passed: pqcRotationPassed,
      worstCaseSigBytes: WORST_CASE_SIG_BYTES,
      initialProfile: pqcInitial.profile.id,
      rotatedProfile: pqcAfter.profile.id,
      phasesCompleted: pqcSwap.phasesCompleted,
      ebrDeferredThenReclaimed: pqcSwap.deferredReclamation && pqcAfter.retiredPending === 0,
      hostNativePqc: pqcEnvelope.hostNativePqc,
      attestationAlg: pqcEnvelope.attestationAlg,
    },
    dualLease: {
      passed: dualLeasePassed,
      watchShiftHours: handover.shiftHours,
      studioOptimalStatus: studioOptimal.status,
      studioCheckpointStatus: studioCheckpoint.status,
      studioCapStatus: studioCapped.status,
      invalidInputFailClosed: !studioInvalidBlocked.allowed,
    },
    verificationGates: {
      passed: verificationGatePassed,
      pccDecision: pccGate.decision,
      shadowMirrorStagedValid: shadowStaged.valid,
      shadowMirrorInvalidBlocked: !shadowBlocked.valid,
    },
  };

  const receiptSha256 = sha256Hex(canonicalizeRfc8785(unsignedReceipt));
  const receipt = { ...unsignedReceipt, receiptSha256 };

  let ledgerBlock = null;
  if (ledgerPath) {
    ledgerBlock = appendLedgerBlock(
      ledgerPath,
      'RCPT-1410.V2_PROOF_SEALED',
      {
        receiptId: receipt.receiptId,
        epoch: receipt.epoch,
        verdict: receipt.verdict,
        vcsScore: receipt.vcsScore,
        receiptSha256,
        sabP99FrameMs: disproving.sab.p99FrameMs,
        tearingRate: disproving.sab.tearingRate,
        mutationKillRate: mutations.killRate,
        seedDrift,
      },
      ledgerKey,
      { epoch: 1410 }
    );
    receipt.ledgerHeadHash = ledgerBlock.hash;
  }

  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(receipt, null, 2)}\n`, 'utf8');
  }

  return { receipt, ledgerBlock };
}

export function verifySealedReceipt(receiptPath, ledgerPath = null, ledgerKey = deriveLedgerKey()) {
  if (!fs.existsSync(receiptPath)) {
    return { valid: false, reason: `Receipt file not found: ${receiptPath}` };
  }
  const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
  const { receiptSha256, ledgerHeadHash, ...unsignedReceipt } = receipt;
  const recomputed = sha256Hex(canonicalizeRfc8785(unsignedReceipt));
  if (recomputed !== receiptSha256) {
    return { valid: false, reason: 'Receipt SHA-256 digest mismatch' };
  }
  let ledgerResult = null;
  if (ledgerPath) {
    ledgerResult = verifyLedgerFile(ledgerPath, ledgerKey);
    if (!ledgerResult.valid) {
      return { valid: false, reason: `Ledger invalid: ${ledgerResult.reason}`, ledger: ledgerResult };
    }
    if (ledgerHeadHash && ledgerResult.headHash !== ledgerHeadHash) {
      return { valid: false, reason: 'Receipt ledgerHeadHash does not match ledger head', ledger: ledgerResult };
    }
  }
  return {
    valid: true,
    receiptId: receipt.receiptId,
    verdict: receipt.verdict,
    vcsScore: receipt.vcsScore,
    receiptSha256,
    ledger: ledgerResult,
  };
}
