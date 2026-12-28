import crypto from 'node:crypto';
import { appendLedgerBlock, canonicalizeRfc8785, sha256Hex } from './gnomLedger.mjs';
import { isFiniteNonNegative, isFiniteUnitInterval } from './verificationGate.mjs';

/**
 * AISS v2.0 Agent Continuity, Verifiable Decision Records (VDR),
 * TrustGate Escalation, EU AI Act Article 14 Competency & Follow-the-Sun Relay Engine.
 */

export function probeCryptoCapabilities() {
  const probe = (alg) => {
    try {
      crypto.generateKeyPairSync(alg);
      return true;
    } catch {
      return false;
    }
  };
  return {
    nodeVersion: process.version,
    opensslVersion: process.versions.openssl,
    ed25519: probe('ed25519'),
    x25519: probe('x25519'),
    mlDsa65: probe('ml-dsa-65'),
    mlKem768: probe('ml-kem-768'),
    pqcNote: probe('ml-dsa-65')
      ? 'NATIVE_PQC_ACTIVE'
      : 'HOST_OPENSSL_NO_ML_DSA_65_USING_ED25519_PLUS_ENVELOPE_SLOT',
  };
}

export function evaluateTrustGate({
  riskScore,
  confidence,
  actionType = 'autonomous_remediation',
  provenanceTags = [],
  confidenceDistribution,
} = {}) {
  if (!isFiniteUnitInterval(riskScore) || !isFiniteUnitInterval(confidence)) {
    return {
      decision: 'ESCALATE_HUMAN',
      requiredTier: 3,
      reason: 'INVALID_METRIC_FAIL_CLOSED',
      antiAutomationBiasPrompt: true,
      article14Clause: '14(4)(b)',
      token: 'AUTHORITY.FAILED',
    };
  }
  let lowConfDistributionAnomaly = false;
  if (confidenceDistribution !== undefined) {
    if (
      !Array.isArray(confidenceDistribution) ||
      confidenceDistribution.length === 0 ||
      !confidenceDistribution.every((v) => isFiniteUnitInterval(v))
    ) {
      return {
        decision: 'ESCALATE_HUMAN',
        requiredTier: 3,
        reason: 'INVALID_CONFIDENCE_DISTRIBUTION',
        antiAutomationBiasPrompt: true,
        article14Clause: '14(4)(b)',
        token: 'AUTHORITY.FAILED',
      };
    }
    const distSum = confidenceDistribution.reduce((acc, v) => acc + v, 0);
    if (!(distSum > 0 && Math.abs(distSum - 1) <= 0.05)) {
      return {
        decision: 'ESCALATE_HUMAN',
        requiredTier: 3,
        reason: 'INVALID_CONFIDENCE_DISTRIBUTION',
        antiAutomationBiasPrompt: true,
        article14Clause: '14(4)(b)',
        token: 'AUTHORITY.FAILED',
      };
    }
    if (confidenceDistribution.length === 3 && confidenceDistribution[0] > 0.5) {
      lowConfDistributionAnomaly = true;
    }
  }
  const hasProvenance = Array.isArray(provenanceTags) && provenanceTags.length > 0;
  if (actionType === 'EMERGENCY_STOP' || actionType === 'POLICY_OVERRIDE' || riskScore >= 0.75) {
    return {
      decision: 'ESCALATE_HUMAN',
      requiredTier: 3,
      reason: riskScore >= 0.75 ? 'HIGH_RISK_THRESHOLD' : 'CRITICAL_ACTION_CLASS',
      antiAutomationBiasPrompt: true,
      provenancePresent: hasProvenance,
      article14Clause: '14(4)(d)',
      token: 'AUTHORITY.DEGRADED',
    };
  }
  if (confidence < 0.7 || riskScore >= 0.35 || !hasProvenance || lowConfDistributionAnomaly) {
    return {
      decision: 'ESCALATE_HUMAN',
      requiredTier: 2,
      reason: !hasProvenance
        ? 'MISSING_PROVENANCE_TAGS'
        : lowConfDistributionAnomaly
          ? 'LOW_CONFIDENCE_DISTRIBUTION_ANOMALY'
          : confidence < 0.7
            ? 'LOW_CONFIDENCE_DISTRIBUTION'
            : 'MODERATE_RISK_CROSS_SYSTEM',
      antiAutomationBiasPrompt: true,
      provenancePresent: hasProvenance,
      article14Clause: '14(4)(b)',
      token: 'AUTHORITY.DEGRADED',
    };
  }
  return {
    decision: 'ALLOW_M2M_AUTO',
    requiredTier: 1,
    reason: 'LOW_RISK_HIGH_CONFIDENCE_WITH_PROVENANCE',
    antiAutomationBiasPrompt: false,
    provenancePresent: true,
    article14Clause: '14(4)(a)',
    token: 'AUTHORITY.VERIFIED',
  };
}

