# Evidence-First Audit Report — 2026-12-20

**Scope:** `C:\Users\veklom\.gemini\antigravity\scratch\veklom-rcpt-1410-proof` (Command Factory v3) and sibling check across `C:\Users\veklom\.gemini\antigravity\scratch`.  
**Rule:** Zero Fake Theatre — every item is classified strictly from on-disk evidence as `TESTED/VERIFIED`, `SIMULATED`, `DESIGN`, or `MISSING`.

---

## 1. Fresh Verification Commands Executed (2026-12-20)

| Check | Command | Exit Code | Result |
| --- | --- | --- | --- |
| Unit / Integration / E2E | `node --test test\*.test.mjs` | `0` | **31/31 passing** (`12,120.8 ms`) |
| Adversarial Mutation Audit | `node bin/rcpt-1410.mjs mutate --json` | `0` | **3/3 killed** (`killRate: 1.0`): `MUT-01` (4,827 tears caught), `MUT-02` (`9007199254740993` vs `9007199254740992` bit-loss caught), `MUT-03` (HTTP `423` stale/post-latch caught) |
| Live Smoke Suite (`:4149`) | `node bin/rcpt-1410.mjs smoke --port 4149 --json` | `0` | **19/19 passing** (`EXECUTION.VERIFIED`) |
| Hardware & Crypto Probe | `node bin/rcpt-1410.mjs doctor --json` | `0` | `win32`/`x64`, Node `v22.23.5`, OpenSSL `3.5.9`: `ed25519=true`, `x25519=true`, **`mlDsa65=false`**, **`mlKem768=false`** (`HOST_OPENSSL_NO_ML_DSA_65_USING_ED25519_PLUS_ENVELOPE_SLOT`) |
| Ledger & Receipt Verify | `node bin/rcpt-1410.mjs verify --json` | **`1`** | **Drift detected:** `data/gnom-ledger.jsonl` is internally valid (**19 blocks**, head `5ea126dc7dbc38ef0db9d83890d9adcdcecffac9b71ced68e95da0c3bbd2198a`), but `data/rcpt-1410-verified.json` still references an older `ledgerHeadHash`. (Invoking `verify` outside the repo root also resolves `data/` relative to `cwd` rather than package root.) |

### Artifact SHA-256 Hashes
- `data/rcpt-1410-verified.json`: `EC943E3BEB87611D769E26F31ACCDFF00A2CF616C9CF10123633644D5ACBD948`
- `data/gnom-ledger.jsonl`: `0407741ACB242EE4F146BDE1DF4C1F36267EC82E01ED326810C2AF6044D79538`

---

## 2. Four-Blueprint Status Matrix

| Blueprint | Status | On-Disk Evidence / Gap |
| --- | --- | --- |
| **Veklom Modular Command Factory v3** (`veklom-rcpt-1410-proof`) | **`TESTED/VERIFIED`** (with 1 receipt drift note) | Full zero-dep Node ESM implementation in `src/`, `bin/rcpt-1410.mjs`, `public/`, `locales/{en-CA,fr-CA,es}.json`, `test/rcpt1410.test.mjs`, `test/v3Gates.test.mjs` (`31/31` pass, `19/19` smoke pass, `3/3` mutations killed). Host OpenSSL lacks `ML-DSA-65` / `ML-KEM-768` (honestly reported via `doctor`). Re-seal `data/rcpt-1410-verified.json` against the latest ledger head to restore exit `0` on `verify`. |
| **Veklom Nexus Protocol (VNP v0.1.15 → v0.1.16)** | **`DESIGN` / `MISSING`** | No VDF/time-lock Delayed Epoch Disclosure, Emergency Topology State, or MAD-bounded proxy cap modules found in `veklom-rcpt-1410-proof`. |
| **CO2 Router Quantum & Counterfactual MCP Extension** | **`MISSING`** (in this repo) | Sibling directory `C:\Users\veklom\.gemini\antigravity\scratch\ecobe-mvp` exists on disk, but `probe_qpu_coherence → POST /api/v1/ci/authorize` is not implemented inside `veklom-rcpt-1410-proof`. |
| **1847 vs. 1861 Architecture / ReinCivics Control Plane** | **`DESIGN` / `MISSING`** | Not implemented on disk in `veklom-rcpt-1410-proof` (no eBPF/Firecracker/Base-L2/SPIFFE-SPIRE/Wasmtime runtime here). |

---

## 3. Lifecycle, CLI Gate, API, MCP & UI Surfaces (`veklom-rcpt-1410-proof`)

| Surface | Status | Evidence |
| --- | --- | --- |
| **API Maturity (REST + SSE + WS + OpenAPI 3.1)** | **`TESTED/VERIFIED`** | `/api/spec`, `/api/v1/telemetry/snapshot`, `/ws/telemetry` (RFC 6455), SSE `Last-Event-ID`, COOP/COEP/CORP headers, HTTP `423` E-Stop, HTTP `422` Shadow-Mirror, HTTP `413` oversized body, HTTP `400` malformed Host. |
| **CLI Gate (`bin/rcpt-1410.mjs`)** | **`TESTED/VERIFIED`** (minor `cwd` path bug) | `doctor`, `mutate`, `smoke`, `transport`, `pqc`, `lease`, `relay`, `ports`, `help --json` with exit codes `0/2/4/5`. Fix: resolve `data/` relative to package root so `verify` works from any `cwd`. |
| **SDK (`src/sdk.mjs`)** | **`TESTED/VERIFIED`** | `VeklomCommandFactoryClient` tested for no-retry on `423`/`409`/unkeyed `POST` and retry on transient `503`. |
| **MCP (`src/mcpServer.mjs`)** | **`TESTED/VERIFIED`** | Stdio JSON-RPC 2.0 server tested with live shared state, `isError: true`, and HITL gating on `pqc_key_rotate`. |
| **Spatial Stage UI (`public/`)** | **`TESTED/VERIFIED`** | Interactive Spatial Stage app (`index.html`, `styles.css`, `app.js`, `browserSabWorker.js`, `VeklomActivityCue.{js,css}`), bilingual `en-CA` / `fr-CA` (Québécois OQLF) / `es`. |
| **Dedicated Marketing Landing Page** | **`MISSING`** (in this repo) | `public/index.html` on `:4140` is the interactive Spatial Stage console, not a standalone public marketing landing page. |

---

## 4. Prioritized Gap-Closure Plan

1. **P0 — Reproducible `verify` pass:** Resolve `data/` paths relative to `import.meta.url` in `bin/rcpt-1410.mjs` and re-seal `data/rcpt-1410-verified.json` (or isolate test ledger writes to a temp file) so `verify --json` exits `0`.
2. **P1 — Public Landing Page:** Either route a dedicated landing page at `/landing` or confirm which existing Cloudflare Pages app (`veklom-pages.pages.dev`, `veklom-kinetic3d.pages.dev`, `veklom-ops-command.pages.dev`) serves as the single unified public front door.
3. **P2 — VNP v0.1.16 & CO2 Router Quantum/CQC:** Only build if you want them implemented as real code with tests; otherwise keep them explicitly tagged `DESIGN` in docs and outreach.
4. **P3 — `VeklomActivityCue` parity check:** Copy `C:\Users\veklom\Downloads\cues` into the workspace if you want visual/binary parity verification against `public/VeklomActivityCue.{js,css}`.
