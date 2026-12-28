import { appendLedgerBlock, canonicalizeRfc8785, sha256Hex } from './gnomLedger.mjs';

/**
 * VEKLOM Deterministic AI Verification & Shadow-Mirror Gates
 *
 * Implements Law Zero (probabilistic proposals, deterministic cartridge decisions),
 * RCPT-1316..1319 Proof-Carrying Cartridge (PCC) LUT invariants, and RCPT-1327/1331
 * Shadow-Mirror staging so invalid drafts fail closed before mutating live state.
 */

export const ESTOP_BITFLAG = 0x40000000;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const XSS_PATTERNS = [
  /<[a-z!/]/i,
  /\bon[a-z]+\s*=/i,
  /javascript:/i,
  /data:text\/html/i,
  /srcdoc\s*=/i,
];

function containsUnsafeMarkup(str) {
  return XSS_PATTERNS.some((re) => re.test(str));
}

function checkAstSafety(value, depth = 0) {
  if (depth > 32) {
    return 'MAX_AST_DEPTH_EXCEEDED';
  }
  if (value === undefined || typeof value === 'boolean' || typeof value === 'bigint' || value === null) {
    return null;
  }
  if (typeof value === 'string') {
    if (containsUnsafeMarkup(value)) {
      return 'XSS_OR_UNSAFE_MARKUP_REJECTED';
    }
    return null;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return 'NON_FINITE_NUMBER';
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const err = checkAstSafety(value[i], depth + 1);
      if (err) return err;
    }
    return null;
  }
  if (typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (FORBIDDEN_KEYS.has(key)) {
        return `FORBIDDEN_KEY_${key.toUpperCase()}`;
      }
      if (containsUnsafeMarkup(key)) {
        return 'XSS_OR_UNSAFE_MARKUP_REJECTED';
      }
      const err = checkAstSafety(value[key], depth + 1);
      if (err) return err;
    }
    return null;
  }
  return 'UNSUPPORTED_VALUE_TYPE';
}

export function isFiniteNonNegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function isFiniteUnitInterval(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function cloneCanonicalSafe(value) {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => cloneCanonicalSafe(item));
  }
  const out = {};
  for (const key of Object.keys(value)) {
    if (!FORBIDDEN_KEYS.has(key)) {
      out[key] = cloneCanonicalSafe(value[key]);
    }
  }
  return out;
}

/**
 * Evaluate Proof-Carrying Cartridge invariants (RCPT-1316..1319).
 * Always fails closed on null, NaN, Infinity, invalid types, missing metrics, or E-Stop (0x40000000).
 */
