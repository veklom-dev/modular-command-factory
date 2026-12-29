> **Status Notice:** Any smart-contract, on-chain, or Base Sepolia testnet references in this portfolio are **TESTNET-ONLY & UNAUDITED** and must not be used for production mainnet funds prior to an independent third-party security audit.

<div align="center">

<img src="./assets/veklom-logo.svg" alt="VEKLOM" width="88">

# Modular Command Factory by Veklom

### Zero-copy Seqlock telemetry, fail-closed HTTP 423 governance, and verifiable execution receipts.

**A VEKLOM Technology Product**

[Website](https://veklom.com/) |
[Architecture](./docs/ARCHITECTURE.md) |
[Evidence Audit](./docs/EVIDENCE_FIRST_AUDIT_2026-12-20.md) |
[Brand Tokens](./docs/VEKLOM_BRAND_IDENTITY_TOKENS.md) |
[Manifest](./veklom.yaml)

</div>

---

# 01. Corporate & Product Identity

| Field | Value |
| --- | --- |
| Legal Entity | Veklom Inc. |
| Jurisdiction | Canada |
| Corporate Statute | Canada Business Corporations Act (CBCA) |
| Product | Modular Command Factory by Veklom |
| Product ID | VKLM-MCF-001 |
| Division | Spatial Command & Runtime Governance |
| Repository Type | Source & Distribution |
| Product Version | `0.3.0-rcpt1410` |
| Documentation Version | `VGS-004` (`1.0.0-draft`) |
| Development Status | `IMPLEMENTED` |
| Verification Status | `VERIFIED_LOCAL` (43/43 tests, 19/19 smoke, 3/3 mutations killed) |
| Ownership Status | `PENDING_VERIFICATION` |
| License | See [`LICENSE`](./LICENSE) (All Rights Reserved — Evaluation & Discovery Only) |
| Maintainer | Veklom Inc. (`veklom-dev`) |
| Last Reviewed | `2026-12-28` |

Corporate identity verification:
- Legal name: Veklom Inc.
- Incorporation number: `NOT DISCLOSED` (pending verification in corporate registry)
- Corporate identity does not establish ownership of every asset contained in this repository.

---

# 02. Executive Overview

## What is Modular Command Factory by Veklom?
Modular Command Factory is a zero-dependency Node.js runtime and spatial command shell built to decouple calm, human-facing visual telemetry from deterministic machine-to-machine execution. Instead of forcing operators and automated agents through sluggish, tabbed dashboards that mix UI renders with execution authority, it provides a two-thread Seqlock `SharedArrayBuffer` runtime, an epoch-fenced `HTTP 423` emergency stop gate, strict RFC 8785 (JCS) + AES-256-GCM hash-chained receipts, software SCITT/Vaara/Sello/2cVM manifest primitives, and a constrained-edge PQC routing policy.

## Who is it for?
- **Developers** integrating governed telemetry, CLI/SDK/MCP surfaces, and standalone receipt verification.
- **Enterprise evaluators** assessing fail-closed AI/agent execution controls and auditability.
- **Operations teams** pairing `Agent In A Box` (`box.veklom.com`) with a centralized command runtime.

## Who is it not for?
- Deployments requiring native `ML-DSA-65`, AMD SEV-SNP, Firecracker microVMs, or physical RP2040 attestation on Windows hosts lacking that hardware/OpenSSL support.

---

# 03. Problem, Solution & Differentiation

| Capability | VEKLOM Approach | Evidence |
| --- | --- | --- |
| Zero-Copy Telemetry | Two-thread 64B/128B Seqlock `SharedArrayBuffer` (`235,847/s` vs. `21,500/s` legacy JSON, `0` tears, `p99: 0.0407 ms`) | `VKLM-EVD-001` |
| Fail-Closed Authority | Monotonic epoch-fenced E-Stop (`HTTP 423 Locked`) halting live OS worker + idempotency checks | `VKLM-EVD-002` |
| Tamper-Evident Receipts | Strict RFC 8785 (JCS) + AES-256-GCM ledger + standalone `bin/verify-receipt.mjs` CLI | `VKLM-EVD-002` |
| v4/v5 Trust Layer | SCITT/COSE Merkle inclusion proofs, Vaara `backLink` pairs, Sello `Ed25519` receipts, RP2040 edge policy | `VKLM-EVD-003` |

*No competitive superiority is implied without documented comparative testing. Local benchmark results apply strictly to the tested Windows x64 workload.*

---

# 04. Capabilities & Maturity

| ID | Capability | Status | Evidence |
| --- | --- | --- | --- |
| `VKLM-CAP-001` | Two-Thread Seqlock `SharedArrayBuffer` Runtime + LTTB | `VERIFIED` | [rcpt-1410-verified.json](./data/rcpt-1410-verified.json) |
| `VKLM-CAP-002` | Epoch-Fenced `HTTP 423` E-Stop & RFC 8785 Ledger | `VERIFIED` | [gnom-ledger.jsonl](./data/gnom-ledger.jsonl) |
| `VKLM-CAP-003` | SCITT / Vaara / Sello / 2cVM Manifest Software Layer | `IMPLEMENTED` | [v4v5Falsification.test.mjs](./test/v4v5Falsification.test.mjs) |
| `VKLM-CAP-004` | Native `ML-DSA-65` / AMD SEV-SNP / Firecracker / RP2040 | `PLANNED` | N/A |

---

# 05. System Architecture & Trust Boundaries

- **Locked Ports:** `:4140` (primary server), `:4149` (smoke suite). Zero overlap with reserved CapabilityOS ranges (`3000–3099`, `8000–8099`).
- **Headers:** `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: same-origin`.
- **Interfaces:** REST (`/api/spec`, `/api/v1/*`), SSE, RFC 6455 WebSocket (`/ws/telemetry`), CLI (`bin/rcpt-1410.mjs`), typed SDK (`src/sdk.mjs`), and stdio JSON-RPC 2.0 MCP server (`src/mcpServer.mjs`).
- See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for the full architecture.

---

# 06. Product Boundaries & Limitations

| ID | Limitation | Impact | Mitigation |
| --- | --- | --- | --- |
| `VKLM-LIM-001` | Host OpenSSL `3.5.9` lacks `ML-DSA-65` / `ML-KEM-768` | No native lattice signing on this host | `doctor` command reports flags honestly (`false`) |
| `VKLM-LIM-002` | No AMD SEV-SNP, Firecracker, Wasmtime, or RP2040 attached | Software manifest/policy only | Explicit `measuredOnHost: false` & `false` TEE flags |

---

# 07. System Requirements

| Requirement | Specification |
| --- | --- |
| Operating System | Windows 11 x64 / Linux x64 |
| Runtime | Node.js `v22.23.5` (zero external npm dependencies) |
| Memory | `< 6 MB` `SharedArrayBuffer` footprint (`~5.04 MB` 64B stride) |

---

# 08. Installation & Quick Start

```bash
# Run full automated test suite (43 tests)
node --test test/*.test.mjs

# Run live smoke suite on locked port :4149
node bin/rcpt-1410.mjs smoke --port 4149 --json

# Run adversarial mutation audit (3/3 killed)
node bin/rcpt-1410.mjs mutate --json

# Run standalone receipt verifier CLI
node bin/verify-receipt.mjs data/rcpt-1410-verified.json data/gnom-ledger.jsonl

# Start local server on locked port :4140
node bin/rcpt-1410.mjs serve --port 4140
```

---

# 09. Reproducibility & Evidence

- **Independent verification status:** `PENDING` (local reproducible results verified on Windows x64, Node `v22.23.5`).
- **`data/rcpt-1410-verified.json`:** `PROMOTED_VERIFIED` (`vcsScore: 1`, `receiptSha256: f22d2f86199725d065e311eb14b7f6e440a255567713b8223a13e507df16390f`)
- **`data/gnom-ledger.jsonl`:** 21 valid blocks (`headHash: 37114f5913949984b883eade3cd17c54ae082dd032d7793d0abbda577fe8f448`)

---

# 10. Security & Privacy

- Do not publicly disclose exploitable vulnerabilities before coordinated private disclosure via [`SECURITY.md`](./SECURITY.md) (`security@veklom.com`).
- References to PIPEDA or Québec Law 25 are design considerations, not proof of regulatory certification.

---

# 11. Intellectual Property & Licensing

Veklom Inc. identifies this repository as part of its technology portfolio. This designation does not independently establish legal ownership of every included asset. Commercial licensing inquiries: [https://veklom.com](https://veklom.com).

---

# 12. Machine & AI Discovery

- Manifest: [veklom.yaml](./veklom.yaml)
- AI/SEO routes served live by server: `/llms.txt`, `/robots.txt`, `/sitemap.xml`, `/.well-known/agent.json`, `/.well-known/mcp.json`.

---

# 13. Roadmap

- **Released:** Seqlock SAB runtime, HTTP `423` E-Stop, RFC 8785 ledger, v4/v5 software trust layer, standalone receipt verifier CLI, bilingual `en-CA`/`fr-CA`/`es` Spatial Stage.
- **In Progress:** `VEKLOM-SHARED-SESSION-001` integration with `Agent In A Box` (`box.veklom.com`).
- **Planned:** Native `ML-DSA-65`, Linux KVM TEE/Firecracker attestation, signed Windows installers.

---

# 14. Federal Incorporation Disclaimer & Legal Notices

Veklom Inc. is identified as a Canadian corporation incorporated under the Canada Business Corporations Act. Federal incorporation does not constitute Government of Canada endorsement, regulatory certification, approval of software or security claims, patent protection, trademark registration, automatic transfer of intellectual property, or a guarantee of commercial or technical performance.

Copyright © 2026 Veklom Inc. All rights reserved except as expressly permitted by applicable licenses.

---

<div align="center">

**VEKLOM**  
*Where Cloud Meets Its Private Side.*  
Canadian Technology · Governed Execution · Sovereign Infrastructure  
[https://veklom.com](https://veklom.com) · Standard: `VGS-004` (`1.0.0-draft`) · Last Reviewed: `2026-12-28`

</div>
