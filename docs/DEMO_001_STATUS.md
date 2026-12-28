# VEKLOM Connected Experience: Demonstration 001 — Status

**Date:** 2026-12-27  
**Repos:**
- `C:\Users\veklom\.gemini\antigravity\scratch\veklom-rcpt-1410-proof` (`43/43` tests, `19/19` smoke, `3/3` mutations, `verify --json` exit `0`, `21` ledger blocks)
- `C:\Users\veklom\Downloads\agent-in-a-box` (`107/107` tests, `tsc` `0` errors, `eslint firestore.rules` `0` errors, `npm run build` exit `0`)

---

## Verified Locally vs. Pending External Proof

| Gate | Status | Notes |
| --- | --- | --- |
| **3-Box Classroom / Teams Logic (`lib/connectedWorkspaces.test.ts`)** | **`TESTED/VERIFIED`** | In-process isolation, HTTP `423` freeze, role ACLs, 12/12 adversarial reject + 12/12 benign allow, 30-box tier with 0 cross-session leaks. |
| **Receipt Integrity (`Prove → Seal → Verify → Promote`)** | **`TESTED/VERIFIED`** | `RCPT-1410` `PROMOTED_VERIFIED`, `vcsScore: 1`, `gnom-ledger.jsonl` 21 valid blocks. |
| **Independent Multi-Client Sync + Service Restart Persistence** | **`PENDING`** | Needs live HTTP/Firestore restart test with 3 separate browser clients. |
| **Interactive VS Code GitHub Copilot MCP Round-Trip** | **`PENDING`** | Needs live Copilot tool call + returned `structuredContent` evidence. |
| **Native PQC / TEE / RP2040 Hardware** | **`PENDING`** | Host OpenSSL `3.5.9` lacks `ML-DSA-65`/`ML-KEM-768`; no TEE/RP2040 attached. |
| **Signed Windows `.msi`/`.msix` Release** | **`PENDING`** | Needs GitHub push + `AZURE_TRUSTED_SIGNING_*` secrets. |
| **Base Sepolia Contract Deploy** | **`PENDING`** | Needs Foundry folder + 5 public addresses. |
