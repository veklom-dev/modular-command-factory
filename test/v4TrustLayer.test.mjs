import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  COSE_HEADER_RECEIPTS,
  COSE_HEADER_VDS,
  VDS_CCF_LEDGER_SHA256,
  VaaraReceiptChain,
  createScittInclusionReceipt,
  createSelloNotarizedReceipt,
  createVcpErasureEvent,
  probe2cVmHostCapabilities,
  validate2cVmCommitmentManifest,
  verifyScittInclusionReceipt,
  verifySelloNotarizedReceipt,
} from '../src/v4TrustLayer.mjs';

test('v4 SCITT/COSE receipt builds valid Merkle inclusion proof and rejects tampering', () => {
  const leaves = [{ id: 1, action: 'init' }, { id: 2, action: 'eval' }, { id: 3, action: 'seal' }];
  const receipt = createScittInclusionReceipt(leaves, 1, { epoch: 1410 });
  assert.equal(receipt.headers[COSE_HEADER_VDS], VDS_CCF_LEDGER_SHA256);
  assert.equal(receipt.headers[COSE_HEADER_RECEIPTS].leafCount, 3);

  const ok = verifyScittInclusionReceipt(leaves[1], receipt);
  assert.equal(ok.valid, true);

  const tampered = verifyScittInclusionReceipt({ id: 2, action: 'forged' }, receipt);
  assert.equal(tampered.valid, false);
  assert.equal(tampered.reason, 'ROOT_MISMATCH');

  const erasure = createVcpErasureEvent('rcpt-1410-leaf-1');
  assert.equal(erasure.eventType, 'ERASURE');
  assert.equal(erasure.digest.length, 64);
});

test('v4 Vaara decision-execution pair enforces backLink and completeness contiguity', () => {
  const chain = new VaaraReceiptChain();
  chain.recordPair({
    decision: { action: 'allow', role: 'Operator' },
    outcomeDerived: { httpStatus: 200, bytesWritten: 64 },
    evidenceRef: { digest: 'a'.repeat(64) },
  });
  assert.equal(chain.verifyAll().valid, true);

  // Tamper with backLink -> fail closed
  const orig = chain.records[1].backLink;
  chain.records[1].backLink = '0'.repeat(64);
  assert.equal(chain.verifyAll().valid, false);
  chain.records[1].backLink = orig;

  // Drop first record -> completeness gap caught
  chain.records.shift();
  const gap = chain.verifyAll();
  assert.equal(gap.valid, false);
  assert.equal(gap.reason, 'COMPLETENESS_GAP');
});

test('v4 Sello notarized receipt binds sello_token_ref with Ed25519 signature', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' });
  const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' });

  const envelope = createSelloNotarizedReceipt({
    tokenBytes: 'tok-xyz-123',
    ownerHpkePk: 'hpke-pk-demo',
    servicePayload: { tool: 'telemetry_snapshot', ok: true },
    servicePrivateKeyPem: privPem,
  });
  assert.equal(verifySelloNotarizedReceipt(envelope, pubPem).valid, true);

  const forged = { ...envelope, statement: { ...envelope.statement, owner_hpke_pk: 'attacker-pk' } };
  assert.equal(verifySelloNotarizedReceipt(forged, pubPem).valid, false);
});

test('v4 2cVM Commitment Manifest validates binding and reports honest host capabilities', () => {
  const caps = probe2cVmHostCapabilities();
  assert.equal(caps.amdSevSnp, false);
  assert.equal(caps.firecracker, false);
  assert.equal(caps.wasmtime, false);

  const bad = validate2cVmCommitmentManifest({ lock: {}, attestation: {} });
  assert.equal(bad.valid, false);

  const good = validate2cVmCommitmentManifest({
    lock: { immutable: true },
    attestation: { nonce: 'n-001', pkSigning: 'pk-001' },
    application: { wasiImports: ['wasi:io/poll'] },
  });
  assert.equal(good.valid, true);
  assert.equal(good.reportDataBinding.split('|').length, 2);
});
