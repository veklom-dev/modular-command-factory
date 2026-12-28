/**
 * Veklom Modular Command Factory v5 — Constrained-Edge PQC Routing Policy
 * Reference profile: ARM Cortex-M0+ / RP2040 (133 MHz, 264 KB SRAM).
 *
 * NOTE (Zero Fake Theatre): These are published reference profile constants
 * for routing decisions — NOT live RP2040 hardware measurements on this x64 host.
 */

export const EDGE_TARGET_PROFILE = {
  mcu: 'RP2040 (ARM Cortex-M0+)',
  clockMhz: 133,
  sramKb: 264,
  measuredOnHost: false,
  hostPlatform: `${process.platform}/${process.arch}`,
};

export const EDGE_PQC_PROFILES = {
  'ECDH-P256': { standard: 'mbedTLS P-256', level: 'Classical 128-bit', latencyMs: 617.1, energyMj: 47.8, maxCvPct: 1.0, kind: 'kem', realTimeControlSafe: false },
  'ML-KEM-512': { standard: 'FIPS 203', level: 'NIST Level 1', latencyMs: 36.3, energyMj: 2.87, maxCvPct: 1.0, kind: 'kem', realTimeControlSafe: true },
  'ML-KEM-768': { standard: 'FIPS 203', level: 'NIST Level 3', latencyMs: 68.4, energyMj: 5.42, maxCvPct: 1.0, kind: 'kem', realTimeControlSafe: true },
  'ML-KEM-1024': { standard: 'FIPS 203', level: 'NIST Level 5', latencyMs: 104.2, energyMj: 8.25, maxCvPct: 1.0, kind: 'kem', realTimeControlSafe: true },
  'ML-DSA-44': { standard: 'FIPS 204', level: 'NIST Level 2', latencyMs: 310, p99Ms: 584, maxMs: 1157, maxCvPct: 73.5, kind: 'sig', realTimeControlSafe: false },
  'ML-DSA-65': { standard: 'FIPS 204', level: 'NIST Level 3', latencyMs: 520, maxCvPct: 71.0, kind: 'sig', realTimeControlSafe: false },
  'ML-DSA-87': { standard: 'FIPS 204', level: 'NIST Level 5', latencyMs: 890, p99Ms: 1125, maxCvPct: 73.0, kind: 'sig', realTimeControlSafe: false },
};

/**
 * Fail-closed routing rule from v5 §5.2:
 * - Never permit ML-DSA (rejection-sampling CV 61%–73.5%) on a real-time edge control loop.
 * - Permit ML-KEM on-edge for session key encapsulation.
 */
export function routeEdgePqcOperation({ primitive, executionPlane = 'real_time_control_loop' }) {
  const profile = EDGE_PQC_PROFILES[primitive];
  if (!profile) {
    return { allowed: false, code: 'UNKNOWN_EDGE_PRIMITIVE', primitive };
  }
  if (executionPlane === 'real_time_control_loop' && !profile.realTimeControlSafe) {
    return {
      allowed: false,
      code: 'EDGE_REALTIME_STALL_REJECTED',
      primitive,
      recommendedPlane: profile.kind === 'sig' ? 'background_or_gateway_offload_queue' : 'async_handshake_slot',
      maxCvPct: profile.maxCvPct,
    };
  }
  return {
    allowed: true,
    code: 'EDGE_ROUTE_PERMITTED',
    primitive,
    executionPlane,
    referenceLatencyMs: profile.latencyMs,
    measuredOnHost: false,
  };
}
