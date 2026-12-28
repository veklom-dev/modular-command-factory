# VEKLOM Full Launch Master Playbook — Ports, Routing, Marketing & Triage Record

**Canonical Record Date:** 2026-12-09 *(updated 2026-12-19 with Command Factory v2 `:4140` / `:4149` RCPT-1410 record)*
**Purpose:** Single source of truth for every VEKLOM product, locked port, live public URL, strategic release channel, launch sequence, and incident triage command so nothing collides and if anything breaks, you know in 10 seconds where to go first.

---

## 0. Verified Public URL Status (checked 2026-12-14 — overrides any "LIVE"/"Ready to route" label below)

| Product | Use this URL in posts/outreach | Last check |
|---|---|---|
| Skies by Veklom (Cloudflare Edge — 0 MB laptop RAM) | `https://veklom-pages.pages.dev/` | HTTP 200 (verified 2026-12-14) |
| Kinetic3D (Cloudflare Edge + Launch Video — 0 MB laptop RAM) | `https://veklom-kinetic3d.pages.dev/` | HTTP 200 + MP4 HEAD 200 (verified 2026-12-14) |
| RaftSlab (Cloudflare Edge — 0 MB laptop RAM) | `https://veklom-ops-command.pages.dev/` | HTTP 200 (verified 2026-12-14) |
| Skies by Veklom (Tunnel) | `https://veklom.com` | HTTP 200 (verified 2026-12-14) |
| Skies API health (Private-Side Proof Node) | `https://api.veklom.com/api/ready` | HTTP 200 (verified 2026-12-14) |
| Kinetic3D (Tunnel) | `https://preview.veklom.com/landing` | HTTP 200 (verified 2026-12-14) |
| RaftSlab (Tunnel) | `https://command.veklom.com/` | HTTP 200 (verified 2026-12-14) |
| CapabilityOS RC1 (UI) | `https://os.veklom.com/` | HTTP 200 (WSL2 Docker, 12/12 containers healthy) |
| CapabilityOS VLink / CAPI / PGL / CAPPO / LockerPhycer | `https://vlink.veklom.com/`, `https://capi.veklom.com/health`, `https://pgl.veklom.com/health`, `https://cappo.veklom.com/health`, `https://lockerphycer.veklom.com/health` | HTTP 200 (all 5 verified 2026-12-13) |

> **Do not publish** `skies.`, `kinetic3d.`, `raftslab.`, `raftlab.`, `strata.`, `sentinel.`, `data.`, `terminal.veklom.com`: they time out (no DNS/tunnel record). The first three are only aliases of the apps above. **Veklom Modular Command Factory v2 (`:4140`, smoke `:4149`)** is verified **localhost / partner-embed only** (no public subdomain claimed).

---

## 1. Master Zero-Overlap Port, Domain & Runtime Map (Locked — Do Not Reuse Across Apps)

