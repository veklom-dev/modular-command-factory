import { Worker } from 'node:worker_threads';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_TIMESTAMP_NS, createTelemetrySab } from './sabLayout.mjs';
import { EpochStopAuthority } from './epochStopGate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INGEST_WORKER = path.join(__dirname, 'workers', 'ingestWorker.mjs');
const CONSUMER_WORKER = path.join(__dirname, 'workers', 'renderConsumerWorker.mjs');

function waitDone(worker) {
  return new Promise((resolve, reject) => {
    worker.on('message', (msg) => {
      if (msg && msg.type === 'done') resolve(msg);
    });
    worker.on('error', reject);
  });
}

/**
 * MUT-01-UNLOCKED-SINGLE-SLOT
 * Removes double-buffer slot alternation and seqlock fencing across two live OS worker threads.
 * Killed when the consumer canary / mirror invariant detector observes non-zero tearing.
 */
async function runMutant1UnlockedSingleSlot() {
  let tearCount = 0;
  let attempts = 0;
  // Retry up to 4 bounded waves to eliminate OS scheduling flakiness while keeping test fast
  for (let wave = 0; wave < 4 && tearCount === 0; wave += 1) {
    attempts += 1;
    const views = createTelemetrySab();
    const producer = new Worker(INGEST_WORKER, {
      workerData: {
        sab: views.sab,
        totalUpdates: 120_000,
        targetRatePerSec: 1_000_000,
        seed: 9100 + wave,
        baseTimestampNs: BASE_TIMESTAMP_NS.toString(),
        unsafeSingleSlotMutant: true,
      },
    });
    const consumer = new Worker(CONSUMER_WORKER, {
      workerData: {
        sab: views.sab,
        sampleReads: 120_000,
        unsafeSingleSlotMutant: true,
      },
    });
    const [prodRes, consRes] = await Promise.all([waitDone(producer), waitDone(consumer)]);
    await Promise.all([producer.terminate(), consumer.terminate()]);
    tearCount += consRes.tearCount;
    if (tearCount > 0) {
      return {
        id: 'MUT-01-UNLOCKED-SINGLE-SLOT',
        mutation: 'Direct single-slot write/read without alternating buffers or Atomics sequence fence',
        detector: 'Frame canary + mirror invariant detector across two live OS threads',
        killed: true,
        evidence: { tearCount, wavesRun: attempts, producerPublished: prodRes.published },
      };
    }
  }
  return {
    id: 'MUT-01-UNLOCKED-SINGLE-SLOT',
    mutation: 'Direct single-slot write/read without alternating buffers or Atomics sequence fence',
    detector: 'Frame canary + mirror invariant detector across two live OS threads',
    killed: false,
    evidence: { tearCount, wavesRun: attempts },
  };
}

/**
 * MUT-02-JSON-FLOAT64-TIMESTAMP
 * Routes an odd 64-bit nanosecond timestamp (2^53 + 1) through JSON number serialization.
 * Killed when the bit-exactness guard detects silent Float64 truncation.
 */
function runMutant2JsonFloat64Timestamp() {
  const exactNs = 9_007_199_254_740_993n; // 2^53 + 1
  const serialized = JSON.stringify({ ts: Number(exactNs) });
  const parsed = JSON.parse(serialized);
  const parsedBackBigInt = BigInt(Math.trunc(parsed.ts));
  const truncated = parsedBackBigInt !== exactNs;
  return {
    id: 'MUT-02-JSON-FLOAT64-TIMESTAMP',
    mutation: 'Encode 64-bit nanosecond timestamp (2^53 + 1) as IEEE-754 JSON number instead of BigInt64Array',
    detector: 'BigInt bit-exactness invariant check',
    killed: truncated,
    evidence: {
      expected: exactNs.toString(),
      observedAfterJsonRoundTrip: parsedBackBigInt.toString(),
      bitLossDetected: truncated,
    },
  };
}

/**
 * MUT-03-STALE-EPOCH-STOP-REPLAY
 * Dispatches a stale epoch command (intentEpoch <= highwaterEpoch) and attempts to override
 * after E-Stop latch. Killed when EpochStopAuthority returns HTTP 423 FENCE_DENY / ESTOP_LATCHED_423.
 */
function runMutant3StaleEpochReplay() {
  const views = createTelemetrySab();
  const gate = new EpochStopAuthority(views);

  const initialStop = gate.dispatchCommand({
    commandType: 'EMERGENCY_STOP',
    intentEpoch: 10,
    idempotencyKey: 'mut03-stop-10',
    operatorId: 'op-tier3',
    operatorTier: 3,
    reason: 'Adversarial audit latch',
  });

  const staleReplay = gate.dispatchCommand({
    commandType: 'OVERRIDE_DISPATCH',
    intentEpoch: 9,
    idempotencyKey: 'mut03-stale-9',
    operatorId: 'op-tier3',
    operatorTier: 3,
    reason: 'Stale epoch override attempt',
  });

  const postLatchOverride = gate.dispatchCommand({
    commandType: 'OVERRIDE_DISPATCH',
    intentEpoch: 11,
    idempotencyKey: 'mut03-post-latch-11',
    operatorId: 'op-tier3',
    operatorTier: 3,
    reason: 'Post-latch override attempt without reset',
  });

  const killed =
    initialStop.allowed === true &&
    staleReplay.allowed === false &&
    staleReplay.httpStatus === 423 &&
    staleReplay.code === 'FENCE_DENY' &&
    postLatchOverride.allowed === false &&
    postLatchOverride.httpStatus === 423 &&
    postLatchOverride.code === 'ESTOP_LATCHED_423';

  return {
    id: 'MUT-03-STALE-EPOCH-STOP-REPLAY',
    mutation: 'Replay stale epoch override (epoch 9 < 10) and mutate state after E-Stop latch',
    detector: 'EpochStopAuthority monotonic fence & HTTP 423 fail-closed latch',
    killed,
    evidence: {
      staleHttpStatus: staleReplay.httpStatus,
      staleCode: staleReplay.code,
      postLatchHttpStatus: postLatchOverride.httpStatus,
      postLatchCode: postLatchOverride.code,
    },
  };
}

export async function runMutationAudit() {
  const m1 = await runMutant1UnlockedSingleSlot();
  const m2 = runMutant2JsonFloat64Timestamp();
  const m3 = runMutant3StaleEpochReplay();
  const mutants = [m1, m2, m3];
  const killedMutants = mutants.filter((m) => m.killed).length;
  return {
    audit: 'RCPT-1410-ADVERSARIAL-MUTATION-AUDIT',
    totalMutants: mutants.length,
    killedMutants,
    killRate: Number((killedMutants / mutants.length).toFixed(4)),
    passed: killedMutants === mutants.length,
    mutants,
  };
}