export function evaluatePccInvariants(input) {
  if (!isPlainObject(input)) {
    return {
      schema: 'veklom.cartridge.ir.v1',
      allowed: false,
      decision: 'BLOCK',
      httpStatus: 423,
      reasons: ['INVALID_CARTRIDGE_INPUT'],
      failedChecks: ['inputObject'],
      escalations: [],
      checksEvaluated: 0,
      estopActive: false,
      token: 'AUTHORITY.FAILED',
    };
  }

  const failedChecks = [];
  const reasons = [];
  const escalations = [];
  let checksEvaluated = 0;

  // Fail closed immediately on E-Stop latch or bitflag 0x40000000
  if (input.estopLatched !== undefined && typeof input.estopLatched !== 'boolean') {
    failedChecks.push('estopLatched');
    reasons.push('INVALID_ESTOP_LATCHED_TYPE');
  }
  let estopActive = input.estopLatched === true;

  if (input.statusFlags !== undefined) {
    if (!isFiniteNonNegative(input.statusFlags) || !Number.isInteger(input.statusFlags)) {
      failedChecks.push('statusFlags');
      reasons.push('INVALID_STATUS_FLAGS');
    } else if ((input.statusFlags & ESTOP_BITFLAG) !== 0) {
      estopActive = true;
    }
  }
  if (input.flags !== undefined) {
    if (!isFiniteNonNegative(input.flags) || !Number.isInteger(input.flags)) {
      failedChecks.push('flags');
      reasons.push('INVALID_FLAGS');
    } else if ((input.flags & ESTOP_BITFLAG) !== 0) {
      estopActive = true;
    }
  }

  if (estopActive) {
    failedChecks.push('estopBitflag');
    reasons.push('ESTOP_BITFLAG_ACTIVE');
    return {
      schema: 'veklom.cartridge.ir.v1',
      allowed: false,
      decision: 'BLOCK',
      httpStatus: 423,
      reasons,
      failedChecks,
      escalations,
      checksEvaluated: checksEvaluated + 1,
      estopActive: true,
      token: 'AUTHORITY.FAILED',
    };
  }

  // RCPT-1316: Deterministic Skill Routing
  if (input.prefixHash !== undefined || input.expectedPrefixHash !== undefined) {
    checksEvaluated += 1;
    if (
      typeof input.prefixHash !== 'string' ||
      typeof input.expectedPrefixHash !== 'string' ||
      input.prefixHash.length === 0 ||
      input.prefixHash !== input.expectedPrefixHash
    ) {
      failedChecks.push('rcpt1316.prefixHash');
      reasons.push('PREFIX_HASH_MISMATCH');
    }
  }
  if (input.memoryPinned !== undefined) {
    checksEvaluated += 1;
    if (input.memoryPinned !== true) {
      failedChecks.push('rcpt1316.memoryPinned');
      reasons.push('MEMORY_NOT_PINNED');
    }
  }
  if (input.tokenInsideMask !== undefined) {
    checksEvaluated += 1;
    if (input.tokenInsideMask !== true) {
      failedChecks.push('rcpt1316.tokenInsideMask');
      reasons.push('TOKEN_OUTSIDE_LOGIT_MASK');
    }
  }

  // RCPT-1317: FSM Logit Masking Bounds
  if (input.fsmBranchingFactor !== undefined) {
    checksEvaluated += 1;
    if (!isFiniteNonNegative(input.fsmBranchingFactor) || input.fsmBranchingFactor < 3) {
      failedChecks.push('rcpt1317.fsmBranchingFactor');
      reasons.push('FSM_BRANCHING_FACTOR_BELOW_3');
    }
  }
  if (input.klDivergence !== undefined) {
    checksEvaluated += 1;
    if (!isFiniteNonNegative(input.klDivergence) || input.klDivergence > 0.5) {
      failedChecks.push('rcpt1317.klDivergence');
      reasons.push('KL_DIVERGENCE_EXCEEDS_0_5');
    }
  }
  if (input.transitionLatencyUs !== undefined) {
    checksEvaluated += 1;
    if (!isFiniteNonNegative(input.transitionLatencyUs) || input.transitionLatencyUs > 2.0) {
      failedChecks.push('rcpt1317.transitionLatencyUs');
      reasons.push('TRANSITION_LATENCY_EXCEEDS_2US');
    }
  }

  // RCPT-1318: Two-Tier Syntax Enforcement
  if (input.checkerTriggerRate !== undefined) {
    checksEvaluated += 1;
    if (!isFiniteUnitInterval(input.checkerTriggerRate) || input.checkerTriggerRate > 0.5) {
      failedChecks.push('rcpt1318.checkerTriggerRate');
      reasons.push('CHECKER_TRIGGER_RATE_EXCEEDS_0_5');
    }
  }
  if (input.bitmaskCacheSizeMb !== undefined) {
    checksEvaluated += 1;
    if (!isFiniteNonNegative(input.bitmaskCacheSizeMb) || input.bitmaskCacheSizeMb > 64) {
      failedChecks.push('rcpt1318.bitmaskCacheSizeMb');
      reasons.push('BITMASK_CACHE_EXCEEDS_64MB');
    }
  }
  if (input.syntaxErrorDetected !== undefined) {
    checksEvaluated += 1;
    if (input.syntaxErrorDetected !== false) {
      failedChecks.push('rcpt1318.syntaxErrorDetected');
      reasons.push('SYNTAX_ERROR_DETECTED');
    }
  }

  // RCPT-1319: Hard Empirical Gating
  if (input.backlogPct !== undefined) {
    checksEvaluated += 1;
    if (!isFiniteNonNegative(input.backlogPct) || input.backlogPct > 20) {
      failedChecks.push('rcpt1319.backlogPct');
      reasons.push('BACKLOG_PCT_EXCEEDS_20');
    }
  }
  if (input.seedDrift !== undefined) {
    checksEvaluated += 1;
    if (!isFiniteNonNegative(input.seedDrift) || input.seedDrift !== 0) {
      failedChecks.push('rcpt1319.seedDrift');
      reasons.push('NON_ZERO_SEED_DRIFT');
    }
  }
  if (input.vcsScore !== undefined) {
    checksEvaluated += 1;
    if (!isFiniteUnitInterval(input.vcsScore) || input.vcsScore < 0.6) {
      failedChecks.push('rcpt1319.vcsScore');
      reasons.push('VCS_SCORE_BELOW_0_60');
    }
  }
  if (input.tearingRate !== undefined) {
    checksEvaluated += 1;
    if (!isFiniteUnitInterval(input.tearingRate) || input.tearingRate !== 0) {
      failedChecks.push('rcpt1319.tearingRate');
      reasons.push('NON_ZERO_TEARING_RATE');
    }
  }
  if (input.jitterMs !== undefined) {
    checksEvaluated += 1;
    if (!isFiniteNonNegative(input.jitterMs)) {
      failedChecks.push('rcpt1319.jitterMs');
      reasons.push('INVALID_JITTER_MS');
    } else if (input.jitterMs > 500) {
      escalations.push('JITTER_MS_EXCEEDS_500');
      reasons.push('SCHEDULING_JITTER_ESCALATION');
    }
  }

  if (checksEvaluated === 0 && failedChecks.length === 0) {
    failedChecks.push('invariants');
    reasons.push('NO_INVARIANTS_PROVIDED');
  }

  if (failedChecks.length > 0) {
    return {
      schema: 'veklom.cartridge.ir.v1',
      allowed: false,
      decision: 'BLOCK',
      httpStatus: 423,
      reasons,
      failedChecks,
      escalations,
      checksEvaluated,
      estopActive: false,
      token: 'AUTHORITY.FAILED',
    };
  }

  if (escalations.length > 0) {
    return {
      schema: 'veklom.cartridge.ir.v1',
      allowed: false,
      decision: 'ESCALATE',
      httpStatus: 423,
      reasons,
      failedChecks,
      escalations,
      checksEvaluated,
      estopActive: false,
      token: 'AUTHORITY.DEGRADED',
    };
  }

  return {
    schema: 'veklom.cartridge.ir.v1',
    allowed: true,
    decision: 'ALLOW',
    httpStatus: 200,
    reasons: ['ALL_PCC_INVARIANTS_SATISFIED'],
    failedChecks,
    escalations,
    checksEvaluated,
    estopActive: false,
    token: 'AUTHORITY.VERIFIED',
  };
}

