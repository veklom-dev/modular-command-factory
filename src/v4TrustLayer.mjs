import crypto from 'node:crypto';
import { canonicalizeRfc8785, sha256Hex } from './gnomLedger.mjs';

/**
 * Veklom Modular Command Factory v4 Trust Layer
 * Zero-dependency Node.js ESM implementation of the software-verifiable v4 specs:
 * - SCITT / COSE Receipt profiles (RFC 9942 / RFC 9943) + VCP ERASURE events
 * - Vaara Decision-Execution Pairs (draft-sirkkavaara-vaara-receipt-15)
 * - Sello Notarized Agents (inverted receiving-service trust boundary)
 * - 2cVM Commitment Manifest validator (honestly reports host TEE availability)
 */

export const COSE_HEADER_RECEIPTS = 394;
export const COSE_HEADER_VDS = 395;
export const COSE_HEADER_VDP = 396;
export const VDS_CCF_LEDGER_SHA256 = 2;
export const VDP_INCLUSION_PROOF = -1;
export const VDP_CONSISTENCY_PROOF = -2;

export function probe2cVmHostCapabilities() {
  return {
    platform: process.platform,
    arch: process.arch,
    amdSevSnp: false,
    firecracker: false,
    wasmtime: false,
    note: 'HOST_UNAVAILABLE_SOFTWARE_MANIFEST_VALIDATION_ONLY',
  };
}

function hashPairHex(leftHex, rightHex) {
  return sha256Hex(`${leftHex}:${rightHex}`);
}

export function buildMerkleTree(leafPayloads) {
  if (!Array.isArray(leafPayloads) || leafPayloads.length === 0) {
    throw new RangeError('Merkle tree requires at least one leaf');
  }
  const leaves = leafPayloads.map((p) => sha256Hex(canonicalizeRfc8785(p)));
  const levels = [leaves];
  let current = leaves;
  while (current.length > 1) {
    const next = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i];
      const right = current[i + 1] ?? left;
      next.push(hashPairHex(left, right));
    }
    levels.push(next);
    current = next;
  }
  return { root: levels[levels.length - 1][0], leaves, levels };
}

export function createScittInclusionReceipt(leafPayloads, leafIndex, metadata = {}) {
  const tree = buildMerkleTree(leafPayloads);
  if (!Number.isInteger(leafIndex) || leafIndex < 0 || leafIndex >= tree.leaves.length) {
    throw new RangeError(`leafIndex out of range: ${leafIndex}`);
  }
  const proof = [];
  let idx = leafIndex;
  for (let level = 0; level < tree.levels.length - 1; level += 1) {
    const nodes = tree.levels[level];
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1;
    const sibling = nodes[siblingIdx] ?? nodes[idx];
    proof.push({ side: isRight ? 'left' : 'right', hash: sibling });
    idx = Math.floor(idx / 2);
  }
  return {
    profile: 'CCF_LEDGER_SHA256',
    headers: {
      [COSE_HEADER_VDS]: VDS_CCF_LEDGER_SHA256,
      [COSE_HEADER_VDP]: {
        [VDP_INCLUSION_PROOF]: proof,
      },
      [COSE_HEADER_RECEIPTS]: {
        leafIndex,
        leafCount: tree.leaves.length,
        root: tree.root,
        internalTransactionHash: sha256Hex(`tx:${leafIndex}:${tree.leaves[leafIndex]}`),
        ...metadata,
      },
    },
    leafHash: tree.leaves[leafIndex],
    root: tree.root,
  };
}

export function verifyScittInclusionReceipt(leafPayload, receipt) {
  if (!receipt || !receipt.headers) return { valid: false, reason: 'MISSING_HEADERS' };
  const vds = receipt.headers[COSE_HEADER_VDS];
  if (vds !== VDS_CCF_LEDGER_SHA256) return { valid: false, reason: 'UNSUPPORTED_VDS' };
  const proof = receipt.headers[COSE_HEADER_VDP]?.[VDP_INCLUSION_PROOF];
  if (!Array.isArray(proof)) return { valid: false, reason: 'MISSING_INCLUSION_PROOF' };

  let current = sha256Hex(canonicalizeRfc8785(leafPayload));
  for (const step of proof) {
    if (!step || typeof step.hash !== 'string' || (step.side !== 'left' && step.side !== 'right')) {
      return { valid: false, reason: 'MALFORMED_PROOF_STEP' };
    }
    current = step.side === 'left'
      ? hashPairHex(step.hash, current)
      : hashPairHex(current, step.hash);
  }
  const valid = current === receipt.root;
  return { valid, computedRoot: current, expectedRoot: receipt.root, reason: valid ? null : 'ROOT_MISMATCH' };
}

export function createVcpErasureEvent(subjectReceiptId, reason = 'GDPR_CRYPTO_SHREDDING', timestampIso = new Date().toISOString()) {
  if (!subjectReceiptId || typeof subjectReceiptId !== 'string') {
    throw new TypeError('subjectReceiptId is required');
  }
  const body = { eventType: 'ERASURE', subjectReceiptId, reason, timestampIso };
  return { ...body, digest: sha256Hex(canonicalizeRfc8785(body)) };
}

export class VaaraReceiptChain {
  constructor() {
    this.seq = 0;
    this.runningCount = 0;
    this.records = [];
  }

  _nextHeader() {
    this.seq += 1;
    this.runningCount += 1;
    return { seq: this.seq, runningCount: this.runningCount };
  }

