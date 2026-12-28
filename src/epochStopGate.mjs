import { BASE_TIMESTAMP_NS } from './sabLayout.mjs';
import { appendLedgerBlock, canonicalizeRfc8785, sha256Hex } from './gnomLedger.mjs';

export const MAX_IDEMPOTENCY_CACHE_ENTRIES = 4096;
export const MAX_AUDIT_EVENTS = 4096;
const VALID_COMMAND_TYPES = new Set(['EMERGENCY_STOP', 'OVERRIDE_DISPATCH', 'RESET_ESTOP']);

/**
 * Authoritative Epoch-Fenced Emergency Stop & Override Gate (EU AI Act Art. 14(4)(d))
 *
 *   Validity(E_cmd) = ACCEPT if E_cmd > E_sys
 *                     REJECT (HTTP 423 Locked) if E_cmd <= E_sys
 */
export class EpochStopAuthority {
  constructor(
    sabViews,
    {
      ledgerPath = null,
      ledgerKey = null,
      maxIdempotencyEntries = MAX_IDEMPOTENCY_CACHE_ENTRIES,
      maxAuditEvents = MAX_AUDIT_EVENTS,
    } = {}
  ) {
    this.views = sabViews;
    this.L = sabViews.layout;
    this.ledgerPath = ledgerPath;
    this.ledgerKey = ledgerKey;
    this.maxIdempotencyEntries = maxIdempotencyEntries;
    this.maxAuditEvents = maxAuditEvents;
    this.highwaterEpoch = Atomics.load(this.views.ctrlI32, this.L.idxHighwaterStopEpoch);
    this.idempotencyCache = new Map();
    this.auditEvents = [];
    this.totalAuditEvents = 0;
  }

  isLatched() {
    return Atomics.load(this.views.ctrlI32, this.L.idxEstopLatched) === 1;
  }

  getState() {
    return {
      highwaterEpoch: this.highwaterEpoch,
      latched: this.isLatched(),
      stopTimestampNs: Atomics.load(this.views.ctrlI64, this.L.i64IdxStopTimestampNs).toString(),
      eventCount: this.totalAuditEvents,
      idempotencyCacheSize: this.idempotencyCache.size,
    };
  }

