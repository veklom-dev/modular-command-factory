# Veklom Modular Command Factory v5 — Edge PQC Delta & Evidence-First Audit

**Repo:** `C:\Users\veklom\.gemini\antigravity\scratch\veklom-rcpt-1410-proof`  
**Date:** 2026-12-23  
**Rule:** Zero Fake Theatre — reference RP2040 metrics are labeled `measuredOnHost: false` on this Windows x64 host.

---

## 1. New v5 Addition

- **`src/edgePqcPolicy.mjs` + `test/edgePqcPolicy.test.mjs`**: Implements the v5 §5.2 constrained-edge PQC routing policy for ARM Cortex-M0+ / RP2040 (133 MHz, 264 KB SRAM):
  - Permits `ML-KEM-512/768/1024` on-edge (`realTimeControlSafe: true`).
  - Fails closed (`EDGE_REALTIME_STALL_REJECTED`) on `ML-DSA-44/65/87` and `ECDH-P256` in `real_time_control_loop`, recommending `background_or_gateway_offload_queue`.
  - Fails closed on unknown primitives (`UNKNOWN_EDGE_PRIMITIVE`).
- **Physical RP2040 hardware benchmarking:** **`DESIGN` / `MISSING`** (no RP2040 microcontroller attached to this host).

## 2. Combined v3 + v4 + v5 Status

- **v3 core** (`sabLayout`, `workers`, `epochStopGate`, `gnomLedger`, `aissContinuity`, `transportBoundaries`, `pqcAgility`, `server`, `sdk`, `mcpServer`, `public/`): **`TESTED/VERIFIED`**.
- **v4 software trust layer** (`src/v4TrustLayer.mjs`, `test/v4TrustLayer.test.mjs`): **`TESTED/VERIFIED`** (`4/4` pass); host TEE hardware (`AMD SEV-SNP`, `Firecracker`, `Wasmtime`, `SPIFFE/SPIRE`) remains honestly flagged unavailable on Windows.
- **v5 edge PQC policy** (`src/edgePqcPolicy.mjs`, `test/edgePqcPolicy.test.mjs`): **`TESTED/VERIFIED`** (policy logic); physical RP2040 silicon measurements remain `measuredOnHost: false`.
