/**
 * Single Canonical Schema & OpenAPI 3.1 Contract for Veklom Modular Command Factory v3.
 * Projected identically across REST/WebSocket/SSE API, CLI, Typed SDK, and MCP Toolset.
 */

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const PQC_ALGORITHMS = ['ML-DSA-65', 'SLH-DSA-128s', 'SLH-DSA-256s', 'SLH-DSA-256f'];
const TRANSPORT_CHANNELS = [
  'WEBTRANSPORT_SEQLOCK_SAB',
  'GOOGLE_APPS_SCRIPT_WORKSPACE',
  'COUNTERFACTUAL_QUANTUM_MCP',
];

function checkSafeValue(val, depth = 0) {
  if (depth > 32) return 'Nested depth exceeds 32 levels';
  if (val === null || val === undefined || typeof val === 'boolean' || typeof val === 'string') {
    return null;
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? null : 'Non-finite number is not permitted';
  }
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i += 1) {
      const err = checkSafeValue(val[i], depth + 1);
      if (err) return err;
    }
    return null;
  }
  if (typeof val === 'object') {
    for (const key of Object.keys(val)) {
      if (FORBIDDEN_KEYS.has(key)) {
        return `Forbidden key detected: ${key}`;
      }
      const err = checkSafeValue(val[key], depth + 1);
      if (err) return err;
    }
    return null;
  }
  return 'Unsupported JSON value type';
}