| Product / Division | Locked Port(s) | Live Public URL (Today) | Target Production URL | Local Runtime Path | Persistence / Cloud | Status |
|---|---|---|---|---|---|---|
| **Skies by Veklom** (Flagship Sovereign OS) | `5000` (daemons: `5001`, `5081`, `5092`) | `https://veklom.com` | `https://skies.veklom.com` | `skies-by-veklom` | Local SQLite WAL + Supabase `ca-central-1` Montreal | LIVE (HTTP 200, 15h+ uptime) |
| **Kinetic 3D** (Verified Physical Software IDE) | `6000` | `https://preview.veklom.com/landing` | `https://kinetic3d.veklom.com` | `suite/kinetic3d` | Local SQLite | LIVE (HTTP 200 + `kinetic3d-launch.mp4`) |
| **RaftSlab** (Visual Architecture Canvas) | `8100` (clear of `8000–8099`) | `https://command.veklom.com` | `https://raftslab.veklom.com` | `suite/raftslab` | Local SQLite | LIVE (HTTP 200) |
| **V-Chip Sentinel** (OT / Network `.pcap` & Suricata Edge) | `8200` (never `:8000`) | Ready to route | `https://sentinel.veklom.com` | `v-chip-sentinel` | Local SQLite + AES-256-GCM JSONL vault | Verified locally (8/8 pytest passing on 2026-12-12) |
| **vgpu-fabric-os** (Raft Slab compute/memory spine) | `8300` (e2e test `8399`) | Localhost only | Not public | `vgpu-fabric-os` | Local SQLite WAL + AES-256-GCM ledger | Port locked; verified 2026-12-13 |
| **CapabilityOS RC1** (Governed Execution Core) | `3000` (vlink), `3002` (fe), `3003` (capi), `8001` (pgl), `8002` (cappo), `8025` (mailpit), `8092` (lockerphycer) | `https://os.veklom.com` (+ 5 service hosts) | `https://veklom.com` | `veklom-rc1.1-cleanroom` | Postgres + Redis + PGL SQLite | LIVE (HTTP 200 on all 6, 12/12 healthy) |
| **Veklom ActiveCore** (Stateful Agent Cloud) | `9500` | Ready to route | `https://data.veklom.com` | `veklom-activecore-complete` | Standalone local / cloud burst | Built (Electron + Web); `tsc` 0 errors |
| **VEKLOM VSwitch** (UACP v5 / RealTerminal) | `4400` | LIVE locally (`127.0.0.1:4400`) | `https://terminal.veklom.com` (needs DNS) | `terminalclicurrent` | 56-node Merkle-DAG + `0 → 1` Permit Engine | LIVE & verified 2026-12-14 |
| **Veklom Nexus** (x402 v2 Sovereign Settlement Hub) | `4020` (smoke `4029`) | Localhost today | `https://nexus.veklom.com` (needs DNS) | `veklom-nexus` | SharedFileNonceLedger + Ed25519 CR4 chain | Port locked; 65/65 unit, 7/7 smoke |
| **Veklom Modular Command Factory v2 (RCPT-1410)** | **`4140` (smoke `4149`; clear of `3000–3099`, `4020/4029`, `4317`, `4400`, `8000–8099`)** | **Localhost / Partner Embed (`http://127.0.0.1:4140`)** | **Partner White-Label Embed / Localhost** | **`veklom-rcpt-1410-proof`** | **`5.04 MB` Seqlock SAB (64B/128B) + RFC 8785 SHA-256 / AES-256-GCM AAD `GnomLedger`** | **Verified 2026-12-19 (`13/13` `node:test`, `508,245/s` burst, `0.0101 ms` P99, `0%` tearing, `3/3` mutations, `COOP/COEP` + `/llms.txt` + `/.well-known/agent.json` + `/.well-known/mcp.json` + `:4149` smoke PASS)** |
| **Vektor by VEKLOM** (3D CAD / DFM Workbench) | `4317` | `https://veklom-vektor.pages.dev/` | `https://vektor.veklom.com` | `vektor` | Local `.vektor` + SSE + Stripe/x402 | v1.0.0 verified (52/52 tests) |
| **TRIAD** (High-Frequency Spatial Engine) | `7000` | Localhost `127.0.0.1:7000` | `https://triad.veklom.com` (needs DNS) | `triaidnewzip` | `triadd.exe` + KMS license store | LIVE locally (27/27 tests) |
| **STRATA OS** | `9000` | Offline (needs DNS) | `https://strata.veklom.com` | `strata-os new(1)` | ACID SQLite + AES-256-GCM | Port locked (`PORT=9000`) |
| **vklm-diode-os** (Air-Gap 1,460B Egress Add-On) | `3145` / `3147` / `9460` | Enterprise Add-On | Enterprise Add-On | `vklm-diode-os` | SQLite WAL CR1 + Ed25519 offline bundles | Verified (20/20 tests) |
| **CO2 Router (`ecobe-mvp`)** | Vercel Cloud (0 MB RAM) | `https://ecobe-mvp.vercel.app` | `https://co2router.com` | `ecobe-mvp` | Vercel + `ecobe-engine` | LIVE on Vercel (24/24 tests) |
| **veklom-rsi-factory** | CLI / Watchdog (< 25 MB RAM) | Local / Edge Manifest | Autonomous Factory | `veklom-rsi-factory` | SHA-256 `rsi-receipts.jsonl` | Verified 2026-12-14 |
| **veklom-browser-agent** | `47821` (`127.0.0.1` only) | Localhost only | Localhost only | `veklom-browser-agent` | AES-256-GCM audit log | Built (32/32 unit, 14/14 Edge E2E) |
| **Ollama (Local LLM)** | `11434` | Localhost only | Localhost only | System daemon | Local models | Installed |
| **Cloudflare Tunnel (QUIC)** | Outbound UDP/QUIC | Tunnel `0061f2f2-3eaf-4fb6-add3-5916f8cc651c` | Canadian Bare Metal | `config.yml` | Toronto `yyz01/03/04` edge | LIVE (4 QUIC connections) |

