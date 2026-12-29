export const VEKLOM_CANONICAL_PAY_TO = '0x3a74772e925b54F7dAD7FD95c9Ba30825033f970';
export const BASE_MAINNET_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
export const BASE_SEPOLIA_USDC = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';

export const X402_PRICING_SCHEDULE = Object.freeze({
  schema: 'veklom.x402.fair_usage.v1',
  payTo: VEKLOM_CANONICAL_PAY_TO,
  ens: 'veklom.base.eth',
  freeMonthlyActions: 10_000,
  deterministicActionMicroUsdc: 100, // $0.0001
  hybridRoiActionMicroUsdc: 500,     // $0.0005
  monthlyAutoCapMicroUsdc: 49_000_000, // $49.00 combined ceiling
  attackImmunityGuarantee: true,
  billShockProtection: true,
});

const isNonNegFinite = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export function quoteX402FairUsage(input = {}) {
  const usedActions = input.usedMonthlyActions ?? 0;
  const spentMicroUsdc = input.spentMonthlyMicroUsdc ?? 0;
  if (!isNonNegFinite(usedActions) || !isNonNegFinite(spentMicroUsdc)) {
    return { allowed: false, httpStatus: 400, code: 'INVALID_METER_INPUT', chargeMicroUsdc: 0, chargeUsd: '0.0000' };
  }
  const decision = String(input.decision || 'ALLOW').toUpperCase();
  const tier = String(input.tier || 'deterministic').toLowerCase();
  const networkMode = String(input.networkMode || 'TESTNET').toUpperCase();

  if (networkMode === 'LIVE_MAINNET' && input.allowMainnet !== true) {
    return { allowed: false, httpStatus: 423, code: 'MAINNET_LOCKED', chargeMicroUsdc: 0, chargeUsd: '0.0000' };
  }
  const network = networkMode === 'LIVE_MAINNET' ? 'eip155:8453' : 'eip155:84532';
  const asset = networkMode === 'LIVE_MAINNET' ? BASE_MAINNET_USDC : BASE_SEPOLIA_USDC;

  if (decision !== 'ALLOW') {
    return { schema: X402_PRICING_SCHEDULE.schema, allowed: true, httpStatus: 200, code: 'ATTACK_IMMUNITY_FREE', chargeMicroUsdc: 0, chargeUsd: '0.0000', network, asset, payTo: VEKLOM_CANONICAL_PAY_TO };
  }
  if (usedActions < X402_PRICING_SCHEDULE.freeMonthlyActions) {
    return { schema: X402_PRICING_SCHEDULE.schema, allowed: true, httpStatus: 200, code: 'FREE_TIER_ALLOWANCE', chargeMicroUsdc: 0, chargeUsd: '0.0000', network, asset, payTo: VEKLOM_CANONICAL_PAY_TO };
  }
  if (spentMicroUsdc >= X402_PRICING_SCHEDULE.monthlyAutoCapMicroUsdc) {
    return { schema: X402_PRICING_SCHEDULE.schema, allowed: true, httpStatus: 200, code: 'AUTO_CAP_REACHED_FREE', chargeMicroUsdc: 0, chargeUsd: '0.0000', network, asset, payTo: VEKLOM_CANONICAL_PAY_TO };
  }
  const unit = tier === 'hybrid_roi' ? 500 : 100;
  const charge = Math.min(unit, X402_PRICING_SCHEDULE.monthlyAutoCapMicroUsdc - spentMicroUsdc);
  return {
    schema: X402_PRICING_SCHEDULE.schema,
    allowed: false,
    httpStatus: 402,
    code: 'PAYMENT_REQUIRED',
    chargeMicroUsdc: charge,
    chargeUsd: (charge / 1_000_000).toFixed(4),
    paymentRequirements: { scheme: 'exact', network, asset, payTo: VEKLOM_CANONICAL_PAY_TO, maxAmountRequired: String(charge) },
  };
}
