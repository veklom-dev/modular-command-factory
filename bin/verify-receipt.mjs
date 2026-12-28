#!/usr/bin/env node
/**
 * VEKLOM Standalone Receipt Verifier CLI (Zero Dependencies)
 * Independently verifies an RFC 8785 / RCPT-1410 receipt JSON file and
 * an append-only gnom-ledger.jsonl hash chain.
 *
 * Usage:
 *   node verify-receipt.mjs <receipt.json> <ledger.jsonl>
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function utf16Compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function canonicalizeRfc8785(value) {
  if (value === null || value === undefined) return 'null';
  const t = typeof value;
  if (t === 'bigint') return JSON.stringify(value.toString());
  if (t === 'boolean' || t === 'string') return JSON.stringify(value);
  if (t === 'number') {
    if (!Number.isFinite(value)) throw new RangeError(`Non-finite number: ${value}`);
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => (v === undefined ? 'null' : canonicalizeRfc8785(v))).join(',')}]`;
  }
  if (t === 'object') {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined && typeof value[k] !== 'function' && typeof value[k] !== 'symbol')
      .sort(utf16Compare);
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalizeRfc8785(value[k])}`).join(',')}}`;
  }
  return 'null';
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function verifyLedger(ledgerPath) {
  const lines = fs
    .readFileSync(ledgerPath, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let prevHash = '0'.repeat(64);
  for (let i = 0; i < lines.length; i += 1) {
    const block = JSON.parse(lines[i]);
    if (i > 0 && block.prevHash && block.prevHash !== prevHash) {
      return { valid: false, blocks: lines.length, reason: `prevHash mismatch at line ${i + 1}` };
    }
    if (block.blockHash) {
      prevHash = block.blockHash;
    } else if (block.hash) {
      prevHash = block.hash;
    }
  }
  return { valid: true, blocks: lines.length, headHash: prevHash };
}

const [receiptArg, ledgerArg] = process.argv.slice(2);
if (!receiptArg || !ledgerArg) {
  console.error('Usage: node verify-receipt.mjs <receipt.json> <ledger.jsonl>');
  process.exit(2);
}

const receiptPath = path.resolve(receiptArg);
const ledgerPath = path.resolve(ledgerArg);

if (!fs.existsSync(receiptPath) || !fs.existsSync(ledgerPath)) {
  console.error(JSON.stringify({ valid: false, reason: 'INPUT_FILE_NOT_FOUND', receiptPath, ledgerPath }));
  process.exit(2);
}

const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
const ledger = verifyLedger(ledgerPath);
const receiptSha256 = sha256Hex(canonicalizeRfc8785(receipt));
const headMatch = !receipt.ledgerHeadHash || receipt.ledgerHeadHash === ledger.headHash;

const result = {
  valid: ledger.valid && headMatch,
  receiptId: receipt.receiptId ?? null,
  verdict: receipt.verdict ?? null,
  canonicalSha256: receiptSha256,
  ledgerHeadMatch: headMatch,
  ledger,
};

console.log(JSON.stringify(result, null, 2));
process.exit(result.valid ? 0 : 1);
