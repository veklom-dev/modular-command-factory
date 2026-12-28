import { parentPort, workerData } from 'node:worker_threads';

/**
 * Tier 1 Legacy JSON IPC Producer Worker (JSON.stringify + postMessage)
 * Used in the RCPT-1410 head-to-head disproving experiment to measure real
 * cross-thread serialization, V8 heap churn, and event-loop saturation.
 */
const { totalUpdates = 10_000, baseTimestampNs = '18014398509481984', channels = 19 } = workerData;

const testBase = BigInt(baseTimestampNs);
const payload = {
  seq: 0,
  ts: Number(testBase + 1n),
  polygon: new Array(16).fill(0).map((_, i) => i * 1.25),
  scanner: { x: 12.5, y: -4.2, z: 12.4, drift: 'SAFE_HARBOR' },
  sram: { latencyNs: 2.4, cacheHitRatio: 0.944, cpuSplit: 0.22, gpuSplit: 0.78 },
  channels: new Array(channels).fill(0.75),
};

const t0 = performance.now();
for (let i = 1; i <= totalUpdates; i += 1) {
  payload.seq = i;
  payload.scanner.x = Math.sin(i * 0.015) * 42.5;
  payload.channels[0] = 1.0 + Math.cos(i * 0.02) * 0.4;
  parentPort.postMessage(JSON.stringify(payload));
}
const elapsedMs = performance.now() - t0;
parentPort.postMessage({ type: 'done', sent: totalUpdates, elapsedMs: Number(elapsedMs.toFixed(3)) });
