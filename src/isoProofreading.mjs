export function iso06HopfieldProofread(input = {}) {
  if (input.orthogonal === false) {
    return { allowed: false, httpStatus: 403, decision: 'FALSIFIED_CORRELATED_STAGES' };
  }
  if (input.stage1Passed === true && input.stage2Passed === true) {
    return { allowed: true, httpStatus: 200, decision: 'PROOFREAD_ALLOW' };
  }
  return { allowed: false, httpStatus: 403, decision: 'PROOFREAD_REJECT' };
}

export function iso07RetirementCheck(input = {}) {
  const total = Math.max(0, Number(input.totalChecks || 0));
  const fp = Math.max(0, Number(input.falsePositives || 0));
  const age = Math.max(0, Number(input.reviewAgeDays || 0));
  const fpRate = total > 0 ? fp / total : 0;
  const reasons = [];
  if (fpRate > 0.05) reasons.push(`FP_RATE_EXCEEDED:${(fpRate * 100).toFixed(2)}%`);
  if (age > 30) reasons.push(`REVIEW_EXPIRED:${age}d`);
  return { ruleId: String(input.ruleId || 'unknown'), retired: reasons.length > 0, status: reasons.length > 0 ? 'AUTO_RETIRED' : 'ACTIVE', fpRate: Number(fpRate.toFixed(4)), reviewAgeDays: age, reasons };
}
