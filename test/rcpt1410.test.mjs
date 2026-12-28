import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  BASE_TIMESTAMP_NS,
  CACHE_LINE_BYTES,
  CHANNELS,
  PREFETCH_LINE_BYTES,
  RING_CAPACITY,
  computeSabLayout,
  createTelemetrySab,
  getHardwareOrderingProfile,
} from '../src/sabLayout.mjs';
import { runSabBurst } from '../src/disprovingExperiment.mjs';
import { runMutationAudit } from '../src/mutationAudit.mjs';
import {
  runFullRcpt1410Proof,
  runLifecycleLeakTest,
  runLiveEstopHaltTest,
  runLttbProof,
  verifySealedReceipt,
} from '../src/rcpt1410Proof.mjs';
import { EpochStopAuthority } from '../src/epochStopGate.mjs';
import {
  appendLedgerBlock,
  canonicalizeRfc8785,
  decryptEnvelopeAes256Gcm,
  deriveLedgerKey,
  encryptEnvelopeAes256Gcm,
  verifyLedgerFile,
} from '../src/gnomLedger.mjs';
import {
  AissAgentIdentity,
  ShiftRelayEngine,
  evaluateTrustGate,
  probeCryptoCapabilities,
} from '../src/aissContinuity.mjs';
import { createCommandFactoryServer } from '../src/server.mjs';
import { VeklomCommandFactoryClient } from '../src/sdk.mjs';
import { MCP_TOOLS, createMcpHandler } from '../src/mcpServer.mjs';
import { assertPortAllowedForCommandFactory, auditRegistryZeroOverlap } from '../src/portRegistry.mjs';
import { evaluateTransportBoundary } from '../src/transportBoundaries.mjs';
import { RcuPqcVTable, WORST_CASE_SIG_BYTES, routePqcPrimitive } from '../src/pqcAgility.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, '..', 'bin', 'rcpt-1410.mjs');

test('1. Seqlock SAB layout isolates sequence S on 64B and 128B lines under 5 MiB', () => {
  for (const stride of [CACHE_LINE_BYTES, PREFETCH_LINE_BYTES]) {
    const L = computeSabLayout(stride);
    assert.equal(L.idxSeqCounter, 0, 'Sequence counter S must sit at byte 0x00');
    assert.equal(L.seqPaddingBytes, stride - 4);
    assert.equal(L.line1Offset % stride, 0);
    assert.equal(L.line2Offset % stride, 0);
    assert.equal(L.slot0Offset % stride, 0);
    assert.equal(L.slot1Offset % stride, 0);
    assert.equal(L.ringSamplesOffset % stride, 0);
    assert.equal(L.totalSabBytes % stride, 0);
    assert.ok(L.totalSabBytes < 5 * 1024 * 1024, `SAB exceeded 5 MiB: ${L.totalSabBytes}`);
    const views = createTelemetrySab({ cacheLineStride: stride });
    assert.equal(views.byteLength, L.totalSabBytes);
  }
  assert.equal(CHANNELS, 19);
  assert.equal(RING_CAPACITY, 60_000);
  assert.ok(getHardwareOrderingProfile('x64').recommendedStrideBytes === 128);
  assert.ok(getHardwareOrderingProfile('arm64').loweredPrimitives.includes('LDAR'));
});

test('2. BigInt64 nanosecond timestamps preserve precision above 2^53 - 1', () => {
  const exactOddNs = 9_007_199_254_740_993n;
  const jsonRoundTrip = BigInt(Math.trunc(JSON.parse(JSON.stringify({ ts: Number(exactOddNs) })).ts));
  assert.notEqual(jsonRoundTrip, exactOddNs);

  const views = createTelemetrySab();
  views.ringTimestamps[0] = exactOddNs;
  assert.equal(views.ringTimestamps[0], exactOddNs);
  assert.ok(BASE_TIMESTAMP_NS > BigInt(Number.MAX_SAFE_INTEGER));
});