  recordPair({ decision, outcomeDerived, evidenceRef }) {
    if (!decision || typeof decision !== 'object') {
      throw new TypeError('decision object required');
    }
    if (!outcomeDerived || typeof outcomeDerived !== 'object') {
      throw new TypeError('outcomeDerived object required');
    }
    if (!evidenceRef || typeof evidenceRef.digest !== 'string' || evidenceRef.digest.length < 16) {
      throw new TypeError('evidenceRef.digest required');
    }

    const decisionBody = {
      kind: 'decision',
      profile: 'jcs-rfc8785',
      completeness: this._nextHeader(),
      decision,
      evidenceRef,
    };
    const decisionDigest = sha256Hex(canonicalizeRfc8785(decisionBody));
    const decisionReceipt = { ...decisionBody, digest: decisionDigest };

    const executionBody = {
      kind: 'execution',
      profile: 'jcs-rfc8785',
      completeness: this._nextHeader(),
      backLink: decisionDigest,
      outcomeDerived,
      evidenceRef,
    };
    const executionDigest = sha256Hex(canonicalizeRfc8785(executionBody));
    const executionReceipt = { ...executionBody, digest: executionDigest };

    this.records.push(decisionReceipt, executionReceipt);
    return { decisionReceipt, executionReceipt };
  }

  verifyAll() {
    let expectedSeq = 0;
    let expectedCount = 0;
    let lastDecisionDigest = null;

    for (const rec of this.records) {
      expectedSeq += 1;
      expectedCount += 1;
      if (!rec.completeness || rec.completeness.seq !== expectedSeq || rec.completeness.runningCount !== expectedCount) {
        return { valid: false, reason: 'COMPLETENESS_GAP', seq: expectedSeq };
      }
      const { digest, ...body } = rec;
      const recomputed = sha256Hex(canonicalizeRfc8785(body));
      if (recomputed !== digest) {
        return { valid: false, reason: 'DIGEST_MISMATCH', seq: expectedSeq };
      }
      if (rec.kind === 'decision') {
        lastDecisionDigest = digest;
      } else if (rec.kind === 'execution') {
        if (!lastDecisionDigest || rec.backLink !== lastDecisionDigest) {
          return { valid: false, reason: 'BROKEN_BACKLINK', seq: expectedSeq };
        }
        lastDecisionDigest = null;
      } else {
        return { valid: false, reason: 'UNKNOWN_KIND', seq: expectedSeq };
      }
    }
    return { valid: true, recordCount: this.records.length, seq: expectedSeq };
  }
}

export function createSelloNotarizedReceipt({ tokenBytes, ownerHpkePk, servicePayload, servicePrivateKeyPem }) {
  if (!Buffer.isBuffer(tokenBytes) && typeof tokenBytes !== 'string') {
    throw new TypeError('tokenBytes must be a Buffer or string');
  }
  if (!ownerHpkePk || typeof ownerHpkePk !== 'string') {
    throw new TypeError('ownerHpkePk is required');
  }
  const tokenRef = crypto.createHash('sha256').update(tokenBytes).digest('hex');
  const statement = {
    protocol: 'SELLO_NOTARIZED_RECEIPT_V1',
    sello_token_ref: tokenRef,
    owner_hpke_pk: ownerHpkePk,
    payload: servicePayload,
  };
  const canonical = canonicalizeRfc8785(statement);
  const signature = crypto.sign(null, Buffer.from(canonical, 'utf8'), servicePrivateKeyPem).toString('base64');
  return { statement, signature, algorithm: 'Ed25519' };
}

export function verifySelloNotarizedReceipt(envelope, servicePublicKeyPem) {
  if (!envelope || !envelope.statement || !envelope.signature) {
    return { valid: false, reason: 'MALFORMED_ENVELOPE' };
  }
  const canonical = canonicalizeRfc8785(envelope.statement);
  const valid = crypto.verify(
    null,
    Buffer.from(canonical, 'utf8'),
    servicePublicKeyPem,
    Buffer.from(envelope.signature, 'base64'),
  );
  return { valid, tokenRef: envelope.statement.sello_token_ref, reason: valid ? null : 'SIGNATURE_INVALID' };
}

export function validate2cVmCommitmentManifest(manifest) {
  const requiredSections = ['lock', 'attestation', 'application'];
  if (!manifest || typeof manifest !== 'object') {
    return { valid: false, reason: 'MANIFEST_NOT_OBJECT', hostCapabilities: probe2cVmHostCapabilities() };
  }
  for (const key of requiredSections) {
    if (!manifest[key] || typeof manifest[key] !== 'object') {
      return { valid: false, reason: `MISSING_SECTION_${key.toUpperCase()}`, hostCapabilities: probe2cVmHostCapabilities() };
    }
  }
  if (!manifest.attestation.nonce || !manifest.attestation.pkSigning) {
    return { valid: false, reason: 'MISSING_ATTESTATION_NONCE_OR_PK', hostCapabilities: probe2cVmHostCapabilities() };
  }
  const reportDataBinding = `${sha256Hex(String(manifest.attestation.nonce))}|${sha256Hex(String(manifest.attestation.pkSigning))}`;
  return {
    valid: true,
    reportDataBinding,
    manifestDigest: sha256Hex(canonicalizeRfc8785(manifest)),
    hostCapabilities: probe2cVmHostCapabilities(),
  };
}
