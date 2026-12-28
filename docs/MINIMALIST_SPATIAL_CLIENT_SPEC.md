# Minimalist Spatial Client — Unified Integration Spec (v5)

**Repo:** `C:\Users\veklom\.gemini\antigravity\scratch\veklom-rcpt-1410-proof`  
**Date:** 2026-12-26  
**Rule:** Zero Fake Theatre — separates verified local modules from design specs and external hardware/regulatory requirements.

---

## 1. Invariant 3-Region Native Chrome + Progressive Disclosure

- **Left Rail (`Chat | Code | Presets...`):** `Presets...` drives 28-second 3-click onboarding (Role → Look → Watch Mode); `Chat` routes to hybrid multi-breed AI; `Code` exposes `p5.js` Instance Mode source (Zone 3).
- **Center Dark Spatial Canvas:** Isolated `p5.js` Instance Mode / WebGPU capsules reading zero-copy `SharedArrayBuffer` slots; pure-CSS drafting grids (`Drafting Green`, `Midnight Slate`, `Clean Obsidian`, `Blueprint Steel`).
- **Bottom Transport Strip:** Left (`Reload`, `Play`, `Pause` → `noLoop()`, `Reset`); Right (`Export HTML`, `PNG`, `Record`, `Pocket Knife`).
- **Shared Context Menu (invisible until triggered):** Single portal-rendered menu handling Global Canvas and Per-Capsule actions without per-card DOM listener bloat.
- **5-Tab Pocket Knife Drawer (collapsed by default):**
  1. `Cartridges` — Live Sketch Parameters + 4 Proof-Carrying Cartridges (SHA-256 verified before mount).
  2. `Proof Slab` — SCITT/COSE (`RFC 9942`/`9943`), Vaara (`seq`/`runningCount`), Sello notarized log, offline bundle export.
  3. `Routing` — WebGPU primary / WASM SIMD fallback / WebNN progressive enhancement, worker-isolated model cache.
  4. `Backends` — WebTransport HTTP/3, `crossOriginIsolated` pill, Seqlock ring stats, GAS intake quota, CQC/MCP probe.
  5. `Glass-Box` — Admin-Pinned HTTP `423` E-Stop, Two-Seed Replay, PQC vtable badge, 2cVM manifest status, 4–6h Watch / 120-min Studio Lease timer.

---

## 2. Six Verified Engineering & Compliance Caveats

1. **WebNN not cross-browser baseline (Dec 2026):** Default to WebGPU (ONNX Runtime Web / Transformers.js) in a dedicated Web Worker, WASM SIMD fallback, WebNN progressive enhancement only.
2. **Touch long-press collision:** Keep desktop right-click / two-finger tap for context menu; restrict `300 ms` touch grab to capsule header/border (`<6 px` drift); use `650 ms` empty-stage hold or `···` button for touch context menu.
3. **2cVM asymmetry & physical DDR5 attacks:** Keep high-churn ring buffers outside random-write Wasm sandboxes (~2× overhead); mitigate physical bus interposers (`Battering RAM`, `TEE.fail`, `DDRop`) with external SCITT/VCP anchoring and witness cosigning.
4. **Firecracker snapshot CSPRNG reuse:** Require `VMGenID` + `virtio-rng` reseeding (Linux 5.18+ x86 / 6.10+ ARM64) before signing on restored microVM clones.
5. **RFC 9942 verifier pinning:** Out-of-band pin leaf-hashing entry rules and trusted service keys inside `Proof Slab`; track `Vaara` and `VCP` as Internet-Drafts.
6. **IP HoldCo DEMPE & Ontario Job Grant (May 2026):** HoldCo requires operational DEMPE staff + ex-ante valuation; OJG requires delivery via an eligible third-party Ontario training provider operating ≥2 years.

---

## 3. On-Disk Module Alignment (`veklom-rcpt-1410-proof`)

| Layer | File | Status |
| --- | --- | --- |
| Seqlock SAB + WebGL 16-cap | `src/sabLayout.mjs`, `src/workers/` | **`TESTED/VERIFIED`** |
| HTTP `423` E-Stop + RFC 8785 Ledger | `src/epochStopGate.mjs`, `src/gnomLedger.mjs` | **`TESTED/VERIFIED`** |
| SCITT / Vaara / Sello / 2cVM manifest | `src/v4TrustLayer.mjs` | **`TESTED/VERIFIED`** (software layer; host TEE flags `false`) |
| RP2040 Edge PQC routing policy | `src/edgePqcPolicy.mjs` | **`TESTED/VERIFIED`** (policy only; `measuredOnHost: false`) |
| 5-Tab Pocket Knife + Shared Context Menu UI | `public/index.html`, `public/app.js` | **`DESIGN` / Pending UI refactor** (current `public/` is full Spatial Stage console) |
| WebGPU ONNX Worker / `p5.min.js` local vendor | — | **`MISSING`** (not yet bundled) |