export const SCHEMAS = Object.freeze({
  ErrorEnvelope: {
    type: 'object',
    additionalProperties: false,
    required: ['error'],
    properties: {
      error: {
        type: 'object',
        additionalProperties: false,
        required: ['code', 'message', 'requestId'],
        properties: {
          code: { type: 'string' },
          message: { type: 'string' },
          details: {},
          requestId: { type: 'string' },
        },
      },
    },
  },
  EpochCommandRequest: {
    type: 'object',
    additionalProperties: false,
    required: ['commandType', 'intentEpoch', 'idempotencyKey'],
    properties: {
      commandType: { type: 'string', enum: ['EMERGENCY_STOP', 'OVERRIDE_DISPATCH', 'RESET_ESTOP'] },
      intentEpoch: { type: 'integer', minimum: 1 },
      idempotencyKey: { type: 'string', minLength: 1, maxLength: 128 },
      operatorId: { type: 'string', maxLength: 64 },
      operatorTier: { type: 'integer', enum: [1, 2, 3] },
      reason: { type: 'string', maxLength: 256 },
    },
  },
  VdrCreateRequest: {
    type: 'object',
    additionalProperties: false,
    required: ['actionType', 'summary', 'riskScore', 'confidence'],
    properties: {
      actionType: { type: 'string', minLength: 1, maxLength: 64 },
      summary: { type: 'string', minLength: 1, maxLength: 500 },
      riskScore: { type: 'number', minimum: 0, maximum: 1 },
      confidence: { type: 'number', minimum: 0, maximum: 1 },
      provenanceTags: { type: 'array', items: { type: 'string' } },
      confidenceDistribution: { type: 'array', items: { type: 'number' } },
    },
  },
  WorkforceCertifyRequest: {
    type: 'object',
    additionalProperties: false,
    required: ['operatorId', 'tier'],
    properties: {
      operatorId: { type: 'string', minLength: 1, maxLength: 64 },
      tier: { type: 'integer', enum: [1, 2, 3] },
      templatePack: { type: 'string', maxLength: 64 },
      studioAccuracyPct: { type: 'number', minimum: 0, maximum: 100 },
      overrideLatencyMs: { type: 'number', minimum: 0 },
      locale: { type: 'string', enum: ['en-CA', 'fr-CA', 'es'] },
    },
  },
  RelayHandoverRequest: {
    type: 'object',
    additionalProperties: false,
    required: ['fromRegion'],
    properties: {
      fromRegion: { type: 'string', enum: ['APAC', 'EMEA', 'AMER'] },
      toRegion: { type: 'string', enum: ['APAC', 'EMEA', 'AMER'] },
      shiftHours: { type: 'integer', minimum: 4, maximum: 6 },
      operatorId: { type: 'string', maxLength: 64 },
      pendingExceptions: { type: 'integer', minimum: 0 },
      m2mAbsorbedCount: { type: 'integer', minimum: 0 },
      notes: { type: 'string', maxLength: 500 },
    },
  },
  StudioLeaseRequest: {
    type: 'object',
    additionalProperties: false,
    required: ['elapsedMinutes'],
    properties: {
      operatorId: { type: 'string', minLength: 1, maxLength: 64 },
      elapsedMinutes: { type: 'number', minimum: 0 },
      targetMinutes: { type: 'number', minimum: 1, maximum: 180 },
      epoch: { type: 'integer', minimum: 1 },
    },
  },
  TransportEvaluateRequest: {
    type: 'object',
    additionalProperties: false,
    required: ['channel', 'role'],
    properties: {
      channel: { type: 'string', enum: TRANSPORT_CHANNELS },
      role: { type: 'string', minLength: 1, maxLength: 64 },
      requestedRatePerSec: { type: 'number', minimum: 0 },
      concurrentCalls: { type: 'integer', minimum: 0 },
      isAddon: { type: 'boolean' },
      estimatedDurationMs: { type: 'number', minimum: 0 },
      estopLatched: { type: 'boolean' },
      statusFlags: { type: 'integer', minimum: 0 },
    },
  },
  GasIntakeRequest: {
    type: 'object',
    additionalProperties: false,
    required: ['action', 'callerId'],
    properties: {
      action: { type: 'string', minLength: 1, maxLength: 64 },
      callerId: { type: 'string', minLength: 1, maxLength: 64 },
      role: { type: 'string', minLength: 1, maxLength: 64 },
      concurrentCalls: { type: 'integer', minimum: 0 },
      isAddon: { type: 'boolean' },
      estimatedDurationMs: { type: 'number', minimum: 0 },
      payload: { type: 'object' },
      recordLedger: { type: 'boolean' },
    },
  },
  CqcProbeRequest: {
    type: 'object',
    additionalProperties: false,
    required: ['requestedRatePerSec'],
    properties: {
      role: { type: 'string', minLength: 1, maxLength: 64 },
      requestedRatePerSec: { type: 'number', minimum: 0 },
      channelLossDb: { type: 'number', minimum: 0, maximum: 100 },
      probeId: { type: 'string', minLength: 1, maxLength: 64 },
    },
  },
  PqcSwapRequest: {
    type: 'object',
    additionalProperties: false,
    properties: {
      targetAlgorithm: { type: 'string', enum: PQC_ALGORITHMS },
      targetAlg: { type: 'string', enum: PQC_ALGORITHMS },
      workload: { type: 'string', enum: ['api_edge', 'archival_ca', 'root_ca_archive', 'max_buffer_envelope'] },
      reason: { type: 'string', maxLength: 256 },
    },
  },
  PqcMcpRotateInput: {
    type: 'object',
    additionalProperties: false,
    required: ['targetAlgorithm', 'confirmHumanApproval'],
    properties: {
      targetAlgorithm: { type: 'string', enum: PQC_ALGORITHMS },
      reason: { type: 'string', maxLength: 256 },
      confirmHumanApproval: { type: 'boolean', const: true },
    },
  },
  BlueprintValidateRequest: {
    type: 'object',
    additionalProperties: false,
    required: ['blueprint'],
    properties: {
      blueprint: { type: 'object' },
      commit: { type: 'boolean' },
      maxCapsules: { type: 'integer', minimum: 1, maximum: 16 },
      invariants: { type: 'object' },
    },
  },
  EmptyReadInput: {
    type: 'object',
    additionalProperties: false,
    properties: {},
  },
  NativeStateVerifyInput: {
    type: 'object',
    additionalProperties: false,
    required: ['expectedStateHash', 'observedStateHash', 'expectedTargetId', 'observedTargetId', 'expectedEpoch', 'observedEpoch'],
    properties: {
      expectedStateHash: { type: 'string', minLength: 1, maxLength: 128 },
      observedStateHash: { type: 'string', minLength: 1, maxLength: 128 },
      expectedTargetId: { type: 'string', minLength: 1, maxLength: 128 },
      observedTargetId: { type: 'string', minLength: 1, maxLength: 128 },
      expectedEpoch: { type: 'number', minimum: 0 },
      observedEpoch: { type: 'number', minimum: 0 },
      highwaterEpoch: { type: 'number', minimum: 0 },
      duplicateBidCount: { type: 'integer', minimum: 1 },
      inShadow: { type: 'boolean' },
      overlayDetected: { type: 'boolean' },
      occluded: { type: 'boolean' },
      estopActive: { type: 'boolean' },
    },
  },
  X402QuoteInput: {
    type: 'object',
    additionalProperties: false,
    properties: {
      decision: { type: 'string', enum: ['ALLOW', 'BLOCK', 'ESTOP_HALT'] },
      tier: { type: 'string', enum: ['deterministic', 'hybrid_roi'] },
      usedMonthlyActions: { type: 'number', minimum: 0 },
      spentMonthlyMicroUsdc: { type: 'number', minimum: 0 },
      networkMode: { type: 'string', enum: ['TESTNET', 'LIVE_MAINNET'] },
      allowMainnet: { type: 'boolean' },
    },
  },
  Iso06ProofreadInput: {
    type: 'object',
    additionalProperties: false,
    required: ['stage1Passed', 'stage2Passed'],
    properties: {
      stage1Passed: { type: 'boolean' },
      stage2Passed: { type: 'boolean' },
      orthogonal: { type: 'boolean' },
    },
  },
  Iso07RetirementInput: {
    type: 'object',
    additionalProperties: false,
    required: ['ruleId', 'falsePositives', 'totalChecks', 'reviewAgeDays'],
    properties: {
      ruleId: { type: 'string', minLength: 1, maxLength: 64 },
      falsePositives: { type: 'number', minimum: 0 },
      totalChecks: { type: 'number', minimum: 0 },
      reviewAgeDays: { type: 'number', minimum: 0 },
    },
  },
  EstopMcpInput: {
    type: 'object',
    additionalProperties: false,
    required: ['intentEpoch', 'idempotencyKey', 'reason', 'confirmHumanApproval'],
    properties: {
      intentEpoch: { type: 'integer', minimum: 1 },
      idempotencyKey: { type: 'string', minLength: 1, maxLength: 128 },
      operatorId: { type: 'string', maxLength: 64 },
      operatorTier: { type: 'integer', enum: [2, 3] },
      reason: { type: 'string', minLength: 1, maxLength: 256 },
      confirmHumanApproval: { type: 'boolean', const: true },
    },
  },
});

