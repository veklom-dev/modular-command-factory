# VEKLOM Agent In A Box — 2027 Launch & Revenue Plan

**Goal:** Turn the verified 2026 build (`agent-in-a-box` + `veklom-rcpt-1410-proof`) into live public URLs, paid customers, and real demos.

---

## 1. Branding (Locked)
- **Product:** **VEKLOM Agent In A Box**
- **Tagline:** *Open the Box. Unleash Your Imagination.*
- **Enterprise Backbone:** **Veklom Modular Command Factory** (*governed interactive computing environment*)
- **Attribution:** *Powered by p5.js* (unmodified LGPL-2.1 library; 100% of boxes, governance, receipts, and runtime are VEKLOM IP).

---

## 2. What It Connects To (Real Backends)
Already implemented in `agent-in-a-box/lib/enterpriseConnectors.ts` & `server.ts`:
- **Live Streaming:** Server-Sent Events (`/api/telemetry/stream`) & WebSockets (`wss://`)
- **REST APIs:** Governed REST probe (`/api/connectors/rest-probe`)
- **AI & Agents:** MCP JSON-RPC 2.0 (`/api/mcp/manifest`, `/api/mcp/rpc`) + Gemini / OpenAI-compatible / local Ollama
- **SIEM / Audit:** Microsoft Sentinel Azure Monitor DCR export (`/api/siem/sentinel/export`)
- **Cloud Persistence:** Firebase Auth + Firestore (`northamerica-northeast1`, Montréal)

---

## 3. Three Live Demos to Show Buyers (Zero Slides)
1. **5-Minute Governed Box Demo (Enterprise / Microsoft):**
   - Ask → build a live interactive simulation → tweak slider → show `HTTP 200` receipt → inject malicious `fetch+eval` sketch → show **`HTTP 403 BLOCK`** → trigger E-Stop → show **`HTTP 423 Locked`** + hash-chained receipt.
2. **Factory Floor / Live Telemetry Twin (Ops / Manufacturing):**
   - Connect a live REST/SSE feed into a `<veklom-agent-box>` wall showing real telemetry updates, off-screen `noLoop()` pausing, and instant HTML/PNG export.
3. **Interactive AI Classroom / 3-Box Team Demo (Educators & Teams):**
   - Show the **3-Box proof** (`Creator`, `Collaborator`, `Supervisor`) with role ACLs, strict isolation, and `0` cross-session leaks.

---

## 4. Simple 3-Tier Pricing & Payment Rail
| Tier | Price | Who Buys It | Payment Rail |
| --- | --- | --- | --- |
| **Creator / Solo** | Free + BYOK or **$29/mo** | Indie devs, students, creators | Stripe Checkout (self-serve) |
| **Team / Workspace** | **$79–$149 / seat / mo** | Dev teams, classrooms, agencies | Stripe Subscriptions |
| **Enterprise Pilot** | **$2,500–$10,000/mo** (or paid 30-day pilot **$5k**) | Regulated ops, factories, banks | Invoice / EFT / Wire + MSA |

**Path to $100K (Simple Math):**
- **Either** 20 paid Enterprise Pilots at `$5,000` each = `$100,000`
- **Or** 4 Enterprise annual/monthly retainers at `$2,500/mo` = `$120,000/yr`
- **Or** 100 Team seats at `$85/mo` = `$102,000/yr`

---

## 5. Canadian Incentives (Track With Your CPA)
- **SR&ED Tax Credits:** Your 2026–2027 R&D work (Seqlock SAB, deterministic governance, falsification tests, receipts) should be tracked with timestamps, git commits, and test logs for your accountant to assess eligibility.
- **Workforce / Hiring Grants:** Track Ontario Job Grant (requires a qualifying third-party Ontario training provider operating ≥2 years) and federal WRRP once you begin hiring/training staff.

---

## 6. Immediate Next Action: Put `agent-in-a-box/dist` Live on Cloudflare
`cf` and `wrangler` are not yet in `PATH` on this machine. Run in your terminal:
```powershell
npm install -g cf
cf login
# Then deploy agent-in-a-box/dist via Cloudflare Workers Static Assets
```
*(No laptop RAM required once deployed — global HTTPS URL ready immediately for demos, outreach, and PWABuilder MSIX.)*
