import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  BASE_TIMESTAMP_NS,
  CHANNELS,
  RING_CAPACITY,
  createEmptyFrameBuffer,
  createTelemetrySab,
  drainRingChannelSpsc,
  peekLatestRingWindowSpsc,
  pushRingSampleSpsc,
  readSpatialFrameAtomic,
  writeSpatialFrameAtomic,
} from '../src/sabLayout.mjs';
import { EpochStopAuthority } from '../src/epochStopGate.mjs';
import {
  appendLedgerBlock,
  decryptEnvelopeAes256Gcm,
  deriveLedgerKey,
  encryptEnvelopeAes256Gcm,
  verifyLedgerFile,
} from '../src/gnomLedger.mjs';
import {
  AissAgentIdentity,
  ShiftRelayEngine,
  evaluateTrustGate,
} from '../src/aissContinuity.mjs';
import { RcuPqcVTable, WORST_CASE_SIG_BYTES } from '../src/pqcAgility.mjs';
import { evaluateTransportBoundary } from '../src/transportBoundaries.mjs';
import {
  ESTOP_BITFLAG,
  evaluatePccInvariants,
  stageShadowMirrorBlueprint,
} from '../src/verificationGate.mjs';
import { createCommandFactoryServer } from '../src/server.mjs';
import { VeklomCommandFactoryClient } from '../src/sdk.mjs';
import { createMcpHandler } from '../src/mcpServer.mjs';
import { assertPortAllowedForCommandFactory } from '../src/portRegistry.mjs';
import { auditLocaleParity, createTranslator, loadDictionary, normalizeLocale } from '../src/i18n.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');
const CLI_PATH = path.join(PROJECT_ROOT, 'bin', 'rcpt-1410.mjs');
const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function createTempPaths(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  return {
    dir,
    ledgerPath: path.join(dir, 'gnom-ledger.jsonl'),
    receiptPath: path.join(dir, 'rcpt-1410-verified.json'),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

function encodeWsClientFrame(opcode, payloadBuf = Buffer.alloc(0), { masked = true } = {}) {
  const len = payloadBuf.length;
  const maskBit = masked ? 0x80 : 0x00;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = maskBit | len;
  } else if (len <= 0xffff) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = maskBit | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = maskBit | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  if (!masked) {
    return Buffer.concat([header, payloadBuf]);
  }
  const maskKey = crypto.randomBytes(4);
  const maskedPayload = Buffer.allocUnsafe(len);
  for (let i = 0; i < len; i += 1) {
    maskedPayload[i] = payloadBuf[i] ^ maskKey[i & 3];
  }
  return Buffer.concat([header, maskKey, maskedPayload]);
}

function parseWsFrames(buffer) {
  const frames = [];
  let offset = 0;
  while (buffer.length - offset >= 2) {
    const b0 = buffer[offset];
    const b1 = buffer[offset + 1];
    const opcode = b0 & 0x0f;
    let len = b1 & 0x7f;
    let hdrLen = 2;
    if (len === 126) {
      if (buffer.length - offset < 4) break;
      len = buffer.readUInt16BE(offset + 2);
      hdrLen = 4;
    } else if (len === 127) {
      if (buffer.length - offset < 10) break;
      len = Number(buffer.readBigUInt64BE(offset + 2));
      hdrLen = 10;
    }
    if (buffer.length - offset < hdrLen + len) break;
    const payload = buffer.subarray(offset + hdrLen, offset + hdrLen + len);
    frames.push({ opcode, payload });
    offset += hdrLen + len;
  }
  return { frames, remaining: buffer.subarray(offset) };
}

function rawHttpRequest({ host, port, method = 'GET', reqPath = '/', headers = {} }) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host, port }, () => {
      const hdrLines = Object.entries({ Host: `${host}:${port}`, Connection: 'close', ...headers }).map(
        ([k, v]) => `${k}: ${v}`
      );
      sock.write(`${method} ${reqPath} HTTP/1.1\r\n${hdrLines.join('\r\n')}\r\n\r\n`);
    });
    const chunks = [];
    sock.on('data', (c) => chunks.push(c));
    sock.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      const idx = raw.indexOf('\r\n\r\n');
      const head = idx === -1 ? raw : raw.slice(0, idx);
      const body = idx === -1 ? '' : raw.slice(idx + 4);
      const statusLine = head.split('\r\n')[0] || '';
      const statusCode = Number(statusLine.split(' ')[1] || 0);
      resolve({ statusCode, head, body });
    });
    sock.on('error', reject);
  });
}

test('R1.1: Static assets and locales serve HTTP 200 with strict COOP/COEP/CORP headers', async () => {
  const tmp = createTempPaths('rcpt-v3-r1-assets-');
  const app = createCommandFactoryServer({ port: 0, ledgerPath: tmp.ledgerPath, receiptPath: tmp.receiptPath });
  const info = await app.start();
  try {
    const routes = [
      '/',
      '/VeklomActivityCue.js',
      '/VeklomActivityCue.css',
      '/app.js',
      '/styles.css',
      '/browserSabWorker.js',
      '/locales/en-CA.json',
      '/locales/fr-CA.json',
      '/locales/es.json',
    ];
    for (const route of routes) {
      const res = await fetch(`${info.url}${route}`);
      assert.equal(res.status, 200, `Expected HTTP 200 for ${route}`);
      assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin', `Missing COOP on ${route}`);
      assert.equal(res.headers.get('cross-origin-embedder-policy'), 'require-corp', `Missing COEP on ${route}`);
      assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-origin', `Missing CORP on ${route}`);
      const text = await res.text();
      assert.ok(text.length > 0, `Empty body on ${route}`);
    }
  } finally {
    await app.stop();
    tmp.cleanup();
  }
});

