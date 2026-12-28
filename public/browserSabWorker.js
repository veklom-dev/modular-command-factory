/**
 * Browser-side Zero-Copy Seqlock Producer Worker (v3)
 * Writes directly into a cross-origin-isolated SharedArrayBuffer using
 * an isolated sequence counter S at byte 0x00 (64-byte cache line padded)
 * and reconciles authoritative server epochs/snapshots (eliminating RCPT-1317 Dual-Track Trap).
 */
let sab = null;
let ctrlI32 = null;
let slots = null;
let ring = null;
let timer = null;
let running = false;
let k = 0;
let head = 0;
let perturb = 0;
let lastTickMs = 0;

const serverState = {
  hasSnapshot: false,
  lastSyncWallMs: 0,
  epoch: 1410,
  latched: false,
  scannerX: Number.NaN,
  scannerY: Number.NaN,
  scannerZ: Number.NaN,
  driftCode: 0,
  latencyNs: Number.NaN,
  cacheHitRatio: Number.NaN,
  cpuSplit: Number.NaN,
  gpuSplit: Number.NaN,
  confHigh: Number.NaN,
  latestWaveSample: Number.NaN,
};

const RING_CAP = 1024;
const FLOATS_PER_SLOT = 16;
const SYNC_STALE_MS = 4000;

function init(sharedBuffer) {
  sab = sharedBuffer;
  ctrlI32 = new Int32Array(sab, 0, 32); // Line 0 (S at 0), Line 1 (head at 16, estop at 17, syncMode at 18, serverEpoch at 19)
  slots = [
    new Float64Array(sab, 128, FLOATS_PER_SLOT),
    new Float64Array(sab, 128 + FLOATS_PER_SLOT * 8, FLOATS_PER_SLOT),
  ];
  ring = new Float32Array(sab, 512, RING_CAP);
  running = true;
  lastTickMs = performance.now();
  timer = setInterval(tick, 16);
  self.postMessage({ type: 'ready', sabBytes: sab.byteLength });
}

function tick() {
  if (!running) return;
  if (Atomics.load(ctrlI32, 17) === 1) return; // HTTP 423 E-Stop latched in browser SAB

  const nowPerf = performance.now();
  const dtMs = lastTickMs > 0 ? Math.max(0, nowPerf - lastTickMs) : 16;
  lastTickMs = nowPerf;

  const syncAgeMs = serverState.hasSnapshot ? Math.max(0, Date.now() - serverState.lastSyncWallMs) : Infinity;
  const syncActive = serverState.hasSnapshot && syncAgeMs <= SYNC_STALE_MS;
  Atomics.store(ctrlI32, 18, syncActive ? 1 : 0);
  Atomics.store(ctrlI32, 19, serverState.epoch | 0);

  for (let b = 0; b < 4; b += 1) {
    const seq = Atomics.load(ctrlI32, 0);
    const writeIdx = (seq >>> 1) & 1;
    const slot = slots[writeIdx];
    const phase = k * 0.05;
    const boost = 1 + perturb;
    if (perturb > 0) perturb = Math.max(0, perturb - 0.015);

    let sx;
    let sy;
    let sz;
    let driftCode;

    if (syncActive && Number.isFinite(serverState.scannerX) && Number.isFinite(serverState.scannerY)) {
      // Reconcile authoritative server coordinates with zero-copy local Seqlock interpolation
      sx = serverState.scannerX * boost;
      sy = serverState.scannerY * boost;
      sz = Number.isFinite(serverState.scannerZ) ? serverState.scannerZ : Number.NaN;
      const dist = Math.hypot(sx, sy);
      driftCode = Math.max(serverState.driftCode, dist > 72 ? 2 : dist > 50 ? 1 : 0);
    } else {
      // Explicit local fallback oscillator when server stream is unavailable
      sx = Math.sin(phase) * 44 * boost;
      sy = Math.cos(phase * 0.72) * 39 * boost;
      sz = 12.4 + Math.sin(phase * 2) * 0.35;
      const dist = Math.hypot(sx, sy);
      driftCode = dist > 72 ? 2 : dist > 50 ? 1 : 0;
    }

    const syncScore = syncActive ? Math.max(0.25, Math.min(1, 1 - syncAgeMs / 6000)) : 0;
    const memScore = 1.0;
    const latScore = Math.max(0.1, Math.min(1, 1 - Math.max(0, dtMs - 16) / 64));
    const authScore = serverState.latched ? 0.2 : syncActive ? 1.0 : 0.5;
    const confScore = syncActive && Number.isFinite(serverState.confHigh) ? serverState.confHigh : Number.NaN;

    // Odd S = writer active
    Atomics.store(ctrlI32, 0, (seq + 1) | 0);
    slot[0] = sx;
    slot[1] = sy;
    slot[2] = sz;
    slot[3] = driftCode;
    slot[4] = syncActive ? serverState.latencyNs : Number.NaN;
    slot[5] = syncActive ? serverState.cacheHitRatio : Number.NaN;
    slot[6] = syncActive ? serverState.cpuSplit : Number.NaN;
    slot[7] = syncActive ? serverState.gpuSplit : Number.NaN;
    slot[8] = k + 1;
    slot[9] = syncScore;
    slot[10] = memScore;
    slot[11] = latScore;
    slot[12] = authScore;
    slot[13] = confScore;
    slot[14] = sx; // mirror canary copy
    slot[15] = -sx; // mirror invariant: slot[14] === -slot[15]
    // Even S = committed
    Atomics.store(ctrlI32, 0, (seq + 2) | 0);

    const waveVal =
      syncActive && Number.isFinite(serverState.latestWaveSample)
        ? serverState.latestWaveSample + (perturb > 1.0 ? perturb * 3.2 : 0)
        : 1.0 + Math.sin(phase * 1.4) * 0.4 + (perturb > 1.0 ? 8.9 : 0);
    ring[head % RING_CAP] = waveVal;
    head += 1;
    Atomics.store(ctrlI32, 16, head);
    k += 1;
  }
}