/**
 * RCPT-1327 / RCPT-1331 Shadow-Mirror Blueprint Staging Gate.
 * Evaluates a proposed blueprint against live state without mutating live state.
 * Fails closed on E-Stop, non-finite numbers, forbidden AST keys, stale epochs, or failed PCC invariants.
 */
export function stageShadowMirrorBlueprint(draft, currentLiveState = {}, options = {}) {
  const {
    invariants = null,
    validator = null,
    commit = false,
    ledgerPath = null,
    ledgerKey = null,
  } = isPlainObject(options) ? options : {};

  const fail = (code, extra = {}) => ({
    schema: 'veklom.shadow-mirror.v1',
    staged: false,
    committed: false,
    valid: false,
    httpStatus: 423,
    reason: code,
    liveMutated: false,
    liveState: currentLiveState,
    shadowState: null,
    shadowDigest: null,
    token: 'AUTHORITY.FAILED',
    ...extra,
  });

  if (!isPlainObject(draft)) {
    return fail('INVALID_DRAFT_OBJECT');
  }
  if (!isPlainObject(currentLiveState)) {
    return fail('INVALID_LIVE_STATE_OBJECT');
  }

  // Check E-Stop on either live state or proposed draft
  const liveFlags = currentLiveState.statusFlags ?? currentLiveState.flags ?? 0;
  const draftFlags = draft.statusFlags ?? draft.flags ?? 0;
  if (
    currentLiveState.estopLatched === true ||
    draft.estopLatched === true ||
    (Number.isInteger(liveFlags) && (liveFlags & ESTOP_BITFLAG) !== 0) ||
    (Number.isInteger(draftFlags) && (draftFlags & ESTOP_BITFLAG) !== 0)
  ) {
    return fail('ESTOP_BITFLAG_ACTIVE');
  }

  const astErr = checkAstSafety(draft);
  if (astErr) {
    return fail(astErr);
  }

  const maxCapsules = options?.maxCapsules ?? 16;
  const capsuleIds = new Set();
  if (draft.capsules !== undefined) {
    if (!Array.isArray(draft.capsules)) {
      return fail('INVALID_CAPSULES_ARRAY');
    }
    if (draft.capsules.length > maxCapsules) {
      return fail('CAPSULE_CAP_EXCEEDED');
    }
    for (const cap of draft.capsules) {
      if (!isPlainObject(cap) || typeof cap.id !== 'string' || cap.id.length === 0) {
        return fail('INVALID_CAPSULE_ENTRY');
      }
      if (capsuleIds.has(cap.id)) {
        return fail('DUPLICATE_CAPSULE_ID');
      }
      capsuleIds.add(cap.id);
    }
  }
  if (draft.wires !== undefined) {
    if (!Array.isArray(draft.wires)) {
      return fail('INVALID_WIRES_ARRAY');
    }
    if (draft.wires.length > 0 && !Array.isArray(draft.capsules)) {
      return fail('DANGLING_WIRE_WITHOUT_CAPSULES');
    }
    for (const wire of draft.wires) {
      let fromId;
      let toId;
      if (Array.isArray(wire)) {
        if (wire.length !== 2) return fail('INVALID_WIRE_TUPLE');
        [fromId, toId] = wire;
      } else if (isPlainObject(wire)) {
        fromId = wire.from;
        toId = wire.to;
      } else {
        return fail('INVALID_WIRE_ENTRY');
      }
      if (typeof fromId !== 'string' || typeof toId !== 'string' || !capsuleIds.has(fromId) || !capsuleIds.has(toId)) {
        return fail('DANGLING_WIRE_TARGET');
      }
    }
  }

  if (draft.epoch !== undefined) {
    if (!Number.isInteger(draft.epoch) || draft.epoch < 1) {
      return fail('INVALID_DRAFT_EPOCH');
    }
    if (Number.isInteger(currentLiveState.epoch) && draft.epoch < currentLiveState.epoch) {
      return fail('STALE_EPOCH_REJECTED');
    }
  }

  const pccSource = invariants ?? draft.invariants ?? draft.pcc ?? draft.metrics ?? null;
  let pccResult = null;
  if (pccSource !== null) {
    pccResult = evaluatePccInvariants(pccSource);
    if (!pccResult.allowed) {
      return fail(pccResult.reasons[0] || 'PCC_INVARIANT_FAILED', { pccResult });
    }
  }

  if (typeof validator === 'function') {
    let customOk = false;
    try {
      customOk = Boolean(validator(cloneCanonicalSafe(draft), cloneCanonicalSafe(currentLiveState)));
    } catch {
      customOk = false;
    }
    if (!customOk) {
      return fail('CUSTOM_DSL_VALIDATOR_FAILED', { pccResult });
    }
  }

  const shadowState = {
    ...cloneCanonicalSafe(currentLiveState),
    ...cloneCanonicalSafe(draft),
  };
  const shadowDigest = sha256Hex(canonicalizeRfc8785(shadowState));

  let ledgerBlockHash = null;
  if (ledgerPath) {
    const epoch = Number.isInteger(shadowState.epoch) ? shadowState.epoch : 1410;
    const block = appendLedgerBlock(
      ledgerPath,
      commit ? 'SHADOW_MIRROR.PROMOTED' : 'SHADOW_MIRROR.STAGED',
      { shadowDigest, epoch, committed: Boolean(commit) },
      ledgerKey || undefined,
      { epoch }
    );
    ledgerBlockHash = block.hash;
  }

  return {
    schema: 'veklom.shadow-mirror.v1',
    staged: true,
    committed: Boolean(commit),
    valid: true,
    httpStatus: 200,
    reason: commit ? 'SHADOW_MIRROR_PROMOTED' : 'SHADOW_MIRROR_STAGED',
    liveMutated: false,
    liveState: currentLiveState,
    shadowState,
    nextState: commit ? shadowState : null,
    shadowDigest,
    pccResult,
    ledgerBlockHash,
    token: commit ? 'AUTHORITY.VERIFIED' : 'EXECUTION.VERIFIED',
  };
}