test('R1.2: VeklomActivityCue mounts all 5 canonical kinds, enforces epistemic contract, and contains zero mock data or CDNs', () => {
  const indexHtml = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
  const cueJs = fs.readFileSync(path.join(PUBLIC_DIR, 'VeklomActivityCue.js'), 'utf8');
  const cueCss = fs.readFileSync(path.join(PUBLIC_DIR, 'VeklomActivityCue.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(PUBLIC_DIR, 'app.js'), 'utf8');
  const workerJs = fs.readFileSync(path.join(PUBLIC_DIR, 'browserSabWorker.js'), 'utf8');

  // All 5 canonical cue mount points in index.html & definitions in VeklomActivityCue.js
  for (const kind of ['discovery', 'authority', 'execution', 'transport', 'system']) {
    assert.ok(indexHtml.includes(`id="cue-${kind}-mount"`), `Missing mount for ${kind} in index.html`);
    assert.ok(cueJs.includes(`'${kind}'`), `Missing kind ${kind} in VeklomActivityCue.js`);
    assert.ok(appJs.includes(`${kind}: new VeklomActivityCue`), `Missing cue instantiation for ${kind} in app.js`);
  }

  // Never hardcode AUTHORITY.VERIFIED / TRANSPORT.VERIFIED or external CDNs in HTML
  assert.equal(indexHtml.includes('AUTHORITY.VERIFIED'), false, 'index.html must not hardcode AUTHORITY.VERIFIED at boot');
  assert.equal(indexHtml.includes('TRANSPORT.VERIFIED'), false, 'index.html must not hardcode TRANSPORT.VERIFIED at boot');
  assert.equal(/https?:\/\//i.test(indexHtml), false, 'index.html must not load external CDNs');
  assert.equal(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(appJs), false, 'app.js must not reference external CDNs');

  // Epistemic CSS contract: --present tokens across dark/light/grayscale, liveness speeds, and auto-settle
  const cssLower = cueCss.toLowerCase();
  assert.ok(cssLower.includes('#b7c4d6'), 'Missing dark --present token #B7C4D6');
  assert.ok(cssLower.includes('#64748b'), 'Missing light --present token #64748B');
  assert.ok(cssLower.includes('#e4e4e4'), 'Missing grayscale --present token #E4E4E4');
  assert.match(cueCss, /\[data-liveness="waiting"\]\s*\{[^}]*--vac-speed-mult:\s*1\.6/s);
  assert.match(cueCss, /\[data-liveness="stalled"\]\s*\{[^}]*--vac-speed-mult:\s*2\.5/s);
  assert.match(cueCss, /\[data-liveness="disconnected"\]/);
  assert.match(cueCss, /\[data-condition="verified"\][\s\S]*animation:\s*none\s*!important/);
  assert.match(cueCss, /\[data-condition="failed"\][\s\S]*animation:\s*none\s*!important/);

  // Zero-mock verification on app.js & browserSabWorker.js
  assert.equal(/pct:\s*0\.04|pct:\s*0\.08|pct:\s*0\.88/.test(appJs), false, 'app.js must not hardcode 4%/8%/88% mock distribution');
  assert.ok(appJs.includes('aissConfidenceDistribution'), 'app.js must read real AISS confidenceDistribution');
  assert.equal(/m2mAbsorbedCount:\s*1480/.test(appJs), false, 'app.js must not hardcode m2mAbsorbedCount 1480');
  assert.equal(/studioAccuracyPct:\s*98\.8/.test(appJs), false, 'app.js must not hardcode studioAccuracyPct 98.8');
  assert.equal(appJs.includes('0.944'), false, 'app.js must not hardcode mock hitRatio 0.944');
  assert.equal(workerJs.includes('0.944'), false, 'browserSabWorker.js must not hardcode mock hitRatio 0.944');
  assert.equal(/slot\[4\]\s*=\s*2\.4/.test(workerJs), false, 'browserSabWorker.js must not hardcode mock latencyNs 2.4');

  // Shadow-Mirror validation + server state reconciliation present
  assert.ok(appJs.includes('/api/v1/blueprint/validate'), 'app.js must validate blueprints via Shadow-Mirror');
  assert.ok(appJs.includes('SYNC_SERVER') && appJs.includes('LOCAL_FALLBACK'), 'app.js must track server sync vs fallback');
  assert.ok(workerJs.includes("msg.type === 'syncServer'"), 'browserSabWorker.js must reconcile server state');
});

test('R1.3: Bilingual en-CA / fr-CA / es locale parity and authentic Québécois OQLF terminology', () => {
  const parity = auditLocaleParity();
  assert.equal(parity.inSync, true, `Locale parity mismatch: ${JSON.stringify(parity)}`);
  assert.deepEqual(parity.locales, ['en-CA', 'fr-CA', 'es']);
  assert.ok(parity.totalKeys >= 90);

  const fr = loadDictionary('fr-CA');
  const en = loadDictionary('en-CA');
  const es = loadDictionary('es');

  assert.equal(en.ui.brand, 'VEKLOM v3');
  assert.equal(fr.ui.brand, 'VEKLOM v3');
  assert.equal(es.ui.brand, 'VEKLOM v3');

  const frSerialized = JSON.stringify(fr);
  assert.equal(/\bouvrier\b/i.test(frSerialized), false, 'fr-CA must not use literal "ouvrier"');
  assert.ok(frSerialized.includes('infonuagique'), 'fr-CA must use authentic Québécois OQLF term "infonuagique"');
  assert.ok(frSerialized.includes("journal d'audit"), 'fr-CA must use authentic Québécois term "journal d\'audit"');

  assert.equal(normalizeLocale('fr'), 'fr-CA');
  assert.equal(normalizeLocale('es-MX'), 'es');
  assert.equal(normalizeLocale('unknown'), 'en-CA');
  const { t } = createTranslator('fr-CA');
  assert.match(t('cli.dryRunNotice'), /SIMULATION/);
});

test('R2: Seqlock SAB and BigInt64 SPSC ring survive 2^31 and 2^32 rollover without tearing or false empty state', () => {
  for (const stride of [64, 128]) {
    const views = createTelemetrySab({ cacheLineStride: stride });
    const L = views.layout;
    const out = createEmptyFrameBuffer();
    const frameFloats = new Float64Array(24);

    // 1. Test 2^31 signed Int32 boundary (0x7FFFFFFE -> 0x80000000)
    Atomics.store(views.ctrlI32, L.idxSeqCounter, 0x7ffffffe);
    Atomics.store(views.ctrlI64, L.i64IdxTotalPublished, 1_000_000n);
    frameFloats[0] = 42.5;
    frameFloats[23] = -42.5;
    writeSpatialFrameAtomic(views, frameFloats, 1_000_001n, BASE_TIMESTAMP_NS + 10n);
    const rSignedBoundary = readSpatialFrameAtomic(views, out);
    assert.equal(rSignedBoundary.ok, true);
    assert.equal(rSignedBoundary.empty, false);
    assert.equal(rSignedBoundary.torn, false);
    assert.equal(out.frameSeq, 1_000_001n);
    assert.equal(out.floats[0], 42.5);

    // 2. Test 2^32 unsigned rollover (0xFFFFFFFE -> wraps S to 0 while totalPublished > 0n)
    Atomics.store(views.ctrlI32, L.idxSeqCounter, 0xfffffffe | 0);
    frameFloats[0] = -17.25;
    frameFloats[23] = 17.25;
    writeSpatialFrameAtomic(views, frameFloats, 2_147_483_648n, BASE_TIMESTAMP_NS + 20n);
    assert.equal(Atomics.load(views.ctrlI32, L.idxSeqCounter), 0);
    const rZeroWrap = readSpatialFrameAtomic(views, out);
    assert.equal(rZeroWrap.ok, true);
    assert.equal(rZeroWrap.empty, false, 'S === 0 after 2^32 wrap must NOT report empty when totalPublished > 0n');
    assert.equal(rZeroWrap.torn, false);
    assert.equal(out.frameSeq, 2_147_483_648n);
    assert.equal(out.floats[0], -17.25);

    // Next frame advances from S=0 -> S=2 cleanly
    frameFloats[0] = 99.125;
    frameFloats[23] = -99.125;
    writeSpatialFrameAtomic(views, frameFloats, 2_147_483_649n, BASE_TIMESTAMP_NS + 30n);
    const rAfterWrap = readSpatialFrameAtomic(views, out);
    assert.equal(rAfterWrap.ok, true);
    assert.equal(rAfterWrap.seqlockS, 2);
    assert.equal(out.frameSeq, 2_147_483_649n);
    assert.equal(out.floats[0], 99.125);

    // 3. Test BigInt64 SPSC ring across 2^32 cursor boundary modulo 60_000n
    const startCursor = 0xffffffffn - 3n; // wraps past 2^32 cleanly
    Atomics.store(views.ctrlI64, L.i64IdxRingHead, startCursor);
    Atomics.store(views.ctrlI64, L.i64IdxRingTail, startCursor);
    const sample = new Float32Array(CHANNELS);
    for (let i = 0; i < 8; i += 1) {
      sample[0] = 100 + i;
      pushRingSampleSpsc(views, sample, BASE_TIMESTAMP_NS + BigInt(i));
    }
    assert.equal(Atomics.load(views.ctrlI64, L.i64IdxRingHead), startCursor + 8n);

    const peekTs = new BigInt64Array(8);
    const peekVals = new Float32Array(8);
    const peeked = peekLatestRingWindowSpsc(views, 0, 8, peekTs, peekVals);
    assert.equal(peeked, 8);
    assert.deepEqual(Array.from(peekVals), [100, 101, 102, 103, 104, 105, 106, 107]);

    const drainTs = new BigInt64Array(8);
    const drainVals = new Float32Array(8);
    const drained = drainRingChannelSpsc(views, 0, 8, drainTs, drainVals);
    assert.equal(drained, 8);
    assert.deepEqual(Array.from(drainVals), [100, 101, 102, 103, 104, 105, 106, 107]);
    assert.equal(Atomics.load(views.ctrlI64, L.i64IdxRingTail), startCursor + 8n);
  }
});

test('R3.1: RFC 6455 WebSocket /ws/telemetry handshake, PING/PONG, replay, CSWSH Origin block, and unmasked close 1002', async () => {
  const tmp = createTempPaths('rcpt-v3-ws-');
  const app = createCommandFactoryServer({ port: 0, ledgerPath: tmp.ledgerPath, receiptPath: tmp.receiptPath });
  const info = await app.start();
  const sdk = new VeklomCommandFactoryClient(info.url);

  try {
    // 1. Cross-site Origin rejected with HTTP 403
    const evilKey = crypto.randomBytes(16).toString('base64');
    const evilUpgrade = await rawHttpRequest({
      host: info.host,
      port: info.port,
      reqPath: '/ws/telemetry',
      headers: {
        Upgrade: 'websocket',
        Connection: 'Upgrade',
        'Sec-WebSocket-Key': evilKey,
        'Sec-WebSocket-Version': '13',
        Origin: 'https://evil.example',
      },
    });
    assert.equal(evilUpgrade.statusCode, 403);

    // 2. Valid RFC 6455 handshake + real telemetry JSON + PING->PONG
    const firstMsgPromise = new Promise((resolve, reject) => {
      const wsKey = crypto.randomBytes(16).toString('base64');
      const expectedAccept = crypto.createHash('sha1').update(`${wsKey}${WS_MAGIC_GUID}`, 'utf8').digest('base64');
      const req = http.request({
        hostname: info.host,
        port: info.port,
        path: '/ws/telemetry',
        method: 'GET',
        headers: {
          Upgrade: 'websocket',
          Connection: 'Upgrade',
          'Sec-WebSocket-Key': wsKey,
          'Sec-WebSocket-Version': '13',
        },
      });
      req.on('upgrade', (res, socket, head) => {
        try {
          assert.equal(res.statusCode, 101);
          assert.equal(res.headers['sec-websocket-accept'], expectedAccept);
          assert.equal(res.headers['cross-origin-opener-policy'], 'same-origin');
          assert.equal(res.headers['cross-origin-embedder-policy'], 'require-corp');
          let buf = head && head.length ? Buffer.from(head) : Buffer.alloc(0);
          let gotTelemetry = null;
          let gotPong = null;
          let pingSent = false;
          let settled = false;

          const checkDone = () => {
            if (!settled && gotTelemetry && gotPong) {
              settled = true;
              socket.end(encodeWsClientFrame(0x8, Buffer.from([0x03, 0xe8])));
              resolve({ gotTelemetry, gotPong });
            }
          };

          const handleData = (chunk) => {
            buf = chunk.length ? Buffer.concat([buf, chunk]) : buf;
            const parsed = parseWsFrames(buf);
            buf = parsed.remaining;
            for (const f of parsed.frames) {
              if (f.opcode === 0x1 && !gotTelemetry) {
                const msg = JSON.parse(f.payload.toString('utf8'));
                if (msg.type === 'telemetry') {
                  gotTelemetry = msg;
                  if (!pingSent) {
                    pingSent = true;
                    socket.write(encodeWsClientFrame(0x9, Buffer.from('v3-ping', 'utf8'), { masked: true }));
                  }
                }
              } else if (f.opcode === 0xA) {
                gotPong = f.payload.toString('utf8');
              }
            }
            checkDone();
          };
          socket.on('data', handleData);
          if (buf.length > 0) handleData(Buffer.alloc(0));
        } catch (err) {
          reject(err);
        }
      });
      req.on('error', reject);
      req.end();
    });

    const { gotTelemetry, gotPong } = await firstMsgPromise;
    assert.equal(gotTelemetry.type, 'telemetry');
    assert.ok(gotTelemetry.seq >= 1);
    assert.equal(gotTelemetry.snapshot.tearDetections, 0);
    assert.equal(gotPong, 'v3-ping');

    // 3. ?sinceSeq= replay delivers newer frames
    await new Promise((r) => setTimeout(r, 280));
    const replayedSeq = await new Promise((resolve, reject) => {
      const msgs = [];
      const ws = sdk.connectTelemetryWebSocket({
        sinceSeq: gotTelemetry.seq,
        onMessage: (m) => {
          if (m.type === 'telemetry') {
            msgs.push(m);
            ws.close(1000);
            resolve(msgs);
          }
        },
        onError: reject,
      });
      setTimeout(() => {
        ws.close(1000);
        resolve(msgs);
      }, 1500);
    });
    assert.ok(replayedSeq.length >= 1, 'Expected at least 1 replayed WS frame');
    assert.ok(replayedSeq[0].seq > gotTelemetry.seq, `Expected replay seq > ${gotTelemetry.seq}, got ${replayedSeq[0].seq}`);

    // 4. Unmasked client frame is closed with 1002 Protocol Error
    const closeCode = await new Promise((resolve, reject) => {
      const wsKey = crypto.randomBytes(16).toString('base64');
      const req = http.request({
        hostname: info.host,
        port: info.port,
        path: '/ws/telemetry',
        method: 'GET',
        headers: {
          Upgrade: 'websocket',
          Connection: 'Upgrade',
          'Sec-WebSocket-Key': wsKey,
          'Sec-WebSocket-Version': '13',
        },
      });
      req.on('upgrade', (_res, socket, head) => {
        let buf = head && head.length ? Buffer.from(head) : Buffer.alloc(0);
        socket.on('data', (chunk) => {
          buf = Buffer.concat([buf, chunk]);
          const parsed = parseWsFrames(buf);
          buf = parsed.remaining;
          for (const f of parsed.frames) {
            if (f.opcode === 0x8 && f.payload.length >= 2) {
              resolve(f.payload.readUInt16BE(0));
              socket.destroy();
            }
          }
        });
        // Send unmasked text frame (RFC 6455 violation)
        socket.write(encodeWsClientFrame(0x1, Buffer.from('unmasked', 'utf8'), { masked: false }));
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(closeCode, 1002);
  } finally {
    await app.stop();
    tmp.cleanup();
  }
});

test('R3.2: SSE telemetry stream emits id/event and supports Last-Event-ID resume; static traversal blocked', async () => {
  const tmp = createTempPaths('rcpt-v3-sse-');
  const app = createCommandFactoryServer({ port: 0, ledgerPath: tmp.ledgerPath, receiptPath: tmp.receiptPath });
  const info = await app.start();
  const sdk = new VeklomCommandFactoryClient(info.url);

  try {
    // 1. SSE initial stream emits id + event: telemetry
    const firstEvent = await new Promise((resolve, reject) => {
      const conn = sdk.connectTelemetrySse({
        onEvent: (ev) => {
          conn.close();
          resolve(ev);
        },
        onError: reject,
      });
      setTimeout(() => {
        conn.close();
        reject(new Error('SSE initial timeout'));
      }, 2000);
    });
    assert.equal(firstEvent.event, 'telemetry');
    const firstSeq = Number(firstEvent.id);
    assert.ok(Number.isInteger(firstSeq) && firstSeq >= 1);

    // Let server push at least 1 more ring entry, then reconnect with Last-Event-ID
    await new Promise((r) => setTimeout(r, 260));
    const resumedEvent = await new Promise((resolve, reject) => {
      const conn = sdk.connectTelemetrySse({
        sinceSeq: firstSeq,
        onEvent: (ev) => {
          conn.close();
          resolve(ev);
        },
        onError: reject,
      });
      setTimeout(() => {
        conn.close();
        reject(new Error('SSE resume timeout'));
      }, 2000);
    });
    assert.equal(resumedEvent.event, 'telemetry');
    assert.ok(Number(resumedEvent.id) > firstSeq);

    // 2. Static path traversal check (.. and sibling-prefix attempts blocked)
    for (const badPath of ['/../package.json', '/%2e%2e/package.json', '/public-sibling/secret.txt', '/locales/../package.json']) {
      const r = await rawHttpRequest({ host: info.host, port: info.port, reqPath: badPath });
      assert.ok(r.statusCode === 404 || r.statusCode === 403, `Traversal path ${badPath} returned ${r.statusCode}`);
    }
  } finally {
    await app.stop();
    tmp.cleanup();
  }
});

test('R3.3: Transport endpoints (GAS intake, CQC <= 1 bps probe, evaluate) enforce Sieve-hardened boundaries', async () => {
  const tmp = createTempPaths('rcpt-v3-transport-');
  const app = createCommandFactoryServer({ port: 0, ledgerPath: tmp.ledgerPath, receiptPath: tmp.receiptPath });
  const info = await app.start();
  const sdk = new VeklomCommandFactoryClient(info.url);

  try {
    // GAS intake allowed + Card UI v2 returned
    const gasOk = await sdk.submitGasIntake({
      action: 'approve_dispatch',
      callerId: 'gas-sheet-01',
      role: 'BATCHED_SHEETS_IO',
      concurrentCalls: 3,
    });
    assert.equal(gasOk.status, 200);
    assert.equal(gasOk.data.schema, 'veklom.gas.card-ui/v2');
    assert.ok(gasOk.data.cardUi?.sections?.length >= 1);

    // GAS prohibited polling blocked with 423
    const gasBlocked = await sdk.submitGasIntake({
      action: 'poll_telemetry',
      callerId: 'gas-sheet-01',
      role: 'HIGH_FREQ_TELEMETRY_POLLING',
    });
    assert.equal(gasBlocked.status, 423);
    assert.equal(gasBlocked.data.code, 'BOUNDARY_REJECTED');

    // CQC probe allowed <= 1 bit/sec, blocked > 1 bit/sec with 423
    const cqcOk = await sdk.submitCqcProbe({ requestedRatePerSec: 1.0, role: 'QPU_NOISE_DIAGNOSTIC' });
    assert.equal(cqcOk.status, 200);
    assert.equal(cqcOk.data.allowed, true);
    const cqcBlocked = await sdk.submitCqcProbe({ requestedRatePerSec: 1.5, role: 'QPU_NOISE_DIAGNOSTIC' });
    assert.equal(cqcBlocked.status, 423);
    assert.equal(cqcBlocked.data.code, 'CQC_THROUGHPUT_CEILING_EXCEEDED');

    // /api/v1/transport/evaluate & evaluateTransportBoundary reject NaN/Infinity/null/negative
    for (const badVal of [Number.NaN, Number.POSITIVE_INFINITY, null, -1]) {
      const unitVerdict = evaluateTransportBoundary({
        channel: 'COUNTERFACTUAL_QUANTUM_MCP',
        role: 'QPU_NOISE_DIAGNOSTIC',
        requestedRatePerSec: badVal,
      });
      assert.equal(unitVerdict.allowed, false);
      assert.equal(unitVerdict.httpStatus, 423);

      const apiRes = await fetch(`${info.url}/api/v1/transport/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'COUNTERFACTUAL_QUANTUM_MCP',
          role: 'QPU_NOISE_DIAGNOSTIC',
          requestedRatePerSec: badVal,
        }),
      });
      assert.ok(apiRes.status === 400 || apiRes.status === 423, `Expected 400/423 for ${String(badVal)}, got ${apiRes.status}`);
    }
  } finally {
    await app.stop();
    tmp.cleanup();
  }
});

test('R3.4: VeklomCommandFactoryClient never retries 423, 409, or unkeyed POSTs, but retries transient 503 on GET / keyed calls', async () => {
  const counts = { getFlaky: 0, postUnkeyed: 0, postKeyed: 0, post423: 0, post409: 0 };
  const mockServer = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/healthz') {
      counts.getFlaky += 1;
      if (counts.getFlaky < 3) {
        res.writeHead(503);
        res.end(JSON.stringify({ error: 'transient' }));
        return;
      }
      res.writeHead(200);
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    if (req.url === '/api/v1/workforce/studio-lease') {
      counts.postUnkeyed += 1;
      res.writeHead(503);
      res.end(JSON.stringify({ error: 'transient' }));
      return;
    }
    if (req.url === '/api/v1/governance/command') {
      const key = req.headers['idempotency-key'];
      if (key === 'retry-503') {
        counts.postKeyed += 1;
        if (counts.postKeyed < 2) {
          res.writeHead(503);
          res.end(JSON.stringify({ error: 'transient' }));
          return;
        }
        res.writeHead(200);
        res.end(JSON.stringify({ allowed: true }));
        return;
      }
      if (key === 'status-423') {
        counts.post423 += 1;
        res.writeHead(423);
        res.end(JSON.stringify({ allowed: false, httpStatus: 423 }));
        return;
      }
      if (key === 'status-409') {
        counts.post409 += 1;
        res.writeHead(409);
        res.end(JSON.stringify({ allowed: false, httpStatus: 409 }));
        return;
      }
    }
    res.writeHead(404);
    res.end('{}');
  });

  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const addr = mockServer.address();
  const sdk = new VeklomCommandFactoryClient(`http://127.0.0.1:${addr.port}`, { maxRetries: 2 });

  try {
    const getOk = await sdk.health();
    assert.equal(getOk.status, 200);
    assert.equal(counts.getFlaky, 3);

    const unkeyed503 = await sdk.evaluateStudioLease({ elapsedMinutes: 30 });
    assert.equal(unkeyed503.status, 503);
    assert.equal(counts.postUnkeyed, 1, 'Unkeyed POST must NEVER retry');

    const keyedOk = await sdk.sendGovernanceCommand({ commandType: 'EMERGENCY_STOP', intentEpoch: 2, idempotencyKey: 'retry-503' });
    assert.equal(keyedOk.status, 200);
    assert.equal(counts.postKeyed, 2, 'Idempotency-keyed POST retries transient 503');

    const r423 = await sdk.sendGovernanceCommand({ commandType: 'EMERGENCY_STOP', intentEpoch: 2, idempotencyKey: 'status-423' });
    assert.equal(r423.status, 423);
    assert.equal(counts.post423, 1, '423 must NEVER retry');

    const r409 = await sdk.sendGovernanceCommand({ commandType: 'EMERGENCY_STOP', intentEpoch: 2, idempotencyKey: 'status-409' });
    assert.equal(r409.status, 409);
    assert.equal(counts.post409, 1, '409 must NEVER retry');
  } finally {
    await new Promise((resolve) => mockServer.close(resolve));
  }
});

test('R3.5: MCP shares live server state, surfaces errors via isError=true, and gates pqc_key_rotate behind HITL approval', async () => {
  const tmp = createTempPaths('rcpt-v3-mcp-');
  const app = createCommandFactoryServer({ port: 0, ledgerPath: tmp.ledgerPath, receiptPath: tmp.receiptPath });
  const info = await app.start();
  const sdk = new VeklomCommandFactoryClient(info.url);

  try {
    const handleRpc = app.createMcpHandler();

    // Mutate state via REST SDK -> visible in shared MCP handler
    const estop = await sdk.sendGovernanceCommand({ commandType: 'EMERGENCY_STOP', intentEpoch: 7, operatorTier: 3, reason: 'shared check' });
    assert.equal(estop.status, 200);
    const snapReply = handleRpc({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'telemetry_snapshot_get', arguments: {} },
    });
    const snapData = JSON.parse(snapReply.result.content[0].text);
    assert.equal(snapData.epochState.latched, true);
    assert.equal(snapData.epochState.highwaterEpoch, 7);

    // Denied lease/rotate while latched -> isError: true
    const deniedRotateWhileLatched = handleRpc({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'pqc_key_rotate', arguments: { targetAlgorithm: 'SLH-DSA-256s', confirmHumanApproval: true } },
    });
    assert.equal(deniedRotateWhileLatched.result.isError, true);

    // Reset via MCP -> visible via REST SDK
    const resetMcp = handleRpc({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'governance_estop_reset',
        arguments: { intentEpoch: 8, idempotencyKey: 'mcp-reset-8', reason: 'resume', confirmHumanApproval: true },
      },
    });
    assert.equal(resetMcp.result.isError, false);
    const readyRes = await sdk.ready();
    assert.equal(readyRes.data.latched, false);

    // pqc_key_rotate without confirmHumanApproval=true fails closed
    const missingHitl = handleRpc({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'pqc_key_rotate', arguments: { targetAlgorithm: 'SLH-DSA-256s' } },
    });
    assert.equal(missingHitl.result.isError, true);

    const falseHitl = handleRpc({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'pqc_key_rotate', arguments: { targetAlgorithm: 'SLH-DSA-256s', confirmHumanApproval: false } },
    });
    assert.equal(falseHitl.result.isError, true);

    const allowedRotate = handleRpc({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'pqc_key_rotate', arguments: { targetAlgorithm: 'SLH-DSA-256s', confirmHumanApproval: true } },
    });
    assert.equal(allowedRotate.result.isError, false);
    const pqcStatus = await sdk.getPqcStatus();
    assert.equal(pqcStatus.data.profile.id, 'SLH-DSA-256s');

    // Also verify standalone createMcpHandler accepts shared instances directly
    const standaloneRpc = createMcpHandler({
      sabViews: app.sabViews,
      epochGate: app.epochGate,
      aiss: app.aiss,
      relay: app.relay,
      pqcVTable: app.pqcVTable,
    });
    const pqcViaStandalone = JSON.parse(
      standaloneRpc({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'pqc_status_get', arguments: {} } }).result.content[0].text
    );
    assert.equal(pqcViaStandalone.profile.id, 'SLH-DSA-256s');
  } finally {
    await app.stop();
    tmp.cleanup();
  }
});

test('R3.6: CLI transport, pqc, lease, relay --json, and help --json exit codes & outputs', () => {
  const tmp = createTempPaths('rcpt-v3-cli-');
  try {
    const helpRes = spawnSync(process.execPath, [CLI_PATH, 'help', '--json'], { encoding: 'utf8' });
    assert.equal(helpRes.status, 0);
    const helpJson = JSON.parse(helpRes.stdout);
    assert.equal(helpJson.exitCodes.auth, 3);

    const trOk = spawnSync(
      process.execPath,
      [CLI_PATH, 'transport', '--channel', 'COUNTERFACTUAL_QUANTUM_MCP', '--role', 'QPU_NOISE_DIAGNOSTIC', '--rate', '0.5', '--json'],
      { encoding: 'utf8' }
    );
    assert.equal(trOk.status, 0);
    assert.equal(JSON.parse(trOk.stdout).allowed, true);

    const trBad = spawnSync(
      process.execPath,
      [CLI_PATH, 'transport', '--channel', 'COUNTERFACTUAL_QUANTUM_MCP', '--role', 'QPU_NOISE_DIAGNOSTIC', '--rate', '2', '--json'],
      { encoding: 'utf8' }
    );
    assert.equal(trBad.status, 4);
    assert.equal(JSON.parse(trBad.stdout).httpStatus, 423);

    const pqcRes = spawnSync(
      process.execPath,
      [CLI_PATH, 'pqc', '--action', 'swap', '--alg', 'SLH-DSA-256s', '--ledger', tmp.ledgerPath, '--json'],
      { encoding: 'utf8' }
    );
    assert.equal(pqcRes.status, 0);
    const pqcJson = JSON.parse(pqcRes.stdout);
    assert.equal(pqcJson.activeProfile, 'SLH-DSA-256s');
    assert.equal(pqcJson.sigBufferBytes, WORST_CASE_SIG_BYTES);

    const leaseOk = spawnSync(process.execPath, [CLI_PATH, 'lease', '--elapsed', '60', '--json'], { encoding: 'utf8' });
    assert.equal(leaseOk.status, 0);
    assert.equal(JSON.parse(leaseOk.stdout).status, 'OPTIMAL_DISCOVERY_WINDOW');

    const leaseCap = spawnSync(process.execPath, [CLI_PATH, 'lease', '--elapsed', '185', '--json'], { encoding: 'utf8' });
    assert.equal(leaseCap.status, 4);
    assert.equal(JSON.parse(leaseCap.stdout).status, 'CONTEXT_RESET_REQUIRED');

    const relayRes = spawnSync(
      process.execPath,
      [CLI_PATH, 'relay', '--from', 'EMEA', '--hours', '5', '--ledger', tmp.ledgerPath, '--json'],
      { encoding: 'utf8' }
    );
    assert.equal(relayRes.status, 0);
    const relayJson = JSON.parse(relayRes.stdout);
    assert.equal(relayJson.fromRegion, 'EMEA');
    assert.equal(relayJson.toRegion, 'AMER');
  } finally {
    tmp.cleanup();
  }
});

test('R4 & R5: EpochStop idempotency across timestamps, GnomLedger v2 hardening, PQC EBR deferral, and Dual-Lease/TrustGate fail-closed', () => {
  const tmp = createTempPaths('rcpt-v3-r4-r5-');
  try {
    const key = deriveLedgerKey('r4-r5-key');
    const views = createTelemetrySab();
    const gate = new EpochStopAuthority(views, { ledgerPath: tmp.ledgerPath, ledgerKey: key });

    // 1. EpochStopAuthority: identical retry with same idempotencyKey succeeds even with different timestampNs
    const first = gate.dispatchCommand({
      commandType: 'EMERGENCY_STOP',
      intentEpoch: 10,
      idempotencyKey: 'idem-ts-1',
      operatorTier: 3,
      reason: 'drill',
      timestampNs: BASE_TIMESTAMP_NS + 100n,
    });
    assert.equal(first.allowed, true);

    const retry = gate.dispatchCommand({
      commandType: 'EMERGENCY_STOP',
      intentEpoch: 10,
      idempotencyKey: 'idem-ts-1',
      operatorTier: 3,
      reason: 'drill',
      timestampNs: BASE_TIMESTAMP_NS + 99999n,
    });
    assert.equal(retry.allowed, true);
    assert.equal(retry.idempotentReplay, true);

    // FENCE_DENY appends to GnomLedger
    const fenceDeny = gate.dispatchCommand({
      commandType: 'RESET_ESTOP',
      intentEpoch: 9,
      idempotencyKey: 'stale-9',
      operatorTier: 3,
      reason: 'stale',
    });
    assert.equal(fenceDeny.httpStatus, 423);
    assert.equal(fenceDeny.code, 'FENCE_DENY');
    assert.ok(fenceDeny.ledgerBlockHash, 'FENCE_DENY must append block to GnomLedger');
    assert.equal(verifyLedgerFile(tmp.ledgerPath, key).valid, true);
    assert.match(fs.readFileSync(tmp.ledgerPath, 'utf8'), /EPOCH_GATE\.DENIED/);

    // 2. GnomLedger: reject v2 with aadBound: false, truncated authTag, wrong IV length; verify data/gnom-ledger.jsonl
    const env = encryptEnvelopeAes256Gcm({ test: 'aad' }, key, { epoch: 1 });
    assert.throws(
      () => decryptEnvelopeAes256Gcm({ ...env, authTag: Buffer.from(env.authTag, 'base64').subarray(0, 12).toString('base64') }, key, { epoch: 1 }),
      /authTag length/
    );
    assert.throws(
      () => decryptEnvelopeAes256Gcm({ ...env, iv: Buffer.alloc(8).toString('base64') }, key, { epoch: 1 }),
      /IV length/
    );

    const downgradePath = path.join(tmp.dir, 'downgrade-v2.jsonl');
    appendLedgerBlock(downgradePath, 'TEST_EVENT', { a: 1 }, key, { epoch: 1 });
    const block = JSON.parse(fs.readFileSync(downgradePath, 'utf8').trim());
    block.envelope.aadBound = false;
    const { hash: _drop, ...unsigned } = block;
    // Re-sign outer hash to simulate downgrade tampering
    const tampered = { ...unsigned, hash: crypto.createHash('sha256').update(JSON.stringify(unsigned)).digest('hex') };
    fs.writeFileSync(downgradePath, `${JSON.stringify(tampered)}\n`, 'utf8');
    const downgradeCheck = verifyLedgerFile(downgradePath, key);
    assert.equal(downgradeCheck.valid, false);
    assert.match(downgradeCheck.reason, /aadBound/);

    const repoLedger = path.join(PROJECT_ROOT, 'data', 'gnom-ledger.jsonl');
    if (fs.existsSync(repoLedger)) {
      assert.equal(verifyLedgerFile(repoLedger).valid, true);
    }

    // 3. RcuPqcVTable: EBR beginRead/endRead defers zeroization, isolates 49,856B slots, honest hostNativePqc, logs to ledger
    const vtable = new RcuPqcVTable('ML-DSA-65', { ledgerPath: tmp.ledgerPath, ledgerKey: key });
    assert.notEqual(vtable.slots[0].sigBuffer, vtable.slots[1].sigBuffer);
    assert.equal(vtable.slots[0].sigBuffer.byteLength, WORST_CASE_SIG_BYTES);
    assert.equal(vtable.slots[1].sigBuffer.byteLength, WORST_CASE_SIG_BYTES);

    const signed = vtable.signEnvelopeWithActiveSlot({ action: 'attest' });
    assert.equal(signed.hostNativePqc, Boolean(vtable.capabilities.mlDsa65));
    if (!vtable.capabilities.mlDsa65) {
      assert.equal(signed.nativePqcSignature, null);
    }

    const readerGuard = vtable.beginRead();
    const retiredSeedRef = vtable.slots[readerGuard.slotIndex].keySeed;
    assert.ok(retiredSeedRef.some((b) => b !== 0));

    const deferredSwap = vtable.rotateAndSwap('SLH-DSA-256s');
    assert.equal(deferredSwap.retiredZeroized, false);
    assert.equal(deferredSwap.deferredReclamation, true);
    assert.equal(deferredSwap.activeReadersOnRetired, 1);
    assert.ok(retiredSeedRef.some((b) => b !== 0), 'keySeed must NOT be zeroized while active reader holds guard');
    assert.ok(deferredSwap.ledgerBlockHash, 'PQC swap must log to ledgerPath');

    const endRes = vtable.endRead(readerGuard);
    assert.equal(endRes.activeReaders, 0);
    assert.equal(endRes.reclaimedCount, 1);
    assert.equal(retiredSeedRef.every((b) => b === 0), true, 'keySeed must be zeroized once reader exits');
    assert.equal(verifyLedgerFile(tmp.ledgerPath, key).valid, true);

    // 4. Dual-Lease & TrustGate fail-closed on NaN/Infinity/null/-1 and out-of-range inputs
    const relay = new ShiftRelayEngine({ ledgerPath: tmp.ledgerPath, ledgerKey: key });
    for (const badElapsed of [Number.NaN, Number.POSITIVE_INFINITY, null, -1]) {
      const lease = relay.evaluateStudioLease({ elapsedMinutes: badElapsed });
      assert.equal(lease.allowed, false);
      assert.equal(lease.status, 'INVALID_LEASE_INPUT_FAIL_CLOSED');
      assert.equal(lease.token, 'AUTHORITY.FAILED');
    }
    assert.throws(() => relay.createHandoverDigest({ fromRegion: 'APAC', shiftHours: 3 }), RangeError);
    assert.throws(() => relay.createHandoverDigest({ fromRegion: 'APAC', shiftHours: 7 }), RangeError);

    for (const badRisk of [-0.1, 1.5, Number.NaN]) {
      const tg = evaluateTrustGate({ riskScore: badRisk, confidence: 0.9, provenanceTags: ['sab'] });
      assert.equal(tg.decision, 'ESCALATE_HUMAN');
      assert.equal(tg.requiredTier, 3);
      assert.equal(tg.reason, 'INVALID_METRIC_FAIL_CLOSED');
      assert.equal(tg.token, 'AUTHORITY.FAILED');
    }
  } finally {
    tmp.cleanup();
  }
});

test('AI Verification Gates: PCC invariants & Shadow-Mirror blueprint staging fail closed', async () => {
  const validPcc = {
    prefixHash: 'abc123',
    expectedPrefixHash: 'abc123',
    memoryPinned: true,
    tokenInsideMask: true,
    fsmBranchingFactor: 4,
    klDivergence: 0.12,
    transitionLatencyUs: 0.8,
    checkerTriggerRate: 0.1,
    bitmaskCacheSizeMb: 32,
    syntaxErrorDetected: false,
    backlogPct: 5,
    seedDrift: 0,
    vcsScore: 0.95,
    tearingRate: 0,
    jitterMs: 12,
  };
  assert.equal(evaluatePccInvariants(validPcc).decision, 'ALLOW');
  assert.equal(evaluatePccInvariants({ ...validPcc, prefixHash: null }).decision, 'BLOCK');
  assert.equal(evaluatePccInvariants({ ...validPcc, prefixHash: '' }).decision, 'BLOCK');
  assert.equal(evaluatePccInvariants({ ...validPcc, backlogPct: Number.NaN }).decision, 'BLOCK');
  assert.equal(evaluatePccInvariants({ ...validPcc, klDivergence: Number.POSITIVE_INFINITY }).decision, 'BLOCK');
  assert.equal(evaluatePccInvariants({ ...validPcc, transitionLatencyUs: -0.5 }).decision, 'BLOCK');
  assert.equal(evaluatePccInvariants({ ...validPcc, seedDrift: 1 }).decision, 'BLOCK');
  assert.equal(evaluatePccInvariants({ ...validPcc, vcsScore: 0.59 }).decision, 'BLOCK');
  assert.equal(evaluatePccInvariants({ ...validPcc, statusFlags: ESTOP_BITFLAG }).decision, 'BLOCK');
  assert.equal(evaluatePccInvariants({ ...validPcc, estopLatched: true }).decision, 'BLOCK');

  const escalated = evaluatePccInvariants({ ...validPcc, jitterMs: 550 });
  assert.equal(escalated.decision, 'ESCALATE');
  assert.equal(escalated.token, 'AUTHORITY.DEGRADED');

  // Shadow-Mirror unit + HTTP /api/v1/blueprint/validate checks
  const protoDraft = JSON.parse('{"schema":"veklom.workspace.blueprint/v3","__proto__":{"admin":true}}');
  const protoUnit = stageShadowMirrorBlueprint(protoDraft, { epoch: 1410 });
  assert.equal(protoUnit.valid, false);
  assert.equal(protoUnit.reason, 'FORBIDDEN_KEY___PROTO__');

  const nanUnit = stageShadowMirrorBlueprint({ schema: 'veklom.workspace.blueprint/v3', capsules: [{ id: 'c1', kind: 'perimeter', x: Number.NaN, y: 10 }] });
  assert.equal(nanUnit.valid, false);
  assert.equal(nanUnit.reason, 'NON_FINITE_NUMBER');

  const tmp = createTempPaths('rcpt-v3-blueprint-');
  const app = createCommandFactoryServer({ port: 0, ledgerPath: tmp.ledgerPath, receiptPath: tmp.receiptPath });
  const info = await app.start();
  const sdk = new VeklomCommandFactoryClient(info.url);

  try {
    const validBp = await sdk.validateBlueprint({
      blueprint: {
        schema: 'veklom.workspace.blueprint/v3',
        epoch: 1410,
        capsules: [
          { id: 'c1', kind: 'perimeter', x: 10, y: 20 },
          { id: 'c2', kind: 'seqlock', x: 480, y: 20 },
        ],
        wires: [['c1', 'c2']],
      },
    });
    assert.equal(validBp.status, 200);
    assert.equal(validBp.data.valid, true);

    // __proto__ payload via raw JSON string (rejected at schema gate 400 or shadow-mirror 422)
    const protoHttp = await fetch(`${info.url}/api/v1/blueprint/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"blueprint":{"schema":"veklom.workspace.blueprint/v3","__proto__":{"polluted":true}}}',
    });
    assert.ok(protoHttp.status === 400 || protoHttp.status === 422, `Expected 400/422 for __proto__, got ${protoHttp.status}`);
    const protoJson = await protoHttp.json();
    assert.match(JSON.stringify(protoJson), /__proto__/i);

    // Duplicate capsule IDs
    const dupRes = await sdk.validateBlueprint({
      blueprint: {
        schema: 'veklom.workspace.blueprint/v3',
        capsules: [
          { id: 'dup', kind: 'perimeter', x: 10, y: 20 },
          { id: 'dup', kind: 'seqlock', x: 30, y: 40 },
        ],
      },
    });
    assert.equal(dupRes.status, 422);

    // Dangling wire
    const dangleRes = await sdk.validateBlueprint({
      blueprint: {
        schema: 'veklom.workspace.blueprint/v3',
        capsules: [{ id: 'c1', kind: 'perimeter', x: 10, y: 20 }],
        wires: [['c1', 'ghost']],
      },
    });
    assert.equal(dangleRes.status, 422);

    // XSS payload
    const xssRes = await sdk.validateBlueprint({
      blueprint: {
        schema: 'veklom.workspace.blueprint/v3',
        capsules: [{ id: 'c1<script>alert(1)</script>', kind: 'perimeter', x: 10, y: 20 }],
      },
    });
    assert.equal(xssRes.status, 422);

    // > 16 capsules
    const tooMany = Array.from({ length: 17 }, (_, i) => ({ id: `c-${i}`, kind: 'perimeter', x: i * 10, y: 10 }));
    const capRes = await sdk.validateBlueprint({
      blueprint: { schema: 'veklom.workspace.blueprint/v3', capsules: tooMany },
    });
    assert.equal(capRes.status, 422);
  } finally {
    await app.stop();
    tmp.cleanup();
  }
});

test('E2E Live Command Factory (:4140 primary or fallback): E-Stop 423 + reset + PQC swap + Studio lease', async () => {
  assert.equal(assertPortAllowedForCommandFactory(4140).mode, 'primary');

  const tmp = createTempPaths('rcpt-v3-live4140-');
  let app = createCommandFactoryServer({ port: 4140, ledgerPath: tmp.ledgerPath, receiptPath: tmp.receiptPath });
  let info;
  try {
    info = await app.start();
  } catch (err) {
    if (err && err.code === 'EADDRINUSE') {
      app = createCommandFactoryServer({ port: 0, ledgerPath: tmp.ledgerPath, receiptPath: tmp.receiptPath });
      info = await app.start();
    } else {
      tmp.cleanup();
      throw err;
    }
  }

  const sdk = new VeklomCommandFactoryClient(info.url);
  try {
    const ready = await sdk.ready();
    assert.equal(ready.status, 200);
    assert.equal(ready.data.ready, true);

    const estop = await sdk.sendGovernanceCommand({ commandType: 'EMERGENCY_STOP', intentEpoch: 2, operatorTier: 3, reason: 'e2e' });
    assert.equal(estop.status, 200);
    assert.equal(estop.data.latched, true);

    const leaseBlocked = await sdk.evaluateStudioLease({ elapsedMinutes: 30 });
    assert.equal(leaseBlocked.status, 423);

    const pqcBlocked = await sdk.swapPqc({ targetAlgorithm: 'SLH-DSA-256s' });
    assert.equal(pqcBlocked.status, 423);

    const reset = await sdk.sendGovernanceCommand({ commandType: 'RESET_ESTOP', intentEpoch: 3, operatorTier: 3, reason: 'resume' });
    assert.equal(reset.status, 200);
    assert.equal(reset.data.latched, false);

    const pqcSwap = await sdk.swapPqc({ targetAlgorithm: 'SLH-DSA-256s' });
    assert.equal(pqcSwap.status, 200);
    assert.equal(pqcSwap.data.activeProfile, 'SLH-DSA-256s');

    const leaseOk = await sdk.evaluateStudioLease({ elapsedMinutes: 60 });
    assert.equal(leaseOk.status, 200);
    assert.equal(leaseOk.data.status, 'OPTIMAL_DISCOVERY_WINDOW');

    const leaseCapped = await sdk.evaluateStudioLease({ elapsedMinutes: 185 });
    assert.equal(leaseCapped.status, 423);
    assert.equal(leaseCapped.data.status, 'CONTEXT_RESET_REQUIRED');
  } finally {
    await app.stop();
    tmp.cleanup();
  }
});

test('Gate2 Regression 1: Malformed Host header on HTTP and WS upgrade must return HTTP 400 without crashing server', async () => {
  const serverModuleUrl = pathToFileURL(path.join(PROJECT_ROOT, 'src', 'server.mjs')).href;
  const childCode = `
    import { createCommandFactoryServer } from ${JSON.stringify(serverModuleUrl)};
    const app = createCommandFactoryServer({ port: 0 });
    const info = await app.start();
    process.stdout.write(JSON.stringify(info) + '\\n');
  `;
  const child = spawn(process.execPath, ['--input-type=module', '-e', childCode], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (d) => {
    stderr += d.toString();
  });

  try {
    const info = await new Promise((resolve, reject) => {
      let buf = '';
      child.stdout.on('data', (d) => {
        buf += d.toString();
        const nl = buf.indexOf('\n');
        if (nl !== -1) resolve(JSON.parse(buf.slice(0, nl)));
      });
      child.on('error', reject);
      setTimeout(() => reject(new Error('Child server start timeout')), 5000);
    });

    const exitPromise = new Promise((resolve) => child.on('exit', (code, signal) => resolve({ code, signal })));

    const sendRaw = (rawText) =>
      new Promise((resolve) => {
        const sock = net.createConnection({ host: info.host, port: info.port }, () => {
          sock.write(rawText);
        });
        const chunks = [];
        sock.on('data', (c) => chunks.push(c));
        sock.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        sock.on('error', () => resolve(Buffer.concat(chunks).toString('utf8')));
      });

    const httpResp = await sendRaw('GET /healthz HTTP/1.1\r\nHost: bad host:1234\r\nConnection: close\r\n\r\n');
    const exitedAfterHttp = await Promise.race([exitPromise, new Promise((r) => setTimeout(() => r(null), 200))]);
    assert.equal(exitedAfterHttp, null, `Server crashed on malformed HTTP Host header: ${stderr}`);
    assert.match(httpResp, /^HTTP\/1\.1 400\b/, `Expected HTTP 400 on malformed Host, got: ${httpResp.slice(0, 100)}`);

    const wsKey = crypto.randomBytes(16).toString('base64');
    const wsResp = await sendRaw(
      `GET /ws/telemetry HTTP/1.1\r\nHost: bad host:1234\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${wsKey}\r\nSec-WebSocket-Version: 13\r\n\r\n`
    );
    const exitedAfterWs = await Promise.race([exitPromise, new Promise((r) => setTimeout(() => r(null), 200))]);
    assert.equal(exitedAfterWs, null, `Server crashed on malformed WS Host header: ${stderr}`);
    assert.match(wsResp, /^HTTP\/1\.1 400\b/, `Expected HTTP 400 on malformed WS Host, got: ${wsResp.slice(0, 100)}`);
  } finally {
    child.kill();
  }
});

test('Gate2 Regression 2: Oversized POST body (> 64 KiB) must return clean HTTP 413 instead of ECONNRESET', async () => {
  const tmp = createTempPaths('rcpt-v3-reg-413-');
  const app = createCommandFactoryServer({ port: 0, ledgerPath: tmp.ledgerPath, receiptPath: tmp.receiptPath });
  const info = await app.start();
  try {
    const bigBody = JSON.stringify({
      blueprint: { schema: 'veklom.workspace.blueprint/v3', pad: 'x'.repeat(128 * 1024) },
    });
    const rawResp = await new Promise((resolve, reject) => {
      const sock = net.createConnection({ host: info.host, port: info.port }, () => {
        sock.write(
          [
            'POST /api/v1/blueprint/validate HTTP/1.1',
            `Host: ${info.host}:${info.port}`,
            'Content-Type: application/json',
            `Content-Length: ${Buffer.byteLength(bigBody)}`,
            'Connection: close',
            '',
            bigBody,
          ].join('\r\n')
        );
      });
      const chunks = [];
      sock.on('data', (c) => chunks.push(c));
      sock.on('end', () => resolve({ text: Buffer.concat(chunks).toString('utf8'), err: null }));
      sock.on('error', (err) => resolve({ text: Buffer.concat(chunks).toString('utf8'), err: err.code }));
    });
    const statusLine = rawResp.text.split('\r\n')[0] || '';
    const statusCode = Number(statusLine.split(' ')[1] || 0);
    assert.equal(statusCode, 413, `Expected HTTP 413 on oversized POST, got status=${statusCode}, err=${rawResp.err}`);
  } finally {
    await app.stop();
    tmp.cleanup();
  }
});

test('Gate2 Regression 3: Shadow-Mirror blueprint validator rejects dangling wires without capsules and extended XSS vectors', async () => {
  const tmp = createTempPaths('rcpt-v3-reg-bp-');
  const app = createCommandFactoryServer({ port: 0, ledgerPath: tmp.ledgerPath, receiptPath: tmp.receiptPath });
  const info = await app.start();
  try {
    const danglingNoCapsules = await fetch(`${info.url}/api/v1/blueprint/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        blueprint: {
          schema: 'veklom.workspace.blueprint/v3',
          wires: [['c1', 'missing-target']],
        },
      }),
    });
    assert.equal(danglingNoCapsules.status, 422, 'Dangling wires without capsules array must fail with HTTP 422');

    for (const xss of [
      '<img src=x onfocus=alert(1) autofocus>',
      '<details open ontoggle=alert(1)>',
      '<iframe src="data:text/html,<p>xss</p>">',
    ]) {
      const res = await fetch(`${info.url}/api/v1/blueprint/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blueprint: {
            schema: 'veklom.workspace.blueprint/v3',
            capsules: [{ id: xss, kind: 'perimeter', x: 0, y: 0 }],
          },
        }),
      });
      assert.equal(res.status, 422, `Extended XSS vector "${xss}" must fail with HTTP 422`);
    }
  } finally {
    await app.stop();
    tmp.cleanup();
  }
});

test('Gate2 Regression 4: AISS TrustGate fails closed / escalates on negative or anomalous confidenceDistribution', () => {
  const negDist = evaluateTrustGate({
    riskScore: 0.1,
    confidence: 0.95,
    provenanceTags: ['sab:seqlock'],
    confidenceDistribution: [-5, 0, 1],
  });
  assert.equal(negDist.decision, 'ESCALATE_HUMAN');
  assert.equal(negDist.requiredTier, 3);
  assert.equal(negDist.token, 'AUTHORITY.FAILED');

  const lowConfHeavy = evaluateTrustGate({
    riskScore: 0.1,
    confidence: 0.95,
    provenanceTags: ['sab:seqlock'],
    confidenceDistribution: [0.9, 0.05, 0.05],
  });
  assert.equal(lowConfHeavy.decision, 'ESCALATE_HUMAN');
  assert.notEqual(lowConfHeavy.token, 'AUTHORITY.VERIFIED');
});
