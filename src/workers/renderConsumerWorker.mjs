import { parentPort, workerData } from 'node:worker_threads';
import {
  CACHE_LINE_BYTES,
  RING_CAPACITY,
  attachTelemetrySabViews,
  createEmptyFrameBuffer,
  drainRingChannelSpsc,
  readSpatialFrameAtomic,
  readSpatialFrameUnsafeSingleSlot,
} from '../sabLayout.mjs';
import { downsampleLttb, verifySpikePreservation } from '../lttb.mjs';

const {
  sab,
  cacheLineStride = CACHE_LINE_BYTES,
  sampleReads = 4000,
  lttbBuckets = 512,
  unsafeSingleSlotMutant = false,
  waitForFirstFrame = true,
  spikeThreshold = 5.0,
} = workerData;

const views = attachTelemetrySabViews(sab, { cacheLineStride });
const outFrame = createEmptyFrameBuffer();

// Pre-allocated static buffers for zero-GC consumer reads and LTTB downsampling
const drainTimestamps = new BigInt64Array(RING_CAPACITY);
const drainValues = new Float32Array(RING_CAPACITY);
const lttbTimestamps = new BigInt64Array(lttbBuckets);
const lttbValues = new Float32Array(lttbBuckets);
const readLatenciesUs = new Float64Array(sampleReads);
const frameLatenciesMs = new Float64Array(sampleReads);

let tearCount = 0;
let framesRendered = 0;
let nonEmptyFrames = 0;
let totalRetries = 0;
let totalDrained = 0;
let lastTimestampNs = 0n;
let lastFrameSeq = 0n;
let lttbInputCount = 0;
let lttbOutputCount = 0;
let lastSpikeReport = null;

parentPort.postMessage({ type: 'ready', cacheLineStride });

// Ensure real concurrent contention: wait until producer publishes first committed frame (totalPublished > 0n or unsigned S >= 2)
if (waitForFirstFrame && !unsafeSingleSlotMutant) {
  const waitDeadline = performance.now() + 2000;
  while (
    Atomics.load(views.ctrlI64, views.layout.i64IdxTotalPublished) === 0n &&
    (Atomics.load(views.ctrlI32, views.layout.idxSeqCounter) >>> 0) < 2 &&
    performance.now() < waitDeadline
  ) {
    // spin briefly for first live frame
  }
}

const tStart = performance.now();
for (let i = 0; i < sampleReads; i += 1) {
  const frameT0 = performance.now();

  if (unsafeSingleSlotMutant) {
    const res = readSpatialFrameUnsafeSingleSlot(views, outFrame);
    readLatenciesUs[i] = res.readUs;
    if (res.torn) tearCount += 1;
    framesRendered += 1;
    frameLatenciesMs[i] = performance.now() - frameT0;
    if (outFrame.frameSeq > 0n) nonEmptyFrames += 1;
    continue;
  }

  const res = readSpatialFrameAtomic(views, outFrame);
  readLatenciesUs[i] = res.readUs;
  totalRetries += res.retries;
  if (res.torn) tearCount += 1;

  if (!res.empty) {
    nonEmptyFrames += 1;
    lastTimestampNs = outFrame.timestampNs;
    lastFrameSeq = outFrame.frameSeq;
  }

  if (i % 25 === 0 || i === sampleReads - 1) {
    const drained = drainRingChannelSpsc(views, 0, RING_CAPACITY, drainTimestamps, drainValues);
    if (drained > 0) {
      totalDrained += drained;
      if (drained >= lttbBuckets) {
        lttbInputCount = drained;
        lttbOutputCount = downsampleLttb(
          drainTimestamps,
          drainValues,
          drained,
          lttbBuckets,
          lttbTimestamps,
          lttbValues
        );
        lastSpikeReport = verifySpikePreservation(
          drainValues,
          drained,
          lttbValues,
          lttbOutputCount,
          spikeThreshold
        );
      }
    }
  }

  framesRendered += 1;
  frameLatenciesMs[i] = performance.now() - frameT0;
}
const elapsedMs = performance.now() - tStart;

readLatenciesUs.sort();
frameLatenciesMs.sort();

function percentile(arr, p) {
  if (arr.length === 0) return 0;
  const idx = Math.min(arr.length - 1, Math.max(0, Math.floor((p / 100) * (arr.length - 1))));
  return arr[idx];
}

parentPort.postMessage({
  type: 'done',
  cacheLineStride,
  elapsedMs: Number(elapsedMs.toFixed(3)),
  framesRendered,
  nonEmptyFrames,
  tearCount,
  tearingRate: framesRendered > 0 ? Number((tearCount / framesRendered).toFixed(6)) : 0,
  totalRetries,
  retriesExhausted: Atomics.load(views.ctrlI32, views.layout.idxRetriesExhausted),
  totalDrained,
  p50ReadUs: Number(percentile(readLatenciesUs, 50).toFixed(3)),
  p95ReadUs: Number(percentile(readLatenciesUs, 95).toFixed(3)),
  p99ReadUs: Number(percentile(readLatenciesUs, 99).toFixed(3)),
  p50FrameMs: Number(percentile(frameLatenciesMs, 50).toFixed(4)),
  p95FrameMs: Number(percentile(frameLatenciesMs, 95).toFixed(4)),
  p99FrameMs: Number(percentile(frameLatenciesMs, 99).toFixed(4)),
  maxFrameMs: Number(frameLatenciesMs[frameLatenciesMs.length - 1].toFixed(4)),
  lastFrameSeq: lastFrameSeq.toString(),
  lastTimestampNs: lastTimestampNs.toString(),
  lttbInputCount,
  lttbOutputCount,
  spikeReport: lastSpikeReport,
});