---

## 2. Strategic Channel-by-Channel Marketing & Release Matrix

*(Original Playbook matrix preserved — plus new Command Factory v2 embed/discovery wedge.)*

- **LinkedIn (Canadian CTOs, CISOs, Bank/Health/Gov leaders):** Skies by Veklom + VKLM Cloud (`kinetic3d-launch.mp4` as proof). *Command Factory v2 angle:* "Zero-copy Seqlock spatial operator layer with built-in EU AI Act Article 14(4)(a/b/d) compliance and bilingual `en-CA`/`fr-CA` support."
- **X / Twitter:** Kinetic 3D + Skies Cloud ($0) + 20s clips of Command Factory `:4140` (`0%` tearing, `HTTP 423` E-Stop latch).
- **Direct Founder / Partner Outreach:** OpenAI Partner Portal, Peter Steinberger, Canadian Design Partners — lead with verified HTTP 200 URLs (`https://veklom.com`, `https://preview.veklom.com/landing`).
- **GitHub Releases + Show HN:** Skies Cloud ($0) + Kinetic 3D + `veklom-rcpt-1410-proof` zero-dependency Seqlock benchmark (`508,245/s` vs JSON `postMessage`).
- **Reddit:** `r/LocalLLaMA` & `r/selfhosted` → Skies; `r/robotics` → Kinetic 3D; `r/cybersecurity` → V-Chip Sentinel; `r/javascript` / `r/webdev` → zero-copy `SharedArrayBuffer` Seqlock (`RCPT-1410`).
- **Google Search / SEO & AI Discovery:** Submit live domains in Google Search Console; Command Factory v2 (`:4140`) ships built-in `/llms.txt`, `/robots.txt`, `/sitemap.xml`, `/.well-known/agent.json`, and `/.well-known/mcp.json` under `COOP: same-origin` & `COEP: require-corp`.

---

## 3. Sequenced Launch Roadmap

1. **Phase 1 — Pre-Flight (48h):** Privatize non-Veklom GitHub repos (`Pollernater`, `Knight`, `Surpreme`), rotate exposed Supabase key, send priority outreach, cut Skies Desktop `.exe` release.
2. **Phase 2 — Legal & Sovereign Infra (Weeks 1–2):** Incorporate Federal CBCA CCPC ($200 CAD), wire Zoho Mail + Amazon SES `ca-central-1`, migrate public origins onto 1 Quebec bare-metal Linux node.
3. **Phase 3 — Scale & Co-Founders (Months 1–3):** Recruit Systems/Crypto co-founders, land 2–3 Canadian regulated design partners ahead of May 1, 2027 OSFI E-23 / AMF deadline, activate spin-outs.

---

## 4. First-Responder Incident & Triage Playbook (10-Second Lookup)

