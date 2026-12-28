import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  COSE_HEADER_VDP,
  VDP_INCLUSION_PROOF,
  VaaraReceiptChain,
  createScittInclusionReceipt,
  createSelloNotarizedReceipt,
  probe2cVmHostCapabilities,
  validate2cVmCommitmentManifest,
  verifyScittInclusionReceipt,
  verifySelloNotarizedReceipt,
} from '../src/v4TrustLayer.mjs';
import { routeEdgePqcOperation } from '../src/edgePqcPolicy.mjs';

test('FALSIFY-01: SCITT Merkle proof rejects flipped sibling side, truncated proof, and unsupported VDS', () => {
  const leaves = [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }];
  const receipt = createScittInclusionReceipt(leaves, 2);

  // Flipped left/right side
  const flipped = structuredClone(receipt);
  const step = flipped.headers[COSE_HEADER_VDP][VDP_INCLUSION_PROOF][0];
  step.side = step.side === 'left' ? 'right' : 'left';
  assert.equal(verifyScittInclusionReceipt(leaves[2], flipped).valid, false);

  // Truncated proof
  const truncated = structuredClone(receipt);
  truncated.headers[COSE_HEADER_VDP][VDP_INCLUSION_PROOF].pop();
  assert.equal(verifyScittInclusionReceipt(leaves[2], truncated).valid, false);

  // Unsupported VDS profile
  const badVds = structuredClone(receipt);
  badVds.headers[395] = 999;
  assert.equal(verifyScittInclusionReceipt(leaves[2], badVds).reason, 'UNSUPPORTED_VDS');
});

test('FALSIFY-02: Vaara chain rejects missing evidenceRef.digest, swapped pair order, and mutated outcomeDerived', () => {
  const chain = new VaaraReceiptChain();
  assert.throws(
    () => chain.recordPair({ decision: { a: 1 }, outcomeDerived: { b: 2 }, evidenceRef: { digest: 'short' } }),
    /evidenceRef\.digest required/,
  );

  chain.recordPair({
    decision: { action: 'allow' },
    outcomeDerived: { status: 200 },
    evidenceRef: { digest: 'f'.repeat(64) },
  });

  // Mutated outcomeDerived without recomputing digest
  chain.records[1].outcomeDerived.status = 500;
  assert.equal(chain.verifyAll().reason, 'DIGEST_MISMATCH');
  chain.records[1].outcomeDerived.status = 200;
  assert.equal(chain.verifyAll().valid, true);

  // Swapped pair order (execution before decision)
  chain.records.reverse();
  assert.equal(chain.verifyAll().valid, false);
});

test('FALSIFY-03: Sello receipt rejects cross-key forgery and malformed envelopes', () => {
  const k1 = crypto.generateKeyPairSync('ed25519');
  const k2 = crypto.generateKeyPairSync('ed25519');
  const env = createSelloNotarizedReceipt({
    tokenBytes: Buffer.from('session-token-1'),
    ownerHpkePk: 'owner-pk-1',
    servicePayload: { ok: true },
    servicePrivateKeyPem: k1.privateKey.export({ type: 'pkcs8', format: 'pem' }),
  });
  assert.equal(
    verifySelloNotarizedReceipt(env, k2.publicKey.export({ type: 'spki', format: 'pem' })).valid,
    false,
  );
  assert.equal(verifySelloNotarizedReceipt(null, k1.publicKey.export({ type: 'spki', format: 'pem' })).valid, false);
});

test('FALSIFY-04: 2cVM manifest rejects missing nonce/pkSigning and never claims fake host TEE', () => {
  const res = validate2cVmCommitmentManifest({ lock: {}, attestation: { nonce: 'only-nonce' }, application: {} });
  assert.equal(res.valid, false);
  assert.equal(res.reason, 'MISSING_ATTESTATION_NONCE_OR_PK');
  const caps = probe2cVmHostCapabilities();
  assert.equal(caps.amdSevSnp || caps.firecracker || caps.wasmtime, false);
});

test('FALSIFY-05: Every high-variance or slow edge primitive is blocked on real-time control loop', () => {
  for (const prim of ['ECDH-P256', 'ML-DSA-44', 'ML-DSA-65', 'ML-DSA-87']) {
    const res = routeEdgePqcOperation({ primitive: prim, executionPlane: 'real_time_control_loop' });
    assert.equal(res.allowed, false, `${prim} must be rejected on real-time control loop`);
    assert.equal(res.code, 'EDGE_REALTIME_STALL_REJECTED');
  }
});
