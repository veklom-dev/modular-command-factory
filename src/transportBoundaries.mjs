import { ESTOP_BITFLAG, isFiniteNonNegative } from './verificationGate.mjs';

/**
 * Veklom Modular Command Factory v3 — External Integration & Sieve-Hardened Transport Boundaries
 *
 * Enforces strict physical regime boundaries so slow RPCs (Google Apps Script) or fragile
 * optical channels (CQC <= 1 bit/sec) never contaminate the 100k+ updates/sec Seqlock hot path.
 * Always fails closed on NaN, Infinity, null, negative numbers, or E-Stop (0x40000000).
 */

export const TRANSPORT_PROFILES = Object.freeze({
  WEBTRANSPORT_SEQLOCK_SAB: {
    id: 'WEBTRANSPORT_SEQLOCK_SAB',
    maxUpdatesPerSec: 100_000,
    maxP99Ms: 2.0,
    permittedRoles: ['WATCH_MODE_TELEMETRY', 'SPATIAL_RENDERING_BUS', 'CRITICAL_PATH_ALERTS', 'M2M_AUTOMATION'],
    prohibitedRoles: [],
  },
  GOOGLE_APPS_SCRIPT_WORKSPACE: {
    id: 'GOOGLE_APPS_SCRIPT_WORKSPACE',
    maxExecutionMsStandard: 360_000, // 6 min
    maxExecutionMsAddon: 30_000,     // 30 sec
    maxConcurrentRpc: 10,
    dailyQuotaMinutesConsumer: 90,
    dailyQuotaMinutesWorkspace: 360,
    permittedRoles: ['BATCHED_SHEETS_IO', 'CARD_UI_APPROVALS', 'ASYNC_WEBHOOK_INTAKE'],
    prohibitedRoles: ['HIGH_FREQ_TELEMETRY_POLLING', 'MULTI_USER_WEB_HOSTING', 'WATCH_MODE_TELEMETRY', 'CRITICAL_PATH_ALERTS'],
  },
  COUNTERFACTUAL_QUANTUM_MCP: {
    id: 'COUNTERFACTUAL_QUANTUM_MCP',
    maxBitsPerSec: 1.0,
    channelLossDbRange: [11, 17],
    leakagePct: 0.17,
    permittedRoles: ['QPU_NOISE_DIAGNOSTIC', 'OPTICAL_PREFLIGHT_CHECK', 'LOW_BW_RESEARCH_PROBE'],
    prohibitedRoles: ['GENERAL_TELEMETRY_TRANSPORT', 'WATCH_MODE_TELEMETRY', 'CRITICAL_PATH_ALERTS', 'HIGH_FREQ_TELEMETRY_POLLING'],
  },
});

/**
 * Evaluate whether a requested workload is permitted on the given transport channel.
 * Fails closed with HTTP 423 on any prohibited use, quota breach, non-finite/null/negative input, or E-Stop.
 */
export function evaluateTransportBoundary(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      allowed: false,
      httpStatus: 423,
      code: 'INVALID_TRANSPORT_REQUEST',
      token: 'AUTHORITY.FAILED',
    };
  }

  const {
    channel,
    role,
    requestedRatePerSec = 0,
    concurrentCalls = 1,
    isAddon = false,
    estimatedDurationMs = 1000,
    estopLatched = false,
    statusFlags = 0,
  } = input;

  if (
    estopLatched === true ||
    !isFiniteNonNegative(statusFlags) ||
    !Number.isInteger(statusFlags) ||
    (statusFlags & ESTOP_BITFLAG) !== 0
  ) {
    return {
      allowed: false,
      httpStatus: 423,
      code: 'ESTOP_LATCHED_423',
      channel: typeof channel === 'string' ? channel : null,
      role: typeof role === 'string' ? role : null,
      token: 'AUTHORITY.FAILED',
    };
  }

  const profile = typeof channel === 'string' ? TRANSPORT_PROFILES[channel] : null;
  if (!profile) {
    return {
      allowed: false,
      httpStatus: 400,
      code: 'UNKNOWN_TRANSPORT_CHANNEL',
      token: 'TRANSPORT.FAILED',
    };
  }

  if (typeof role !== 'string' || profile.prohibitedRoles.includes(role) || !profile.permittedRoles.includes(role)) {
    return {
      allowed: false,
      httpStatus: 423,
      code: 'BOUNDARY_REJECTED',
      channel,
      role: typeof role === 'string' ? role : null,
      reason: `Role ${String(role)} is prohibited on ${channel} by Sieve-hardened transport boundary.`,
      token: 'AUTHORITY.FAILED',
    };
  }

  if (
    !isFiniteNonNegative(requestedRatePerSec) ||
    !isFiniteNonNegative(concurrentCalls) ||
    !isFiniteNonNegative(estimatedDurationMs) ||
    typeof isAddon !== 'boolean'
  ) {
    return {
      allowed: false,
      httpStatus: 423,
      code: 'INVALID_BOUNDARY_METRIC',
      channel,
      role,
      reason: 'Transport boundary metrics must be finite non-negative numbers (fail-closed on NaN/Infinity/null/negative).',
      token: 'AUTHORITY.FAILED',
    };
  }

  if (channel === 'GOOGLE_APPS_SCRIPT_WORKSPACE') {
    if (concurrentCalls > profile.maxConcurrentRpc) {
      return {
        allowed: false,
        httpStatus: 429,
        code: 'APPS_SCRIPT_CONCURRENCY_EXCEEDED',
        channel,
        maxConcurrentRpc: profile.maxConcurrentRpc,
        token: 'TRANSPORT.DEGRADED',
      };
    }
    const maxMs = isAddon ? profile.maxExecutionMsAddon : profile.maxExecutionMsStandard;
    if (estimatedDurationMs > maxMs) {
      return {
        allowed: false,
        httpStatus: 423,
        code: 'APPS_SCRIPT_EXECUTION_CAP_EXCEEDED',
        channel,
        maxExecutionMs: maxMs,
        token: 'AUTHORITY.FAILED',
      };
    }
  }

  if (channel === 'COUNTERFACTUAL_QUANTUM_MCP' && requestedRatePerSec > profile.maxBitsPerSec) {
    return {
      allowed: false,
      httpStatus: 423,
      code: 'CQC_THROUGHPUT_CEILING_EXCEEDED',
      channel,
      maxBitsPerSec: profile.maxBitsPerSec,
      requestedRatePerSec,
      token: 'AUTHORITY.FAILED',
    };
  }

  return {
    allowed: true,
    httpStatus: 200,
    code: 'BOUNDARY_PERMITTED',
    channel,
    role,
    token: 'TRANSPORT.VERIFIED',
  };
}
