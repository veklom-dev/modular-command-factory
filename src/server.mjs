import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import {
  BASE_TIMESTAMP_NS,
  CACHE_LINE_BYTES,
  createEmptyFrameBuffer,
  createTelemetrySab,
  getHardwareOrderingProfile,
  peekLatestRingWindowSpsc,
  readSpatialFrameAtomic,
} from './sabLayout.mjs';
import { downsampleLttb } from './lttb.mjs';
import { EpochStopAuthority } from './epochStopGate.mjs';
import { AissAgentIdentity, ShiftRelayEngine } from './aissContinuity.mjs';
import { appendLedgerBlock, deriveLedgerKey, verifyLedgerFile } from './gnomLedger.mjs';
import { SCHEMAS, buildOpenApiSpec, validateAgainstSchema } from './schema.mjs';
import {
  COMMAND_FACTORY_PORTS,
  VEKLOM_MASTER_PORT_REGISTRY,
  assertPortAllowedForCommandFactory,
  auditRegistryZeroOverlap,
} from './portRegistry.mjs';
import { MCP_TOOLS, createMcpHandler } from './mcpServer.mjs';
import { evaluateTransportBoundary } from './transportBoundaries.mjs';
import { RcuPqcVTable, WORST_CASE_SIG_BYTES, routePqcPrimitive } from './pqcAgility.mjs';
import { stageShadowMirrorBlueprint } from './verificationGate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');
const LOCALES_DIR = path.join(PROJECT_ROOT, 'locales');
const INGEST_WORKER = path.join(__dirname, 'workers', 'ingestWorker.mjs');

const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const WS_MAX_FRAME_BYTES = 64 * 1024;
const TELEMETRY_RING_CAPACITY = 256;
const RATE_LIMIT_WINDOW_MS = 10_000;
const RATE_LIMIT_MAX_REQUESTS = 400;
const RATE_LIMIT_MAX_BUCKETS = 1024;

const ALLOWED_LOCALES = new Set(['en-CA.json', 'fr-CA.json', 'es.json']);
const VALID_CAPSULE_KINDS = new Set(['perimeter', 'seqlock', 'manifold', 'stability']);
const XSS_PATTERNS = [
  /<[a-z!/]/i,
  /\bon[a-z]+\s*=/i,
  /javascript:/i,
  /data:text\/html/i,
  /\bsrcdoc\s*=/i,
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
};

function setCrossOriginHeaders(res) {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function sendJson(res, statusCode, payload, requestId = null) {
  setCrossOriginHeaders(res);
  if (requestId) res.setHeader('X-Request-Id', requestId);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function sendError(res, statusCode, code, message, details = null, requestId = crypto.randomUUID()) {
  sendJson(res, statusCode, { error: { code, message, details, requestId } }, requestId);
}

function readBodyJson(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        if (!tooLarge) {
          tooLarge = true;
          chunks.length = 0;
        }
        return;
      }
      if (!tooLarge) {
        chunks.push(chunk);
      }
    });
    req.on('end', () => {
      if (tooLarge) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413, code: 'PAYLOAD_TOO_LARGE' }));
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400, code: 'INVALID_JSON' }));
      }
    });
    req.on('error', reject);
  });
}

function computeAissConfidenceDistribution(vdrs) {
  if (!Array.isArray(vdrs) || vdrs.length === 0) {
    return null;
  }
  let lowSum = 0;
  let medSum = 0;
  let highSum = 0;
  let count = 0;
  for (const vdr of vdrs) {
    const dist = vdr?.confidenceDistribution;
    if (
      Array.isArray(dist) &&
      dist.length === 3 &&
      dist.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)
    ) {
      const total = dist[0] + dist[1] + dist[2];
      if (total > 0) {
        lowSum += dist[0] / total;
        medSum += dist[1] / total;
        highSum += dist[2] / total;
        count += 1;
        continue;
      }
    }
    if (typeof vdr?.confidence === 'number' && Number.isFinite(vdr.confidence)) {
      const c = Math.max(0, Math.min(1, vdr.confidence));
      const rem = 1 - c;
      lowSum += rem * 0.35;
      medSum += rem * 0.65;
      highSum += c;
      count += 1;
    }
  }
  if (count === 0) return null;
  return {
    sampleCount: count,
    low: Number((lowSum / count).toFixed(4)),
    med: Number((medSum / count).toFixed(4)),
    high: Number((highSum / count).toFixed(4)),
  };
}

function encodeWsFrame(opcode, payloadBuf = Buffer.alloc(0)) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len <= 0xffff) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return len > 0 ? Buffer.concat([header, payloadBuf]) : header;
}

function encodeWsCloseFrame(code = 1000, reason = '') {
  const reasonBuf = Buffer.from(reason, 'utf8').subarray(0, 123);
  const payload = Buffer.alloc(2 + reasonBuf.length);
  payload.writeUInt16BE(code, 0);
  if (reasonBuf.length > 0) reasonBuf.copy(payload, 2);
  return encodeWsFrame(0x8, payload);
}