| Symptom / What Happened | First Place to Look | Exact Fix / Command |
|---|---|---|
| `https://veklom.com` shows HTTP 530 | `cloudflared` tunnel stopped | `& 'C:\Users\veklom\.cloudflared\cloudflared.exe' tunnel --protocol quic --config 'C:\Users\veklom\.cloudflared\config.yml' run 0061f2f2-3eaf-4fb6-add3-5916f8cc651c` |
| `https://veklom.com` shows HTTP 502 | Local origin `:5000` / `:6000` / `:8100` down | `Get-NetTCPConnection -LocalPort 5000,6000,8100 -State Listen` |
| Slow first load (20–40s) | Windows paged idle Node process to disk | Warm URL once or move to Canadian bare metal |
| Supabase receipt sync fails (401/403) | `skies-by-veklom\.env` | Verify `service_role` key & RLS insert grant; test `POST :5000/v1/cloud/sync/push` |
| Port already in use (`EADDRINUSE` / exit `4`) | Reserved VEKLOM port collision | Run `node bin/rcpt-1410.mjs ports`; never shift into `3000–3099` or `8000–8099` |
| **Command Factory `:4140` shows `COI: FALLBACK SSE`** | Missing `COOP`/`COEP` headers or non-localhost HTTP | Serve via `node bin/rcpt-1410.mjs serve --port 4140` and run `node bin/rcpt-1410.mjs doctor` |
| **Command Factory `:4140` returns `HTTP 423 Locked`** | Epoch-fenced E-Stop latched | Click Tier-3 **Reset** in Zone 1 top bar or send `RESET_ESTOP` with `intentEpoch > highwaterEpoch` to `/api/v1/governance/command` |
| **Verify Command Factory health without touching `:4140`** | Isolated smoke port `:4149` | `node bin/rcpt-1410.mjs smoke --json` |

---

## 8. Dec 9–19 Production Hardening & Verification Records

### 8.D Additional Verified Local Modules (Zero Port Collisions)
- **Veklom ActiveCore v3.0.0 (`:9500`)**
- **V-Chip Sentinel Phase 1 (`:8200`)** — 8/8 pytest passing (2026-12-12)
- **Native Rust Hot Path (`veklom-native.exe`)** — 62.16 MB/s, 16.96× speedup
- **Vektor v1.0.0 (`:4317`)** — 52/52 tests, Edge live
- **STRATA OS v4.0.0 (`:9000`)** — clear of CapabilityOS VLink (`:3000`)
- **Veklom Nexus v0.3.0-beta.1 (`:4020` / smoke `:4029`)** — 65/65 unit, 7/7 smoke
- **VKLM Diode OS v4.0.0 (`:3145` / `:3147` / `:9460`)** — 20/20 tests
- **Veklom Modular Command Factory v2 — RCPT-1410 (`:4140` / smoke `:4149`)** — **Verified 2026-12-19:**
  - Zero-overlap port registry guard (`src/portRegistry.mjs`) blocks collisions fail-closed with exit code `4`
  - 64B & 128B isolated-`S` Seqlock `SharedArrayBuffer` (`5,041,216 B` / `5,041,408 B`)
  - Live `node:worker_threads` burst: **`508,245` updates/sec** (`11.22×` vs JSON IPC), **`p50 read 1.8 µs`**, **`p99 frame 0.0101 ms`**, **`0` tears / `4,000` live reads**, `3/3` adversarial mutations killed, `seedDrift = 0`
  - Strict RFC 8785 (JCS) + AES-256-GCM AAD `GnomLedger` + AISS v2.0 `Ed25519` VDR chain + EU AI Act Article 14(4)(a/b/d)
  - Live `COOP`/`COEP` discovery routes: `/llms.txt`, `/robots.txt`, `/sitemap.xml`, `/.well-known/agent.json`, `/.well-known/mcp.json`, `/api/spec`, `/api/v1/system/ports`
  - Sealed Receipt SHA-256: `55178e9faa6a2cb5dbd35d5c699e9377d05ecdc7f6e9a04867a2befaa1a7c0ee` · Quality Score: **`94.5 / 100`**
