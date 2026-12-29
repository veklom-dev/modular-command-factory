import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpHandler } from '../src/mcpServer.mjs';

test('MCP iso06_hopfield_proofread and iso07_retirement_check work cleanly', () => {
  const handle = createMcpHandler();
  const r1 = JSON.parse(handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'iso06_hopfield_proofread', arguments: { stage1Passed: true, stage2Passed: true, orthogonal: true } } }).result.content[0].text);
  assert.equal(r1.allowed, true);
  const r2 = JSON.parse(handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'iso06_hopfield_proofread', arguments: { stage1Passed: true, stage2Passed: true, orthogonal: false } } }).result.content[0].text);
  assert.equal(r2.decision, 'FALSIFIED_CORRELATED_STAGES');
  const r3 = JSON.parse(handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'iso07_retirement_check', arguments: { ruleId: 'old', falsePositives: 0, totalChecks: 100, reviewAgeDays: 45 } } }).result.content[0].text);
  assert.equal(r3.retired, true);
});
