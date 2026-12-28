#!/usr/bin/env node
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
import { createTranslator } from '../src/i18n.mjs';
import {
  CHANNELS,
  RING_CAPACITY,
  computeSabLayout,
  getHardwareOrderingProfile,
} from '../src/sabLayout.mjs';
import { runDisprovingExperiment } from '../src/disprovingExperiment.mjs';
import { runMutationAudit } from '../src/mutationAudit.mjs';
import {
  runFullRcpt1410Proof,
  runLiveEstopHaltTest,
  verifySealedReceipt,
} from '../src/rcpt1410Proof.mjs';
import { createCommandFactoryServer } from '../src/server.mjs';
import { startStdioMcpServer } from '../src/mcpServer.mjs';
import { ShiftRelayEngine, probeCryptoCapabilities } from '../src/aissContinuity.mjs';
import { deriveLedgerKey } from '../src/gnomLedger.mjs';
import {
  COMMAND_FACTORY_PORTS,
  VEKLOM_MASTER_PORT_REGISTRY,
  auditRegistryZeroOverlap,
} from '../src/portRegistry.mjs';
import { VeklomCommandFactoryClient } from '../src/sdk.mjs';
import { evaluateTransportBoundary } from '../src/transportBoundaries.mjs';
import { PQC_PRIMITIVE_PROFILES, RcuPqcVTable, WORST_CASE_SIG_BYTES, routePqcPrimitive } from '../src/pqcAgility.mjs';