export class AissAgentIdentity {
  constructor(agentName = 'veklom-m2m-sentinel', { ledgerPath = null, ledgerKey = null } = {}) {
    this.agentName = agentName;
    this.capabilities = probeCryptoCapabilities();
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    this.publicKeyPem = publicKey;
    this.privateKeyPem = privateKey;
    this.fingerprint = sha256Hex(publicKey).slice(0, 16);
    this.did = `did:veklom:aiss:v2:${this.fingerprint}`;
    this.prevVdrHash = '0'.repeat(64);
    this.vdrs = [];
    this.ledgerPath = ledgerPath;
    this.ledgerKey = ledgerKey;
  }

  issueVdr({
    actionType,
    summary,
    epoch = 1410,
    riskScore = 0.2,
    confidence = 0.94,
    provenanceTags = ['sab:seqlock', 'sram:8t-cim'],
    confidenceDistribution = [0.02, 0.04, 0.94],
  }) {
    const trustGate = evaluateTrustGate({
      riskScore,
      confidence,
      actionType,
      provenanceTags,
      confidenceDistribution,
    });
    const recordBody = {
      schema: 'veklom.aiss.vdr/v2',
      vdrIndex: this.vdrs.length,
      prevVdrHash: this.prevVdrHash,
      agentDid: this.did,
      agentName: this.agentName,
      issuedAt: new Date().toISOString(),
      epoch,
      actionType,
      summary,
      riskScore,
      confidence,
      confidenceDistribution,
      provenanceTags,
      trustGate,
      pqcEnvelope: {
        targetAlg: 'ML-DSA-65',
        hostAvailable: this.capabilities.mlDsa65,
        status: this.capabilities.pqcNote,
        primarySigAlg: 'Ed25519',
      },
    };
    const canonical = canonicalizeRfc8785(recordBody);
    const vdrHash = sha256Hex(canonical);
    const signatureEd25519 = crypto
      .sign(null, Buffer.from(canonical, 'utf8'), this.privateKeyPem)
      .toString('base64');

    const vdr = { ...recordBody, vdrHash, signatureEd25519 };
    this.prevVdrHash = vdrHash;
    this.vdrs.push(vdr);

    if (this.ledgerPath) {
      appendLedgerBlock(
        this.ledgerPath,
        'AISS_V2.VDR_ISSUED',
        { vdrHash, agentDid: this.did, actionType, decision: trustGate.decision, requiredTier: trustGate.requiredTier },
        this.ledgerKey || undefined,
        { epoch }
      );
    }
    return vdr;
  }

  verifyVdrChain() {
    let expectedPrev = '0'.repeat(64);
    for (let i = 0; i < this.vdrs.length; i += 1) {
      const { vdrHash, signatureEd25519, ...body } = this.vdrs[i];
      if (body.prevVdrHash !== expectedPrev) {
        return { valid: false, reason: `VDR chain broken at index ${i}` };
      }
      const canonical = canonicalizeRfc8785(body);
      if (sha256Hex(canonical) !== vdrHash) {
        return { valid: false, reason: `VDR hash mismatch at index ${i}` };
      }
      const sigOk = crypto.verify(
        null,
        Buffer.from(canonical, 'utf8'),
        this.publicKeyPem,
        Buffer.from(signatureEd25519, 'base64')
      );
      if (!sigOk) {
        return { valid: false, reason: `VDR Ed25519 signature invalid at index ${i}` };
      }
      expectedPrev = vdrHash;
    }
    return { valid: true, count: this.vdrs.length, headVdrHash: expectedPrev };
  }
}

const REGION_ORDER = ['APAC', 'EMEA', 'AMER'];