test('3. Multi-threaded Seqlock SAB (64B and 128B) sustains bursts with 0% tearing and <2ms P99', async () => {
  await runSabBurst({ totalUpdates: 5_000, sampleReads: 500, seed: 141001, cacheLineStride: 64 });
  const r64 = await runSabBurst({ totalUpdates: 35_000, sampleReads: 2_500, seed: 141001, cacheLineStride: 64 });
  assert.equal(r64.tearCount, 0);
  assert.ok(r64.consumer.nonEmptyFrames > 0, 'Consumer must read live non-empty frames');
  assert.ok(r64.p99FrameMs < 2.0, `64B P99 ${r64.p99FrameMs}ms >= 2.0ms`);

  const r128 = await runSabBurst({ totalUpdates: 25_000, sampleReads: 2_000, seed: 141001, cacheLineStride: 128 });
  assert.equal(r128.tearCount, 0);
  assert.ok(r128.consumer.nonEmptyFrames > 0, '128B consumer must read live non-empty frames');
  assert.ok(r128.p99FrameMs < 2.0, `128B P99 ${r128.p99FrameMs}ms >= 2.0ms`);
});

test('4. Zero-allocation LTTB compresses 60,000 -> 512 samples while preserving spikes', () => {
  const res = runLttbProof(RING_CAPACITY, 512);
  assert.equal(res.passed, true);
  assert.equal(res.outCount, 512);
  assert.equal(res.rawSpikes, 3);
  assert.ok(res.preservedSpikes >= 1);
  assert.ok(res.compressionRatioPct > 99.0);
});

test('5. Capsule lifecycle enforces WebGL context cap (16) and leaks 0 contexts/bytes', () => {
  const res = runLifecycleLeakTest(64);
  assert.equal(res.passed, true);
  assert.equal(res.capEnforced, true);
  assert.equal(res.leakedContexts, 0);
  assert.equal(res.retainedBytes, 0);
});

test('6. Authoritative E-Stop halts live OS worker and enforces monotonic fence + idempotency', async () => {
  const live = await runLiveEstopHaltTest();
  assert.equal(live.passed, true);
  assert.equal(live.haltedByEstop, true);
  assert.equal(live.postLatchHttpStatus, 423);

  const views = createTelemetrySab();
  const gate = new EpochStopAuthority(views);
  assert.equal(gate.dispatchCommand({ commandType: 'EMERGENCY_STOP', intentEpoch: 1, idempotencyKey: 't1', operatorTier: 1 }).httpStatus, 403);
  assert.equal(gate.dispatchCommand({ commandType: 'EMERGENCY_STOP', intentEpoch: 5, idempotencyKey: 'k5', operatorTier: 3, reason: 'r' }).allowed, true);
  assert.equal(gate.dispatchCommand({ commandType: 'EMERGENCY_STOP', intentEpoch: 5, idempotencyKey: 'k5', operatorTier: 3, reason: 'r' }).idempotentReplay, true);
  assert.equal(gate.dispatchCommand({ commandType: 'EMERGENCY_STOP', intentEpoch: 5, idempotencyKey: 'k5', operatorTier: 3, reason: 'mutated' }).httpStatus, 409);
});

test('7. Adversarial mutation audit kills 3/3 mutants (100% kill rate)', async () => {
  const audit = await runMutationAudit();
  assert.equal(audit.totalMutants, 3);
  assert.equal(audit.killedMutants, 3);
  assert.equal(audit.killRate, 1.0);
});