  #setIdempotencyCache(key, entry) {
    if (this.idempotencyCache.has(key)) {
      this.idempotencyCache.delete(key);
    } else if (this.idempotencyCache.size >= this.maxIdempotencyEntries) {
      const oldestKey = this.idempotencyCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.idempotencyCache.delete(oldestKey);
      }
    }
    this.idempotencyCache.set(key, entry);
  }

  #pushAuditEvent(eventRecord) {
    this.totalAuditEvents += 1;
    if (this.auditEvents.length >= this.maxAuditEvents) {
      this.auditEvents.shift();
    }
    this.auditEvents.push(eventRecord);
  }

  dispatchCommand({
    commandType,
    intentEpoch,
    idempotencyKey,
    operatorId = 'op-system',
    operatorTier = 3,
    reason = 'unspecified',
    timestampNs = BASE_TIMESTAMP_NS,
  } = {}) {
    if (!idempotencyKey || typeof idempotencyKey !== 'string') {
      return {
        allowed: false,
        httpStatus: 400,
        code: 'MISSING_IDEMPOTENCY_KEY',
        token: 'AUTHORITY.FAILED',
      };
    }

    // Canonical client-only reqDigest: explicitly excludes server-assigned timestampNs
    const reqDigest = sha256Hex(
      canonicalizeRfc8785({
        commandType: commandType ?? null,
        intentEpoch: typeof intentEpoch === 'number' && Number.isFinite(intentEpoch) ? intentEpoch : String(intentEpoch),
        operatorId: operatorId ?? null,
        operatorTier: typeof operatorTier === 'number' && Number.isFinite(operatorTier) ? operatorTier : String(operatorTier),
        reason: reason ?? null,
      })
    );

    if (this.idempotencyCache.has(idempotencyKey)) {
      const cached = this.idempotencyCache.get(idempotencyKey);
      if (cached.reqDigest !== reqDigest) {
        return {
          allowed: false,
          httpStatus: 409,
          code: 'IDEMPOTENCY_CONFLICT',
          token: 'AUTHORITY.FAILED',
        };
      }
      // Refresh LRU ordering
      this.#setIdempotencyCache(idempotencyKey, cached);
      return { ...cached.response, idempotentReplay: true };
    }

    if (typeof commandType !== 'string' || !VALID_COMMAND_TYPES.has(commandType)) {
      return this.#recordAndDeny(idempotencyKey, reqDigest, 400, 'UNKNOWN_COMMAND_TYPE', intentEpoch, {
        commandType,
        operatorId,
        operatorTier,
        reason,
      });
    }

    if (!Number.isInteger(operatorTier) || operatorTier < 1 || operatorTier > 3) {
      return this.#recordAndDeny(idempotencyKey, reqDigest, 403, 'INVALID_OPERATOR_TIER', intentEpoch, {
        commandType,
        operatorId,
        operatorTier,
        reason,
      });
    }

    if (commandType === 'EMERGENCY_STOP' && operatorTier < 2) {
      return this.#recordAndDeny(idempotencyKey, reqDigest, 403, 'INSUFFICIENT_TIER', intentEpoch, {
        commandType,
        operatorId,
        operatorTier,
        reason,
      });
    }
    if ((commandType === 'OVERRIDE_DISPATCH' || commandType === 'RESET_ESTOP') && operatorTier < 3) {
      return this.#recordAndDeny(idempotencyKey, reqDigest, 403, 'TIER_3_REQUIRED', intentEpoch, {
        commandType,
        operatorId,
        operatorTier,
        reason,
      });
    }

    if (!Number.isInteger(intentEpoch) || intentEpoch <= this.highwaterEpoch || intentEpoch > 0x7fffffff) {
      return this.#recordAndDeny(idempotencyKey, reqDigest, 423, 'FENCE_DENY', intentEpoch, {
        commandType,
        operatorId,
        operatorTier,
        reason,
      });
    }

    if (this.isLatched() && commandType !== 'RESET_ESTOP') {
      return this.#recordAndDeny(idempotencyKey, reqDigest, 423, 'ESTOP_LATCHED_423', intentEpoch, {
        commandType,
        operatorId,
        operatorTier,
        reason,
      });
    }

    let tsBig;
    try {
      tsBig = BigInt(timestampNs);
    } catch {
      return this.#recordAndDeny(idempotencyKey, reqDigest, 400, 'INVALID_TIMESTAMP_NS', intentEpoch, {
        commandType,
        operatorId,
        operatorTier,
        reason,
      });
    }

    this.highwaterEpoch = intentEpoch;
    Atomics.store(this.views.ctrlI32, this.L.idxHighwaterStopEpoch, intentEpoch);
    Atomics.store(this.views.ctrlI64, this.L.i64IdxStopTimestampNs, tsBig);

    if (commandType === 'EMERGENCY_STOP') {
      Atomics.store(this.views.ctrlI32, this.L.idxEstopLatched, 1);
    } else if (commandType === 'RESET_ESTOP') {
      Atomics.store(this.views.ctrlI32, this.L.idxEstopLatched, 0);
    }

    const eventRecord = {
      commandType,
      intentEpoch,
      idempotencyKey,
      operatorId,
      operatorTier,
      reason,
      timestampNs: tsBig.toString(),
      latchedAfter: this.isLatched(),
      decision: 'ALLOWED',
      token: 'AUTHORITY.VERIFIED',
    };
    this.#pushAuditEvent(eventRecord);

    let ledgerBlockHash = null;
    if (this.ledgerPath) {
      const block = appendLedgerBlock(
        this.ledgerPath,
        `EPOCH_GATE.${commandType}`,
        eventRecord,
        this.ledgerKey || undefined,
        { epoch: intentEpoch }
      );
      ledgerBlockHash = block.hash;
    }

    const response = {
      allowed: true,
      httpStatus: 200,
      code: commandType === 'EMERGENCY_STOP' ? 'ESTOP_LATCHED' : commandType === 'RESET_ESTOP' ? 'ESTOP_RESET' : 'COMMAND_ACCEPTED',
      epoch: intentEpoch,
      highwaterEpoch: this.highwaterEpoch,
      latched: this.isLatched(),
      timestampNs: tsBig.toString(),
      ledgerBlockHash,
      idempotentReplay: false,
      token: 'AUTHORITY.VERIFIED',
    };
    this.#setIdempotencyCache(idempotencyKey, { reqDigest, response });
    return response;
  }

  #recordAndDeny(idempotencyKey, reqDigest, httpStatus, code, intentEpoch, meta = {}) {
    const safeEpoch = Number.isInteger(intentEpoch) ? intentEpoch : this.highwaterEpoch;
    const denyRecord = {
      commandType: 'DENIED',
      requestedCommandType: meta.commandType ?? null,
      intentEpoch: Number.isInteger(intentEpoch) ? intentEpoch : null,
      idempotencyKey,
      operatorId: meta.operatorId ?? null,
      operatorTier: Number.isInteger(meta.operatorTier) ? meta.operatorTier : null,
      code,
      httpStatus,
      latched: this.isLatched(),
      token: 'AUTHORITY.FAILED',
    };
    this.#pushAuditEvent(denyRecord);

    let ledgerBlockHash = null;
    if (this.ledgerPath) {
      const block = appendLedgerBlock(
        this.ledgerPath,
        `EPOCH_GATE.DENIED`,
        denyRecord,
        this.ledgerKey || undefined,
        { epoch: safeEpoch }
      );
      ledgerBlockHash = block.hash;
    }

    const response = {
      allowed: false,
      httpStatus,
      code,
      epoch: intentEpoch,
      highwaterEpoch: this.highwaterEpoch,
      latched: this.isLatched(),
      ledgerBlockHash,
      idempotentReplay: false,
      token: 'AUTHORITY.FAILED',
    };
    this.#setIdempotencyCache(idempotencyKey, { reqDigest, response });
    return response;
  }
}