export const TIER_CAPABILITIES = Object.freeze({
  1: { label: 'Tier 1 — Triage Operator', permissions: ['INTAKE_VERIFY', 'STANDARD_TEMPLATE_APPROVE'] },
  2: { label: 'Tier 2 — Cross-System Specialist', permissions: ['INTAKE_VERIFY', 'STANDARD_TEMPLATE_APPROVE', 'ROUTE_REROUTE', 'INTERMEDIATE_OVERRIDE'] },
  3: { label: 'Tier 3 — Critical Sign-Off Specialist', permissions: ['INTAKE_VERIFY', 'STANDARD_TEMPLATE_APPROVE', 'ROUTE_REROUTE', 'INTERMEDIATE_OVERRIDE', 'EMERGENCY_STOP', 'RESET_ESTOP', 'REGULATORY_SIGNOFF'] },
});

export class ShiftRelayEngine {
  constructor({ ledgerPath = null, ledgerKey = null } = {}) {
    this.ledgerPath = ledgerPath;
    this.ledgerKey = ledgerKey;
    this.certifications = [];
    this.handovers = [];
  }

  certifyOperator({
    operatorId,
    tier,
    templatePack = 'sre-overnight-watch',
    studioAccuracyPct = 97.5,
    overrideLatencyMs = 420,
    locale = 'en-CA',
  }) {
    if (!operatorId || ![1, 2, 3].includes(Number(tier))) {
      throw new RangeError('operatorId required and tier must be 1, 2, or 3');
    }
    if (!Number.isFinite(studioAccuracyPct) || studioAccuracyPct < 0 || studioAccuracyPct > 100) {
      throw new RangeError(`studioAccuracyPct must be finite in [0, 100], got ${studioAccuracyPct}`);
    }
    if (!isFiniteNonNegative(overrideLatencyMs)) {
      throw new RangeError(`overrideLatencyMs must be a finite non-negative number, got ${overrideLatencyMs}`);
    }
    const numTier = Number(tier);
    const passed = studioAccuracyPct >= (numTier === 3 ? 98 : numTier === 2 ? 93 : 88) && overrideLatencyMs <= 2000;
    const cert = {
      schema: 'veklom.eu-ai-act.art14.competency/v1',
      certId: `CERT-${Date.now()}-${this.certifications.length + 1}`,
      issuedAt: new Date().toISOString(),
      operatorId,
      tier: numTier,
      tierLabel: TIER_CAPABILITIES[numTier].label,
      permissions: TIER_CAPABILITIES[numTier].permissions,
      templatePack,
      studioAccuracyPct,
      overrideLatencyMs,
      locale,
      article14Clause: '14(4)(a)',
      status: passed ? 'CERTIFIED' : 'RETRAINING_REQUIRED',
      token: passed ? 'AUTHORITY.VERIFIED' : 'AUTHORITY.FAILED',
    };
    const certSha256 = sha256Hex(canonicalizeRfc8785(cert));
    const sealed = { ...cert, certSha256 };
    this.certifications.push(sealed);
    if (this.ledgerPath) {
      appendLedgerBlock(
        this.ledgerPath,
        'WORKFORCE.ART14_CERTIFIED',
        { certId: sealed.certId, operatorId, tier: numTier, status: sealed.status, certSha256 },
        this.ledgerKey || undefined
      );
    }
    return sealed;
  }

  createHandoverDigest({
    fromRegion = 'APAC',
    toRegion = null,
    shiftHours = 5,
    operatorId = 'op-apac-01',
    pendingExceptions = 0,
    m2mAbsorbedCount = 1240,
    epoch = 1410,
    notes = '',
  } = {}) {
    if (!REGION_ORDER.includes(fromRegion)) {
      throw new RangeError(`Invalid region: ${fromRegion}`);
    }
    if (toRegion !== null && toRegion !== undefined && !REGION_ORDER.includes(toRegion)) {
      throw new RangeError(`Invalid toRegion: ${toRegion}`);
    }
    if (typeof shiftHours !== 'number' || !Number.isFinite(shiftHours) || shiftHours < 4 || shiftHours > 6) {
      throw new RangeError(`shiftHours must be a finite number between 4 and 6 inclusive, got ${String(shiftHours)}`);
    }
    const nextRegion = toRegion
      ? toRegion
      : REGION_ORDER[(REGION_ORDER.indexOf(fromRegion) + 1) % REGION_ORDER.length];
    const boundedShiftHours = shiftHours;

    const digest = {
      schema: 'veklom.relay.handover/v1',
      handoverId: `REL-${Date.now()}-${this.handovers.length + 1}`,
      createdAt: new Date().toISOString(),
      fromRegion,
      toRegion: nextRegion,
      shiftHours: boundedShiftHours,
      operatorId,
      m2mAbsorbedCount,
      pendingExceptions,
      epoch,
      notes: String(notes).slice(0, 500),
      token: 'TRANSPORT.VERIFIED',
    };
    const digestSha256 = sha256Hex(canonicalizeRfc8785(digest));
    const sealed = { ...digest, digestSha256 };
    this.handovers.push(sealed);

    if (this.ledgerPath) {
      appendLedgerBlock(
        this.ledgerPath,
        'WORKFORCE.RELAY_HANDOVER',
        { handoverId: sealed.handoverId, fromRegion, toRegion: nextRegion, shiftHours: boundedShiftHours, digestSha256 },
        this.ledgerKey || undefined,
        { epoch }
      );
    }
    return sealed;
  }

