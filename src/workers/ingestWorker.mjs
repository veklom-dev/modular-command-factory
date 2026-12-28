import { parentPort, workerData } from 'node:worker_threads';
import {
  BASE_TIMESTAMP_NS,
  CACHE_LINE_BYTES,
  CHANNELS,
  SPATIAL_FLOATS,
  attachTelemetrySabViews,
  pushRingSampleSpsc,
  writeSpatialFrameAtomic,
  writeSpatialFrameUnsafeSingleSlot,
} from '../sabLayout.mjs';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const {
  sab,
  cacheLineStride = CACHE_LINE_BYTES,
  totalUpdates = 20_000,
  targetRatePerSec = 100_000,
  seed = 141001,
  baseTimestampNs = BASE_TIMESTAMP_NS.toString(),
  unsafeSingleSlotMutant = false,
  waitForEstop = false,
  continuous = false,
  maxDurationMs = 4000,
} = workerData;

const views = attachTelemetrySabViews(sab, { cacheLineStride });
const L = views.layout;
const rand = mulberry32(seed);
const baseTs = BigInt(baseTimestampNs);

// Pre-allocated static buffers — zero heap allocation inside hot loop
const frameFloats = new Float64Array(SPATIAL_FLOATS);
const channelVals = new Float32Array(CHANNELS);

// Pre-seed IEEE 2874 Sovereign Perimeter 8-vertex baseline polygon
for (let v = 0; v < 8; v += 1) {
  const angle = (v / 8) * Math.PI * 2;
  frameFloats[v * 2] = Math.cos(angle) * 100;
  frameFloats[v * 2 + 1] = Math.sin(angle) * 100;
}

const tStart = performance.now();
const intervalNs = BigInt(Math.max(1, Math.floor(1_000_000_000 / Math.max(1, targetRatePerSec))));
let totalLockUs = 0;
let maxLockUs = 0;
let published = 0;
let haltedByEstop = false;
let haltTimestampNs = 0n;
let checksumAcc = 0;
let lastTimestampNs = baseTs;
let perturbationBoost = 0;
let continuousTimer = null;
let stopRequested = false;

parentPort.on('message', (msg) => {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'perturb') {
    const mag = msg.magnitude === undefined ? 1.8 : Number(msg.magnitude);
    if (Number.isFinite(mag) && mag >= 0) {
      perturbationBoost = mag;
    }
  } else if (msg.type === 'stop') {
    stopRequested = true;
    if (continuousTimer) {
      clearInterval(continuousTimer);
      continuousTimer = null;
    }
    process.exit(0);
  }
});

// Signal ready before entering burst loop
parentPort.postMessage({ type: 'ready', seed, cacheLineStride });

function stepFrame(i) {
  const seqBig = typeof i === 'bigint' ? i : BigInt(i);
  const seqNum = Number(seqBig);
  const r = rand();
  const phase = seqNum * 0.015 + r * 0.02;
  const tsNs = baseTs + seqBig * intervalNs;
  lastTimestampNs = tsNs;

  if (unsafeSingleSlotMutant) {
    const sign = (seqNum & 1) === 0 ? 1 : -1;
    const magnitude = sign * (1000 + (seqNum % 997));
    frameFloats[0] = magnitude;
    for (let k = 1; k < SPATIAL_FLOATS - 1; k += 1) {
      frameFloats[k] = magnitude * 0.5;
    }
    frameFloats[SPATIAL_FLOATS - 1] = -magnitude;
    writeSpatialFrameUnsafeSingleSlot(views, frameFloats, seqBig, tsNs);
    published = seqNum;
    return;
  }

  const boost = 1 + perturbationBoost;
  if (perturbationBoost > 0) perturbationBoost = Math.max(0, perturbationBoost - 0.005);

  const driftX = Math.sin(phase) * 42.5 * boost;
  const driftY = Math.cos(phase * 0.7) * 38.0 * boost;
  const dist = Math.hypot(driftX, driftY);
  frameFloats[0] = 100 + driftX * 0.05;
  frameFloats[1] = driftY * 0.05;
  // Scanner [x, y, z, driftCode]: 0=SAFE_HARBOR, 1=WIND_DRIFT, 2=EVM_REVERT
  frameFloats[16] = driftX;
  frameFloats[17] = driftY;
  frameFloats[18] = 12.4 + (r - 0.5) * 0.8;
  frameFloats[19] = dist > 72 ? 2 : dist > 48 ? 1 : 0;
  // 8T SRAM CIM metrics [latencyNs, cacheHitRatio, cpuSplit, gpuSplit]
  frameFloats[20] = 2.4;
  frameFloats[21] = 0.944;
  frameFloats[22] = 0.22;
  frameFloats[23] = 0.78;

  checksumAcc = (checksumAcc * 31 + Math.round(driftX * 1000) + Math.round(r * 1000)) | 0;

  const spike = seqBig % 2500n === 1234n || perturbationBoost > 1.2 ? 9.75 : 0;
  channelVals[0] = 1.0 + Math.sin(phase) * 0.4 + spike;
  for (let ch = 1; ch < CHANNELS; ch += 1) {
    channelVals[ch] = 0.5 + ch * 0.1 + r * 0.05;
  }

  const lockUs = writeSpatialFrameAtomic(views, frameFloats, seqBig, tsNs);
  pushRingSampleSpsc(views, channelVals, tsNs);

  totalLockUs += lockUs;
  if (lockUs > maxLockUs) maxLockUs = lockUs;
  published = seqNum;
}

if (continuous) {
  let seq = 1n;
  const tickMs = 8;
  const batchPerTick = 80;
  continuousTimer = setInterval(() => {
    if (stopRequested) return;
    if (Atomics.load(views.ctrlI32, L.idxEstopLatched) === 1) {
      return; // Hold quiescent while HTTP 423 latched; resume automatically on Tier-3 RESET_ESTOP
    }
    for (let b = 0; b < batchPerTick; b += 1) {
      stepFrame(seq);
      seq += 1n;
    }
  }, tickMs);
} else {
  const limit = waitForEstop ? Number.MAX_SAFE_INTEGER : totalUpdates;
  for (let i = 1; i <= limit && !stopRequested; i += 1) {
    if (Atomics.load(views.ctrlI32, L.idxEstopLatched) === 1) {
      haltedByEstop = true;
      haltTimestampNs = baseTs + BigInt(i) * intervalNs;
      break;
    }
    if (waitForEstop && performance.now() - tStart > maxDurationMs) {
      break;
    }
    stepFrame(i);
  }

  const elapsedMs = performance.now() - tStart;
  const throughputPerSec = elapsedMs > 0 ? Math.round((published / elapsedMs) * 1000) : published;

  parentPort.postMessage({
    type: 'done',
    seed,
    cacheLineStride,
    published,
    elapsedMs: Number(elapsedMs.toFixed(3)),
    throughputPerSec,
    avgLockUs: published > 0 ? Number((totalLockUs / published).toFixed(3)) : 0,
    maxLockUs: Number(maxLockUs.toFixed(3)),
    haltedByEstop,
    haltTimestampNs: haltTimestampNs.toString(),
    lastTimestampNs: lastTimestampNs.toString(),
    stateDigestInt: checksumAcc >>> 0,
  });
}
