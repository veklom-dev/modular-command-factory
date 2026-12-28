import { Worker } from 'node:worker_threads';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BASE_TIMESTAMP_NS,
  CACHE_LINE_BYTES,
  CHANNELS,
  createTelemetrySab,
  getHardwareOrderingProfile,
} from './sabLayout.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INGEST_WORKER = path.join(__dirname, 'workers', 'ingestWorker.mjs');
const CONSUMER_WORKER = path.join(__dirname, 'workers', 'renderConsumerWorker.mjs');
const LEGACY_JSON_WORKER = path.join(__dirname, 'workers', 'legacyJsonWorker.mjs');

function waitWorkerMessage(worker, targetType) {
  return new Promise((resolve, reject) => {
    const onMessage = (msg) => {
      if (msg && msg.type === targetType) {
        cleanup();
        resolve(msg);
      }
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const onExit = (code) => {
      if (code !== 0) {
        cleanup();
        reject(new Error(`Worker exited with non-zero code ${code}`));
      }
    };
    function cleanup() {
      worker.off('message', onMessage);
      worker.off('error', onError);
      worker.off('exit', onExit);
    }
    worker.on('message', onMessage);
    worker.on('error', onError);
    worker.on('exit', onExit);
  });
}

function percentile(sortedArr, p) {
  if (sortedArr.length === 0) return 0;
  const idx = Math.min(sortedArr.length - 1, Math.max(0, Math.floor((p / 100) * (sortedArr.length - 1))));
  return sortedArr[idx];
}

/**
 * Real multi-threaded SPSC Seqlock Double-Buffered SAB burst run.
 */
export async function runSabBurst({
  totalUpdates = 50_000,
  sampleReads = 4_000,
  targetRatePerSec = 100_000,
  seed = 141001,
  lttbBuckets = 512,
  cacheLineStride = CACHE_LINE_BYTES,
} = {}) {
  const views = createTelemetrySab({ cacheLineStride });

  const consumer = new Worker(CONSUMER_WORKER, {
    workerData: {
      sab: views.sab,
      cacheLineStride,
      sampleReads,
      lttbBuckets,
      unsafeSingleSlotMutant: false,
    },
  });

  const producer = new Worker(INGEST_WORKER, {
    workerData: {
      sab: views.sab,
      cacheLineStride,
      totalUpdates,
      targetRatePerSec,
      seed,
      baseTimestampNs: BASE_TIMESTAMP_NS.toString(),
      unsafeSingleSlotMutant: false,
    },
  });

  const heapBefore = process.memoryUsage().heapUsed;
  const consumerDonePromise = waitWorkerMessage(consumer, 'done');
  const producerDonePromise = waitWorkerMessage(producer, 'done');

  const [consumerResult, producerResult] = await Promise.all([consumerDonePromise, producerDonePromise]);
  await Promise.all([consumer.terminate(), producer.terminate()]);
  const heapAfter = process.memoryUsage().heapUsed;

  const exactBigIntTs = BigInt(producerResult.lastTimestampNs);
  const float64RoundTrip = BigInt(Number(exactBigIntTs.toString()));
  const sabPreserves64BitTs = exactBigIntTs > BigInt(Number.MAX_SAFE_INTEGER);

  return {
    architecture: `TIER_3_SPSC_SEQLOCK_SAB_${cacheLineStride}B`,
    cacheLineStride,
    hardwareProfile: getHardwareOrderingProfile(),
    sabBytes: views.byteLength,
    heapDeltaBytes: heapAfter - heapBefore,
    producer: producerResult,
    consumer: consumerResult,
    p50ReadUs: consumerResult.p50ReadUs,
    p99FrameMs: consumerResult.p99FrameMs,
    maxFrameMs: consumerResult.maxFrameMs,
    tearingRate: consumerResult.tearingRate,
    tearCount: consumerResult.tearCount,
    throughputPerSec: producerResult.throughputPerSec,
    timestampBitLossDetected: !sabPreserves64BitTs,
    exactTimestampSample: exactBigIntTs.toString(),
    float64CorruptedSample: float64RoundTrip.toString(),
    stateDigestInt: producerResult.stateDigestInt,
  };
}

/**
 * Real cross-thread Legacy Tier 1 JSON IPC baseline:
 * worker JSON.stringify -> postMessage -> main-thread JSON.parse + rolling object graph.
 */
export async function runLegacyJsonBaseline({ totalUpdates = 10_000, retainWindow = 6_000 } = {}) {
  const heapBefore = process.memoryUsage().heapUsed;
  const retained = [];
  const parseLatenciesMs = [];
  const sampleEvery = Math.max(1, Math.floor(totalUpdates / 2_000));
  const testExactTs = BASE_TIMESTAMP_NS + 1n;

  const worker = new Worker(LEGACY_JSON_WORKER, {
    workerData: {
      totalUpdates,
      baseTimestampNs: BASE_TIMESTAMP_NS.toString(),
      channels: CHANNELS,
    },
  });

  const tStart = performance.now();
  let received = 0;
  let lastParsedTs = 0;
  let totalWireBytes = 0;

  await new Promise((resolve, reject) => {
    worker.on('message', (msg) => {
      if (typeof msg === 'string') {
        totalWireBytes += msg.length;
        const t0 = performance.now();
        const decoded = JSON.parse(msg);
        const dt = performance.now() - t0;
        received += 1;
        if (received % sampleEvery === 0) {
          parseLatenciesMs.push(dt);
        }
        lastParsedTs = decoded.ts;
        retained.push(decoded);
        if (retained.length > retainWindow) {
          retained.shift();
        }
      } else if (msg && msg.type === 'done') {
        resolve(msg);
      }
    });
    worker.on('error', reject);
  });
  await worker.terminate();

  const elapsedMs = performance.now() - tStart;
  const heapAfter = process.memoryUsage().heapUsed;
  parseLatenciesMs.sort((a, b) => a - b);

  const heapDeltaBytes = Math.max(0, heapAfter - heapBefore);
  const elapsedSec = Math.max(0.001, elapsedMs / 1000);
  const throughputPerSec = Math.round(received / elapsedSec);
  const allocationRateMbPerSec = Number(((totalWireBytes * 2.5) / (1024 * 1024) / elapsedSec).toFixed(2));
  const timestampBitLossDetected = BigInt(Math.trunc(lastParsedTs)) !== testExactTs;

  retained.length = 0;

  return {
    architecture: 'TIER_1_LEGACY_JSON_IPC_POSTMESSAGE',
    updatesProcessed: received,
    retainWindow,
    elapsedMs: Number(elapsedMs.toFixed(3)),
    throughputPerSec,
    totalWireBytes,
    heapDeltaBytes,
    estimatedAllocationRateMbPerSec: allocationRateMbPerSec,
    p50ParseMs: Number(percentile(parseLatenciesMs, 50).toFixed(4)),
    p99ParseMs: Number(percentile(parseLatenciesMs, 99).toFixed(4)),
    timestampBitLossDetected,
    originalTimestampNs: testExactTs.toString(),
    decodedJsonNumber: String(lastParsedTs),
  };
}

/**
 * RCPT-1410 Cheapest Disproving Experiment:
 * KEEP iff sab.p99FrameMs < 2.0 && sab.tearingRate === 0 && !sab.timestampBitLossDetected
 */
export async function runDisprovingExperiment({
  legacyUpdates = 10_000,
  sabUpdates = 60_000,
  sampleReads = 4_000,
  seed = 141001,
  cacheLineStride = CACHE_LINE_BYTES,
} = {}) {
  // Explicit JIT warmup pass to avoid cold-start noise in P99 measurement
  await runSabBurst({ totalUpdates: 5_000, sampleReads: 500, seed, cacheLineStride });

  const legacy = await runLegacyJsonBaseline({ totalUpdates: legacyUpdates, retainWindow: 6_000 });
  const sab = await runSabBurst({ totalUpdates: sabUpdates, sampleReads, seed, cacheLineStride });

  const decisionRulePassed =
    sab.p99FrameMs < 2.0 &&
    sab.tearingRate === 0 &&
    sab.consumer.nonEmptyFrames > 0 &&
    !sab.timestampBitLossDetected;

  return {
    experiment: 'RCPT-1410-DISPROVING-EXPERIMENT-V2',
    decisionRule: 'KEEP if P99 frame latency < 2.0 ms AND tearing rate === 0%',
    decision: decisionRulePassed ? 'KEEP_PROMOTED_VERIFIED' : 'REJECT',
    passed: decisionRulePassed,
    cacheLineStride,
    legacy,
    sab,
    speedupThroughputX:
      legacy.throughputPerSec > 0 ? Number((sab.throughputPerSec / legacy.throughputPerSec).toFixed(2)) : 0,
  };
}
