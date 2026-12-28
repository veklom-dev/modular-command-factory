import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Strict RFC 8785 (JSON Canonicalization Scheme / JCS) serializer:
 * - UTF-16 code-unit lexicographic key sorting (never localeCompare)
 * - Zero whitespace
 * - ECMAScript finite number normalization (-0 -> 0; NaN/Infinity fail closed)
 * - Deterministic UTF-8 output without Byte Order Mark (BOM)
 * - BigInt encoded as canonical decimal string
 */
function utf16CodeUnitCompare(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function canonicalizeRfc8785(value) {
  if (value === null || value === undefined) return 'null';
  const type = typeof value;
  if (type === 'bigint') return JSON.stringify(value.toString());
  if (type === 'boolean' || type === 'string') {
    return JSON.stringify(value);
  }
  if (type === 'number') {
    if (!Number.isFinite(value)) {
      throw new RangeError(`RFC 8785 rejects non-finite number: ${String(value)}`);
    }
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalizeRfc8785(item))).join(',')}]`;
  }
  if (type === 'object') {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined && typeof value[k] !== 'function' && typeof value[k] !== 'symbol')
      .sort(utf16CodeUnitCompare);
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalizeRfc8785(value[k])}`).join(',')}}`;
  }
  return 'null';
}

export function sha256Hex(input) {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export function deriveLedgerKey(seedOrEnv = process.env.VEKLOM_LEDGER_KEY || 'veklom-rcpt-1410-local-key-material') {
  return crypto.createHash('sha256').update(String(seedOrEnv), 'utf8').digest();
}

/**
 * AES-256-GCM authenticated encryption binding Associated Authenticated Data (AAD)
 * so Tag_GCM = GHASH_H(A, C) XOR E_K(J_0) fails if either ciphertext OR header metadata is altered.
 */
export function encryptEnvelopeAes256Gcm(payloadObj, keyBuffer, aadObj = null) {
  if (!Buffer.isBuffer(keyBuffer) || keyBuffer.length !== 32) {
    throw new TypeError('AES-256-GCM requires a 32-byte Buffer key');
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuffer, iv, { authTagLength: 16 });
  let aadCanonical = null;
  if (aadObj !== null && aadObj !== undefined) {
    aadCanonical = canonicalizeRfc8785(aadObj);
    cipher.setAAD(Buffer.from(aadCanonical, 'utf8'));
  }
  const plaintext = canonicalizeRfc8785(payloadObj);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    alg: 'AES-256-GCM',
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: ciphertext.toString('base64'),
    aadBound: aadCanonical !== null,
  };
}

export function decryptEnvelopeAes256Gcm(envelope, keyBuffer, aadObj = null) {
  if (!Buffer.isBuffer(keyBuffer) || keyBuffer.length !== 32) {
    throw new TypeError('AES-256-GCM requires a 32-byte Buffer key');
  }
  if (
    !envelope ||
    envelope.alg !== 'AES-256-GCM' ||
    typeof envelope.iv !== 'string' ||
    typeof envelope.authTag !== 'string' ||
    typeof envelope.ciphertext !== 'string'
  ) {
    throw new Error('Invalid AES-256-GCM envelope');
  }
  const iv = Buffer.from(envelope.iv, 'base64');
  const authTag = Buffer.from(envelope.authTag, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
  if (iv.length !== 12) {
    throw new Error(`Invalid AES-256-GCM IV length: expected 12 bytes, got ${iv.length}`);
  }
  if (authTag.length !== 16) {
    throw new Error(`Invalid AES-256-GCM authTag length: expected 16 bytes, got ${authTag.length}`);
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuffer, iv, { authTagLength: 16 });
  if (envelope.aadBound) {
    if (aadObj === null || aadObj === undefined) {
      throw new Error('Missing required AAD for AES-256-GCM envelope verification');
    }
    decipher.setAAD(Buffer.from(canonicalizeRfc8785(aadObj), 'utf8'));
  }
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return JSON.parse(plaintext);
}

export function appendLedgerBlock(ledgerPath, eventType, payloadObj, keyBuffer = deriveLedgerKey(), { epoch = 1410 } = {}) {
  fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
  let prevHash = '0'.repeat(64);
  let blockIndex = 0;
  if (fs.existsSync(ledgerPath)) {
    const raw = fs.readFileSync(ledgerPath, 'utf8').trim();
    if (raw.length > 0) {
      const lines = raw.split(/\r?\n/).filter(Boolean);
      if (lines.length > 0) {
        const last = JSON.parse(lines[lines.length - 1]);
        prevHash = last.hash;
        blockIndex = last.blockIndex + 1;
      }
    }
  }

  const timestamp = new Date().toISOString();
  const aad = { blockIndex, epoch, eventType, prevHash, timestamp };
  const envelope = encryptEnvelopeAes256Gcm(payloadObj, keyBuffer, aad);
  const unsignedBlock = {
    schema: 'veklom.gnomledger.block/v2',
    blockIndex,
    epoch,
    timestamp,
    eventType,
    prevHash,
    payloadSha256: sha256Hex(canonicalizeRfc8785(payloadObj)),
    envelope,
  };
  const canonical = canonicalizeRfc8785(unsignedBlock);
  const hash = sha256Hex(canonical);
  const block = { ...unsignedBlock, hash };

  fs.appendFileSync(ledgerPath, `${JSON.stringify(block)}\n`, 'utf8');
  return block;
}

export function verifyLedgerFile(ledgerPath, keyBuffer = deriveLedgerKey()) {
  if (!fs.existsSync(ledgerPath)) {
    return { valid: false, blocks: 0, reason: `Ledger file not found: ${ledgerPath}` };
  }
  const raw = fs.readFileSync(ledgerPath, 'utf8').trim();
  if (!raw) {
    return { valid: false, blocks: 0, reason: 'Ledger file is empty' };
  }
  const lines = raw.split(/\r?\n/).filter(Boolean);
  let expectedPrevHash = '0'.repeat(64);

  for (let i = 0; i < lines.length; i += 1) {
    let block;
    try {
      block = JSON.parse(lines[i]);
    } catch (err) {
      return { valid: false, blocks: i, reason: `Invalid JSON at line ${i + 1}: ${err.message}` };
    }
    if (block.blockIndex !== i) {
      return { valid: false, blocks: i, reason: `Block index mismatch at line ${i + 1}` };
    }
    if (block.prevHash !== expectedPrevHash) {
      return { valid: false, blocks: i, reason: `Broken prevHash chain at block ${i}` };
    }
    if (block.schema !== 'veklom.gnomledger.block/v1' && block.schema !== 'veklom.gnomledger.block/v2') {
      return { valid: false, blocks: i, reason: `Unsupported schema at block ${i}: ${String(block.schema)}` };
    }
    if (block.schema === 'veklom.gnomledger.block/v2' && block.envelope?.aadBound !== true) {
      return { valid: false, blocks: i, reason: `v2 block ${i} missing mandatory aadBound === true` };
    }
    const { hash, ...unsignedBlock } = block;
    const recomputedHash = sha256Hex(canonicalizeRfc8785(unsignedBlock));
    if (recomputedHash !== hash) {
      return { valid: false, blocks: i, reason: `Hash mismatch at block ${i}` };
    }
    try {
      const aad =
        block.schema === 'veklom.gnomledger.block/v2' || block.envelope?.aadBound
          ? {
              blockIndex: block.blockIndex,
              epoch: block.epoch,
              eventType: block.eventType,
              prevHash: block.prevHash,
              timestamp: block.timestamp,
            }
          : null;
      const decrypted = decryptEnvelopeAes256Gcm(block.envelope, keyBuffer, aad);
      const recomputedPayloadHash = sha256Hex(canonicalizeRfc8785(decrypted));
      if (recomputedPayloadHash !== block.payloadSha256) {
        return { valid: false, blocks: i, reason: `Payload digest mismatch at block ${i}` };
      }
    } catch (err) {
      return { valid: false, blocks: i, reason: `AES-256-GCM authTag/AAD failure at block ${i}: ${err.message}` };
    }
    expectedPrevHash = hash;
  }

  return {
    valid: true,
    blocks: lines.length,
    headHash: expectedPrevHash,
  };
}
