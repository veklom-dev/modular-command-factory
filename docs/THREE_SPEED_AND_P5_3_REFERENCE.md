# Reference Note: Three-Speed Execution & p5.js 2.x → 3.0 Modernization

**Date:** 2026-12-27  
**Repo:** `C:\Users\veklom\.gemini\antigravity\scratch\veklom-rcpt-1410-proof`

---

## 1. Visual Prompt Injection (VPI) & Pure-VLM Limits
- Pure screenshot VLMs burn `>= 15,000` visual tokens/frame with `>= 1,000 ms` latency per action.
- Because vision encoders merge untrusted pixels into the same token sequence as instructions, VPI attacks compromise pure VLM agents (`VPI-Bench`: up to `51%` CUA / `100%` BUA deception; `AgentHijack`: `84.5%` T-ASR; `anamorpher` downscaling: `92.5%` PRR on LLaVA-1.5).

## 2. Three-Speed Execution (VNCI + Veklom)
| Path | Latency | Mechanism | Use |
| --- | --- | --- | --- |
| **Speed 1 — Reflex Path** | `< 10 ms` | Pre-indexed DOM / native APIs (`0` visual tokens) | Known, routine interactions & hard safety checks |
| **Speed 2 — Execution Path** | `500 ms – 2.0 s` | FSMs / DAGs + schema tripwires | Structured, repeatable transactional flows |
| **Speed 3 — Intelligence Path** | Async (`s – min`) | Cloud/local VLM/LLM + HITL gate | Unmapped layouts, ambiguity, contextual synthesis |

Safeguards: **VeriSafe** pre-action logic, **SnapGuard** visual anomaly filtering, **network-layer HTTP assertion** (e.g. `200 OK`), and **isolated sandboxes** with no standing credentials.

## 3. p5.js 2.x → 3.0 Alignment
- **ESM-first** modular distribution (tree-shakable, no global `window` pollution).
- **URAL** (Unified Rendering Abstraction Layer): 2D Canvas, WebGL/WebGL2, async WebGPU compute, Vector SVG.
- **Native TypeScript** declarations & CI (`tsc --noEmit`).
- **Parallel a11y DOM mirror** (`describe()` / `describeElement()`).

## 4. Shared Invariant Gate
`Admit(I) ⟺ V(I ⊢ S) ∧ V(I ⊢ B) ∧ V(I ⊢ O)`
- **S** (Structural): strict JSON Schema / `.d.ts`
- **B** (Behavioral): invariant & falsification tests
- **O** (Operational): latency, memory, egress, and `HTTP 423` / `403` fail-closed envelopes