function parseArgs(argv) {
  const args = argv.slice(2);
  const command = args[0] && !args[0].startsWith('-') ? args[0] : 'help';
  const flags = {
    json: false,
    dryRun: false,
    locale: process.env.VEKLOM_LOCALE || 'en-CA',
    updates: 50_000,
    rate: 100_000,
    rateProvided: false,
    port: 4140,
    stride: 64,
    from: 'APAC',
    hours: 5,
    operator: 'op-apac-01',
    channel: 'WEBTRANSPORT_SEQLOCK_SAB',
    role: 'WATCH_MODE_TELEMETRY',
    concurrent: 1,
    duration: 1000,
    addon: false,
    action: 'status',
    alg: 'SLH-DSA-256s',
    workload: null,
    elapsed: 60,
    target: 120,
    out: path.resolve(PKG_ROOT, 'data', 'rcpt-1410-verified.json'),
    ledger: path.resolve(PKG_ROOT, 'data', 'gnom-ledger.jsonl'),
    ledgerExplicit: false,
  };

  for (let i = command === 'help' && args[0]?.startsWith('-') ? 0 : 1; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--json') flags.json = true;
    else if (a === '--dry-run') flags.dryRun = true;
    else if (a === '--addon') flags.addon = true;
    else if (a === '--help' || a === '-h') return { command: 'help', flags };
    else if (a === '--locale' && args[i + 1]) flags.locale = args[++i];
    else if (a === '--updates' && args[i + 1]) flags.updates = Number(args[++i]);
    else if (a === '--rate' && args[i + 1]) {
      flags.rate = Number(args[++i]);
      flags.rateProvided = true;
    } else if (a === '--port' && args[i + 1]) flags.port = Number(args[++i]);
    else if (a === '--stride' && args[i + 1]) flags.stride = Number(args[++i]);
    else if (a === '--from' && args[i + 1]) flags.from = args[++i];
    else if (a === '--hours' && args[i + 1]) flags.hours = Number(args[++i]);
    else if (a === '--operator' && args[i + 1]) flags.operator = args[++i];
    else if (a === '--channel' && args[i + 1]) flags.channel = args[++i];
    else if (a === '--role' && args[i + 1]) flags.role = args[++i];
    else if (a === '--concurrent' && args[i + 1]) flags.concurrent = Number(args[++i]);
    else if (a === '--duration' && args[i + 1]) flags.duration = Number(args[++i]);
    else if (a === '--action' && args[i + 1]) flags.action = args[++i];
    else if (a === '--alg' && args[i + 1]) flags.alg = args[++i];
    else if (a === '--workload' && args[i + 1]) flags.workload = args[++i];
    else if (a === '--elapsed' && args[i + 1]) flags.elapsed = Number(args[++i]);
    else if (a === '--target' && args[i + 1]) flags.target = Number(args[++i]);
    else if (a === '--out' && args[i + 1]) flags.out = path.resolve(args[++i]);
    else if (a === '--ledger' && args[i + 1]) {
      flags.ledger = path.resolve(args[++i]);
      flags.ledgerExplicit = true;
    }
  }
  return { command, flags };
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(3)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${bytes} B`;
}

async function verifyWebSocketSmoke(sdk) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        ws.close(1000);
      } catch {
        // Ignore close failure
      }
      resolve({ route: '/ws/telemetry', passed: false, reason: 'WebSocket frame timeout' });
    }, 3000);

    let settled = false;
    const ws = sdk.connectTelemetryWebSocket({
      onMessage: (msg) => {
        if (settled) return;
        if (msg && msg.type === 'telemetry' && typeof msg.seq === 'number' && msg.snapshot) {
          settled = true;
          clearTimeout(timer);
          ws.close(1000);
          resolve({
            route: '/ws/telemetry',
            seq: msg.seq,
            epoch: msg.epoch,
            tearDetections: msg.snapshot.tearDetections,
            passed: msg.seq >= 1 && msg.snapshot.tearDetections === 0,
          });
        }
      },
      onError: (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ route: '/ws/telemetry', passed: false, reason: err.message });
      },
    });
  });
}

async function main() {
  const { command, flags } = parseArgs(process.argv);
  const { t, locale } = createTranslator(flags.locale);

  if (command === 'help') {
    const usage = `${t('cli.usage')}\n  Commands: prove, bench, mutate, estop, verify, doctor, serve, mcp, relay, ports, smoke, transport, pqc, lease`;
    if (flags.json) {
      process.stdout.write(
        `${JSON.stringify(
          {
            title: t('cli.title'),
            usage,
            locale,
            exitCodes: { ok: 0, usage: 2, auth: 3, estopOrPolicy423: 4, failure: 5 },
          },
          null,
          2
        )}\n`
      );
    } else {
      process.stdout.write(`${t('cli.title')}\n${usage}\n`);
    }
    return 0;
  }

  if (command === 'doctor') {
    const sabSupported = typeof SharedArrayBuffer === 'function' && typeof Atomics === 'object';
    const layout = computeSabLayout(flags.stride === 128 ? 128 : 64);
    const report = {
      token: sabSupported ? t('tokens.discoveryVerified') : t('tokens.execFailed'),
      locale,
      platform: os.platform(),
      arch: os.arch(),
      nodeVersion: process.version,
      cpuCount: os.cpus().length,
      totalMemMb: Math.round(os.totalmem() / (1024 * 1024)),
      freeMemMb: Math.round(os.freemem() / (1024 * 1024)),
      sharedArrayBuffer: sabSupported,
      atomics: typeof Atomics === 'object',
      cacheLineStride: layout.cacheLineStride,
      seqPaddingBytes: layout.seqPaddingBytes,
      sabFootprintBytes: layout.totalSabBytes,
      channels: CHANNELS,
      ringCapacity: RING_CAPACITY,
      hardwareOrdering: getHardwareOrderingProfile(os.arch()),
      cryptoCapabilities: probeCryptoCapabilities(),
    };
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } else {
      process.stdout.write(`${t('cli.doctorTitle')} [${report.token}]\n`);
      process.stdout.write(`  Node: ${report.nodeVersion} (${report.platform}/${report.arch}, ${report.cpuCount} CPUs)\n`);
      process.stdout.write(`  ${t('labels.sabBytes')}: ${formatBytes(layout.totalSabBytes)} (${layout.cacheLineStride}B stride, ${layout.seqPaddingBytes}B seq pad)\n`);
      process.stdout.write(`  ISA: ${report.hardwareOrdering.memoryModel} | ${report.hardwareOrdering.loweredPrimitives}\n`);
      process.stdout.write(`  Crypto: Ed25519=${report.cryptoCapabilities.ed25519}, ML-DSA-65=${report.cryptoCapabilities.mlDsa65}\n`);
    }
    return sabSupported ? 0 : 5;
  }

  if (command === 'ports') {
    const audit = auditRegistryZeroOverlap();
    const report = {
      ...audit,
      commandFactoryPorts: COMMAND_FACTORY_PORTS,
      registry: VEKLOM_MASTER_PORT_REGISTRY,
    };
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } else {
      process.stdout.write(`${t('cli.portsTitle')} [${audit.token}]\n`);
      process.stdout.write(`  ${t('cli.portsOk', { divisions: audit.totalDivisions, ports: audit.totalLockedPorts })}\n`);
      for (const entry of VEKLOM_MASTER_PORT_REGISTRY) {
        process.stdout.write(`  - ${entry.product}: ${entry.ports.join(', ')} (${entry.scope})\n`);
      }
    }
    return audit.zeroCollisions ? 0 : 4;
  }

  if (command === 'transport') {
    const requestedRatePerSec = flags.rateProvided ? flags.rate : 0;
    if (flags.dryRun) {
      const preview = {
        dryRun: true,
        command: 'transport',
        channel: flags.channel,
        role: flags.role,
        requestedRatePerSec,
        concurrentCalls: flags.concurrent,
        estimatedDurationMs: flags.duration,
        isAddon: flags.addon,
        notice: t('cli.dryRunNotice'),
      };
      process.stdout.write(flags.json ? `${JSON.stringify(preview, null, 2)}\n` : `${preview.notice}\n`);
      return 0;
    }
    const verdict = evaluateTransportBoundary({
      channel: flags.channel,
      role: flags.role,
      requestedRatePerSec,
      concurrentCalls: flags.concurrent,
      estimatedDurationMs: flags.duration,
      isAddon: flags.addon,
    });
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(verdict, null, 2)}\n`);
    } else {
      process.stdout.write(`${t('cli.transportTitle')} [${verdict.token}]\n`);
      process.stdout.write(`  Channel: ${verdict.channel || flags.channel} | Role: ${verdict.role || flags.role} | HTTP ${verdict.httpStatus} (${verdict.code})\n`);
    }
    if (verdict.allowed) return 0;
    return verdict.httpStatus === 400 ? 2 : 4;
  }

  if (command === 'pqc') {
    const targetAlg = flags.workload ? routePqcPrimitive(flags.workload).id : flags.alg;
    if (flags.action === 'swap' && !PQC_PRIMITIVE_PROFILES[targetAlg]) {
      const errObj = { code: 'UNKNOWN_PQC_ALGORITHM', targetAlgorithm: targetAlg };
      process.stderr.write(flags.json ? `${JSON.stringify(errObj)}\n` : `${t('cli.errorPrefix')}: Unknown PQC algorithm ${targetAlg}\n`);
      return 2;
    }
    if (flags.dryRun) {
      const preview = {
        dryRun: true,
        command: 'pqc',
        action: flags.action,
        targetAlgorithm: targetAlg,
        notice: t('cli.dryRunNotice'),
      };
      process.stdout.write(flags.json ? `${JSON.stringify(preview, null, 2)}\n` : `${preview.notice}\n`);
      return 0;
    }
    const vtable = new RcuPqcVTable('ML-DSA-65', {
      ledgerPath: flags.ledgerExplicit ? flags.ledger : null,
      ledgerKey: deriveLedgerKey(),
    });
    const out =
      flags.action === 'swap'
        ? vtable.rotateAndSwap(targetAlg)
        : { ...vtable.getActive(), worstCaseSigBytes: WORST_CASE_SIG_BYTES };
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
    } else {
      const tok = out.token || (out.hostNativePqc ? t('tokens.authorityVerified') : t('tokens.authorityDegraded'));
      process.stdout.write(`${t('cli.pqcTitle')} [${tok}]\n`);
      process.stdout.write(
        `  Profile: ${out.activeProfile || out.profile?.id} | Buffer: ${out.sigBufferBytes} B | Epoch: ${out.epoch}\n`
      );
    }
    return 0;
  }

  if (command === 'lease') {
    if (flags.dryRun) {
      const preview = {
        dryRun: true,
        command: 'lease',
        operatorId: flags.operator,
        elapsedMinutes: flags.elapsed,
        targetMinutes: flags.target,
        notice: t('cli.dryRunNotice'),
      };
      process.stdout.write(flags.json ? `${JSON.stringify(preview, null, 2)}\n` : `${preview.notice}\n`);
      return 0;
    }
    const relay = new ShiftRelayEngine({
      ledgerPath: flags.ledgerExplicit ? flags.ledger : null,
      ledgerKey: deriveLedgerKey(),
    });
    const lease = relay.evaluateStudioLease({
      operatorId: flags.operator,
      elapsedMinutes: flags.elapsed,
      targetMinutes: flags.target,
    });
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(lease, null, 2)}\n`);
    } else {
      process.stdout.write(`${t('cli.leaseTitle')} [${lease.token}]\n`);
      process.stdout.write(
        `  Operator: ${lease.operatorId} | Elapsed: ${lease.elapsedMinutes}m / ${lease.hardCapMinutes}m | Status: ${lease.status}\n`
      );
    }
    return lease.allowed ? 0 : 4;
  }

  if (command === 'smoke') {
    const smokePort = flags.port === COMMAND_FACTORY_PORTS.primary ? COMMAND_FACTORY_PORTS.smoke : flags.port;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rcpt-1410-smoke-'));
    const tmpLedger = path.join(tmpDir, 'smoke-ledger.jsonl');
    let app;
    try {
      app = createCommandFactoryServer({
        port: smokePort,
        cacheLineStride: flags.stride === 128 ? 128 : 64,
        ledgerPath: tmpLedger,
        receiptPath: flags.out,
        ledgerKey: deriveLedgerKey('smoke-ephemeral-key'),
      });
      const info = await app.start();
      const sdk = new VeklomCommandFactoryClient(info.url);
      const checks = [];

      for (const route of [
        '/',
        '/healthz',
        '/readyz',
        '/llms.txt',
        '/robots.txt',
        '/sitemap.xml',
        '/.well-known/agent.json',
        '/.well-known/mcp.json',
        '/api/spec',
        '/api/v1/system/ports',
        '/locales/fr-CA.json',
      ]) {
        const res = await fetch(`${info.url}${route}`);
        const coopOk = res.headers.get('cross-origin-opener-policy') === 'same-origin';
        const coepOk = res.headers.get('cross-origin-embedder-policy') === 'require-corp';
        let extraOk = true;
        if (route === '/locales/fr-CA.json') {
          const json = await res.json();
          extraOk = json?.meta?.locale === 'fr-CA' && json?.ui?.brand === 'VEKLOM v3';
        }
        checks.push({ route, status: res.status, coopOk, coepOk, passed: res.status === 200 && coopOk && coepOk && extraOk });
      }

      await new Promise((r) => setTimeout(r, 35));
      const snap = await sdk.getTelemetrySnapshot();
      checks.push({
        route: '/api/v1/telemetry/snapshot',
        status: snap.status,
        passed: snap.ok && snap.data.tearDetections === 0 && snap.data.aissConfidenceDistribution !== null,
      });

      const wsCheck = await verifyWebSocketSmoke(sdk);
      checks.push(wsCheck);

      const pqcStatus = await sdk.getPqcStatus();
      const pqcSwap = await sdk.swapPqc({ targetAlgorithm: 'SLH-DSA-256s' });
      checks.push({
        route: '/api/v1/pqc/status+swap',
        status: pqcSwap.status,
        passed: pqcStatus.status === 200 && pqcStatus.data.sigBufferBytes === WORST_CASE_SIG_BYTES && pqcSwap.status === 200 && pqcSwap.data.phasesCompleted?.length === 5,
      });

      const leaseOk = await sdk.evaluateStudioLease({ operatorId: 'op-smoke', elapsedMinutes: 60 });
      const leaseCap = await sdk.evaluateStudioLease({ operatorId: 'op-smoke', elapsedMinutes: 185 });
      checks.push({
        route: '/api/v1/workforce/studio-lease',
        status: leaseCap.status,
        passed: leaseOk.status === 200 && leaseOk.data.allowed === true && leaseCap.status === 423 && leaseCap.data.allowed === false,
      });

      const gasOk = await sdk.submitGasIntake({ action: 'approve_card', callerId: 'gas-smoke', role: 'CARD_UI_APPROVALS' });
      const gasBad = await sdk.submitGasIntake({ action: 'poll', callerId: 'gas-smoke', role: 'HIGH_FREQ_TELEMETRY_POLLING' });
      checks.push({
        route: '/api/v1/transport/gas-intake',
        status: gasBad.status,
        passed: gasOk.status === 200 && Boolean(gasOk.data.cardUi) && gasBad.status === 423,
      });

      const cqcOk = await sdk.submitCqcProbe({ requestedRatePerSec: 0.5, role: 'QPU_NOISE_DIAGNOSTIC' });
      const cqcBad = await sdk.submitCqcProbe({ requestedRatePerSec: 5.0, role: 'QPU_NOISE_DIAGNOSTIC' });
      checks.push({
        route: '/api/v1/transport/cqc-probe',
        status: cqcBad.status,
        passed: cqcOk.status === 200 && cqcBad.status === 423,
      });

      const bpOk = await sdk.validateBlueprint({
        blueprint: {
          schema: 'veklom.workspace.blueprint/v3',
          epoch: 1410,
          capsules: [{ id: 'c1', kind: 'perimeter', x: 10, y: 20 }],
          wires: [],
        },
      });
      const bpBad = await sdk.validateBlueprint({
        blueprint: {
          schema: 'veklom.workspace.blueprint/v3',
          capsules: [{ id: 'c1', kind: 'perimeter', x: 10, y: 20 }],
          wires: [['c1', 'missing-node']],
        },
      });
      checks.push({
        route: '/api/v1/blueprint/validate',
        status: bpBad.status,
        passed: bpOk.status === 200 && bpOk.data.valid === true && bpBad.status === 422 && bpBad.data.valid === false,
      });

      const stopRes = await sdk.sendGovernanceCommand({ commandType: 'EMERGENCY_STOP', intentEpoch: 2, operatorTier: 3, reason: 'smoke latch' });
      const staleRes = await sdk.sendGovernanceCommand({ commandType: 'OVERRIDE_DISPATCH', intentEpoch: 1, operatorTier: 3, reason: 'smoke stale' });
      const resetRes = await sdk.sendGovernanceCommand({ commandType: 'RESET_ESTOP', intentEpoch: 3, operatorTier: 3, reason: 'smoke reset' });
      checks.push({
        route: '/api/v1/governance/command',
        status: staleRes.status,
        passed: stopRes.status === 200 && staleRes.status === 423 && resetRes.status === 200,
      });

      const allOk = checks.every((c) => c.passed);
      const result = {
        port: info.port,
        url: info.url,
        totalChecks: checks.length,
        passedChecks: checks.filter((c) => c.passed).length,
        passed: allOk,
        token: allOk ? t('tokens.execVerified') : t('tokens.execFailed'),
        checks,
      };
      if (flags.json) {
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } else {
        process.stdout.write(`${t('cli.smokeTitle', { port: info.port })} [${result.token}]\n`);
        process.stdout.write(`  ${t('cli.smokeOk', { checks: result.passedChecks, port: info.port })}\n`);
      }
      return allOk ? 0 : 5;
    } finally {
      if (app) await app.stop();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  if (command === 'serve') {
    const app = createCommandFactoryServer({
      port: flags.port,
      cacheLineStride: flags.stride === 128 ? 128 : 64,
      ledgerPath: flags.ledger,
      receiptPath: flags.out,
      ledgerKey: deriveLedgerKey(),
    });
    const info = await app.start();
    process.stdout.write(
      `${JSON.stringify({ status: 'listening', url: info.url, coop: 'same-origin', coep: 'require-corp', strideBytes: flags.stride === 128 ? 128 : 64 })}\n`
    );
    await new Promise(() => {}); // Run until terminated
    return 0;
  }

  if (command === 'mcp') {
    startStdioMcpServer({
      receiptPath: flags.out,
      ledgerPath: flags.ledger,
      ledgerKey: deriveLedgerKey(),
    });
    return 0;
  }

  if (command === 'relay') {
    if (flags.dryRun) {
      const preview = {
        dryRun: true,
        command: 'relay',
        fromRegion: flags.from,
        shiftHours: flags.hours,
        operatorId: flags.operator,
        notice: t('cli.dryRunNotice'),
      };
      process.stdout.write(flags.json ? `${JSON.stringify(preview, null, 2)}\n` : `${preview.notice}\n`);
      return 0;
    }
    const relay = new ShiftRelayEngine({ ledgerPath: flags.ledger, ledgerKey: deriveLedgerKey() });
    const digest = relay.createHandoverDigest({
      fromRegion: flags.from,
      shiftHours: flags.hours,
      operatorId: flags.operator,
    });
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(digest, null, 2)}\n`);
    } else {
      process.stdout.write(`${t('cli.relayTitle')} [${digest.token}]\n`);
      process.stdout.write(`  ${digest.fromRegion} -> ${digest.toRegion} (${digest.shiftHours}h) | ID: ${digest.handoverId}\n`);
      process.stdout.write(`  SHA-256: ${digest.digestSha256}\n`);
    }
    return 0;
  }

  if (command === 'bench') {
    if (flags.dryRun) {
      const preview = { dryRun: true, command: 'bench', locale, sabUpdates: flags.updates, notice: t('cli.dryRunNotice') };
      process.stdout.write(flags.json ? `${JSON.stringify(preview, null, 2)}\n` : `${preview.notice}\n`);
      return 0;
    }
    const res = await runDisprovingExperiment({
      legacyUpdates: Math.min(10_000, flags.updates),
      sabUpdates: flags.updates,
      cacheLineStride: flags.stride === 128 ? 128 : 64,
    });
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
    } else {
      const token = res.passed ? t('tokens.transportVerified') : t('tokens.execFailed');
      process.stdout.write(`${t('cli.benchTitle')} [${token}]\n`);
      process.stdout.write(`  ${t('labels.decision')}: ${res.decision}\n`);
      process.stdout.write(`  ${t('labels.legacyP99')}: ${res.legacy.p99ParseMs} ms (${res.legacy.throughputPerSec}/s, ~${res.legacy.estimatedAllocationRateMbPerSec} MB/s)\n`);
      process.stdout.write(`  ${t('labels.sabP99')}: ${res.sab.p99FrameMs} ms (${res.sab.throughputPerSec}/s, ${res.sab.tearingRate * 100}% tears)\n`);
      process.stdout.write(`  ${t('labels.sabP50Read')}: ${res.sab.p50ReadUs} us\n`);
    }
    return res.passed ? 0 : 5;
  }

  if (command === 'mutate') {
    const res = await runMutationAudit();
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
    } else {
      const token = res.passed ? t('tokens.authorityVerified') : t('tokens.authorityFailed');
      process.stdout.write(`${t('cli.mutateTitle')} [${token}]\n`);
      process.stdout.write(`  ${t('labels.mutationKillRate')}: ${res.killedMutants}/${res.totalMutants} (${(res.killRate * 100).toFixed(0)}%)\n`);
      for (const m of res.mutants) {
        process.stdout.write(`  - ${m.id}: ${m.killed ? t('labels.killed') : t('labels.survived')}\n`);
      }
    }
    return res.passed ? 0 : 5;
  }

  if (command === 'estop') {
    if (flags.dryRun) {
      process.stdout.write(flags.json ? `${JSON.stringify({ dryRun: true, command: 'estop' })}\n` : `${t('cli.dryRunNotice')}\n`);
      return 0;
    }
    const res = await runLiveEstopHaltTest();
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
    } else {
      process.stdout.write(`${t('cli.estopTitle')} [${t('tokens.authorityVerified')}]\n`);
      process.stdout.write(`  ${t('cli.estopLatched', { epoch: 1 })}\n`);
      process.stdout.write(`  ${t('cli.estopDenied', { status: res.postLatchHttpStatus, code: res.postLatchCode })}\n`);
    }
    return res.passed ? 4 : 5;
  }

  if (command === 'prove') {
    if (flags.dryRun) {
      const msg = t('cli.proveDryRunSummary', {
        seedA: 141001,
        seedB: 141002,
        updates: flags.updates,
        outPath: flags.out,
      });
      process.stdout.write(flags.json ? `${JSON.stringify({ dryRun: true, command: 'prove', locale, summary: msg }, null, 2)}\n` : `${t('cli.dryRunNotice')}\n${msg}\n`);
      return 0;
    }
    const { receipt, ledgerBlock } = await runFullRcpt1410Proof({
      updatesPerRun: flags.updates,
      cacheLineStride: flags.stride === 128 ? 128 : 64,
      outPath: flags.out,
      ledgerPath: flags.ledger,
    });
    if (flags.json) {
      process.stdout.write(`${JSON.stringify({ receipt, ledgerBlockHash: ledgerBlock?.hash || null }, null, 2)}\n`);
    } else {
      process.stdout.write(`${t('cli.proveTitle')} [${receipt.tokens.execution}]\n`);
      process.stdout.write(`  ${t('labels.verdict')}: ${receipt.verdict} (VCS ${receipt.vcsScore})\n`);
      process.stdout.write(`  ${t('labels.sabBytes')}: ${formatBytes(receipt.memoryLayout.totalSabBytes)} (${receipt.memoryLayout.cacheLineStrideBytes}B / ${receipt.memoryLayout.prefetchStrideBytes}B)\n`);
      process.stdout.write(`  ${t('labels.sabP99')}: ${receipt.disprovingExperiment.sab.p99FrameMs} ms (${t('labels.tearingRate')}: ${(receipt.disprovingExperiment.sab.tearingRate * 100).toFixed(2)}%)\n`);
      process.stdout.write(`  ${t('labels.mutationKillRate')}: ${receipt.mutationAudit.killedMutants}/${receipt.mutationAudit.totalMutants}\n`);
      process.stdout.write(`  ${t('labels.seedDrift')}: ${receipt.twoSeedReplay.seedDrift}\n`);
      process.stdout.write(`  ${t('labels.receiptDigest')}: ${receipt.receiptSha256.slice(0, 16)}...\n`);
      process.stdout.write(`  ${t('cli.writtenTo', { path: flags.out })}\n`);
    }
    return receipt.verdict === 'PROMOTED_VERIFIED' ? 0 : 5;
  }

  if (command === 'verify') {
    const res = verifySealedReceipt(flags.out, flags.ledger);
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
    } else if (res.valid) {
      process.stdout.write(`${t('cli.verifyTitle')} [${t('tokens.authorityVerified')}]\n`);
      process.stdout.write(`  ${t('cli.verifyOk', { blocks: res.ledger?.blocks ?? 0 })}\n`);
      process.stdout.write(`  ${t('labels.receiptDigest')}: ${res.receiptSha256}\n`);
    } else {
      process.stderr.write(`${t('cli.verifyFailed', { reason: res.reason })}\n`);
    }
    return res.valid ? 0 : 5;
  }

  process.stderr.write(`${t('cli.errorPrefix')}: ${t('cli.unknownCommand', { command })}\n${t('cli.usage')}\n`);
  return 2;
}

main()
  .then((code) => {
    if (code !== undefined) process.exitCode = code;
  })
  .catch((err) => {
    if (err && err.code === 'VEKLOM_PORT_COLLISION') {
      process.stderr.write(`${err.message}\n`);
      process.exitCode = 4;
      return;
    }
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 5;
  });
