import readline from 'node:readline';
import { SCHEMAS, validateAgainstSchema } from './schema.mjs';
import { verifyLedgerFile } from './gnomLedger.mjs';
import { verifySealedReceipt } from './rcpt1410Proof.mjs';
import { AissAgentIdentity, ShiftRelayEngine } from './aissContinuity.mjs';
import { BASE_TIMESTAMP_NS, createTelemetrySab } from './sabLayout.mjs';
import { EpochStopAuthority } from './epochStopGate.mjs';
import { COMMAND_FACTORY_PORTS, VEKLOM_MASTER_PORT_REGISTRY, auditRegistryZeroOverlap } from './portRegistry.mjs';
import { RcuPqcVTable, WORST_CASE_SIG_BYTES } from './pqcAgility.mjs';
import { evaluateTransportBoundary } from './transportBoundaries.mjs';
import { evaluateNativeStateGovernance } from './nativeStateGovernance.mjs';
import { quoteX402FairUsage } from './x402FairUsage.mjs';
import { iso06HopfieldProofread, iso07RetirementCheck } from './isoProofreading.mjs';

/**
 * Unified JSON-RPC 2.0 MCP Server for Veklom Modular Command Factory v3.
 * Strict read/write separation + accurate ToolAnnotations + server-side schema & HITL enforcement.
 */

export const MCP_TOOLS = Object.freeze([
  {
    name: 'telemetry_snapshot_get',
    description: 'Read non-blocking Seqlock SAB configuration and live telemetry invariants.',
    inputSchema: SCHEMAS.EmptyReadInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'ledger_chain_verify',
    description: 'Verify the RFC 8785 + SHA-256 + AES-256-GCM AAD GnomLedger audit chain integrity.',
    inputSchema: SCHEMAS.EmptyReadInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'rcpt1410_status_get',
    description: 'Read and re-verify the sealed RCPT-1410 receipt digest.',
    inputSchema: SCHEMAS.EmptyReadInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'ports_registry_get',
    description: 'Read VEKLOM Master Zero-Overlap Port Registry and collision audit.',
    inputSchema: SCHEMAS.EmptyReadInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'aiss_vdrs_list',
    description: 'List and verify the AISS v2.0 Ed25519 Verifiable Decision Record chain.',
    inputSchema: SCHEMAS.EmptyReadInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'pqc_status_get',
    description: 'Read active RCU+EBR PQC VTable profile, 49,856 B signature buffer, and host crypto capabilities.',
    inputSchema: SCHEMAS.EmptyReadInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'workforce_state_get',
    description: 'Read recent EU AI Act Art. 14 certifications and Follow-the-Sun relay handovers.',
    inputSchema: SCHEMAS.EmptyReadInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'transport_boundary_evaluate',
    description: 'Evaluate Sieve-hardened transport boundary rules (WebTransport / Google Apps Script / CQC <= 1 bps).',
    inputSchema: SCHEMAS.TransportEvaluateRequest,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'rcpt1425_verify_binding',
    description: 'Verify RCPT-1425 content-addressed native-state binding and 4 adversarial UI/state substitution guards (read-only).',
    inputSchema: SCHEMAS.NativeStateVerifyInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'x402_fair_usage_quote',
    description: 'Compute fair-usage x402 quote ($0.00 Attack Immunity, 10k free/mo, $49 Auto-Cap, canonical veklom.base.eth wallet).',
    inputSchema: SCHEMAS.X402QuoteInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'iso06_hopfield_proofread',
    description: 'ISO-06 orthogonal two-stage Hopfield kinetic proofreading gate (read-only).',
    inputSchema: SCHEMAS.Iso06ProofreadInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'iso07_retirement_check',
    description: 'ISO-07 RetirementMonitor check (>5% FP or >30d review expiry auto-retire, read-only).',
    inputSchema: SCHEMAS.Iso07RetirementInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'workforce_studio_lease_evaluate',
    description: 'Evaluate Dual-Lease Studio Mode 120-min optimal / 180-min hard-capped discovery lease and record audit event.',
    inputSchema: SCHEMAS.StudioLeaseRequest,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'workforce_operator_certify',
    description: 'Issue an EU AI Act Article 14(4)(a) Tier 1/2/3 Studio competency certification.',
    inputSchema: SCHEMAS.WorkforceCertifyRequest,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'workforce_relay_handover_create',
    description: 'Create and seal a 4-6 hour APAC/EMEA/AMER Follow-the-Sun relay handover digest.',
    inputSchema: SCHEMAS.RelayHandoverRequest,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'aiss_vdr_issue',
    description: 'Issue a signed AISS v2.0 Verifiable Decision Record with TrustGate evaluation.',
    inputSchema: SCHEMAS.VdrCreateRequest,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'governance_estop_trigger',
    description: 'Trigger an epoch-fenced authoritative Emergency Stop (HTTP 423 latch). Requires confirmHumanApproval=true.',
    inputSchema: SCHEMAS.EstopMcpInput,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'governance_estop_reset',
    description: 'Reset a latched Emergency Stop as Tier 3 operator. Requires confirmHumanApproval=true.',
    inputSchema: SCHEMAS.EstopMcpInput,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'pqc_key_rotate',
    description: 'Execute 5-phase zero-downtime RCU+EBR PQC key rotation & algorithm swap. Requires confirmHumanApproval=true.',
    inputSchema: SCHEMAS.PqcMcpRotateInput,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  },
]);