test('8. Strict RFC 8785 UTF-16 sorting + AES-256-GCM AAD header binding detects tampering', () => {
  // UTF-16 code unit order: 'B' (66) < 'a' (97), -0 normalized to 0
  const canon = canonicalizeRfc8785({ a: -0, B: 1, z: undefined });
  assert.equal(canon, '{"B":1,"a":0}');
  assert.throws(() => canonicalizeRfc8785({ bad: Number.NaN }), RangeError);

  const key = deriveLedgerKey('aad-test-key');
  const aad = { epoch: 1410, blockIndex: 0 };
  const env = encryptEnvelopeAes256Gcm({ secret: 'sovereign' }, key, aad);
  assert.equal(env.aadBound, true);
  assert.deepEqual(decryptEnvelopeAes256Gcm(env, key, aad), { secret: 'sovereign' });
  // Moving ciphertext to a different epoch AAD MUST fail GCM tag authentication
  assert.throws(() => decryptEnvelopeAes256Gcm(env, key, { epoch: 1411, blockIndex: 0 }));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rcpt-1410-ledger-v2-'));
  const ledgerPath = path.join(tmpDir, 'ledger.jsonl');
  appendLedgerBlock(ledgerPath, 'INIT', { seq: 1 }, key, { epoch: 1410 });
  assert.equal(verifyLedgerFile(ledgerPath, key).valid, true);
  fs.writeFileSync(ledgerPath, fs.readFileSync(ledgerPath, 'utf8').replace('"INIT"', '"HACK"'), 'utf8');
  assert.equal(verifyLedgerFile(ledgerPath, key).valid, false);
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('9. AISS v2.0 VDR Ed25519 chain, TrustGate, Article 14 cert, and Follow-the-Sun relay', () => {
  const caps = probeCryptoCapabilities();
  assert.equal(caps.ed25519, true);

  assert.equal(evaluateTrustGate({ riskScore: 0.1, confidence: 0.95, provenanceTags: ['sab'] }).decision, 'ALLOW_M2M_AUTO');
  assert.equal(evaluateTrustGate({ riskScore: 0.5, confidence: 0.9, provenanceTags: ['sab'] }).requiredTier, 2);
  assert.equal(evaluateTrustGate({ riskScore: 0.85, confidence: 0.9, provenanceTags: ['sab'] }).requiredTier, 3);
  assert.equal(evaluateTrustGate({ riskScore: 0.1, confidence: 0.5, provenanceTags: ['sab'] }).antiAutomationBiasPrompt, true);

  const aiss = new AissAgentIdentity('test-agent');
  aiss.issueVdr({ actionType: 'check', summary: 'ok', riskScore: 0.1, confidence: 0.95, provenanceTags: ['sab'] });
  aiss.issueVdr({ actionType: 'POLICY_OVERRIDE', summary: 'escalate', riskScore: 0.9, confidence: 0.85, provenanceTags: ['art14'] });
  assert.equal(aiss.verifyVdrChain().valid, true);

  const relay = new ShiftRelayEngine();
  const cert = relay.certifyOperator({ operatorId: 'op-1', tier: 3, studioAccuracyPct: 99.2, overrideLatencyMs: 300 });
  assert.equal(cert.status, 'CERTIFIED');
  const handover = relay.createHandoverDigest({ fromRegion: 'APAC', shiftHours: 5 });
  assert.equal(handover.toRegion, 'EMEA');
});

test('10. Live COOP/COEP HTTP Server, Typed SDK, and MCP JSON-RPC 2.0 Toolset', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rcpt-1410-srv-'));
  const ledgerPath = path.join(tmpDir, 'ledger.jsonl');
  const receiptPath = path.join(tmpDir, 'rcpt.json');
  const ledgerKey = deriveLedgerKey('srv-test-key');

  const app = createCommandFactoryServer({ port: 0, ledgerPath, receiptPath, ledgerKey });
  const info = await app.start();
  try {
    const sdk = new VeklomCommandFactoryClient(info.url);

    // Verify COOP/COEP headers on root HTML
    const htmlRes = await fetch(`${info.url}/`);
    assert.equal(htmlRes.status, 200);
    assert.equal(htmlRes.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal(htmlRes.headers.get('cross-origin-embedder-policy'), 'require-corp');
    assert.equal(htmlRes.headers.get('cross-origin-resource-policy'), 'same-origin');

    // Verify OpenAPI spec & live Seqlock telemetry snapshot
    const spec = await sdk.getSpec();
    assert.equal(spec.status, 200);
    assert.equal(spec.data.openapi, '3.1.0');

    await new Promise((r) => setTimeout(r, 40));
    const snap = await sdk.getTelemetrySnapshot();
    assert.equal(snap.status, 200);
    assert.equal(snap.data.tearDetections, 0);

    // Governance E-Stop -> HTTP 200 latch -> stale epoch HTTP 423 -> Reset HTTP 200
    const estop = await sdk.sendGovernanceCommand({ commandType: 'EMERGENCY_STOP', intentEpoch: 5, operatorTier: 3, reason: 'live test' });
    assert.equal(estop.status, 200);
    assert.equal(estop.data.latched, true);

    const stale = await sdk.sendGovernanceCommand({ commandType: 'OVERRIDE_DISPATCH', intentEpoch: 4, operatorTier: 3 });
    assert.equal(stale.status, 423);

    const reset = await sdk.sendGovernanceCommand({ commandType: 'RESET_ESTOP', intentEpoch: 6, operatorTier: 3 });
    assert.equal(reset.status, 200);
    assert.equal(reset.data.latched, false);

    // AISS VDR & Workforce Relay endpoints
    const vdr = await sdk.issueVdr({ actionType: 'check', summary: 'sdk test', riskScore: 0.1, confidence: 0.96, provenanceTags: ['sdk'] });
    assert.equal(vdr.status, 201);
    const cert = await sdk.certifyOperator({ operatorId: 'op-ca', tier: 2, studioAccuracyPct: 96, overrideLatencyMs: 500, locale: 'fr-CA' });
    assert.equal(cert.status, 201);
    const handover = await sdk.createRelayHandover({ fromRegion: 'EMEA', shiftHours: 6 });
    assert.equal(handover.data.toRegion, 'AMER');

    // Ledger verify
    const lv = await sdk.verifyLedger();
    assert.equal(lv.status, 200);
    assert.equal(lv.data.ledger.valid, true);

    // MCP JSON-RPC 2.0 Handler checks (read/write split + HITL confirmation)
    const handleRpc = createMcpHandler({ receiptPath, ledgerPath, ledgerKey });
    const listReply = handleRpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    assert.equal(listReply.result.tools.length, MCP_TOOLS.length);
    const readTool = listReply.result.tools.find((t) => t.name === 'telemetry_snapshot_get');
    const writeTool = listReply.result.tools.find((t) => t.name === 'governance_estop_trigger');
    assert.equal(readTool.annotations.readOnlyHint, true);
    assert.equal(writeTool.annotations.destructiveHint, true);

    // Missing confirmHumanApproval must fail closed
    const deniedMcp = handleRpc({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'governance_estop_trigger', arguments: { intentEpoch: 1, idempotencyKey: 'm1', reason: 'no hitl' } },
    });
    assert.equal(deniedMcp.result.isError, true);

    const allowedMcp = handleRpc({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'governance_estop_trigger',
        arguments: { intentEpoch: 10, idempotencyKey: 'm2', reason: 'approved', confirmHumanApproval: true },
      },
    });
    assert.equal(allowedMcp.result.isError, false);
  } finally {
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('11. End-to-end v2 proof seals verifiable receipt and CLI honors en-CA/fr-CA + exit codes', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rcpt-1410-e2e-v2-'));
  const outPath = path.join(tmpDir, 'rcpt-1410-verified.json');
  const ledgerPath = path.join(tmpDir, 'gnom-ledger.jsonl');

  const { receipt } = await runFullRcpt1410Proof({
    updatesPerRun: 25_000,
    sampleReads: 2_000,
    outPath,
    ledgerPath,
  });
  assert.equal(receipt.verdict, 'PROMOTED_VERIFIED');
  assert.equal(receipt.schema, 'veklom.rcpt-1410.proof/v2');
  assert.equal(receipt.twoSeedReplay.seedDrift, 0);
  assert.equal(receipt.aissV2.vdrChain.valid, true);
  assert.equal(verifySealedReceipt(outPath, ledgerPath).valid, true);

  const frDry = spawnSync(process.execPath, [CLI_PATH, 'prove', '--dry-run', '--locale', 'fr-CA'], { encoding: 'utf8' });
  assert.equal(frDry.status, 0);
  assert.match(frDry.stdout, /SIMULATION/);

  const estopCli = spawnSync(process.execPath, [CLI_PATH, 'estop', '--json'], { encoding: 'utf8' });
  assert.equal(estopCli.status, 4);

  const badCli = spawnSync(process.execPath, [CLI_PATH, 'nonexistent'], { encoding: 'utf8' });
  assert.equal(badCli.status, 2);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('12. Zero-collision VEKLOM Master Port Registry blocks reserved ports fail-closed', () => {
  const audit = auditRegistryZeroOverlap();
  assert.equal(audit.zeroCollisions, true);
  assert.equal(audit.collisions.length, 0);
  assert.equal(audit.token, 'DISCOVERY.VERIFIED');

  assert.equal(assertPortAllowedForCommandFactory(0).allowed, true);
  assert.equal(assertPortAllowedForCommandFactory(4140).mode, 'primary');
  assert.equal(assertPortAllowedForCommandFactory(4149).mode, 'smoke');

  for (const reserved of [3000, 3050, 4020, 4317, 4400, 5000, 6000, 7000, 8001, 8050, 8100, 8200, 8300, 9000, 9500, 11434, 47821]) {
    assert.throws(
      () => createCommandFactoryServer({ port: reserved }),
      (err) => err && err.code === 'VEKLOM_PORT_COLLISION' && err.httpStatus === 423,
      `Expected VEKLOM_PORT_COLLISION for reserved port ${reserved}`
    );
  }
});

test('13. AI/SEO discovery routes obey Playbook URL discipline & :4149 smoke + CLI ports pass', async () => {
  const smokeCli = spawnSync(process.execPath, [CLI_PATH, 'smoke', '--json'], { encoding: 'utf8' });
  assert.equal(smokeCli.status, 0, smokeCli.stderr || smokeCli.stdout);
  const smokeData = JSON.parse(smokeCli.stdout);
  assert.equal(smokeData.port, 4149);
  assert.equal(smokeData.passed, true);
  assert.equal(smokeData.totalChecks, smokeData.passedChecks);

  const portsCli = spawnSync(process.execPath, [CLI_PATH, 'ports', '--json'], { encoding: 'utf8' });
  assert.equal(portsCli.status, 0);
  const portsData = JSON.parse(portsCli.stdout);
  assert.equal(portsData.zeroCollisions, true);

  // Attempting to serve on Skies :5000 exits 4 fail-closed
  const blockedCli = spawnSync(process.execPath, [CLI_PATH, 'serve', '--port', '5000'], { encoding: 'utf8' });
  assert.equal(blockedCli.status, 4);
  assert.match(blockedCli.stderr, /Skies by Veklom/);

  // Verify /llms.txt does not publish unrouted subdomains and exposes valid manifests
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rcpt-1410-disc-'));
  const app = createCommandFactoryServer({ port: 0, ledgerPath: path.join(tmpDir, 'l.jsonl') });
  const info = await app.start();
  try {
    const sdk = new VeklomCommandFactoryClient(info.url);
    const llms = await sdk.getLlmsTxt();
    assert.equal(llms.status, 200);
    assert.match(llms.text, /https:\/\/veklom\.com/);
    for (const dead of ['skies.veklom.com', 'kinetic3d.veklom.com', 'raftslab.veklom.com', 'sentinel.veklom.com', 'strata.veklom.com', 'data.veklom.com', 'terminal.veklom.com']) {
      assert.equal(llms.text.includes(dead), false, `Must not publish unrouted subdomain ${dead}`);
    }
    const agent = await sdk.getAgentManifest();
    assert.equal(agent.status, 200);
    assert.equal(agent.data.token, 'DISCOVERY.VERIFIED');
    const mcp = await sdk.getMcpManifest();
    assert.equal(mcp.status, 200);
    assert.equal(mcp.data.tools.length, MCP_TOOLS.length);
  } finally {
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('14. v3 Sieve-hardened transport boundaries, RCU PQC 5-phase rotation, and 120-min Studio Lease', () => {
  // Transport boundaries fail closed on prohibited roles and rate/concurrency ceilings
  assert.equal(
    evaluateTransportBoundary({ channel: 'WEBTRANSPORT_SEQLOCK_SAB', role: 'WATCH_MODE_TELEMETRY' }).allowed,
    true
  );
  assert.equal(
    evaluateTransportBoundary({ channel: 'GOOGLE_APPS_SCRIPT_WORKSPACE', role: 'BATCHED_SHEETS_IO', concurrentCalls: 5 }).allowed,
    true
  );
  assert.equal(
    evaluateTransportBoundary({ channel: 'GOOGLE_APPS_SCRIPT_WORKSPACE', role: 'HIGH_FREQ_TELEMETRY_POLLING' }).httpStatus,
    423
  );
  assert.equal(
    evaluateTransportBoundary({ channel: 'GOOGLE_APPS_SCRIPT_WORKSPACE', role: 'BATCHED_SHEETS_IO', concurrentCalls: 11 }).httpStatus,
    429
  );
  assert.equal(
    evaluateTransportBoundary({ channel: 'COUNTERFACTUAL_QUANTUM_MCP', role: 'QPU_NOISE_DIAGNOSTIC', requestedRatePerSec: 0.5 }).allowed,
    true
  );
  assert.equal(
    evaluateTransportBoundary({ channel: 'COUNTERFACTUAL_QUANTUM_MCP', role: 'QPU_NOISE_DIAGNOSTIC', requestedRatePerSec: 5 }).httpStatus,
    423
  );
  assert.equal(
    evaluateTransportBoundary({ channel: 'COUNTERFACTUAL_QUANTUM_MCP', role: 'WATCH_MODE_TELEMETRY' }).httpStatus,
    423
  );

  // RCU + EBR PQC agility & 5-phase Firecracker microVM rotation
  assert.equal(routePqcPrimitive('api_edge').id, 'ML-DSA-65');
  assert.equal(routePqcPrimitive('root_ca_archive').id, 'SLH-DSA-256s');
  const vtable = new RcuPqcVTable('ML-DSA-65');
  assert.equal(vtable.getActive().sigBufferBytes, WORST_CASE_SIG_BYTES);
  const swap = vtable.rotateAndSwap('SLH-DSA-256s');
  assert.equal(swap.phasesCompleted.length, 5);
  assert.equal(swap.retiredZeroized, true);
  assert.equal(vtable.getActive().profile.id, 'SLH-DSA-256s');
  assert.equal(vtable.getActive().epoch, 2);

  // Dual-lease Studio Mode 120-min target / 180-min hard cap
  const relay = new ShiftRelayEngine();
  assert.equal(relay.evaluateStudioLease({ elapsedMinutes: 60 }).status, 'OPTIMAL_DISCOVERY_WINDOW');
  assert.equal(relay.evaluateStudioLease({ elapsedMinutes: 135 }).status, 'CHECKPOINT_RECOMMENDED');
  const capped = relay.evaluateStudioLease({ elapsedMinutes: 185 });
  assert.equal(capped.allowed, false);
  assert.equal(capped.status, 'CONTEXT_RESET_REQUIRED');
});
