import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpHandler } from '../src/mcpServer.mjs';
import { VEKLOM_CANONICAL_PAY_TO, quoteX402FairUsage } from '../src/x402FairUsage.mjs';

test('x402FairUsage enforces free tier, Attack Immunity, Auto-Cap, mainnet lock & MCP tool', () => {
  assert.equal(quoteX402FairUsage({ decision: 'BLOCK', usedMonthlyActions: 50000 }).code, 'ATTACK_IMMUNITY_FREE');
  assert.equal(quoteX402FairUsage({ decision: 'ALLOW', usedMonthlyActions: 500 }).code, 'FREE_TIER_ALLOWANCE');
  assert.equal(quoteX402FairUsage({ decision: 'ALLOW', usedMonthlyActions: 50000, spentMonthlyMicroUsdc: 49_000_000 }).code, 'AUTO_CAP_REACHED_FREE');
  assert.equal(quoteX402FairUsage({ decision: 'ALLOW', networkMode: 'LIVE_MAINNET', allowMainnet: false }).httpStatus, 423);
  assert.equal(quoteX402FairUsage({ usedMonthlyActions: -5 }).httpStatus, 400);
  assert.equal(quoteX402FairUsage({ spentMonthlyMicroUsdc: Number.NaN }).httpStatus, 400);

  const handle = createMcpHandler();
  const reply = handle({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'x402_fair_usage_quote', arguments: { decision: 'ALLOW', tier: 'deterministic', usedMonthlyActions: 12000 } },
  });
  const parsed = JSON.parse(reply.result.content[0].text);
  assert.equal(parsed.httpStatus, 402);
  assert.equal(parsed.paymentRequirements.payTo, VEKLOM_CANONICAL_PAY_TO);
});
