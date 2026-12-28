# VEKLOM Shared-Session Proof v1 (`VEKLOM-SHARED-SESSION-001`)

**Status:** Proposed — scoped and inventoried; awaiting `Agent In A Box` repo before wiring.  
**Rule:** Do not create a second authority system. Reuse the existing runtime ownership across the four repositories.

---

## 1. Canonical Contract (`veklom.shared-session.v1`)

```json
{
  "schemaVersion": "veklom.shared-session.v1",
  "sessionId": "session-example-001",
  "executionId": "execution-example-001",
  "policyVersion": "1.0",
  "intent": {
    "source": "copilot",
    "action": "simulation.update_parameter"
  },
  "authorization": {
    "decision": "PENDING"
  },
  "execution": {
    "status": "NOT_STARTED"
  },
  "evidenceDigest": null
}
```

---

## 2. Port Boundaries (Preserved)

- `47891`: `veklomd`
- `47892`: VEKLOM Gateway
- `47900`: Command Factory
- `11434`: Ollama
- `5000`: Skies

---

## 3. Initial On-Disk Inventory (2026-12-27)

| Repository | Path on Disk | Present? | Key Components Found |
| --- | --- | --- | --- |
| **`veklom-rcpt-1410-proof`** | `scratch\veklom-rcpt-1410-proof` | **Yes** | Seqlock SAB, HTTP `423` Epoch Gate, RFC 8785 ledger, `v4TrustLayer.mjs`, `edgePqcPolicy.mjs`, MCP stdio, CLI/SDK (`43/43` tests passing) |
| **`veklomd`** | `scratch\veklomd` | **Yes** | Rust crate (`Cargo.toml`), `command-factory/`, `visual-studio/`, `vnp-node/`, `sdk/`, `ebpf/`, `veklom.db`, `RUN_ALL_VERIFICATIONS.ps1` |
| **`ResonantGenesis.NativeSdk`** | `scratch\ResonantGenesis.NativeSdk` | **Yes** | .NET SDK (`.mcp.json`, `SekedGovernor.cs`, `TpmVerificationA...`, `VeklomCapability...`, `ResonantGenesis.NativeSdk.Falsifier`) |
| **`Agent In A Box`** | — | **Not yet in `scratch`** | Awaiting drop-in to map session/UI/MCP contract |

---

## 4. Three Acceptance Gates

- **Gate A — Identity consistency:** Copilot, Agent In A Box, and Command Factory resolve to the same authoritative `sessionId` and `executionId`.
- **Gate B — Enforcement consistency:** An approved operation executes once; a prohibited operation never reaches the execution backend (and E-Stop halts the worker).
- **Gate C — Evidence consistency:** Independent receipt verification matches the identifiers and observed state transition.
