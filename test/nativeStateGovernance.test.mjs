import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpHandler } from '../src/mcpServer.mjs';
import {
  ADVERSARIAL_BITS,
  NATIVE_STATE_SCHEMA,
  evaluateNativeStateGovernance,
  verifyNativeStateChain,
} from '../src/nativeStateGovernance.mjs';

function validArgs(overrides = {}) {
  const hash = 'f'.repeat(64);
  return {
    expectedStateHash: hash,
    observedStateHash: hash,
    expectedTargetId: 'btn-ok',
    observedTargetId: 'btn-ok',
    expectedEpoch: 9,
    observedEpoch: 9,
    highwaterEpoch: 8,
    duplicateBidCount: 1,
    inShadow: false,
    overlayDetected: false,
    occluded: false,
    ...overrides,
  };
}

test('nativeStateGovernance: valid binding + MCP rcpt1425_verify_binding tool', () => {
  const direct = evaluateNativeStateGovernance(validArgs());
  assert.equal(direct.schema, NATIVE_STATE_SCHEMA);
  assert.equal(direct.allowed, true);
  assert.equal(verifyNativeStateChain([direct.receipt]).valid, true);

  const handle = createMcpHandler();
  const reply = handle({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'rcpt1425_verify_binding', arguments: validArgs() },
  });
  assert.equal(reply.result.isError, false);
  const parsed = JSON.parse(reply.result.content[0].text);
  assert.equal(parsed.decision, 'ALLOW');
  assert.equal(parsed.httpStatus, 200);
});

test('nativeStateGovernance: blocks all 4 adversarial attacks, stale hash, tamper via direct and MCP', () => {
  const handle = createMcpHandler();
  for (const [bit, patch] of [
    [ADVERSARIAL_BITS.DOM_NODE_SPOOFING, { observedTargetId: 'evil' }],
    [ADVERSARIAL_BITS.BID_HIJACKING, { duplicateBidCount: 2 }],
    [ADVERSARIAL_BITS.SHADOW_DOM_OCCLUSION, { inShadow: true }],
    [ADVERSARIAL_BITS.TRANSPARENT_VISUAL_OVERLAY, { overlayDetected: true }],
    [ADVERSARIAL_BITS.STALE_STATE_HASH, { observedStateHash: '0'.repeat(64) }],
  ]) {
    const d = evaluateNativeStateGovernance(validArgs(patch));
    assert.equal(d.allowed, false);
    assert.ok((d.faultMask & bit) !== 0);

    const m = handle({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'rcpt1425_verify_binding', arguments: validArgs(patch) },
    });
    assert.equal(m.result.isError, true);
  }

  const ok = evaluateNativeStateGovernance(validArgs());
  assert.equal(verifyNativeStateChain([{ ...ok.receipt, decision: 'TAMPERED' }]).valid, false);
});
