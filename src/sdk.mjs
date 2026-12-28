import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';

const RETRYABLE_HTTP_STATUS = new Set([429, 502, 503, 504]);
const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeClientWsFrame(opcode, payloadBuf = Buffer.alloc(0)) {
  const len = payloadBuf.length;
  const maskKey = crypto.randomBytes(4);
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 0x80 | len;
  } else if (len <= 0xffff) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  const masked = Buffer.allocUnsafe(len);
  for (let i = 0; i < len; i += 1) {
    masked[i] = payloadBuf[i] ^ maskKey[i & 3];
  }
  return Buffer.concat([header, maskKey, masked]);
}

function sleepWithJitter(attempt, baseMs = 25) {
  const exp = baseMs * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * baseMs);
  return new Promise((resolve) => setTimeout(resolve, exp + jitter));
}

/**
 * Typed ESM SDK Client for Veklom Modular Command Factory v3.
 * Wraps the exact canonical /api/v1/* + /ws/telemetry contract with idempotency keys,
 * constrained retry-with-jitter, and canonical error envelopes.
 */
export class VeklomCommandFactoryClient {
  constructor(baseUrl = 'http://127.0.0.1:4140', { timeoutMs = 5000, maxRetries = 2 } = {}) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.timeoutMs = timeoutMs;
    this.maxRetries = Math.max(0, maxRetries);
  }

  async #request(method, route, body = null, { idempotencyKey = null, retries = this.maxRetries } = {}) {
    const resolvedKey = idempotencyKey || (body && typeof body === 'object' ? body.idempotencyKey : null);
    const canRetry = method === 'GET' || method === 'HEAD' || Boolean(resolvedKey);
    const maxAttempts = canRetry ? retries + 1 : 1;

    let lastErr = null;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const headers = {};
        if (body !== null && body !== undefined) {
          headers['Content-Type'] = 'application/json';
        }
        if (resolvedKey) {
          headers['Idempotency-Key'] = String(resolvedKey);
        }
        const res = await fetch(`${this.baseUrl}${route}`, {
          method,
          headers: Object.keys(headers).length > 0 ? headers : undefined,
          body: body !== null && body !== undefined ? JSON.stringify(body) : undefined,
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        const data = await res.json().catch(() => ({}));
        if (canRetry && RETRYABLE_HTTP_STATUS.has(res.status) && attempt + 1 < maxAttempts) {
          await sleepWithJitter(attempt);
          continue;
        }
        return { status: res.status, ok: res.ok, headers: Object.fromEntries(res.headers.entries()), data };
      } catch (err) {
        lastErr = err;
        if (!canRetry || attempt + 1 >= maxAttempts) {
          throw err;
        }
        await sleepWithJitter(attempt);
      }
    }
    throw lastErr;
  }

  health() {
    return this.#request('GET', '/healthz');
  }

  ready() {
    return this.#request('GET', '/readyz');
  }

  getSpec() {
    return this.#request('GET', '/api/spec');
  }

  getPortRegistry() {
    return this.#request('GET', '/api/v1/system/ports');
  }

  getAgentManifest() {
    return this.#request('GET', '/.well-known/agent.json');
  }

  getMcpManifest() {
    return this.#request('GET', '/.well-known/mcp.json');
  }

  async getLlmsTxt() {
    const res = await fetch(`${this.baseUrl}/llms.txt`, { signal: AbortSignal.timeout(this.timeoutMs) });
    return { status: res.status, ok: res.ok, text: await res.text() };
  }

  getTelemetrySnapshot() {
    return this.#request('GET', '/api/v1/telemetry/snapshot');
  }

  sendGovernanceCommand({
    commandType,
    intentEpoch,
    idempotencyKey = `sdk-${crypto.randomUUID()}`,
    operatorId = 'sdk-operator',
    operatorTier = 3,
    reason = 'SDK command',
  }) {
    return this.#request(
      'POST',
      '/api/v1/governance/command',
      {
        commandType,
        intentEpoch,
        idempotencyKey,
        operatorId,
        operatorTier,
        reason,
      },
      { idempotencyKey }
    );
  }

  verifyLedger() {
    return this.#request('GET', '/api/v1/ledger/verify');
  }

  issueVdr(payload) {
    return this.#request('POST', '/api/v1/aiss/vdr', payload);
  }

  listVdrs() {
    return this.#request('GET', '/api/v1/aiss/vdrs');
  }

  getWorkforceState() {
    return this.#request('GET', '/api/v1/workforce/state');
  }

  certifyOperator(payload) {
    return this.#request('POST', '/api/v1/workforce/certify', payload);
  }

  createRelayHandover(payload) {
    return this.#request('POST', '/api/v1/workforce/handover', payload);
  }

  evaluateStudioLease(payload) {
    return this.#request('POST', '/api/v1/workforce/studio-lease', payload);
  }

  evaluateTransport(payload) {
    return this.#request('POST', '/api/v1/transport/evaluate', payload);
  }

  submitGasIntake(payload) {
    return this.#request('POST', '/api/v1/transport/gas-intake', payload);
  }

  submitCqcProbe(payload) {
    return this.#request('POST', '/api/v1/transport/cqc-probe', payload);
  }

  getPqcStatus() {
    return this.#request('GET', '/api/v1/pqc/status');
  }

  swapPqc(payload) {
    return this.#request('POST', '/api/v1/pqc/swap', payload);
  }

  validateBlueprint(payload) {
    return this.#request('POST', '/api/v1/blueprint/validate', payload);
  }

  perturbRuntime() {
    return this.#request('POST', '/api/v1/runtime/perturb');
  }

  connectTelemetrySse({ sinceSeq = null, onEvent = () => {}, onError = () => {}, signal = null } = {}) {
    const controller = new AbortController();
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
    const headers = { Accept: 'text/event-stream' };
    if (sinceSeq !== null && sinceSeq !== undefined) {
      headers['Last-Event-ID'] = String(sinceSeq);
    }

    const done = (async () => {
      try {
        const res = await fetch(`${this.baseUrl}/api/v1/telemetry/stream`, {
          headers,
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          throw new Error(`SSE connection failed with HTTP ${res.status}`);
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        while (true) {
          const { value, done: streamDone } = await reader.read();
          if (streamDone) break;
          buf += decoder.decode(value, { stream: true });
          let sepIdx;
          while ((sepIdx = buf.indexOf('\n\n')) !== -1) {
            const rawBlock = buf.slice(0, sepIdx);
            buf = buf.slice(sepIdx + 2);
            if (!rawBlock || rawBlock.startsWith(':')) continue;
            let id = null;
            let event = 'message';
            const dataLines = [];
            for (const line of rawBlock.split(/\r?\n/)) {
              if (line.startsWith('id:')) id = line.slice(3).trim();
              else if (line.startsWith('event:')) event = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
            }
            if (dataLines.length > 0) {
              const rawData = dataLines.join('\n');
              let parsed = rawData;
              try {
                parsed = JSON.parse(rawData);
              } catch {
                // Keep raw text if not JSON
              }
              onEvent({ id, event, data: parsed });
            }
          }
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          onError(err);
        }
      }
    })();

    return {
      close: () => controller.abort(),
      done,
    };
  }

  connectTelemetryWebSocket({
    sinceSeq = null,
    origin = null,
    onMessage = () => {},
    onOpen = () => {},
    onClose = () => {},
    onError = () => {},
  } = {}) {
    const parsed = new URL(this.baseUrl);
    const isTls = parsed.protocol === 'https:';
    const transport = isTls ? https : http;
    const wsKey = crypto.randomBytes(16).toString('base64');
    const expectedAccept = crypto.createHash('sha1').update(`${wsKey}${WS_MAGIC_GUID}`, 'utf8').digest('base64');
    const query = sinceSeq !== null && sinceSeq !== undefined ? `?sinceSeq=${encodeURIComponent(String(sinceSeq))}` : '';

    const headers = {
      Upgrade: 'websocket',
      Connection: 'Upgrade',
      'Sec-WebSocket-Key': wsKey,
      'Sec-WebSocket-Version': '13',
    };
    if (origin) headers.Origin = origin;

    const req = transport.request({
      hostname: parsed.hostname,
      port: parsed.port || (isTls ? 443 : 80),
      path: `/ws/telemetry${query}`,
      method: 'GET',
      headers,
    });

    let activeSocket = null;
    let closed = false;

    req.on('upgrade', (res, socket, head) => {
      if (res.headers['sec-websocket-accept'] !== expectedAccept) {
        socket.destroy();
        onError(new Error('Invalid Sec-WebSocket-Accept header'));
        return;
      }
      activeSocket = socket;
      let buf = head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0);
      onOpen({ statusCode: res.statusCode, headers: res.headers });

      const processBuffer = () => {
        while (buf.length >= 2) {
          const b0 = buf[0];
          const b1 = buf[1];
          const opcode = b0 & 0x0f;
          let len = b1 & 0x7f;
          let offset = 2;
          if (len === 126) {
            if (buf.length < 4) return;
            len = buf.readUInt16BE(2);
            offset = 4;
          } else if (len === 127) {
            if (buf.length < 10) return;
            len = Number(buf.readBigUInt64BE(2));
            offset = 10;
          }
          if (buf.length < offset + len) return;
          const payload = buf.subarray(offset, offset + len);
          buf = buf.subarray(offset + len);

          if (opcode === 0x8) {
            const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
            closed = true;
            socket.end();
            onClose({ code });
            return;
          }
          if (opcode === 0x9) {
            if (socket.writable && !socket.destroyed) {
              socket.write(encodeClientWsFrame(0xA, payload.subarray(0, 125)));
            }
          } else if (opcode === 0x1) {
            const text = payload.toString('utf8');
            try {
              onMessage(JSON.parse(text));
            } catch {
              onMessage(text);
            }
          }
        }
      };

      processBuffer();
      socket.on('data', (chunk) => {
        buf = buf.length === 0 ? chunk : Buffer.concat([buf, chunk]);
        processBuffer();
      });
      socket.on('close', () => {
        if (!closed) {
          closed = true;
          onClose({ code: 1006 });
        }
      });
      socket.on('error', (err) => onError(err));
    });

    req.on('response', (res) => {
      onError(new Error(`WebSocket upgrade rejected with HTTP ${res.statusCode}`));
      res.resume();
    });

    req.on('error', (err) => onError(err));
    req.end();

    return {
      sendJson: (obj) => {
        if (activeSocket && activeSocket.writable && !activeSocket.destroyed) {
          activeSocket.write(encodeClientWsFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8')));
        }
      },
      ping: (text = 'sdk-ping') => {
        if (activeSocket && activeSocket.writable && !activeSocket.destroyed) {
          activeSocket.write(encodeClientWsFrame(0x9, Buffer.from(text, 'utf8')));
        }
      },
      close: (code = 1000) => {
        if (closed) return;
        closed = true;
        if (activeSocket && activeSocket.writable && !activeSocket.destroyed) {
          const p = Buffer.alloc(2);
          p.writeUInt16BE(code, 0);
          activeSocket.end(encodeClientWsFrame(0x8, p));
        } else {
          req.destroy();
        }
      },
    };
  }
}