self.onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.type === 'init' && msg.sab) {
    init(msg.sab);
  } else if (msg.type === 'syncServer' && msg.snapshot) {
    const snap = msg.snapshot;
    serverState.hasSnapshot = true;
    serverState.lastSyncWallMs = Number.isFinite(msg.receivedAtMs) ? msg.receivedAtMs : Date.now();
    serverState.epoch = Number.isFinite(snap.epoch) ? snap.epoch : serverState.epoch;
    serverState.latched = Boolean(snap.latched);
    serverState.scannerX = Number.isFinite(snap?.scanner?.x) ? snap.scanner.x : Number.NaN;
    serverState.scannerY = Number.isFinite(snap?.scanner?.y) ? snap.scanner.y : Number.NaN;
    serverState.scannerZ = Number.isFinite(snap?.scanner?.z) ? snap.scanner.z : Number.NaN;
    serverState.driftCode = Number.isFinite(snap?.scanner?.driftCode) ? snap.scanner.driftCode : 0;
    serverState.latencyNs = Number.isFinite(snap?.sramCim?.latencyNs) ? snap.sramCim.latencyNs : Number.NaN;
    serverState.cacheHitRatio = Number.isFinite(snap?.sramCim?.cacheHitRatio) ? snap.sramCim.cacheHitRatio : Number.NaN;
    serverState.cpuSplit = Number.isFinite(snap?.sramCim?.cpuSplit) ? snap.sramCim.cpuSplit : Number.NaN;
    serverState.gpuSplit = Number.isFinite(snap?.sramCim?.gpuSplit) ? snap.sramCim.gpuSplit : Number.NaN;
    serverState.confHigh = Number.isFinite(snap?.aissConfidenceDistribution?.high)
      ? snap.aissConfidenceDistribution.high
      : Number.NaN;
    const wave = snap?.lttbWave;
    serverState.latestWaveSample =
      Array.isArray(wave) && wave.length > 0 && Number.isFinite(wave[wave.length - 1])
        ? wave[wave.length - 1]
        : Number.NaN;
    if (ctrlI32) {
      Atomics.store(ctrlI32, 17, serverState.latched ? 1 : 0);
    }
  } else if (msg.type === 'perturb') {
    const mag = Number(msg.magnitude);
    perturb = Number.isFinite(mag) && mag >= 0 ? mag : 1.65;
  } else if (msg.type === 'estop') {
    serverState.latched = Boolean(msg.latched);
    if (ctrlI32) Atomics.store(ctrlI32, 17, msg.latched ? 1 : 0);
  } else if (msg.type === 'stop') {
    running = false;
    if (timer) clearInterval(timer);
    self.close();
  }
};