export function validateAgainstSchema(obj, schema) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { valid: false, error: 'Payload must be a JSON object' };
  }
  const props = schema.properties || {};
  if (schema.additionalProperties === false) {
    for (const key of Object.keys(obj)) {
      if (FORBIDDEN_KEYS.has(key)) {
        return { valid: false, error: `Forbidden property: ${key}` };
      }
      if (!Object.prototype.hasOwnProperty.call(props, key)) {
        return { valid: false, error: `Unexpected property: ${key}` };
      }
    }
  }
  for (const req of schema.required || []) {
    if (obj[req] === undefined || obj[req] === null) {
      return { valid: false, error: `Missing required property: ${req}` };
    }
  }
  for (const [key, def] of Object.entries(props)) {
    const val = obj[key];
    if (val === undefined) continue;
    if (def.const !== undefined && val !== def.const) {
      return { valid: false, error: `Property ${key} must equal ${JSON.stringify(def.const)}` };
    }
    if (def.enum && !def.enum.includes(val)) {
      return { valid: false, error: `Property ${key} must be one of ${def.enum.join(', ')}` };
    }
    if (def.type === 'string' && typeof val !== 'string') {
      return { valid: false, error: `Property ${key} must be a string` };
    }
    if (def.type === 'string' && def.minLength && val.length < def.minLength) {
      return { valid: false, error: `Property ${key} shorter than minLength ${def.minLength}` };
    }
    if (def.type === 'string' && def.maxLength && val.length > def.maxLength) {
      return { valid: false, error: `Property ${key} exceeds maxLength ${def.maxLength}` };
    }
    if (def.type === 'integer' && !Number.isInteger(val)) {
      return { valid: false, error: `Property ${key} must be an integer` };
    }
    if (def.type === 'number' && (typeof val !== 'number' || !Number.isFinite(val))) {
      return { valid: false, error: `Property ${key} must be a finite number` };
    }
    if ((def.type === 'integer' || def.type === 'number') && def.minimum !== undefined && val < def.minimum) {
      return { valid: false, error: `Property ${key} must be >= ${def.minimum}` };
    }
    if ((def.type === 'integer' || def.type === 'number') && def.maximum !== undefined && val > def.maximum) {
      return { valid: false, error: `Property ${key} must be <= ${def.maximum}` };
    }
    if (def.type === 'boolean' && typeof val !== 'boolean') {
      return { valid: false, error: `Property ${key} must be a boolean` };
    }
    if (def.type === 'array') {
      if (!Array.isArray(val)) {
        return { valid: false, error: `Property ${key} must be an array` };
      }
      if (def.items?.type === 'string') {
        for (const item of val) {
          if (typeof item !== 'string') {
            return { valid: false, error: `Property ${key} items must be strings` };
          }
        }
      } else if (def.items?.type === 'number') {
        for (const item of val) {
          if (typeof item !== 'number' || !Number.isFinite(item)) {
            return { valid: false, error: `Property ${key} items must be finite numbers` };
          }
        }
      }
    }
    if (def.type === 'object') {
      if (!val || typeof val !== 'object' || Array.isArray(val)) {
        return { valid: false, error: `Property ${key} must be an object` };
      }
      if (def.properties) {
        const nested = validateAgainstSchema(val, def);
        if (!nested.valid) return nested;
      } else {
        const safeErr = checkSafeValue(val);
        if (safeErr) {
          return { valid: false, error: `Property ${key}: ${safeErr}` };
        }
      }
    }
  }
  return { valid: true };
}