export function createMcpHandler({
  sabViews = null,
  epochGate: sharedEpochGate = null,
  aiss: sharedAiss = null,
  relay: sharedRelay = null,
  pqcVTable: sharedPqcVTable = null,
  receiptPath = null,
  ledgerPath = null,
  ledgerKey = null,
} = {}) {
  const views = sabViews || createTelemetrySab();
  const epochGate = sharedEpochGate || new EpochStopAuthority(views, { ledgerPath, ledgerKey });
  const aiss = sharedAiss || new AissAgentIdentity('veklom-m2m-sentinel', { ledgerPath, ledgerKey });
  const relay = sharedRelay || new ShiftRelayEngine({ ledgerPath, ledgerKey });
  const pqcVTable = sharedPqcVTable || new RcuPqcVTable('ML-DSA-65', { ledgerPath, ledgerKey });

  function callTool(name, args = {}) {
    const tool = MCP_TOOLS.find((t) => t.name === name);
    if (!tool) {
      return { isError: true, content: [{ type: 'text', text: JSON.stringify({ code: 'UNKNOWN_TOOL', name }) }] };
    }
    const check = validateAgainstSchema(args, tool.inputSchema);
    if (!check.valid) {
      return { isError: true, content: [{ type: 'text', text: JSON.stringify({ code: 'INVALID_INPUT', error: check.error }) }] };
    }

    let result;
    try {
      if (name === 'telemetry_snapshot_get') {
        result = {
          cacheLineStride: views.cacheLineStride,
          sabBytes: views.byteLength,
          epochState: epochGate.getState(),
          tearDetections: Atomics.load(views.ctrlI32, views.layout.idxTearDetections),
          totalPublished: Atomics.load(views.ctrlI64, views.layout.i64IdxTotalPublished).toString(),
          token: epochGate.isLatched() ? 'AUTHORITY.FAILED' : 'TRANSPORT.VERIFIED',
        };
      } else if (name === 'ledger_chain_verify') {
        result = verifyLedgerFile(ledgerPath, ledgerKey);
      } else if (name === 'rcpt1410_status_get') {
        result = verifySealedReceipt(receiptPath, ledgerPath, ledgerKey);
      } else if (name === 'ports_registry_get') {
        result = {
          commandFactoryPorts: COMMAND_FACTORY_PORTS,
          audit: auditRegistryZeroOverlap(),
          registry: VEKLOM_MASTER_PORT_REGISTRY,
        };
      } else if (name === 'aiss_vdrs_list') {
        const chain = aiss.verifyVdrChain();
        result = {
          did: aiss.did,
          capabilities: aiss.capabilities,
          chain,
          valid: chain.valid,
          vdrs: aiss.vdrs.slice(-20),
        };
      } else if (name === 'pqc_status_get') {
        result = {
          ...pqcVTable.getActive(),
          worstCaseSigBytes: WORST_CASE_SIG_BYTES,
          rotationHistoryCount: pqcVTable.rotationHistory.length,
        };
      } else if (name === 'workforce_state_get') {
        result = {
          certifications: relay.certifications.slice(-20),
          handovers: relay.handovers.slice(-20),
          studioLeaseCapMinutes: 180,
          studioLeaseOptimalMinutes: 120,
        };
      } else if (name === 'transport_boundary_evaluate') {
        result = evaluateTransportBoundary({
          ...args,
          estopLatched: args.estopLatched === true || epochGate.isLatched(),
        });
      } else if (name === 'rcpt1425_verify_binding') {
        result = evaluateNativeStateGovernance(args, {
          estopLatched: epochGate.isLatched(),
        });
      } else if (name === 'x402_fair_usage_quote') {
        result = quoteX402FairUsage(args);
      } else if (name === 'iso06_hopfield_proofread') {
        result = iso06HopfieldProofread(args);
      } else if (name === 'iso07_retirement_check') {
        result = iso07RetirementCheck(args);
      } else if (name === 'workforce_studio_lease_evaluate') {
        if (epochGate.isLatched()) {
          result = {
            allowed: false,
            httpStatus: 423,
            code: 'ESTOP_LATCHED_423',
            status: 'ESTOP_LATCHED_423',
            token: 'AUTHORITY.FAILED',
          };
        } else {
          result = relay.evaluateStudioLease({
            ...args,
            epoch: args.epoch ?? Math.max(1410, epochGate.highwaterEpoch),
          });
        }
      } else if (name === 'workforce_operator_certify') {
        result = relay.certifyOperator(args);
      } else if (name === 'workforce_relay_handover_create') {
        result = relay.createHandoverDigest({
          ...args,
          epoch: Math.max(1410, epochGate.highwaterEpoch),
        });
      } else if (name === 'aiss_vdr_issue') {
        result = aiss.issueVdr({
          ...args,
          epoch: Math.max(1410, epochGate.highwaterEpoch),
        });
      } else if (name === 'governance_estop_trigger') {
        result = epochGate.dispatchCommand({
          commandType: 'EMERGENCY_STOP',
          intentEpoch: args.intentEpoch,
          idempotencyKey: args.idempotencyKey,
          operatorId: args.operatorId || 'mcp-hitl',
          operatorTier: args.operatorTier || 3,
          reason: args.reason,
          timestampNs: BASE_TIMESTAMP_NS + BigInt(Date.now()),
        });
      } else if (name === 'governance_estop_reset') {
        result = epochGate.dispatchCommand({
          commandType: 'RESET_ESTOP',
          intentEpoch: args.intentEpoch,
          idempotencyKey: args.idempotencyKey,
          operatorId: args.operatorId || 'mcp-hitl',
          operatorTier: args.operatorTier || 3,
          reason: args.reason,
          timestampNs: BASE_TIMESTAMP_NS + BigInt(Date.now()),
        });
      } else if (name === 'pqc_key_rotate') {
        if (epochGate.isLatched()) {
          result = {
            allowed: false,
            httpStatus: 423,
            code: 'ESTOP_LATCHED_423',
            token: 'AUTHORITY.FAILED',
          };
        } else {
          result = pqcVTable.rotateAndSwap(args.targetAlgorithm);
        }
      }
    } catch (err) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              code: 'TOOL_EXECUTION_ERROR',
              message: err instanceof Error ? err.message : String(err),
            }),
          },
        ],
      };
    }

    const isError = Boolean(
      result &&
        (result.allowed === false ||
          result.valid === false ||
          (typeof result.httpStatus === 'number' && result.httpStatus >= 400) ||
          result.isError === true)
    );

    return {
      isError,
      content: [{ type: 'text', text: JSON.stringify(result) }],
    };
  }

  return function handleRpc(msg) {
    if (!msg || msg.jsonrpc !== '2.0') {
      return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
    }
    if (msg.method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: { name: 'veklom-command-factory-mcp', version: '3.0.0' },
          capabilities: { tools: {} },
        },
      };
    }
    if (msg.method === 'tools/list') {
      return { jsonrpc: '2.0', id: msg.id, result: { tools: MCP_TOOLS } };
    }
    if (msg.method === 'tools/call') {
      const params = msg.params || {};
      return { jsonrpc: '2.0', id: msg.id, result: callTool(params.name, params.arguments || {}) };
    }
    return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: `Method not found: ${msg.method}` } };
  };
}

export function startStdioMcpServer(options) {
  const handleRpc = createMcpHandler(options);
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const msg = JSON.parse(trimmed);
      const reply = handleRpc(msg);
      process.stdout.write(`${JSON.stringify(reply)}\n`);
    } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`);
    }
  });
}