  /**
   * Dual-Lease Workforce Architecture (v3):
   * - Watch Mode Global Relay: 4–6 hour peak shifts across APAC/EMEA/AMER
   * - Studio Mode / Sieve Discovery Lease: 1–3 hours, optimal peak at 120 min,
   *   hard-capped at 180 min to prevent context saturation & drift.
   */
  evaluateStudioLease({ operatorId = 'op-studio-01', elapsedMinutes = 0, targetMinutes = 120, epoch = 1410 } = {}) {
    if (
      typeof operatorId !== 'string' ||
      operatorId.length === 0 ||
      !isFiniteNonNegative(elapsedMinutes) ||
      !isFiniteNonNegative(targetMinutes)
    ) {
      const denied = {
        schema: 'veklom.workforce.studio-lease/v1',
        operatorId: typeof operatorId === 'string' && operatorId.length > 0 ? operatorId : 'invalid-operator',
        elapsedMinutes: null,
        targetMinutes: null,
        hardCapMinutes: 180,
        remainingMinutes: 0,
        status: 'INVALID_LEASE_INPUT_FAIL_CLOSED',
        allowed: false,
        reason: 'NON_FINITE_OR_NEGATIVE_LEASE_PARAMETER',
        token: 'AUTHORITY.FAILED',
      };
      if (this.ledgerPath) {
        appendLedgerBlock(
          this.ledgerPath,
          'WORKFORCE.STUDIO_LEASE_DENIED',
          {
            operatorId: denied.operatorId,
            elapsedMinutes: null,
            targetMinutes: null,
            status: denied.status,
            allowed: false,
          },
          this.ledgerKey || undefined,
          { epoch: Number.isInteger(epoch) ? epoch : 1410 }
        );
      }
      return denied;
    }

    const mins = elapsedMinutes;
    const boundedTarget = Math.max(60, Math.min(180, targetMinutes));
    const status =
      mins >= 180
        ? 'CONTEXT_RESET_REQUIRED'
        : mins >= boundedTarget
          ? 'CHECKPOINT_RECOMMENDED'
          : 'OPTIMAL_DISCOVERY_WINDOW';
    const allowed = mins < 180;
    const lease = {
      schema: 'veklom.workforce.studio-lease/v1',
      operatorId,
      elapsedMinutes: mins,
      targetMinutes: boundedTarget,
      hardCapMinutes: 180,
      remainingMinutes: Math.max(0, 180 - mins),
      status,
      allowed,
      yieldProfile: {
        peakMinutes: 120,
        novelFindingsPerHr: 3.05,
        verifiedYieldPerHr: 2.6,
        driftRiskPct: mins >= 180 ? 38 : mins >= 120 ? 12 : 8,
      },
      token: allowed ? 'EXECUTION.VERIFIED' : 'AUTHORITY.FAILED',
    };
    if (this.ledgerPath) {
      appendLedgerBlock(
        this.ledgerPath,
        allowed ? 'WORKFORCE.STUDIO_LEASE_CHECK' : 'WORKFORCE.STUDIO_LEASE_DENIED',
        {
          operatorId,
          elapsedMinutes: mins,
          targetMinutes: boundedTarget,
          status,
          allowed,
        },
        this.ledgerKey || undefined,
        { epoch: Number.isInteger(epoch) ? epoch : 1410 }
      );
    }
    return lease;
  }
}