export function buildOpenApiSpec() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Veklom Modular Command Factory v3 API',
      version: '3.0.0',
      description:
        'Hardware-aligned Seqlock SAB runtime, RFC 6455 WebSocket & SSE telemetry streams, HTTP 423 Epoch-Fenced Governance, AISS v2.0 VDRs, RCU+EBR PQC Agility, Dual-Lease Workforce Relay, Sieve-Hardened Transport Boundaries, and Shadow-Mirror Blueprint Verification.',
    },
    paths: {
      '/healthz': { get: { summary: 'Liveness probe' } },
      '/readyz': { get: { summary: 'Readiness probe (COOP/COEP + Seqlock worker)' } },
      '/api/spec': { get: { summary: 'OpenAPI 3.1 canonical contract (Command Factory v3)' } },
      '/api/v1/system/ports': { get: { summary: 'VEKLOM Master Zero-Overlap Port Registry and collision audit' } },
      '/llms.txt': { get: { summary: 'AI search and LLM discovery summary' } },
      '/robots.txt': { get: { summary: 'Crawler policy pointing to sitemap.xml' } },
      '/sitemap.xml': { get: { summary: 'XML sitemap for discoverable routes' } },
      '/.well-known/agent.json': { get: { summary: 'AISS v2.0 Agent Discovery Card' } },
      '/.well-known/mcp.json': { get: { summary: 'MCP JSON-RPC 2.0 tool discovery manifest' } },
      '/ws/telemetry': {
        get: {
          summary: 'RFC 6455 WebSocket real-time Seqlock telemetry stream with ?sinceSeq=<n> 256-frame replay buffer and PING/PONG heartbeats',
        },
      },
      '/api/v1/telemetry/snapshot': { get: { summary: 'Coalesced Seqlock SAB snapshot + LTTB 256-point slice + real AISS confidence distribution' } },
      '/api/v1/telemetry/stream': { get: { summary: 'Non-blocking Server-Sent Events mirror with id, event, heartbeat, and Last-Event-ID 256-frame replay' } },
      '/api/v1/governance/command': {
        post: {
          summary: 'Epoch-fenced Emergency Stop / Override / Reset (HTTP 423 Locked fail-closed)',
          requestBody: { required: true, content: { 'application/json': { schema: SCHEMAS.EpochCommandRequest } } },
        },
      },
      '/api/v1/ledger/verify': { get: { summary: 'Verify RFC 8785 + SHA-256 + AES-256-GCM AAD GnomLedger chain' } },
      '/api/v1/aiss/vdr': {
        post: {
          summary: 'Issue signed AISS v2.0 Verifiable Decision Record + TrustGate evaluation',
          requestBody: { required: true, content: { 'application/json': { schema: SCHEMAS.VdrCreateRequest } } },
        },
      },
      '/api/v1/aiss/vdrs': { get: { summary: 'List and verify AISS v2.0 VDR chain and aggregate confidenceDistribution' } },
      '/api/v1/workforce/state': { get: { summary: 'Read recent EU AI Act Art. 14 certifications, Follow-the-Sun handovers, and Dual-Lease bounds' } },
      '/api/v1/workforce/certify': {
        post: {
          summary: 'Issue EU AI Act Article 14(4)(a) Tier 1/2/3 Studio competency record',
          requestBody: { required: true, content: { 'application/json': { schema: SCHEMAS.WorkforceCertifyRequest } } },
        },
      },
      '/api/v1/workforce/handover': {
        post: {
          summary: 'Seal 4-6 hour APAC/EMEA/AMER Follow-the-Sun relay handover digest',
          requestBody: { required: true, content: { 'application/json': { schema: SCHEMAS.RelayHandoverRequest } } },
        },
      },
      '/api/v1/workforce/studio-lease': {
        post: {
          summary: 'Evaluate 120-min optimal / 180-min hard-capped Studio Mode discovery lease (HTTP 423 on E-Stop or cap breach)',
          requestBody: { required: true, content: { 'application/json': { schema: SCHEMAS.StudioLeaseRequest } } },
        },
      },
      '/api/v1/transport/evaluate': {
        post: {
          summary: 'Evaluate Sieve-hardened transport channel & role boundary (WebTransport / Google Apps Script / CQC <= 1 bps)',
          requestBody: { required: true, content: { 'application/json': { schema: SCHEMAS.TransportEvaluateRequest } } },
        },
      },
      '/api/v1/transport/gas-intake': {
        post: {
          summary: 'Google Apps Script async webhook / Card UI v2 intake guarded against polling & excess concurrency',
          requestBody: { required: true, content: { 'application/json': { schema: SCHEMAS.GasIntakeRequest } } },
        },
      },
      '/api/v1/transport/cqc-probe': {
        post: {
          summary: 'Counterfactual Quantum Communications (<= 1 bit/sec) optical diagnostic probe',
          requestBody: { required: true, content: { 'application/json': { schema: SCHEMAS.CqcProbeRequest } } },
        },
      },
      '/api/v1/pqc/status': { get: { summary: 'Read active RCU+EBR PQC VTable profile, 49,856 B buffer status, and host crypto capabilities' } },
      '/api/v1/pqc/swap': {
        post: {
          summary: 'Execute 5-phase zero-downtime RCU+EBR PQC algorithm hot-swap (HTTP 423 on E-Stop)',
          requestBody: { required: true, content: { 'application/json': { schema: SCHEMAS.PqcSwapRequest } } },
        },
      },
      '/api/v1/blueprint/validate': {
        post: {
          summary: 'Shadow-Mirror AST/PCC verification gate for workspace blueprints (HTTP 422 invalid / HTTP 423 E-Stop)',
          requestBody: { required: true, content: { 'application/json': { schema: SCHEMAS.BlueprintValidateRequest } } },
        },
      },
      '/api/v1/runtime/perturb': {
        post: { summary: 'Inject Sovereign Perimeter wind-drift perturbation for live verification (HTTP 423 on E-Stop)' },
      },
    },
    components: { schemas: SCHEMAS },
  };
}