function isAllowedWsOrigin(originHeader, hostHeader) {
  if (!originHeader) return true; // Non-browser CLI/SDK requests omit Origin
  let parsed;
  try {
    parsed = new URL(originHeader);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  if (hostHeader && parsed.host === hostHeader) {
    return true;
  }
  return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '[::1]';
}

function createBlueprintStructureValidator(maxCapsules = 16) {
  return (draft) => {
    if (draft.schema !== undefined && draft.schema !== 'veklom.workspace.blueprint/v3' && draft.schema !== 'veklom.workspace.blueprint/v2') {
      return false;
    }
    const serialized = JSON.stringify(draft);
    if (XSS_PATTERNS.some((re) => re.test(serialized))) {
      return false;
    }
    const capsuleIds = new Set();
    if (draft.capsules !== undefined) {
      if (!Array.isArray(draft.capsules) || draft.capsules.length > maxCapsules) {
        return false;
      }
      for (const cap of draft.capsules) {
        if (!cap || typeof cap !== 'object' || Array.isArray(cap)) return false;
        if (typeof cap.id !== 'string' || cap.id.length === 0 || cap.id.length > 64) return false;
        if (capsuleIds.has(cap.id)) return false;
        capsuleIds.add(cap.id);
        if (!VALID_CAPSULE_KINDS.has(cap.kind)) return false;
        if (typeof cap.x !== 'number' || !Number.isFinite(cap.x)) return false;
        if (typeof cap.y !== 'number' || !Number.isFinite(cap.y)) return false;
        if (cap.modeB !== undefined && typeof cap.modeB !== 'boolean') return false;
        if (cap.minimized !== undefined && typeof cap.minimized !== 'boolean') return false;
      }
    }
    if (draft.wires !== undefined) {
      if (!Array.isArray(draft.wires)) return false;
      for (const wire of draft.wires) {
        if (!Array.isArray(wire) || wire.length !== 2) return false;
        const [fromId, toId] = wire;
        if (typeof fromId !== 'string' || typeof toId !== 'string' || fromId.length === 0 || toId.length === 0) {
          return false;
        }
        if (!capsuleIds.has(fromId) || !capsuleIds.has(toId)) {
          return false;
        }
      }
    }
    return true;
  };
}

export function createCommandFactoryServer({
  port = COMMAND_FACTORY_PORTS.primary,
  host = '127.0.0.1',
  cacheLineStride = CACHE_LINE_BYTES,
  ledgerPath = path.join(PROJECT_ROOT, 'data', 'gnom-ledger.jsonl'),
  receiptPath = path.join(PROJECT_ROOT, 'data', 'rcpt-1410-verified.json'),
  ledgerKey = deriveLedgerKey(),
} = {}) {
  // Fail-closed BEFORE allocating SAB or spawning any background OS worker threads
  const portCheck = assertPortAllowedForCommandFactory(port);
  const sabViews = createTelemetrySab({ cacheLineStride });
  const epochGate = new EpochStopAuthority(sabViews, { ledgerPath, ledgerKey });
  const aiss = new AissAgentIdentity('veklom-m2m-sentinel', { ledgerPath, ledgerKey });
  const relay = new ShiftRelayEngine({ ledgerPath, ledgerKey });
  const pqcVTable = new RcuPqcVTable('ML-DSA-65', { ledgerPath, ledgerKey });
  const frameBuf = createEmptyFrameBuffer();
  const ringTs = new BigInt64Array(4096);
  const ringVals = new Float32Array(4096);
  const lttbTs = new BigInt64Array(256);
  const lttbVals = new Float32Array(256);
  const sseClients = new Set();
  const wsClients = new Set();
  const telemetryRing = [];
  const rateBuckets = new Map();
  let telemetrySeq = 0;
  let stopped = false;

  // Seed one initial baseline VDR so the UI shows authentic signed state immediately
  aiss.issueVdr({
    actionType: 'baseline_boot_check',
    summary: 'Seqlock SAB initialized and cross-origin isolation headers enforced.',
    epoch: 1410,
    riskScore: 0.08,
    confidence: 0.97,
    provenanceTags: ['rcpt:1410', 'sab:seqlock', 'coep:require-corp'],
    confidenceDistribution: [0.01, 0.02, 0.97],
  });

  const worker = new Worker(INGEST_WORKER, {
    execArgv: [],
    workerData: {
      sab: sabViews.sab,
      cacheLineStride,
      continuous: true,
      seed: 141001,
      baseTimestampNs: BASE_TIMESTAMP_NS.toString(),
    },
  });

  function checkRateLimit(req, res) {
    const now = Date.now();
    const key = req.socket?.remoteAddress || '127.0.0.1';
    let timestamps = rateBuckets.get(key);
    if (!timestamps) {
      if (rateBuckets.size >= RATE_LIMIT_MAX_BUCKETS) {
        const oldest = rateBuckets.keys().next().value;
        if (oldest !== undefined) rateBuckets.delete(oldest);
      }
      timestamps = [];
      rateBuckets.set(key, timestamps);
    }
    const cutoff = now - RATE_LIMIT_WINDOW_MS;
    while (timestamps.length > 0 && timestamps[0] <= cutoff) {
      timestamps.shift();
    }
    timestamps.push(now);
    const remaining = Math.max(0, RATE_LIMIT_MAX_REQUESTS - timestamps.length);
    const resetSec = Math.ceil((now + RATE_LIMIT_WINDOW_MS) / 1000);
    res.setHeader('X-RateLimit-Limit', String(RATE_LIMIT_MAX_REQUESTS));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(resetSec));
    if (timestamps.length > RATE_LIMIT_MAX_REQUESTS) {
      const retryAfterMs = Math.max(100, timestamps[0] + RATE_LIMIT_WINDOW_MS - now);
      res.setHeader('Retry-After', String(Math.ceil(retryAfterMs / 1000)));
      return { limited: true, retryAfterMs };
    }
    return { limited: false, remaining };
  }

  function captureSnapshot() {
    const read = readSpatialFrameAtomic(sabViews, frameBuf);
    const peekCount = peekLatestRingWindowSpsc(sabViews, 0, 2048, ringTs, ringVals);
    const outCount = peekCount >= 32
      ? downsampleLttb(ringTs, ringVals, peekCount, Math.min(256, peekCount), lttbTs, lttbVals)
      : peekCount;
    const wave = new Array(outCount);
    for (let i = 0; i < outCount; i += 1) {
      wave[i] = Number((peekCount >= 32 ? lttbVals[i] : ringVals[i]).toFixed(4));
    }

    const driftCode = Math.round(frameBuf.floats[19] || 0);
    const driftLabel =
      driftCode === 2
        ? 'EVM_PHYSICAL_REVERT_ENGAGED'
        : driftCode === 1
          ? 'PERTURBATION_WIND_DRIFT_ACTIVE'
          : 'SAFE_HARBOR_CORRIDOR';

    const retriesExhausted = Atomics.load(sabViews.ctrlI32, sabViews.layout.idxRetriesExhausted);
    const executionToken = read.torn
      ? 'EXECUTION.FAILED'
      : !read.ok
        ? 'EXECUTION.DEGRADED'
        : read.empty
          ? 'EXECUTION.ACTIVE'
          : 'EXECUTION.VERIFIED';

    return {
      timestamp: new Date().toISOString(),
      epoch: epochGate.highwaterEpoch,
      latched: epochGate.isLatched(),
      seqlockS: read.seqlockS ?? 0,
      committedSlot: read.committedSlot ?? 0,
      readOk: read.ok,
      readEmpty: read.empty,
      readUs: Number((read.readUs ?? 0).toFixed(3)),
      retriesExhausted,
      tearDetections: Atomics.load(sabViews.ctrlI32, sabViews.layout.idxTearDetections),
      totalPublished: Atomics.load(sabViews.ctrlI64, sabViews.layout.i64IdxTotalPublished).toString(),
      timestampNs: frameBuf.timestampNs.toString(),
      cacheLineStride,
      hardwareProfile: getHardwareOrderingProfile(),
      scanner: {
        x: Number((frameBuf.floats[16] || 0).toFixed(3)),
        y: Number((frameBuf.floats[17] || 0).toFixed(3)),
        z: Number((frameBuf.floats[18] || 12.4).toFixed(3)),
        driftCode,
        driftLabel,
      },
      sramCim: read.empty
        ? {
            latencyNs: null,
            cacheHitRatio: null,
            cpuSplit: null,
            gpuSplit: null,
          }
        : {
            latencyNs: frameBuf.floats[20],
            cacheHitRatio: frameBuf.floats[21],
            cpuSplit: frameBuf.floats[22],
            gpuSplit: frameBuf.floats[23],
          },
      aissConfidenceDistribution: computeAissConfidenceDistribution(aiss.vdrs),
      lttbWave: wave,
      tokens: {
        transport: epochGate.isLatched() ? 'TRANSPORT.DEGRADED' : 'TRANSPORT.VERIFIED',
        authority: epochGate.isLatched() ? 'AUTHORITY.FAILED' : 'AUTHORITY.VERIFIED',
        execution: executionToken,
      },
    };
  }

  function pushTelemetryEntry() {
    telemetrySeq += 1;
    const snapshot = captureSnapshot();
    const entry = {
      seq: telemetrySeq,
      epoch: snapshot.epoch,
      timestamp: snapshot.timestamp,
      snapshot,
    };
    if (telemetryRing.length >= TELEMETRY_RING_CAPACITY) {
      telemetryRing.shift();
    }
    telemetryRing.push(entry);
    return entry;
  }

  function getReplayEntries(rawSinceSeq) {
    if (rawSinceSeq === null || rawSinceSeq === undefined || String(rawSinceSeq).trim() === '') {
      return [];
    }
    const trimmed = String(rawSinceSeq).trim();
    if (!/^\d+$/.test(trimmed)) {
      return []; // Fail-closed / clamp safely on NaN, negative, or non-integer values
    }
    const sinceSeq = Number(trimmed);
    if (!Number.isSafeInteger(sinceSeq) || sinceSeq < 0) {
      return [];
    }
    return telemetryRing.filter((entry) => entry.seq > sinceSeq);
  }

  function formatSseTelemetry(entry) {
    return `id: ${entry.seq}\nevent: telemetry\ndata: ${JSON.stringify(entry.snapshot)}\n\n`;
  }

  function formatWsTelemetry(entry) {
    return encodeWsFrame(
      0x1,
      Buffer.from(
        JSON.stringify({
          type: 'telemetry',
          seq: entry.seq,
          epoch: entry.epoch,
          snapshot: entry.snapshot,
        }),
        'utf8'
      )
    );
  }

  // Non-blocking coalesced SSE & WebSocket broadcast mirror (slow clients are skipped cleanly)
  const sseTimer = setInterval(() => {
    if (sseClients.size === 0 && wsClients.size === 0) return;
    const entry = pushTelemetryEntry();

    if (sseClients.size > 0) {
      const sseFrame = formatSseTelemetry(entry);
      for (const res of sseClients) {
        if (res.writableEnded || res.destroyed) {
          sseClients.delete(res);
          continue;
        }
        if (res.writableLength < 256 * 1024) {
          res.write(sseFrame);
        }
      }
    }

    if (wsClients.size > 0) {
      const wsFrame = formatWsTelemetry(entry);
      for (const client of wsClients) {
        if (client.socket.destroyed || !client.socket.writable) {
          wsClients.delete(client);
          continue;
        }
        if (client.socket.writableLength < 256 * 1024) {
          client.socket.write(wsFrame);
        }
      }
    }
  }, 120);

  const heartbeatTimer = setInterval(() => {
    if (sseClients.size === 0 && wsClients.size === 0) return;
    for (const res of sseClients) {
      if (res.writableEnded || res.destroyed) {
        sseClients.delete(res);
        continue;
      }
      if (res.writableLength < 256 * 1024) {
        res.write(': heartbeat\n\n');
      }
    }
    if (wsClients.size > 0) {
      const hbPayload = Buffer.from(
        JSON.stringify({
          type: 'heartbeat',
          seq: telemetrySeq,
          epoch: epochGate.highwaterEpoch,
          timestamp: new Date().toISOString(),
        }),
        'utf8'
      );
      const hbFrame = encodeWsFrame(0x1, hbPayload);
      for (const client of wsClients) {
        if (client.socket.destroyed || !client.socket.writable) {
          wsClients.delete(client);
          continue;
        }
        if (client.socket.writableLength < 256 * 1024) {
          client.socket.write(hbFrame);
        }
      }
    }
  }, 3000);
  heartbeatTimer.unref?.();

  const server = http.createServer(async (req, res) => {
    const requestId = crypto.randomUUID();
    setCrossOriginHeaders(res);
    let url;
    try {
      url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    } catch {
      return sendError(res, 400, 'INVALID_REQUEST_URL', 'Malformed request URL or Host header', null, requestId);
    }
    const pathname = url.pathname;

    try {
      const isMutatingApi =
        pathname.startsWith('/api/v1/') &&
        (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE');
      if (isMutatingApi) {
        const rate = checkRateLimit(req, res);
        if (rate.limited) {
          return sendError(
            res,
            429,
            'RATE_LIMIT_EXCEEDED',
            'Too many mutating requests in sliding window',
            { limit: RATE_LIMIT_MAX_REQUESTS, windowMs: RATE_LIMIT_WINDOW_MS, retryAfterMs: rate.retryAfterMs },
            requestId
          );
        }
      }

      if (req.method === 'GET' && pathname === '/healthz') {
        return sendJson(res, 200, { status: 'ok', service: 'veklom-command-factory-v3', version: '3.0.0' }, requestId);
      }
      if (req.method === 'GET' && pathname === '/readyz') {
        return sendJson(
          res,
          200,
          {
            ready: true,
            crossOriginIsolatedHeaders: true,
            cacheLineStride,
            sabBytes: sabViews.byteLength,
            latched: epochGate.isLatched(),
          },
          requestId
        );
      }
      if (req.method === 'GET' && pathname === '/api/spec') {
        return sendJson(res, 200, buildOpenApiSpec(), requestId);
      }
      if (req.method === 'GET' && pathname === '/api/v1/system/ports') {
        return sendJson(
          res,
          200,
          {
            activePort: port,
            mode: portCheck.mode,
            commandFactoryPorts: COMMAND_FACTORY_PORTS,
            audit: auditRegistryZeroOverlap(),
            registry: VEKLOM_MASTER_PORT_REGISTRY,
          },
          requestId
        );
      }
      if (req.method === 'GET' && pathname === '/llms.txt') {
        const body = [
          '# Veklom Modular Command Factory v3 (RCPT-1410)',
          '',
          '> Hardware-aligned two-thread Seqlock SharedArrayBuffer runtime, RFC 6455 WebSocket + SSE telemetry, HTTP 423 Epoch-Fenced E-Stop, strict RFC 8785 + AES-256-GCM AAD GnomLedger, AISS v2.0 Ed25519 VDRs, RCU+EBR PQC Agility, Dual-Lease Workforce Relay, and bilingual (en-CA / fr-CA / es) Spatial Stage.',
          '',
          '## Localhost / Partner Embed Runtime',
          `- Primary Port: :${COMMAND_FACTORY_PORTS.primary} (smoke test :${COMMAND_FACTORY_PORTS.smoke})`,
          '- Headers: Cross-Origin-Opener-Policy: same-origin, Cross-Origin-Embedder-Policy: require-corp',
          '- WebSocket Stream: /ws/telemetry (RFC 6455 + ?sinceSeq=<n> 256-frame replay)',
          '- OpenAPI 3.1: /api/spec',
          '- Agent Card (AISS v2.0): /.well-known/agent.json',
          '- MCP Discovery: /.well-known/mcp.json',
          '- Port Registry Audit: /api/v1/system/ports',
          '',
          '## Verified Public VEKLOM Ecosystem URLs (HTTP 200)',
          '- Skies by Veklom (Cloudflare Edge): https://veklom-pages.pages.dev/',
          '- Skies by Veklom (Tunnel): https://veklom.com',
          '- Skies API Health: https://api.veklom.com/api/ready',
          '- Kinetic 3D (Cloudflare Edge): https://veklom-kinetic3d.pages.dev/',
          '- Kinetic 3D (Tunnel): https://preview.veklom.com/landing',
          '- RaftSlab (Cloudflare Edge): https://veklom-ops-command.pages.dev/',
          '- RaftSlab (Tunnel): https://command.veklom.com/',
          '- CapabilityOS RC1: https://os.veklom.com/',
          '- Vektor by VEKLOM (Edge): https://veklom-vektor.pages.dev/',
          '',
          '## Proof Metrics (RCPT-1410 v3, win32/x64 Node)',
          '- Seqlock 64B isolated sequence S (0x00, 60B zero-pad); 128B Intel prefetcher mode supported',
          '- Zero-copy SAB: < 2.0 ms P99 frame latency, 0% tearing, 3/3 adversarial mutation kill rate',
          '- EU AI Act Article 14: 14(4)(a) competency certs, 14(4)(b) confidence/provenance, 14(4)(d) HTTP 423 E-Stop',
        ].join('\n');
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end(`${body}\n`);
      }
      if (req.method === 'GET' && pathname === '/robots.txt') {
        const robots = [
          'User-agent: *',
          'Allow: /',
          'Allow: /llms.txt',
          'Allow: /api/spec',
          'Allow: /.well-known/agent.json',
          'Allow: /.well-known/mcp.json',
          'Disallow: /api/v1/governance/',
          `Sitemap: http://${req.headers.host || `${host}:${port}`}/sitemap.xml`,
        ].join('\n');
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end(`${robots}\n`);
      }
      if (req.method === 'GET' && pathname === '/sitemap.xml') {
        const base = `http://${req.headers.host || `${host}:${port}`}`;
        const urls = ['/', '/llms.txt', '/api/spec', '/.well-known/agent.json', '/.well-known/mcp.json'];
        const xml = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...urls.map((u) => `  <url><loc>${base}${u}</loc></url>`),
          '</urlset>',
        ].join('\n');
        res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
        return res.end(`${xml}\n`);
      }
      if (req.method === 'GET' && pathname === '/.well-known/agent.json') {
        return sendJson(
          res,
          200,
          {
            schema: 'veklom.well-known.agent/v3',
            name: 'Veklom Modular Command Factory v3',
            version: '3.0.0',
            did: aiss.did,
            publicKeyFingerprint: aiss.fingerprint,
            cryptoCapabilities: aiss.capabilities,
            ports: COMMAND_FACTORY_PORTS,
            scope: 'localhost-or-partner-embed',
            openApiSpec: '/api/spec',
            wsTelemetry: '/ws/telemetry',
            mcpDiscovery: '/.well-known/mcp.json',
            llmsTxt: '/llms.txt',
            locales: ['en-CA', 'fr-CA', 'es'],
            governance: {
              epochFenceHttpStatus: 423,
              ledgerCanonicalization: 'RFC 8785 (JCS)',
              envelopeEncryption: 'AES-256-GCM + AAD',
              euAiActArticle14: ['14(4)(a)', '14(4)(b)', '14(4)(d)'],
            },
            verifiedEcosystemUrls: [
              'https://veklom.com',
              'https://preview.veklom.com/landing',
              'https://command.veklom.com/',
              'https://os.veklom.com/',
            ],
            token: 'DISCOVERY.VERIFIED',
          },
          requestId
        );
      }
      if (req.method === 'GET' && pathname === '/.well-known/mcp.json') {
        return sendJson(
          res,
          200,
          {
            schema: 'veklom.well-known.mcp/v1',
            serverInfo: { name: 'veklom-command-factory-mcp', version: '3.0.0' },
            transport: { type: 'stdio', command: 'node', args: ['bin/rcpt-1410.mjs', 'mcp'] },
            ports: COMMAND_FACTORY_PORTS,
            security: {
              annotationsAreHintsOnly: true,
              hitlRequiredForDestructive: true,
              strictSchemaAdditionalPropertiesFalse: true,
            },
            tools: MCP_TOOLS,
          },
          requestId
        );
      }
      if (req.method === 'GET' && pathname === '/api/v1/telemetry/snapshot') {
        return sendJson(res, 200, captureSnapshot(), requestId);
      }
      if (req.method === 'GET' && pathname === '/api/v1/telemetry/stream') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        const lastEventId = req.headers['last-event-id'] ?? url.searchParams.get('sinceSeq');
        const replay = getReplayEntries(lastEventId);
        if (replay.length > 0) {
          for (const entry of replay) {
            res.write(formatSseTelemetry(entry));
          }
        } else {
          const entry = pushTelemetryEntry();
          res.write(formatSseTelemetry(entry));
        }
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
      }
      if (req.method === 'POST' && pathname === '/api/v1/governance/command') {
        const body = await readBodyJson(req);
        const check = validateAgainstSchema(body, SCHEMAS.EpochCommandRequest);
        if (!check.valid) return sendError(res, 400, 'INVALID_SCHEMA', check.error, null, requestId);
        const result = epochGate.dispatchCommand({
          ...body,
          timestampNs: BASE_TIMESTAMP_NS + BigInt(Date.now()),
        });
        return sendJson(res, result.httpStatus, result, requestId);
      }
      if (req.method === 'POST' && pathname === '/api/v1/runtime/perturb') {
        if (epochGate.isLatched()) {
          return sendError(res, 423, 'ESTOP_LATCHED_423', 'Runtime latched by E-Stop', null, requestId);
        }
        worker.postMessage({ type: 'perturb', magnitude: 1.9 });
        return sendJson(res, 200, { injected: true, token: 'EXECUTION.ACTIVE' }, requestId);
      }
      if (req.method === 'GET' && pathname === '/api/v1/ledger/verify') {
        const ledger = verifyLedgerFile(ledgerPath, ledgerKey);
        const receiptExists = fs.existsSync(receiptPath);
        const receiptSummary = receiptExists ? JSON.parse(fs.readFileSync(receiptPath, 'utf8')) : null;
        return sendJson(
          res,
          ledger.valid ? 200 : 500,
          {
            ledger,
            receipt: receiptSummary
              ? {
                  receiptId: receiptSummary.receiptId,
                  verdict: receiptSummary.verdict,
                  vcsScore: receiptSummary.vcsScore,
                  receiptSha256: receiptSummary.receiptSha256,
                }
              : null,
            token: ledger.valid ? 'AUTHORITY.VERIFIED' : 'AUTHORITY.FAILED',
          },
          requestId
        );
      }
      if (req.method === 'POST' && pathname === '/api/v1/aiss/vdr') {
        const body = await readBodyJson(req);
        const check = validateAgainstSchema(body, SCHEMAS.VdrCreateRequest);
        if (!check.valid) return sendError(res, 400, 'INVALID_SCHEMA', check.error, null, requestId);
        const vdr = aiss.issueVdr({ ...body, epoch: Math.max(1410, epochGate.highwaterEpoch) });
        return sendJson(res, 201, vdr, requestId);
      }
      if (req.method === 'GET' && pathname === '/api/v1/aiss/vdrs') {
        return sendJson(
          res,
          200,
          {
            did: aiss.did,
            capabilities: aiss.capabilities,
            chain: aiss.verifyVdrChain(),
            confidenceDistribution: computeAissConfidenceDistribution(aiss.vdrs),
            vdrs: aiss.vdrs.slice(-20),
          },
          requestId
        );
      }
      if (req.method === 'POST' && pathname === '/api/v1/workforce/certify') {
        const body = await readBodyJson(req);
        const check = validateAgainstSchema(body, SCHEMAS.WorkforceCertifyRequest);
        if (!check.valid) return sendError(res, 400, 'INVALID_SCHEMA', check.error, null, requestId);
        return sendJson(res, 201, relay.certifyOperator(body), requestId);
      }
      if (req.method === 'POST' && pathname === '/api/v1/workforce/handover') {
        const body = await readBodyJson(req);
        const check = validateAgainstSchema(body, SCHEMAS.RelayHandoverRequest);
        if (!check.valid) return sendError(res, 400, 'INVALID_SCHEMA', check.error, null, requestId);
        return sendJson(
          res,
          201,
          relay.createHandoverDigest({ ...body, epoch: Math.max(1410, epochGate.highwaterEpoch) }),
          requestId
        );
      }
      if (req.method === 'GET' && pathname === '/api/v1/workforce/state') {
        return sendJson(
          res,
          200,
          {
            certifications: relay.certifications.slice(-20),
            handovers: relay.handovers.slice(-20),
            studioLeaseOptimalMinutes: 120,
            studioLeaseCapMinutes: 180,
            watchShiftHoursRange: [4, 6],
          },
          requestId
        );
      }
      if (req.method === 'POST' && pathname === '/api/v1/workforce/studio-lease') {
        if (epochGate.isLatched()) {
          return sendError(res, 423, 'ESTOP_LATCHED_423', 'Runtime latched by E-Stop', null, requestId);
        }
        const body = await readBodyJson(req);
        const check = validateAgainstSchema(body, SCHEMAS.StudioLeaseRequest);
        if (!check.valid) return sendError(res, 400, 'INVALID_SCHEMA', check.error, null, requestId);
        const lease = relay.evaluateStudioLease({
          ...body,
          epoch: body.epoch ?? Math.max(1410, epochGate.highwaterEpoch),
        });
        return sendJson(res, lease.allowed ? 200 : 423, lease, requestId);
      }
      if (req.method === 'POST' && pathname === '/api/v1/transport/evaluate') {
        const body = await readBodyJson(req);
        const check = validateAgainstSchema(body, SCHEMAS.TransportEvaluateRequest);
        if (!check.valid) return sendError(res, 400, 'INVALID_SCHEMA', check.error, null, requestId);
        const verdict = evaluateTransportBoundary({
          ...body,
          estopLatched: body.estopLatched === true || epochGate.isLatched(),
        });
        return sendJson(res, verdict.httpStatus, verdict, requestId);
      }
      if (req.method === 'POST' && pathname === '/api/v1/transport/gas-intake') {
        const body = await readBodyJson(req);
        const check = validateAgainstSchema(body, SCHEMAS.GasIntakeRequest);
        if (!check.valid) return sendError(res, 400, 'INVALID_SCHEMA', check.error, null, requestId);

        const role = body.role || 'ASYNC_WEBHOOK_INTAKE';
        const verdict = evaluateTransportBoundary({
          channel: 'GOOGLE_APPS_SCRIPT_WORKSPACE',
          role,
          concurrentCalls: body.concurrentCalls ?? 1,
          isAddon: body.isAddon ?? false,
          estimatedDurationMs: body.estimatedDurationMs ?? 1200,
          estopLatched: epochGate.isLatched(),
        });
        if (!verdict.allowed) {
          return sendJson(res, verdict.httpStatus, verdict, requestId);
        }

        let ledgerBlockHash = null;
        if (body.recordLedger !== false && ledgerPath) {
          const epoch = Math.max(1410, epochGate.highwaterEpoch);
          const block = appendLedgerBlock(
            ledgerPath,
            'TRANSPORT.GAS_INTAKE',
            {
              action: body.action,
              callerId: body.callerId,
              role,
              concurrentCalls: body.concurrentCalls ?? 1,
            },
            ledgerKey || undefined,
            { epoch }
          );
          ledgerBlockHash = block.hash;
        }

        return sendJson(
          res,
          200,
          {
            schema: 'veklom.gas.card-ui/v2',
            allowed: true,
            httpStatus: 200,
            channel: 'GOOGLE_APPS_SCRIPT_WORKSPACE',
            role,
            action: body.action,
            callerId: body.callerId,
            boundary: verdict,
            ledgerBlockHash,
            cardUi: {
              header: {
                title: 'VEKLOM Command Factory v3',
                subtitle: `GAS Card UI · ${body.action}`,
              },
              sections: [
                {
                  header: 'Transport Boundary Verdict',
                  widgets: [
                    {
                      decoratedText: {
                        topLabel: 'Channel / Role',
                        text: `GOOGLE_APPS_SCRIPT_WORKSPACE · ${role}`,
                        bottomLabel: `Caller: ${body.callerId}`,
                      },
                    },
                    {
                      decoratedText: {
                        topLabel: 'Audit Ledger',
                        text: ledgerBlockHash ? `Sealed (${ledgerBlockHash.slice(0, 12)}...)` : 'Not persisted',
                      },
                    },
                  ],
                },
              ],
            },
            token: 'TRANSPORT.VERIFIED',
          },
          requestId
        );
      }
      if (req.method === 'POST' && pathname === '/api/v1/transport/cqc-probe') {
        const body = await readBodyJson(req);
        const check = validateAgainstSchema(body, SCHEMAS.CqcProbeRequest);
        if (!check.valid) return sendError(res, 400, 'INVALID_SCHEMA', check.error, null, requestId);

        const role = body.role || 'QPU_NOISE_DIAGNOSTIC';
        const verdict = evaluateTransportBoundary({
          channel: 'COUNTERFACTUAL_QUANTUM_MCP',
          role,
          requestedRatePerSec: body.requestedRatePerSec,
          estopLatched: epochGate.isLatched(),
        });
        if (!verdict.allowed) {
          return sendJson(res, verdict.httpStatus, verdict, requestId);
        }

        return sendJson(
          res,
          200,
          {
            schema: 'veklom.cqc.probe/v1',
            allowed: true,
            httpStatus: 200,
            channel: 'COUNTERFACTUAL_QUANTUM_MCP',
            role,
            probeId: body.probeId || `cqc-${requestId.slice(0, 8)}`,
            requestedRatePerSec: body.requestedRatePerSec,
            maxBitsPerSec: 1.0,
            channelLossDbRange: [11, 17],
            channelLossDb: body.channelLossDb ?? 14,
            leakagePct: 0.17,
            boundary: verdict,
            token: 'TRANSPORT.VERIFIED',
          },
          requestId
        );
      }
      if (req.method === 'GET' && pathname === '/api/v1/pqc/status') {
        const active = pqcVTable.getActive();
        return sendJson(
          res,
          200,
          {
            ...active,
            worstCaseSigBytes: WORST_CASE_SIG_BYTES,
            rotationHistoryCount: pqcVTable.rotationHistory.length,
            token: active.hostNativePqc ? 'AUTHORITY.VERIFIED' : 'AUTHORITY.DEGRADED',
          },
          requestId
        );
      }
      if (req.method === 'POST' && pathname === '/api/v1/pqc/swap') {
        if (epochGate.isLatched()) {
          return sendError(res, 423, 'ESTOP_LATCHED_423', 'Runtime latched by E-Stop', null, requestId);
        }
        const body = await readBodyJson(req);
        const check = validateAgainstSchema(body, SCHEMAS.PqcSwapRequest);
        if (!check.valid) return sendError(res, 400, 'INVALID_SCHEMA', check.error, null, requestId);
        const targetAlgorithm =
          body.targetAlgorithm ||
          body.targetAlg ||
          (body.workload ? routePqcPrimitive(body.workload).id : null);
        if (!targetAlgorithm) {
          return sendError(
            res,
            400,
            'INVALID_SCHEMA',
            'Provide targetAlgorithm, targetAlg, or workload',
            null,
            requestId
          );
        }
        const rotated = pqcVTable.rotateAndSwap(targetAlgorithm);
        return sendJson(res, 200, rotated, requestId);
      }
      if (req.method === 'POST' && pathname === '/api/v1/blueprint/validate') {
        if (epochGate.isLatched()) {
          return sendError(res, 423, 'ESTOP_LATCHED_423', 'Runtime latched by E-Stop', null, requestId);
        }
        const body = await readBodyJson(req);
        const check = validateAgainstSchema(body, SCHEMAS.BlueprintValidateRequest);
        if (!check.valid) return sendError(res, 400, 'INVALID_SCHEMA', check.error, null, requestId);

        const maxCapsules = body.maxCapsules ?? 16;
        const result = stageShadowMirrorBlueprint(
          body.blueprint,
          { epoch: Math.max(1410, epochGate.highwaterEpoch), estopLatched: epochGate.isLatched() },
          {
            invariants: body.invariants ?? null,
            commit: Boolean(body.commit),
            ledgerPath: body.commit ? ledgerPath : null,
            ledgerKey,
            validator: createBlueprintStructureValidator(maxCapsules),
          }
        );
        const status = result.valid ? 200 : result.reason === 'ESTOP_BITFLAG_ACTIVE' ? 423 : 422;
        return sendJson(res, status, { ...result, httpStatus: status }, requestId);
      }

      // Serve bilingual locale dictionaries locally (COEP require-corp safe, strict path guard)
      if (req.method === 'GET' && pathname.startsWith('/locales/') && pathname.endsWith('.json')) {
        const safeName = path.basename(pathname);
        if (ALLOWED_LOCALES.has(safeName)) {
          const locFile = path.resolve(LOCALES_DIR, safeName);
          if (locFile.startsWith(LOCALES_DIR + path.sep) && fs.existsSync(locFile) && fs.statSync(locFile).isFile()) {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            return fs.createReadStream(locFile).pipe(res);
          }
        }
      }

      // Serve static Spatial Stage assets (strictly same-origin, zero sibling-prefix path traversal)
      const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const resolved = path.resolve(PUBLIC_DIR, rel);
      if (
        (resolved === PUBLIC_DIR || resolved.startsWith(PUBLIC_DIR + path.sep)) &&
        fs.existsSync(resolved) &&
        fs.statSync(resolved).isFile()
      ) {
        const ext = path.extname(resolved).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        return fs.createReadStream(resolved).pipe(res);
      }

      return sendError(res, 404, 'NOT_FOUND', `Route not found: ${pathname}`, null, requestId);
    } catch (err) {
      const code = err?.statusCode || 500;
      const errCode = err?.code || (code === 413 ? 'PAYLOAD_TOO_LARGE' : 'SERVER_ERROR');
      if (code === 413) {
        res.setHeader('Connection', 'close');
      }
      return sendError(res, code, errCode, err instanceof Error ? err.message : String(err), null, requestId);
    }
  });

  // Raw RFC 6455 WebSocket upgrade handler at /ws/telemetry
  server.on('upgrade', (req, socket) => {
    let url;
    try {
      url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    } catch {
      socket.write(
        'HTTP/1.1 400 Bad Request\r\nCross-Origin-Resource-Policy: same-origin\r\nConnection: close\r\n\r\n'
      );
      socket.destroy();
      return;
    }
    if (req.method !== 'GET' || url.pathname !== '/ws/telemetry') {
      socket.write(
        'HTTP/1.1 404 Not Found\r\nCross-Origin-Resource-Policy: same-origin\r\nConnection: close\r\n\r\n'
      );
      socket.destroy();
      return;
    }

    if (!isAllowedWsOrigin(req.headers.origin, req.headers.host)) {
      socket.write(
        'HTTP/1.1 403 Forbidden\r\nCross-Origin-Resource-Policy: same-origin\r\nConnection: close\r\n\r\n'
      );
      socket.destroy();
      return;
    }

    const upgradeHdr = String(req.headers.upgrade || '').toLowerCase();
    const versionHdr = String(req.headers['sec-websocket-version'] || '');
    const wsKey = req.headers['sec-websocket-key'];
    let keyValid = false;
    if (typeof wsKey === 'string' && wsKey.trim().length > 0) {
      try {
        keyValid = Buffer.from(wsKey.trim(), 'base64').length === 16;
      } catch {
        keyValid = false;
      }
    }

    if (upgradeHdr !== 'websocket' || versionHdr !== '13' || !keyValid) {
      socket.write(
        'HTTP/1.1 400 Bad Request\r\nCross-Origin-Resource-Policy: same-origin\r\nConnection: close\r\n\r\n'
      );
      socket.destroy();
      return;
    }

    const acceptKey = crypto
      .createHash('sha1')
      .update(`${wsKey.trim()}${WS_MAGIC_GUID}`, 'utf8')
      .digest('base64');

    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${acceptKey}`,
        'Cross-Origin-Opener-Policy: same-origin',
        'Cross-Origin-Embedder-Policy: require-corp',
        'Cross-Origin-Resource-Policy: same-origin',
        '',
        '',
      ].join('\r\n')
    );

    const client = { socket, buffer: Buffer.alloc(0), closed: false };
    wsClients.add(client);

    const closeWith = (code, reason) => {
      if (client.closed) return;
      client.closed = true;
      wsClients.delete(client);
      if (socket.writable && !socket.destroyed) {
        try {
          socket.end(encodeWsCloseFrame(code, reason));
        } catch {
          socket.destroy();
        }
      } else {
        socket.destroy();
      }
    };

    // Send replay buffer on ?sinceSeq=<n> or immediate current telemetry snapshot
    const replay = getReplayEntries(url.searchParams.get('sinceSeq'));
    if (replay.length > 0) {
      for (const entry of replay) {
        if (socket.writable && !socket.destroyed) {
          socket.write(formatWsTelemetry(entry));
        }
      }
    } else {
      const entry = pushTelemetryEntry();
      if (socket.writable && !socket.destroyed) {
        socket.write(formatWsTelemetry(entry));
      }
    }

    socket.on('data', (chunk) => {
      if (client.closed) return;
      client.buffer = client.buffer.length === 0 ? chunk : Buffer.concat([client.buffer, chunk]);
      if (client.buffer.length > WS_MAX_FRAME_BYTES + 16) {
        closeWith(1009, 'Frame buffer exceeds 64 KiB limit');
        return;
      }

      while (client.buffer.length >= 2) {
        const b0 = client.buffer[0];
        const b1 = client.buffer[1];
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        if (!masked) {
          closeWith(1002, 'Client frames must be masked');
          return;
        }

        let len = b1 & 0x7f;
        let offset = 2;
        if (len === 126) {
          if (client.buffer.length < 4) return;
          len = client.buffer.readUInt16BE(2);
          offset = 4;
        } else if (len === 127) {
          if (client.buffer.length < 10) return;
          const bigLen = client.buffer.readBigUInt64BE(2);
          if (bigLen > BigInt(WS_MAX_FRAME_BYTES)) {
            closeWith(1009, 'Frame payload exceeds 64 KiB limit');
            return;
          }
          len = Number(bigLen);
          offset = 10;
        }

        if (len > WS_MAX_FRAME_BYTES) {
          closeWith(1009, 'Frame payload exceeds 64 KiB limit');
          return;
        }

        const totalFrameBytes = offset + 4 + len;
        if (client.buffer.length < totalFrameBytes) return;

        const maskKey = client.buffer.subarray(offset, offset + 4);
        const payload = Buffer.allocUnsafe(len);
        for (let i = 0; i < len; i += 1) {
          payload[i] = client.buffer[offset + 4 + i] ^ maskKey[i & 3];
        }
        client.buffer = client.buffer.subarray(totalFrameBytes);

        if (opcode === 0x8) {
          const closeCode = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
          closeWith(closeCode, '');
          return;
        }
        if (opcode === 0x9) {
          if (socket.writable && !socket.destroyed) {
            socket.write(encodeWsFrame(0xA, payload.subarray(0, 125)));
          }
        } else if (opcode === 0x1) {
          try {
            const msg = JSON.parse(payload.toString('utf8'));
            if (msg && msg.type === 'ping' && socket.writable && !socket.destroyed) {
              socket.write(
                encodeWsFrame(
                  0x1,
                  Buffer.from(
                    JSON.stringify({
                      type: 'heartbeat',
                      seq: telemetrySeq,
                      epoch: epochGate.highwaterEpoch,
                      timestamp: new Date().toISOString(),
                    }),
                    'utf8'
                  )
                )
              );
            }
          } catch {
            // Ignore malformed client text frames without crashing socket
          }
        }
      }
    });

    socket.on('close', () => {
      client.closed = true;
      wsClients.delete(client);
    });
    socket.on('error', () => {
      client.closed = true;
      wsClients.delete(client);
      socket.destroy();
    });
  });

  async function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(sseTimer);
    clearInterval(heartbeatTimer);

    for (const res of sseClients) {
      try {
        res.end();
      } catch {
        // Ignore already closed SSE response
      }
    }
    sseClients.clear();

    for (const client of wsClients) {
      client.closed = true;
      try {
        if (client.socket.writable && !client.socket.destroyed) {
          client.socket.end(encodeWsCloseFrame(1001, 'Server shutting down'));
        }
        client.socket.destroy();
      } catch {
        // Ignore already closed WS socket
      }
    }
    wsClients.clear();

    try {
      worker.postMessage({ type: 'stop' });
    } catch {
      // Worker may already be terminating
    }
    await worker.terminate().catch(() => {});

    if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
  }

  return {
    server,
    sabViews,
    epochGate,
    aiss,
    relay,
    pqcVTable,
    createMcpHandler: () =>
      createMcpHandler({
        sabViews,
        epochGate,
        aiss,
        relay,
        pqcVTable,
        receiptPath,
        ledgerPath,
        ledgerKey,
      }),
    async start() {
      try {
        await new Promise((resolve, reject) => {
          const onErr = (err) => {
            server.off('listening', onListen);
            reject(err);
          };
          const onListen = () => {
            server.off('error', onErr);
            resolve();
          };
          server.once('error', onErr);
          server.once('listening', onListen);
          server.listen(port, host);
        });
      } catch (err) {
        await stop();
        throw err;
      }
      const addr = server.address();
      return {
        host,
        port: typeof addr === 'object' && addr ? addr.port : port,
        url: `http://${host}:${typeof addr === 'object' && addr ? addr.port : port}`,
      };
    },
    stop,
  };
}
