/**
 * Veklom Modular Command Factory v3 — Zero-Tab Spatial Stage Runtime
 * Zero external dependencies (100% same-origin, COEP require-corp safe).
 */

import { VeklomActivityCue } from '/VeklomActivityCue.js';

const MAX_CAPSULES = 16;
const SYNC_STALE_MS = 4000;

const DEFAULT_EN_CA = {
  tokens: {
    execVerified: 'EXECUTION.VERIFIED',
    execActive: 'EXECUTION.ACTIVE',
    execDegraded: 'EXECUTION.DEGRADED',
    execFailed: 'EXECUTION.FAILED',
    transportVerified: 'TRANSPORT.VERIFIED',
    transportDegraded: 'TRANSPORT.DEGRADED',
    authorityVerified: 'AUTHORITY.VERIFIED',
    authorityDegraded: 'AUTHORITY.DEGRADED',
    authorityFailed: 'AUTHORITY.FAILED',
    discoveryVerified: 'DISCOVERY.VERIFIED',
    discoveryPresent: 'DISCOVERY.PRESENT',
  },
  ui: {
    brand: 'VEKLOM v3',
    pageTitle: 'Veklom Modular Command Factory v3 — Seqlock Runtime',
    unavailable: 'UNAVAILABLE',
    topbar: {
      onboardBtn: '28s Launch',
      relayBtn: 'Relay (4–6h)',
      resetBtn: 'Reset',
      estopBtn: 'E-STOP · 423',
      gridLabel: 'Drafting Grid Preset',
      layerLabel: 'Inspector Onion Layer',
      localeLabel: 'Locale',
      coiChecking: 'COI: checking',
      coiActive: 'COI: ACTIVE · SAB LIVE',
      coiFallback: 'COI: LOCAL FALLBACK',
      sabPrefix: 'SAB: Seqlock',
      grids: {
        'midnight-slate': 'Midnight Slate',
        'drafting-green': 'Drafting Green',
        'clean-obsidian': 'Clean Obsidian',
        'blueprint-steel': 'Blueprint Steel',
      },
      layers: {
        layer0: 'Layer 0 · Operator',
        layer1: 'Layer 1 · Builder',
        layer2: 'Layer 2 · Systems',
      },
    },
    dock: {
      moveWire: 'Move / Wire',
      inkDraw: 'Ink Draw',
      clearInk: 'Clear Ink',
      perturb: 'Wind Drift',
      exportJson: 'Export JSON',
      inspector: 'Inspector',
      swatches: {
        oceanBlue: 'Ocean Blue',
        warmGold: 'Warm Gold',
        mintGreen: 'Mint Green',
        brightPink: 'Bright Pink',
        chalkWhite: 'Chalk White',
      },
    },
    capsules: {
      capPerimeter: 'Sovereign Perimeter · IEEE 2874',
      capSeqlock: 'Seqlock SAB Ring & LTTB',
      capManifold: '3D Frequency & Contention Manifold',
      capStability: '5-Axis Stability & Art. 14 Provenance',
      flipAB: 'A / B',
      flipBA: 'B / A',
      clone: 'Clone',
      min: 'Min',
      restore: 'Max',
      close: 'Close',
      unmount: 'Unmount',
      wirePortTitle: 'Drag or press Enter to wire magnetic bus',
      slotRead: 'READ',
      slotIdle: 'IDLE',
      slotSeqLabel: 'SLOT / S',
      tearsLabel: 'TEARS',
      stateLabel: 'STATE',
      safe: 'SAFE',
      drift: 'DRIFT',
      revert: 'REVERT',
      lock423: '423 LOCK',
      art14DistTitle: 'ART. 14(4)(b) DIST',
      low: 'Low',
      med: 'Med',
      high: 'High',
    },
    cues: {
      discovery: 'Discovery',
      authority: 'Authority',
      execution: 'Execution',
      transport: 'Transport',
      system: 'System',
      conditions: {
        unknown: 'Unknown',
        active: 'Active',
        present: 'Present (unverified)',
        verified: 'Verified',
        degraded: 'Degraded',
        failed: 'Failed',
      },
      liveness: {
        healthy: 'Healthy',
        waiting: 'Waiting',
        stalled: 'Stalled',
        disconnected: 'Disconnected',
      },
    },
    layers: {
      layer0Desc: 'Operator view: clear plain-English status, live safety cues, and one-click Emergency Stop.',
      layer1Desc: 'Builder view: capsule wiring, transport boundary checks, PQC algorithm agility, and Studio lease controls.',
      layer2Desc: 'Systems view: raw Seqlock SAB offsets, ISA memory barriers, CLI/SDK/MCP bindings, and Shadow-Mirror JSON.',
    },
    modals: {
      onboard: {
        title: '28-Second Launch · Role, Look, Live',
        subtitle: 'Studio Mode and Watch Mode share identical validated canvas templates.',
        stepRole: '1. Role Preset',
        stepPack: '2. Vertical Pack',
        stepGrid: '3. Visual Grid',
        accuracyLabel: 'Studio Accuracy (%)',
        latencyLabel: 'Override Latency (ms)',
        launchBtn: 'Flip to Live Watch Mode',
        closeBtn: 'Close',
        tiers: {
          t1: 'Tier 1 — Triage Operator',
          t2: 'Tier 2 — Cross-System Specialist',
          t3: 'Tier 3 — Critical Sign-Off',
        },
        packs: {
          sre: 'SRE Over-Night Watch (OTel)',
          payment: 'Payment Rails (ISO 20022 / FIX)',
          ai: 'AI Worker Fleet (WebTransport)',
        },
      },
      relay: {
        title: '4–6 Hour Follow-the-Sun Relay & Article 14 Ledger',
        subtitle: 'APAC -> EMEA -> AMER automated handover digest sealed into GnomLedger (RFC 8785 + AES-256-GCM AAD).',
        fromRegion: 'From Region',
        shiftHours: 'Shift Length (4–6h)',
        operatorId: 'Operator ID',
        pendingExceptions: 'Pending Exceptions',
        m2mAbsorbed: 'M2M Absorbed Count',
        verifyLedgerBtn: 'Verify GnomLedger',
        submitBtn: 'Seal Handover Digest',
        closeBtn: 'Close',
        ready: 'Ready.',
        studioLeaseTitle: 'Studio Mode Discovery Lease (120m peak / 180m cap)',
        elapsedMinLabel: 'Elapsed Minutes',
        evalLeaseBtn: 'Evaluate Studio Lease',
      },
      inspector: {
        title: 'Inspector Onion · Systems & Builder Diagnostics',
        closeBtn: 'Close',
        pqcSwapBtn: 'Rotate PQC Slot (RCU+EBR)',
        transportEvalBtn: 'Probe CQC & GAS Boundaries',
        blueprintValidateBtn: 'Validate Blueprint (Shadow-Mirror)',
      },
    },
    contextMenu: {
      toggleDraw: 'Toggle Ink Pencil Mode',
      clonePerimeter: 'Clone Perimeter Capsule',
      flipAll: 'Flip All A / B Views',
      perturb: 'Inject Wind Drift Perturbation',
      openOnboard: 'Open 28s Onboarding',
      openRelay: 'Open Follow-the-Sun Relay',
      exportJson: 'Export Workspace Blueprint JSON',
    },
    toasts: {
      estopLatched: 'E-Stop latched (HTTP 423 Locked). Producer halted.',
      resetAccepted: 'Tier-3 reset accepted. Producer resumed.',
      cloned: 'Capsule cloned onto shared Seqlock slot.',
      exported: 'Workspace blueprint v3 exported as JSON.',
      perturbed: 'Wind drift perturbation injected into live Seqlock.',
      capExceeded: 'WebGL/Canvas capsule cap (16) reached.',
      blueprintValid: 'Shadow-Mirror blueprint validated.',
      blueprintInvalid: 'Shadow-Mirror rejected invalid blueprint.',
      pqcSwapped: 'PQC RCU slot rotated cleanly.',
      leaseOptimal: 'Studio lease in optimal discovery window.',
      leaseCheckpoint: 'Studio lease past 120m peak — checkpoint recommended.',
      leaseCapped: 'Studio lease hit 180m hard cap — context reset required.',
      unmounted: 'Capsule unmounted cleanly.',
      localeLoaded: 'Locale switched to Canadian English (en-CA).',
    },
    errors: {
      httpError: 'Request failed (HTTP {status}): {message}',
      networkError: 'Network communication error: {message}',
      estopBlocked: 'Blocked by active E-Stop latch (HTTP 423).',
      validationFailed: 'Validation failed: {reason}',
      unavailable: 'Telemetry sensor or VDR data unavailable.',
    },
  },
};

const localeCache = {
  'en-CA': DEFAULT_EN_CA,
};

const state = {
  locale: 'en-CA',
  drawMode: false,
  inkColor: '#38bdf8',
  layer: 0,
  epoch: 1410,
  latched: false,
  serverSnapshot: null,
  aissDistribution: null,
  aissVdrCount: 0,
  browserSabAvailable: false,
  browserSab: null,
  sabCtrl: null,
  sabSlots: null,
  sabRing: null,
  sabWorker: null,
  ws: null,
  wsConnected: false,
  sse: null,
  sseConnected: false,
  hasEverConnectedTransport: false,
  lastTransportMsgAt: 0,
  lastServerSyncAt: 0,
  lastTelemetrySeq: 0,
  discoveryStatus: 'unknown',
  authorityStatus: 'unknown',
  readyStatus: 'unknown',
  capsules: [],
  manualWires: [],
  selectedPortCapsuleId: null,
  tearCount: 0,
  lastSeq: 0,
  lastSlot: 0,
  lastFramePerfMs: 0,
  measuredFrameMs: 16,
  nextCapsuleSeq: 1,
  cues: {},
};

const stage = document.getElementById('spatial-stage');
const busLayer = document.getElementById('bus-layer');
const inkLayer = document.getElementById('ink-layer');
const pencilCursor = document.getElementById('pencil-cursor');
const pencilTip = document.getElementById('pencil-tip-color');
const toastEl = document.getElementById('toast');

function resolvePath(obj, dotPath) {
  const parts = dotPath.split('.');
  let cur = obj;
  for (const p of parts) {
    if (!cur || typeof cur !== 'object' || !(p in cur)) return undefined;
    cur = cur[p];
  }
  return cur;
}

function tr(dotPath, vars = {}) {
  const raw =
    resolvePath(localeCache[state.locale], dotPath) ??
    resolvePath(DEFAULT_EN_CA, dotPath) ??
    dotPath;
  if (typeof raw !== 'string') return dotPath;
  return raw.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

function showToast(msg, isError = false) {
  toastEl.textContent = msg;
  toastEl.classList.toggle('toast-error', Boolean(isError));
  toastEl.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.remove('show'), 3400);
}

async function apiFetchJson(url, options = {}) {
  let res;
  try {
    res = await fetch(url, options);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(tr('ui.errors.networkError', { message }));
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg =
      data?.error?.message ||
      data?.reason ||
      data?.status ||
      res.statusText ||
      `HTTP ${res.status}`;
    const err = new Error(
      res.status === 423
        ? `${tr('ui.errors.estopBlocked')} (${msg})`
        : tr('ui.errors.httpError', { status: res.status, message: msg })
    );
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return { status: res.status, data };
}

// 1. Canonical VeklomActivityCue Setup (Never hardcoded VERIFIED on boot!)
function initActivityCues() {
  state.cues = {
    system: new VeklomActivityCue({
      kind: 'system',
      condition: 'unknown',
      liveness: 'healthy',
      showToken: true,
      container: document.getElementById('cue-system-mount'),
    }),
    discovery: new VeklomActivityCue({
      kind: 'discovery',
      condition: 'unknown',
      liveness: 'healthy',
      showToken: true,
      container: document.getElementById('cue-discovery-mount'),
    }),
    authority: new VeklomActivityCue({
      kind: 'authority',
      condition: 'unknown',
      liveness: 'healthy',
      showToken: true,
      container: document.getElementById('cue-authority-mount'),
    }),
    execution: new VeklomActivityCue({
      kind: 'execution',
      condition: 'unknown',
      liveness: 'waiting',
      showToken: true,
      container: document.getElementById('cue-execution-mount'),
    }),
    transport: new VeklomActivityCue({
      kind: 'transport',
      condition: 'unknown',
      liveness: 'waiting',
      showToken: true,
      container: document.getElementById('cue-transport-mount'),
    }),
  };
}

function updateSystemCue() {
  const cue = state.cues.system;
  if (!cue) return;
  let condition = 'unknown';
  let liveness = state.cues.transport?.liveness || 'healthy';

  if (state.latched || state.readyStatus === 'failed') {
    condition = 'failed';
  } else if (state.readyStatus === 'present') {
    if (state.authorityStatus === 'failed' || state.discoveryStatus === 'failed') {
      condition = 'failed';
    } else if (
      state.cues.transport?.condition === 'degraded' ||
      state.cues.execution?.condition === 'degraded'
    ) {
      condition = 'degraded';
    } else if (state.discoveryStatus === 'verified' && state.authorityStatus === 'verified') {
      condition = 'verified';
    } else {
      condition = 'present';
    }
  }

  cue.setState({
    condition,
    liveness,
    detail: tr(`ui.cues.conditions.${condition}`),
  });
}

async function refreshDiscoveryCue() {
  const cue = state.cues.discovery;
  try {
    const [specRes, portsRes] = await Promise.all([
      apiFetchJson('/api/spec'),
      apiFetchJson('/api/v1/system/ports'),
    ]);
    // HTTP 200 arrived -> present (distinct from verified)
    state.discoveryStatus = 'present';
    cue.setState({ condition: 'present', liveness: 'healthy', detail: 'OpenAPI + Ports HTTP 200' });

    const specValid =
      specRes.data?.openapi === '3.1.0' &&
      specRes.data?.paths &&
      Object.keys(specRes.data.paths).length > 0;
    const portsValid = portsRes.data?.audit?.zeroCollisions === true;
    if (specValid && portsValid) {
      state.discoveryStatus = 'verified';
      cue.setState({
        condition: 'verified',
        liveness: 'healthy',
        detail: `${Object.keys(specRes.data.paths).length} paths · 0 collisions`,
      });
    } else {
      state.discoveryStatus = 'failed';
      cue.setState({ condition: 'failed', liveness: 'healthy', detail: 'Discovery audit mismatch' });
    }
  } catch (err) {
    state.discoveryStatus = 'failed';
    cue.setState({ condition: 'failed', liveness: 'disconnected', detail: err.message });
  }
  updateSystemCue();
}

async function refreshAuthorityCue() {
  const cue = state.cues.authority;
  try {
    const [ledgerRes, vdrRes] = await Promise.all([
      apiFetchJson('/api/v1/ledger/verify'),
      apiFetchJson('/api/v1/aiss/vdrs'),
    ]);

    if (vdrRes.data?.confidenceDistribution) {
      state.aissDistribution = vdrRes.data.confidenceDistribution;
    }
    if (Array.isArray(vdrRes.data?.vdrs)) {
      state.aissVdrCount = vdrRes.data.vdrs.length;
      const m2mInput = document.getElementById('relay-m2m');
      if (m2mInput && !m2mInput.dataset.userEdited) {
        m2mInput.value = String(vdrRes.data.vdrs.length);
      }
    }

    const ledgerValid = ledgerRes.data?.ledger?.valid === true;
    const vdrValid = vdrRes.data?.chain?.valid === true;

    if (state.latched || !ledgerValid || !vdrValid) {
      state.authorityStatus = 'failed';
      cue.setState({
        condition: 'failed',
        liveness: state.latched ? 'disconnected' : 'healthy',
        detail: state.latched ? tr('ui.errors.estopBlocked') : 'Ledger/VDR verification failed',
      });
    } else {
      state.authorityStatus = 'verified';
      cue.setState({
        condition: 'verified',
        liveness: 'healthy',
        detail: `GnomLedger ${ledgerRes.data.ledger.blocks} blocks · AISS VDRs verified`,
      });
    }
  } catch (err) {
    state.authorityStatus = err.status === 423 ? 'failed' : 'degraded';
    cue.setState({
      condition: state.authorityStatus,
      liveness: err.status === 423 ? 'disconnected' : 'waiting',
      detail: err.message,
    });
  }
  updateSystemCue();
}

async function refreshReadyCue() {
  try {
    const { data } = await apiFetchJson('/readyz');
    state.readyStatus = data?.ready === true ? 'present' : 'failed';
    if (data?.latched !== undefined) {
      applyLatchVisuals(Boolean(data.latched));
    }
  } catch {
    state.readyStatus = 'failed';
  }
  updateSystemCue();
}

function updateExecutionCue(frame) {
  const cue = state.cues.execution;
  if (!cue) return;
  const snap = state.serverSnapshot;
  const tearTotal = state.tearCount + (snap?.tearDetections ?? 0);
  const retriesExhausted =
    Boolean(frame.retriesExhausted) ||
    (snap?.retriesExhausted ?? 0) > 0 ||
    snap?.tokens?.execution === 'EXECUTION.DEGRADED';

  if (state.latched || tearTotal > 0 || snap?.tokens?.execution === 'EXECUTION.FAILED') {
    cue.setState({
      condition: 'failed',
      liveness: state.latched ? 'disconnected' : 'healthy',
      detail: state.latched ? 'E-Stop 423' : `tears=${tearTotal}`,
    });
  } else if (retriesExhausted) {
    cue.setState({
      condition: 'degraded',
      liveness: 'stalled',
      detail: 'Seqlock retries exhausted',
    });
  } else if ((frame.seq > 0 || (snap?.seqlockS ?? 0) > 0) && !snap?.readEmpty) {
    const cond = frame.driftCode > 0 ? 'active' : 'verified';
    cue.setState({
      condition: cond,
      liveness: 'healthy',
      detail: `S=${frame.seq || snap?.seqlockS}`,
    });
  } else if (frame.seq > 0 || snap) {
    cue.setState({
      condition: 'active',
      liveness: 'healthy',
      detail: `S=${frame.seq || snap?.seqlockS || 0}`,
    });
  } else {
    cue.setState({ condition: 'unknown', liveness: 'waiting', detail: 'Awaiting Seqlock frame' });
  }
}

function updateTransportCueAndSyncBadge() {
  const cue = state.cues.transport;
  const syncBadge = document.getElementById('badge-sync');
  const now = Date.now();
  const ageMs = state.lastTransportMsgAt > 0 ? now - state.lastTransportMsgAt : Infinity;
  const connected = state.wsConnected || state.sseConnected;

  let liveness;
  if (!connected || ageMs > 10000) {
    liveness = 'disconnected';
  } else if (ageMs > 4000) {
    liveness = 'stalled';
  } else if (ageMs > 1500) {
    liveness = 'waiting';
  } else {
    liveness = 'healthy';
  }

  let condition;
  if (liveness === 'disconnected') {
    condition = state.hasEverConnectedTransport ? 'failed' : 'unknown';
  } else if (liveness === 'stalled' || liveness === 'waiting' || state.latched) {
    condition = 'degraded';
  } else if (connected && ageMs <= 1500) {
    condition = 'verified';
  } else {
    condition = 'present';
  }

  if (cue) {
    const ageLabel = Number.isFinite(ageMs) ? `${Math.round(ageMs)}ms` : 'none';
    cue.setState({
      condition,
      liveness,
      detail: `WS:${state.wsConnected ? 'up' : 'down'} SSE:${state.sseConnected ? 'up' : 'down'} age:${ageLabel}`,
    });
  }

  const syncFresh = state.lastServerSyncAt > 0 && now - state.lastServerSyncAt <= SYNC_STALE_MS;
  if (syncBadge) {
    syncBadge.textContent = syncFresh ? 'SYNC_SERVER' : 'LOCAL_FALLBACK';
    syncBadge.classList.toggle('verified', syncFresh);
    syncBadge.classList.toggle('warn', !syncFresh);
  }

  updateSystemCue();
}

// 2. Initialize real browser SharedArrayBuffer Seqlock when cross-origin isolated
function initBrowserSab() {
  const coiBadge = document.getElementById('badge-coi');
  if (window.crossOriginIsolated && typeof SharedArrayBuffer === 'function') {
    coiBadge.textContent = tr('ui.topbar.coiActive');
    coiBadge.classList.add('verified');
    state.browserSabAvailable = true;
    state.browserSab = new SharedArrayBuffer(4096 + 4096);
    state.sabCtrl = new Int32Array(state.browserSab, 0, 32);
    state.sabSlots = [
      new Float64Array(state.browserSab, 128, 16),
      new Float64Array(state.browserSab, 128 + 128, 16),
    ];
    state.sabRing = new Float32Array(state.browserSab, 512, 1024);
    state.sabWorker = new Worker('/browserSabWorker.js');
    state.sabWorker.postMessage({ type: 'init', sab: state.browserSab });
  } else {
    coiBadge.textContent = tr('ui.topbar.coiFallback');
    coiBadge.classList.remove('verified');
    state.browserSabAvailable = false;
  }
}

// Pure Seqlock reader for browser canvas capsules (ZERO fabricated numbers)
const readScratch = new Float64Array(16);
function readSeqlockFrame() {
  const now = Date.now();
  const snap = state.serverSnapshot;
  const syncFresh = Boolean(snap) && now - state.lastServerSyncAt <= SYNC_STALE_MS;
  const dist = snap?.aissConfidenceDistribution || state.aissDistribution;
  const measuredLatScore = Math.max(0.1, Math.min(1, 1 - Math.max(0, state.measuredFrameMs - 16) / 64));

  if (!state.browserSabAvailable) {
    return {
      sx: Number.isFinite(snap?.scanner?.x) ? snap.scanner.x : 0,
      sy: Number.isFinite(snap?.scanner?.y) ? snap.scanner.y : 0,
      sz: Number.isFinite(snap?.scanner?.z) ? snap.scanner.z : Number.NaN,
      driftCode: Number.isFinite(snap?.scanner?.driftCode) ? snap.scanner.driftCode : 0,
      latencyNs: Number.isFinite(snap?.sramCim?.latencyNs) ? snap.sramCim.latencyNs : Number.NaN,
      hitRatio: Number.isFinite(snap?.sramCim?.cacheHitRatio) ? snap.sramCim.cacheHitRatio : Number.NaN,
      cpuSplit: Number.isFinite(snap?.sramCim?.cpuSplit) ? snap.sramCim.cpuSplit : Number.NaN,
      gpuSplit: Number.isFinite(snap?.sramCim?.gpuSplit) ? snap.sramCim.gpuSplit : Number.NaN,
      frameNo: Number(snap?.totalPublished ?? 0),
      axes: [
        syncFresh ? Math.max(0.25, 1 - (now - state.lastServerSyncAt) / 6000) : 0,
        snap ? 1.0 : 0.0,
        measuredLatScore,
        state.latched ? 0.2 : state.authorityStatus === 'verified' ? 1.0 : 0.6,
        Number.isFinite(dist?.high) ? dist.high : Number.NaN,
      ],
      seq: snap?.seqlockS ?? 0,
      slot: snap?.committedSlot ?? 0,
      ringHead: 0,
      readOk: Boolean(snap),
      retriesExhausted: Boolean(snap && snap.readOk === false),
      syncMode: syncFresh ? 'SYNC_SERVER' : 'LOCAL_FALLBACK',
    };
  }

  for (let attempt = 0; attempt < 16; attempt += 1) {
    const s1 = Atomics.load(state.sabCtrl, 0);
    if ((s1 & 1) !== 0 || s1 === 0) continue;
    const readIdx = ((s1 >>> 1) - 1) & 1;
    readScratch.set(state.sabSlots[readIdx]);
    const s2 = Atomics.load(state.sabCtrl, 0);
    if (s1 !== s2) continue;

    if (readScratch[14] !== -readScratch[15]) {
      state.tearCount += 1;
    }
    state.lastSeq = s1;
    state.lastSlot = readIdx;
    const sabSyncMode = Atomics.load(state.sabCtrl, 18) === 1 && syncFresh ? 'SYNC_SERVER' : 'LOCAL_FALLBACK';
    return {
      sx: readScratch[0],
      sy: readScratch[1],
      sz: readScratch[2],
      driftCode: Math.round(readScratch[3]),
      latencyNs: readScratch[4],
      hitRatio: readScratch[5],
      cpuSplit: readScratch[6],
      gpuSplit: readScratch[7],
      frameNo: readScratch[8],
      axes: [readScratch[9], readScratch[10], readScratch[11], readScratch[12], readScratch[13]],
      seq: s1,
      slot: readIdx,
      ringHead: Atomics.load(state.sabCtrl, 16),
      readOk: true,
      retriesExhausted: false,
      syncMode: sabSyncMode,
    };
  }

  // Retries exhausted — fail honestly without fabricating metrics
  return {
    sx: Number.isFinite(snap?.scanner?.x) ? snap.scanner.x : 0,
    sy: Number.isFinite(snap?.scanner?.y) ? snap.scanner.y : 0,
    sz: Number.NaN,
    driftCode: 0,
    latencyNs: Number.NaN,
    hitRatio: Number.NaN,
    cpuSplit: Number.NaN,
    gpuSplit: Number.NaN,
    frameNo: 0,
    axes: [0, 0, measuredLatScore, state.latched ? 0.2 : 0.5, Number.NaN],
    seq: state.lastSeq,
    slot: state.lastSlot,
    ringHead: Atomics.load(state.sabCtrl, 16),
    readOk: false,
    retriesExhausted: true,
    syncMode: 'LOCAL_FALLBACK',
  };
}

// 3. Reconcile Authoritative Server Snapshot (WS + SSE Dual Mirror)
function handleTelemetrySnapshot(snap, seq = 0) {
  if (!snap || typeof snap !== 'object') return;
  const now = Date.now();
  state.hasEverConnectedTransport = true;
  state.lastTransportMsgAt = now;
  state.lastServerSyncAt = now;
  if (Number.isFinite(seq) && seq > state.lastTelemetrySeq) {
    state.lastTelemetrySeq = seq;
  }
  state.serverSnapshot = snap;
  if (snap.aissConfidenceDistribution) {
    state.aissDistribution = snap.aissConfidenceDistribution;
  }
  state.epoch = Math.max(state.epoch, snap.epoch || 1410);

  if (state.authorityStatus === 'unknown') {
    // Telemetry HTTP 200 arrived, but chain verification has not completed yet -> PRESENT
    state.authorityStatus = 'present';
    state.cues.authority?.setState({ condition: 'present', liveness: 'healthy' });
  }

  if (Boolean(snap.latched) !== state.latched) {
    applyLatchVisuals(Boolean(snap.latched));
  }

  if (state.sabWorker) {
    state.sabWorker.postMessage({ type: 'syncServer', snapshot: snap, receivedAtMs: now });
  }

  const sabBadge = document.getElementById('badge-sab');
  if (sabBadge) {
    sabBadge.textContent = `${tr('ui.topbar.sabPrefix')} ${snap.cacheLineStride}B · S=${state.lastSeq || snap.seqlockS}`;
    sabBadge.classList.toggle('verified', snap.tearDetections === 0 && !snap.latched);
    sabBadge.classList.toggle('danger', Boolean(snap.latched) || snap.tearDetections > 0);
  }
  updateTransportCueAndSyncBadge();
}

function connectWebSocketStream() {
  if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const sinceQuery = state.lastTelemetrySeq > 0 ? `?sinceSeq=${state.lastTelemetrySeq}` : '';
  const wsUrl = `${proto}//${window.location.host}/ws/telemetry${sinceQuery}`;
  try {
    const ws = new WebSocket(wsUrl);
    state.ws = ws;
    ws.onopen = () => {
      state.wsConnected = true;
      state.hasEverConnectedTransport = true;
      state.lastTransportMsgAt = Date.now();
      updateTransportCueAndSyncBadge();
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        state.lastTransportMsgAt = Date.now();
        state.hasEverConnectedTransport = true;
        if (msg.type === 'telemetry' && msg.snapshot) {
          handleTelemetrySnapshot(msg.snapshot, msg.seq || 0);
        } else if (msg.type === 'heartbeat') {
          if (Number.isFinite(msg.epoch)) state.epoch = Math.max(state.epoch, msg.epoch);
          updateTransportCueAndSyncBadge();
        }
      } catch {
        // Ignore malformed WS frame
      }
    };
    ws.onclose = () => {
      state.wsConnected = false;
      updateTransportCueAndSyncBadge();
      setTimeout(connectWebSocketStream, 2000);
    };
    ws.onerror = () => {
      state.wsConnected = false;
      updateTransportCueAndSyncBadge();
    };
  } catch {
    state.wsConnected = false;
    updateTransportCueAndSyncBadge();
  }
}

function connectSseMirror() {
  if (state.sse) return;
  const es = new EventSource('/api/v1/telemetry/stream');
  state.sse = es;
  es.onopen = () => {
    state.sseConnected = true;
    state.hasEverConnectedTransport = true;
    state.lastTransportMsgAt = Date.now();
    updateTransportCueAndSyncBadge();
  };
  const onSnap = (ev) => {
    try {
      const snap = JSON.parse(ev.data);
      const seq = ev.lastEventId ? Number(ev.lastEventId) : 0;
      state.sseConnected = true;
      handleTelemetrySnapshot(snap, seq);
    } catch {
      // Ignore malformed SSE frame
    }
  };
  es.addEventListener('telemetry', onSnap);
  es.onmessage = onSnap;
  es.onerror = () => {
    state.sseConnected = false;
    updateTransportCueAndSyncBadge();
  };
}

function applyLatchVisuals(latched) {
  state.latched = Boolean(latched);
  if (state.sabWorker) {
    state.sabWorker.postMessage({ type: 'estop', latched: state.latched });
  }
  if (state.latched) {
    state.authorityStatus = 'failed';
    state.cues.authority?.setState({
      condition: 'failed',
      liveness: 'disconnected',
      detail: tr('ui.errors.estopBlocked'),
    });
  } else {
    state.authorityStatus = 'present';
    state.cues.authority?.setState({
      condition: 'present',
      liveness: 'healthy',
      detail: 'Verifying chain...',
    });
    refreshAuthorityCue();
  }
  updateTransportCueAndSyncBadge();
}

// 4. Capsule Renderers (Zero Mock Data)
function drawPerimeterCapsule(ctx, w, h, frame, modeB) {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const radius = Math.min(w, h) * 0.42;

  for (let r = 1; r <= 3; r += 1) {
    ctx.beginPath();
    ctx.arc(cx, cy, (radius * r) / 3, 0, Math.PI * 2);
    ctx.strokeStyle = r === 3 ? 'rgba(56, 189, 248, 0.35)' : 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = r === 3 ? 1.5 : 1;
    ctx.stroke();
  }

  ctx.beginPath();
  for (let v = 0; v < 8; v += 1) {
    const a = (v / 8) * Math.PI * 2 + Math.PI / 8;
    const px = cx + Math.cos(a) * radius * 0.88;
    const py = cy + Math.sin(a) * radius * 0.88;
    if (v === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle =
    state.latched || frame.driftCode === 2 ? '#ff4d4d' : frame.driftCode === 1 ? '#ffab00' : '#00e676';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (!modeB) {
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    for (let v = 0; v < 8; v += 1) {
      const a = (v / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      ctx.stroke();
    }
  }

  const nx = cx + (frame.sx / 90) * radius;
  const ny = cy + (frame.sy / 90) * radius;
  ctx.beginPath();
  ctx.arc(nx, ny, 6, 0, Math.PI * 2);
  ctx.fillStyle =
    state.latched || frame.driftCode === 2 ? '#ff4d4d' : frame.driftCode === 1 ? '#ffab00' : '#00e5ff';
  ctx.fill();

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '10px ui-monospace, monospace';
  if (modeB) {
    const status = state.latched
      ? tr('ui.capsules.lock423')
      : frame.driftCode === 2
        ? tr('ui.capsules.revert')
        : frame.driftCode === 1
          ? tr('ui.capsules.drift')
          : tr('ui.capsules.safe');
    ctx.fillText(`${status} · ${frame.syncMode}`, 10, 18);
  } else {
    const zText = Number.isFinite(frame.sz) ? frame.sz.toFixed(1) : tr('ui.unavailable');
    ctx.fillText(`IEEE 2874 · [${frame.sx.toFixed(1)}, ${frame.sy.toFixed(1)}, ${zText}]`, 10, 16);
    if (Number.isFinite(frame.latencyNs) && Number.isFinite(frame.hitRatio)) {
      ctx.fillText(
        `8T SRAM: ${frame.latencyNs.toFixed(1)}ns · ${(frame.hitRatio * 100).toFixed(1)}% · ${frame.syncMode}`,
        10,
        h - 10
      );
    } else {
      ctx.fillStyle = '#ffab00';
      ctx.fillText(`8T SRAM: ${tr('ui.unavailable')} (${frame.syncMode})`, 10, h - 10);
    }
  }
}

function drawSeqlockCapsule(ctx, w, h, frame, modeB) {
  ctx.clearRect(0, 0, w, h);
  const wave = state.serverSnapshot?.lttbWave;
  ctx.beginPath();
  if (state.browserSabAvailable && state.sabRing) {
    const head = frame.ringHead;
    const count = 180;
    for (let i = 0; i < count; i += 1) {
      const idx = (((head - count + i) % 1024) + 1024) % 1024;
      const val = state.sabRing[idx] || 1.0;
      const x = (i / (count - 1)) * w;
      const y = h - 24 - Math.min(1, val / 10.5) * (h - 52);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else if (Array.isArray(wave) && wave.length > 1) {
    for (let i = 0; i < wave.length; i += 1) {
      const x = (i / (wave.length - 1)) * w;
      const y = h - 24 - Math.min(1, wave[i] / 10.5) * (h - 52);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const readWord = tr('ui.capsules.slotRead');
  const idleWord = tr('ui.capsules.slotIdle');
  const slot0Active = frame.slot === 0;
  ctx.fillStyle = slot0Active ? 'rgba(0, 230, 118, 0.25)' : 'rgba(15, 23, 42, 0.7)';
  ctx.fillRect(10, 8, 92, 20);
  ctx.strokeStyle = slot0Active ? '#00e676' : '#475569';
  ctx.strokeRect(10, 8, 92, 20);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '10px ui-monospace, monospace';
  ctx.fillText(`SLOT 0 ${slot0Active ? readWord : idleWord}`, 16, 21);

  ctx.fillStyle = !slot0Active ? 'rgba(0, 230, 118, 0.25)' : 'rgba(15, 23, 42, 0.7)';
  ctx.fillRect(112, 8, 92, 20);
  ctx.strokeStyle = !slot0Active ? '#00e676' : '#475569';
  ctx.strokeRect(112, 8, 92, 20);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(`SLOT 1 ${!slot0Active ? readWord : idleWord}`, 118, 21);

  if (!modeB) {
    ctx.fillStyle = '#94a3b8';
    const parity = frame.seq % 2 === 0 ? tr('ui.capsules.safe') : 'ODD';
    ctx.fillText(
      `S=${frame.seq} (${parity}) · ${tr('ui.capsules.tearsLabel')}=${state.tearCount} · ${state.measuredFrameMs.toFixed(1)}ms`,
      10,
      h - 8
    );
  }
}

function drawManifoldCapsule(ctx, w, h, frame, modeB) {
  ctx.clearRect(0, 0, w, h);
  const cols = 14;
  const rows = 9;
  const t = frame.frameNo * 0.04;
  ctx.strokeStyle = modeB ? 'rgba(52, 211, 153, 0.65)' : 'rgba(56, 189, 248, 0.65)';
  ctx.lineWidth = 1;

  for (let r = 0; r < rows; r += 1) {
    ctx.beginPath();
    for (let c = 0; c < cols; c += 1) {
      const u = c / (cols - 1) - 0.5;
      const v = r / (rows - 1) - 0.5;
      const z = Math.sin(u * 6 + t) * Math.cos(v * 5 - t * 0.7) * (frame.driftCode > 0 ? 22 : 12);
      const px = w / 2 + (u - v) * (w * 0.44);
      const py = h * 0.56 + (u + v) * (h * 0.28) - z;
      if (c === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '10px ui-monospace, monospace';
  const stride = state.serverSnapshot?.cacheLineStride || 64;
  ctx.fillText(`CACHE-LINE ISOLATION: ${stride}B · ${frame.syncMode}`, 10, 16);
}

function drawStabilityCapsule(ctx, w, h, frame, modeB) {
  ctx.clearRect(0, 0, w, h);
  const cx = w * 0.34;
  const cy = h * 0.54;
  const rMax = Math.min(w, h) * 0.36;
  const labels = ['SYNC', 'MEM', 'LAT', 'AUTH', 'CONF'];

  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * rMax;
    const y = cy + Math.sin(a) * rMax;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(148,163,184,0.28)';
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const rawVal = frame.axes?.[i];
    const val = state.latched && i === 3 ? 0.2 : Number.isFinite(rawVal) ? Math.max(0, Math.min(1, rawVal)) : 0;
    const x = cx + Math.cos(a) * rMax * val;
    const y = cy + Math.sin(a) * rMax * val;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = state.latched ? 'rgba(255,77,77,0.22)' : 'rgba(0,229,255,0.2)';
  ctx.fill();
  ctx.strokeStyle = state.latched ? '#ff4d4d' : '#00e5ff';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '9.5px ui-monospace, monospace';
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(labels[i], cx + Math.cos(a) * (rMax + 14) - 12, cy + Math.sin(a) * (rMax + 14) + 3);
  }

  // Real EU AI Act Art. 14(4)(b) confidence distribution from /api/v1/aiss/vdrs or telemetry snapshot
  if (!modeB) {
    const bx = w * 0.64;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(tr('ui.capsules.art14DistTitle'), bx, 26);

    const dist = state.serverSnapshot?.aissConfidenceDistribution || state.aissDistribution;
    if (
      dist &&
      Number.isFinite(dist.low) &&
      Number.isFinite(dist.med) &&
      Number.isFinite(dist.high)
    ) {
      const bars = [
        { label: tr('ui.capsules.low'), pct: Math.max(0, Math.min(1, dist.low)), col: '#ff4d4d' },
        { label: tr('ui.capsules.med'), pct: Math.max(0, Math.min(1, dist.med)), col: '#ffab00' },
        { label: tr('ui.capsules.high'), pct: Math.max(0, Math.min(1, dist.high)), col: '#00e676' },
      ];
      bars.forEach((b, idx) => {
        const y = 44 + idx * 34;
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`${b.label} ${(b.pct * 100).toFixed(0)}%`, bx, y);
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.fillRect(bx, y + 6, 110, 10);
        ctx.fillStyle = b.col;
        ctx.fillRect(bx, y + 6, 110 * b.pct, 10);
      });
    } else {
      ctx.fillStyle = '#ffab00';
      ctx.fillText(tr('ui.unavailable'), bx, 56);
    }
  }
}

// 5. Capsule Instance Lifecycle (Zero Window Listener Leaks + 16-Capsule Cap + Keyboard Wiring)
class CapsuleInstance {
  constructor({ id, kind, x, y, modeB = false, closable = false }) {
    this.id = id;
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.modeB = modeB;
    this.closable = closable;
    this.minimized = false;
    this.removed = false;
    this._holdTimer = null;
    this._onPointerUp = null;
    this._onPointerMove = null;
    this._onPortUp = null;

    this.el = document.createElement('section');
    this.el.className = 'capsule';
    this.el.style.left = `${x}px`;
    this.el.style.top = `${y}px`;
    this.el.dataset.id = id;
    this.el.dataset.kind = kind;

    this.header = document.createElement('div');
    this.header.className = 'capsule-header';
    this.titleEl = document.createElement('span');
    this.actions = document.createElement('div');
    this.actions.className = 'capsule-actions';

    this.btnFlip = document.createElement('button');
    this.btnFlip.type = 'button';
    this.btnFlip.onclick = () => {
      this.modeB = !this.modeB;
      this.updateTitle();
    };

    this.btnClone = document.createElement('button');
    this.btnClone.type = 'button';
    this.btnClone.onclick = () => cloneCapsule(this);

    this.btnMin = document.createElement('button');
    this.btnMin.type = 'button';
    this.btnMin.onclick = () => {
      this.minimized = !this.minimized;
      this.el.classList.toggle('minimized', this.minimized);
      this.updateTitle();
      updateBusWires();
    };

    this.actions.append(this.btnFlip, this.btnClone, this.btnMin);

    if (this.closable) {
      this.btnUnmount = document.createElement('button');
      this.btnUnmount.type = 'button';
      this.btnUnmount.className = 'btn-unmount';
      this.btnUnmount.textContent = '×';
      this.btnUnmount.onclick = () => unmountCapsule(this);
      this.actions.append(this.btnUnmount);
    }

    this.header.append(this.titleEl, this.actions);

    this.body = document.createElement('div');
    this.body.className = 'capsule-body';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'capsule-canvas';
    this.canvas.width = 418;
    this.canvas.height = 195;
    this.ctx = this.canvas.getContext('2d');

    this.metrics = document.createElement('div');
    this.metrics.className = 'capsule-metrics';
    this.body.append(this.canvas, this.metrics);

    // Keyboard & Pointer Accessible Wiring Port (<button>)
    this.port = document.createElement('button');
    this.port.type = 'button';
    this.port.className = 'wire-port';
    this.port.dataset.capsuleId = id;

    this.el.append(this.header, this.body, this.port);
    stage.appendChild(this.el);

    this.updateTitle();
    this.enableDrag();
    this.enablePortWire();
  }

  updateTitle() {
    const map = {
      perimeter: 'ui.capsules.capPerimeter',
      seqlock: 'ui.capsules.capSeqlock',
      manifold: 'ui.capsules.capManifold',
      stability: 'ui.capsules.capStability',
    };
    const title = tr(map[this.kind] || 'ui.capsules.capPerimeter');
    this.titleEl.textContent = title;
    this.btnFlip.textContent = this.modeB ? tr('ui.capsules.flipBA') : tr('ui.capsules.flipAB');
    this.btnClone.textContent = tr('ui.capsules.clone');
    this.btnMin.textContent = this.minimized ? tr('ui.capsules.restore') : tr('ui.capsules.min');
    if (this.btnUnmount) {
      this.btnUnmount.title = tr('ui.capsules.unmount');
      this.btnUnmount.setAttribute('aria-label', `${tr('ui.capsules.unmount')} ${title}`);
    }
    const portLabel = `${tr('ui.capsules.wirePortTitle')} (${title})`;
    this.port.title = portLabel;
    this.port.setAttribute('aria-label', portLabel);
  }

  enableDrag() {
    let dragging = false;
    let ox = 0;
    let oy = 0;

    const startDrag = (ev) => {
      if (this.removed) return;
      dragging = true;
      this.el.classList.add('dragging');
      ox = ev.clientX - this.x;
      oy = ev.clientY - this.y;
    };

    this.header.addEventListener('pointerdown', (ev) => {
      if (ev.target.tagName === 'BUTTON' || state.drawMode) return;
      startDrag(ev);
    });

    this.el.addEventListener('pointerdown', (ev) => {
      if (ev.target.tagName === 'BUTTON' || ev.target === this.port || state.drawMode) return;
      this._holdTimer = setTimeout(() => startDrag(ev), 300);
    });

    this._onPointerUp = () => {
      clearTimeout(this._holdTimer);
      if (dragging) {
        dragging = false;
        this.el.classList.remove('dragging');
        updateBusWires();
      }
    };

    this._onPointerMove = (ev) => {
      if (!dragging || this.removed) return;
      const capWidth = this.el.offsetWidth || 440;
      const maxX = Math.max(8, stage.clientWidth - capWidth - 8);
      const maxY = Math.max(8, stage.clientHeight - 80);
      this.x = Math.max(8, Math.min(maxX, ev.clientX - ox));
      this.y = Math.max(8, Math.min(maxY, ev.clientY - oy));
      this.el.style.left = `${this.x}px`;
      this.el.style.top = `${this.y}px`;
      updateBusWires();
    };

    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointermove', this._onPointerMove);
  }

  enablePortWire() {
    this.port.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      this._onPortUp = (upEv) => {
        window.removeEventListener('pointerup', this._onPortUp);
        this._onPortUp = null;
        const targetEl = document.elementFromPoint(upEv.clientX, upEv.clientY)?.closest('.capsule');
        if (targetEl && targetEl.dataset.id && targetEl.dataset.id !== this.id) {
          addManualWire(this.id, targetEl.dataset.id);
        }
      };
      window.addEventListener('pointerup', this._onPortUp);
    });

    this.port.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        handleKeyboardPortAction(this);
      } else if (ev.key === 'Escape' && state.selectedPortCapsuleId) {
        clearSelectedPort();
      }
    });
  }

  render(frame) {
    if (this.removed || this.minimized) return;
    if (this.kind === 'perimeter') drawPerimeterCapsule(this.ctx, this.canvas.width, this.canvas.height, frame, this.modeB);
    else if (this.kind === 'seqlock') drawSeqlockCapsule(this.ctx, this.canvas.width, this.canvas.height, frame, this.modeB);
    else if (this.kind === 'manifold') drawManifoldCapsule(this.ctx, this.canvas.width, this.canvas.height, frame, this.modeB);
    else drawStabilityCapsule(this.ctx, this.canvas.width, this.canvas.height, frame, this.modeB);

    const driftTxt =
      frame.driftCode === 2
        ? tr('ui.capsules.revert')
        : frame.driftCode === 1
          ? tr('ui.capsules.drift')
          : tr('ui.capsules.safe');
    this.metrics.innerHTML = `
      <div class="metric-cell"><div class="metric-label">${tr('ui.capsules.slotSeqLabel')}</div><div class="metric-val">${frame.slot} / ${frame.seq}</div></div>
      <div class="metric-cell"><div class="metric-label">${tr('ui.capsules.tearsLabel')}</div><div class="metric-val">${state.tearCount}</div></div>
      <div class="metric-cell"><div class="metric-label">${tr('ui.capsules.stateLabel')}</div><div class="metric-val">${state.latched ? tr('ui.capsules.lock423') : driftTxt}</div></div>
    `;
  }

  destroy() {
    this.removed = true;
    clearTimeout(this._holdTimer);
    if (this._onPointerUp) window.removeEventListener('pointerup', this._onPointerUp);
    if (this._onPointerMove) window.removeEventListener('pointermove', this._onPointerMove);
    if (this._onPortUp) window.removeEventListener('pointerup', this._onPortUp);
    this._onPointerUp = null;
    this._onPointerMove = null;
    this._onPortUp = null;
    this.ctx = null;
    this.el.remove();
  }
}

function clearSelectedPort() {
  state.selectedPortCapsuleId = null;
  document.querySelectorAll('.wire-port.wire-port-selected').forEach((el) => el.classList.remove('wire-port-selected'));
}

function addManualWire(fromId, toId) {
  if (!fromId || !toId || fromId === toId) return;
  const exists = state.manualWires.some(([a, b]) => a === fromId && b === toId);
  if (!exists) {
    state.manualWires.push([fromId, toId]);
    updateBusWires();
  }
}

function handleKeyboardPortAction(cap) {
  if (!state.selectedPortCapsuleId) {
    state.selectedPortCapsuleId = cap.id;
    cap.port.classList.add('wire-port-selected');
    return;
  }
  if (state.selectedPortCapsuleId === cap.id) {
    clearSelectedPort();
    return;
  }
  addManualWire(state.selectedPortCapsuleId, cap.id);
  clearSelectedPort();
}

function cloneCapsule(src) {
  if (state.capsules.length >= MAX_CAPSULES) {
    showToast(tr('ui.toasts.capExceeded'), true);
    return null;
  }
  const id = `cap-clone-${state.nextCapsuleSeq++}`;
  const capWidth = src.el.offsetWidth || 440;
  const maxX = Math.max(12, stage.clientWidth - capWidth - 12);
  const maxY = Math.max(12, stage.clientHeight - 280);
  const clone = new CapsuleInstance({
    id,
    kind: src.kind,
    x: Math.min(maxX, src.x + 36),
    y: Math.min(maxY, src.y + 36),
    modeB: !src.modeB,
    closable: true,
  });
  state.capsules.push(clone);
  updateBusWires();
  showToast(tr('ui.toasts.cloned'));
  return clone;
}

function unmountCapsule(cap) {
  if (!cap) return;
  if (state.selectedPortCapsuleId === cap.id) clearSelectedPort();
  cap.destroy();
  state.capsules = state.capsules.filter((c) => c.id !== cap.id);
  state.manualWires = state.manualWires.filter(([a, b]) => a !== cap.id && b !== cap.id);
  updateBusWires();
  showToast(tr('ui.toasts.unmounted'));
}

// 6. Magnetic Orthogonal Bus Wiring (195px proximity auto-snap + manual port wires)
function updateBusWires() {
  const pairs = new Set(state.manualWires.map((p) => p.join('->')));
  for (let i = 0; i < state.capsules.length; i += 1) {
    for (let j = i + 1; j < state.capsules.length; j += 1) {
      const a = state.capsules[i];
      const b = state.capsules[j];
      const aw = a.el.offsetWidth || 440;
      const bw = b.el.offsetWidth || 440;
      const dx = Math.abs(a.x + aw / 2 - (b.x + bw / 2));
      const dy = Math.abs(a.y + 120 - (b.y + 120));
      const edgeGap = Math.hypot(Math.max(0, dx - (aw + bw) / 2), Math.max(0, dy - 240));
      if (edgeGap <= 195) {
        pairs.add(`${a.id}->${b.id}`);
      }
    }
  }
  const byId = new Map(state.capsules.map((c) => [c.id, c]));
  const paths = [];
  for (const key of pairs) {
    const [aid, bid] = key.split('->');
    const a = byId.get(aid);
    const b = byId.get(bid);
    if (!a || !b) continue;
    const aw = a.el.offsetWidth || 440;
    const ax = a.x + aw;
    const ay = a.y + (a.minimized ? 18 : 130);
    const bx = b.x;
    const by = b.y + (b.minimized ? 18 : 130);
    const midX = (ax + bx) / 2;
    paths.push(`<path class="bus-path" d="M ${ax} ${ay} L ${midX} ${ay} L ${midX} ${by} L ${bx} ${by}" />`);
  }
  busLayer.innerHTML = paths.join('');
}

// 7. Ink-Aware 3D Pencil Cursor & Freehand Dashed SVG Annotations
function initInkOverlay() {
  let drawing = false;
  let activePath = null;
  let d = '';

  stage.addEventListener('pointerdown', (ev) => {
    if (!state.drawMode || ev.target.closest('button, select, input, .capsule')) return;
    drawing = true;
    const rect = stage.getBoundingClientRect();
    const x = ev.clientX - rect.left + stage.scrollLeft;
    const y = ev.clientY - rect.top + stage.scrollTop;
    d = `M ${x} ${y}`;
    activePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    activePath.setAttribute('class', 'ink-path');
    activePath.setAttribute('stroke', state.inkColor);
    activePath.setAttribute('d', d);
    inkLayer.appendChild(activePath);
  });

  window.addEventListener('pointermove', (ev) => {
    if (state.drawMode) {
      pencilCursor.style.left = `${ev.clientX}px`;
      pencilCursor.style.top = `${ev.clientY}px`;
    }
    if (!drawing || !activePath) return;
    const rect = stage.getBoundingClientRect();
    d += ` L ${ev.clientX - rect.left + stage.scrollLeft} ${ev.clientY - rect.top + stage.scrollTop}`;
    activePath.setAttribute('d', d);
  });

  window.addEventListener('pointerup', () => {
    drawing = false;
    activePath = null;
  });
}

// 8. Full en-CA / fr-CA / es Localization via /locales/*.json + Synchronous Fallback
async function switchLocale(loc, { silent = false } = {}) {
  const target = ['en-CA', 'fr-CA', 'es'].includes(loc) ? loc : 'en-CA';
  if (!localeCache[target] || localeCache[target] === DEFAULT_EN_CA) {
    try {
      const { data } = await apiFetchJson(`/locales/${target}.json`);
      if (data && data.ui) {
        localeCache[target] = data;
      }
    } catch (err) {
      if (!silent) showToast(err.message, true);
      document.getElementById('select-locale').value = state.locale;
      return;
    }
  }
  applyLocale(target);
  if (!silent) {
    showToast(tr('ui.toasts.localeLoaded'));
  }
}

function setText(id, dotPath) {
  const el = document.getElementById(id);
  if (el) el.textContent = tr(dotPath);
}

function applyLocale(loc) {
  state.locale = localeCache[loc] ? loc : 'en-CA';
  document.documentElement.lang = state.locale;
  document.title = tr('ui.pageTitle');
  setText('brand-name', 'ui.brand');

  // Topbar controls & labels
  setText('btn-onboard', 'ui.topbar.onboardBtn');
  setText('btn-relay', 'ui.topbar.relayBtn');
  setText('btn-reset', 'ui.topbar.resetBtn');
  setText('btn-estop', 'ui.topbar.estopBtn');

  const coiBadge = document.getElementById('badge-coi');
  if (coiBadge) {
    coiBadge.textContent = state.browserSabAvailable ? tr('ui.topbar.coiActive') : tr('ui.topbar.coiFallback');
  }

  const selectGrid = document.getElementById('select-grid');
  selectGrid.setAttribute('aria-label', tr('ui.topbar.gridLabel'));
  for (const opt of selectGrid.options) {
    opt.textContent = tr(`ui.topbar.grids.${opt.value}`);
  }

  const selectLayer = document.getElementById('select-layer');
  selectLayer.setAttribute('aria-label', tr('ui.topbar.layerLabel'));
  const layerKeys = ['layer0', 'layer1', 'layer2'];
  for (let i = 0; i < selectLayer.options.length; i += 1) {
    selectLayer.options[i].textContent = tr(`ui.topbar.layers.${layerKeys[i]}`);
  }

  document.getElementById('select-locale').setAttribute('aria-label', tr('ui.topbar.localeLabel'));

  // Layer Onion Strip
  applyLayer(state.layer, false);
  setText('builder-transport-eval', 'ui.modals.inspector.transportEvalBtn');
  setText('builder-lease-label', 'ui.modals.relay.elapsedMinLabel');
  setText('builder-lease-eval', 'ui.modals.relay.evalLeaseBtn');
  setText('builder-pqc-swap', 'ui.modals.inspector.pqcSwapBtn');
  setText('layer2-validate-bp', 'ui.modals.inspector.blueprintValidateBtn');
  setText('layer2-open-modal', 'ui.dock.inspector');

  // Dock & Swatches
  setText('dock-mode-move', 'ui.dock.moveWire');
  setText('dock-mode-draw', 'ui.dock.inkDraw');
  setText('dock-clear-ink', 'ui.dock.clearInk');
  setText('dock-perturb', 'ui.dock.perturb');
  setText('dock-export', 'ui.dock.exportJson');
  setText('dock-inspector', 'ui.dock.inspector');
  document.querySelectorAll('.ink-swatch').forEach((sw) => {
    const key = sw.dataset.swatchKey;
    if (key) {
      const label = tr(`ui.dock.swatches.${key}`);
      sw.title = label;
      sw.setAttribute('aria-label', label);
    }
  });

  // Context Menu
  const ctxMap = {
    'toggle-draw': 'ui.contextMenu.toggleDraw',
    'clone-perimeter': 'ui.contextMenu.clonePerimeter',
    'flip-all': 'ui.contextMenu.flipAll',
    perturb: 'ui.contextMenu.perturb',
    'open-onboard': 'ui.contextMenu.openOnboard',
    'open-relay': 'ui.contextMenu.openRelay',
    'export-json': 'ui.contextMenu.exportJson',
  };
  document.querySelectorAll('#context-menu button[data-action]').forEach((btn) => {
    const key = ctxMap[btn.dataset.action];
    if (key) btn.textContent = tr(key);
  });

  // Onboarding Modal
  setText('onboard-title', 'ui.modals.onboard.title');
  setText('onboard-sub', 'ui.modals.onboard.subtitle');
  setText('onboard-step-role', 'ui.modals.onboard.stepRole');
  setText('onboard-step-pack', 'ui.modals.onboard.stepPack');
  setText('onboard-step-grid', 'ui.modals.onboard.stepGrid');
  setText('onboard-accuracy-label', 'ui.modals.onboard.accuracyLabel');
  setText('onboard-latency-label', 'ui.modals.onboard.latencyLabel');
  setText('onboard-cancel', 'ui.modals.onboard.closeBtn');
  setText('onboard-launch', 'ui.modals.onboard.launchBtn');

  const onboardRole = document.getElementById('onboard-role');
  const tierKeys = ['t1', 't2', 't3'];
  for (let i = 0; i < onboardRole.options.length; i += 1) {
    onboardRole.options[i].textContent = tr(`ui.modals.onboard.tiers.${tierKeys[i]}`);
  }
  const onboardPack = document.getElementById('onboard-pack');
  const packKeys = ['sre', 'payment', 'ai'];
  for (let i = 0; i < onboardPack.options.length; i += 1) {
    onboardPack.options[i].textContent = tr(`ui.modals.onboard.packs.${packKeys[i]}`);
  }
  const onboardGrid = document.getElementById('onboard-grid');
  for (const opt of onboardGrid.options) {
    opt.textContent = tr(`ui.topbar.grids.${opt.value}`);
  }

  // Relay Modal
  setText('relay-title', 'ui.modals.relay.title');
  setText('relay-sub', 'ui.modals.relay.subtitle');
  setText('relay-from-label', 'ui.modals.relay.fromRegion');
  setText('relay-hours-label', 'ui.modals.relay.shiftHours');
  setText('relay-op-label', 'ui.modals.relay.operatorId');
  setText('relay-pending-label', 'ui.modals.relay.pendingExceptions');
  setText('relay-m2m-label', 'ui.modals.relay.m2mAbsorbed');
  setText('relay-lease-title', 'ui.modals.relay.studioLeaseTitle');
  setText('relay-elapsed-label', 'ui.modals.relay.elapsedMinLabel');
  setText('relay-eval-lease-btn', 'ui.modals.relay.evalLeaseBtn');
  setText('relay-verify-ledger', 'ui.modals.relay.verifyLedgerBtn');
  setText('relay-submit', 'ui.modals.relay.submitBtn');
  setText('relay-close', 'ui.modals.relay.closeBtn');

  // Inspector Modal
  setText('inspector-title', 'ui.modals.inspector.title');
  setText('inspector-pqc-swap', 'ui.modals.inspector.pqcSwapBtn');
  setText('inspector-transport-eval', 'ui.modals.inspector.transportEvalBtn');
  setText('inspector-blueprint-validate', 'ui.modals.inspector.blueprintValidateBtn');
  setText('inspector-close', 'ui.modals.inspector.closeBtn');

  for (const c of state.capsules) c.updateTitle();
}

function applyLayer(layerNum, openSystemsModal = true) {
  const layer = [0, 1, 2].includes(Number(layerNum)) ? Number(layerNum) : 0;
  state.layer = layer;
  document.body.dataset.layer = String(layer);
  const descKey = layer === 2 ? 'ui.layers.layer2Desc' : layer === 1 ? 'ui.layers.layer1Desc' : 'ui.layers.layer0Desc';
  setText('onion-desc', descKey);
  if (layer === 2 && openSystemsModal) {
    openInspector();
  }
}

// 9. Governance, Builder & Shadow-Mirror Blueprint Actions (Zero Silent Failures)
async function sendGovernance(commandType) {
  state.epoch += 1;
  try {
    const { data } = await apiFetchJson('/api/v1/governance/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        commandType,
        intentEpoch: state.epoch,
        idempotencyKey: `ui-${commandType}-${Date.now()}`,
        operatorId: 'ui-tier3-operator',
        operatorTier: 3,
        reason: `Spatial Stage ${commandType}`,
      }),
    });
    if (Number.isFinite(data.highwaterEpoch)) {
      state.epoch = Math.max(state.epoch, data.highwaterEpoch);
    }
    applyLatchVisuals(Boolean(data.latched));
    showToast(commandType === 'EMERGENCY_STOP' ? tr('ui.toasts.estopLatched') : tr('ui.toasts.resetAccepted'));
    return data;
  } catch (err) {
    if (err.data?.latched !== undefined) {
      applyLatchVisuals(Boolean(err.data.latched));
    }
    showToast(err.message, true);
    return null;
  }
}

async function triggerPerturb() {
  try {
    await apiFetchJson('/api/v1/runtime/perturb', { method: 'POST' });
    if (state.sabWorker) state.sabWorker.postMessage({ type: 'perturb', magnitude: 1.75 });
    showToast(tr('ui.toasts.perturbed'));
  } catch (err) {
    if (err.status === 423) applyLatchVisuals(true);
    showToast(err.message, true);
  }
}

function buildBlueprintV3() {
  return {
    schema: 'veklom.workspace.blueprint/v3',
    exportedAt: new Date().toISOString(),
    epoch: state.epoch,
    grid: document.body.dataset.grid,
    layer: state.layer,
    locale: state.locale,
    capsules: state.capsules.map((c) => ({
      id: c.id,
      kind: c.kind,
      x: Math.round(c.x),
      y: Math.round(c.y),
      modeB: Boolean(c.modeB),
      minimized: Boolean(c.minimized),
    })),
    wires: state.manualWires.slice(),
  };
}

async function validateCurrentBlueprint({ commit = false } = {}) {
  const blueprint = buildBlueprintV3();
  const { data } = await apiFetchJson('/api/v1/blueprint/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ blueprint, commit, maxCapsules: MAX_CAPSULES }),
  });
  return { blueprint, validation: data };
}

async function exportBlueprint() {
  try {
    const { blueprint, validation } = await validateCurrentBlueprint({ commit: false });
    if (!validation?.valid) {
      showToast(`${tr('ui.toasts.blueprintInvalid')} (${validation?.reason || 'INVALID'})`, true);
      return;
    }
    const blob = new Blob([JSON.stringify({ ...blueprint, shadowDigest: validation.shadowDigest }, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'veklom-command-blueprint-v3.json';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(tr('ui.toasts.exported'));
  } catch (err) {
    showToast(err.data?.reason ? tr('ui.errors.validationFailed', { reason: err.data.reason }) : err.message, true);
  }
}

async function evaluateStudioLease(elapsedMinutes) {
  const pill = document.getElementById('builder-status-pill');
  try {
    const { data } = await apiFetchJson('/api/v1/workforce/studio-lease', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        operatorId: document.getElementById('relay-op')?.value || 'ui-studio-operator',
        elapsedMinutes,
        epoch: state.epoch,
      }),
    });
    const msgKey =
      data.status === 'CHECKPOINT_RECOMMENDED'
        ? 'ui.toasts.leaseCheckpoint'
        : 'ui.toasts.leaseOptimal';
    showToast(tr(msgKey));
    if (pill) {
      pill.textContent = `${data.status} (${data.elapsedMinutes}m)`;
      pill.className = `badge ${data.status === 'OPTIMAL_DISCOVERY_WINDOW' ? 'verified' : 'warn'}`;
    }
    return data;
  } catch (err) {
    if (err.data?.status === 'CONTEXT_RESET_REQUIRED') {
      showToast(tr('ui.toasts.leaseCapped'), true);
      if (pill) {
        pill.textContent = `${err.data.status} (180m CAP)`;
        pill.className = 'badge danger';
      }
      return err.data;
    }
    showToast(err.message, true);
    if (pill) {
      pill.textContent = err.message;
      pill.className = 'badge danger';
    }
    return null;
  }
}

async function swapPqcSlot(targetAlgorithm) {
  const pill = document.getElementById('builder-status-pill');
  try {
    const { data } = await apiFetchJson('/api/v1/pqc/swap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetAlgorithm, reason: 'Inspector Onion RCU+EBR swap' }),
    });
    showToast(`${tr('ui.toasts.pqcSwapped')} (${data.activeProfile})`);
    if (pill) {
      pill.textContent = `PQC: ${data.activeProfile} (epoch ${data.epoch})`;
      pill.className = 'badge verified';
    }
    return data;
  } catch (err) {
    showToast(err.message, true);
    if (pill) {
      pill.textContent = err.message;
      pill.className = 'badge danger';
    }
    return null;
  }
}

async function probeTransportBoundaries() {
  const pill = document.getElementById('builder-status-pill');
  try {
    const [cqcRes, gasRes] = await Promise.all([
      apiFetchJson('/api/v1/transport/cqc-probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestedRatePerSec: 0.5, role: 'QPU_NOISE_DIAGNOSTIC', channelLossDb: 14 }),
      }),
      apiFetchJson('/api/v1/transport/gas-intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'studio_boundary_probe',
          callerId: 'ui-builder',
          role: 'CARD_UI_APPROVALS',
          concurrentCalls: 1,
          recordLedger: false,
        }),
      }),
    ]);
    const summary = { cqc: cqcRes.data, gas: gasRes.data };
    if (pill) {
      pill.textContent = `CQC <=1bps OK · GAS Card UI OK`;
      pill.className = 'badge verified';
    }
    showToast(`CQC (${cqcRes.data.token}) & GAS (${gasRes.data.token})`);
    return summary;
  } catch (err) {
    showToast(err.message, true);
    if (pill) {
      pill.textContent = err.message;
      pill.className = 'badge danger';
    }
    return null;
  }
}

// 10. Wire Event Listeners & Keyboard Accessibility
function closeOpenModals() {
  document.getElementById('context-menu')?.classList.remove('open');
  document.querySelectorAll('.drawer-backdrop.open').forEach((m) => m.classList.remove('open'));
  clearSelectedPort();
}

function wireUi() {
  document.getElementById('select-grid').addEventListener('change', (e) => {
    document.body.dataset.grid = e.target.value;
  });
  document.getElementById('select-locale').addEventListener('change', (e) => switchLocale(e.target.value));
  document.getElementById('select-layer').addEventListener('change', (e) => applyLayer(e.target.value, true));

  document.getElementById('btn-estop').addEventListener('click', () => sendGovernance('EMERGENCY_STOP'));
  document.getElementById('btn-reset').addEventListener('click', () => sendGovernance('RESET_ESTOP'));
  document.getElementById('dock-perturb').addEventListener('click', triggerPerturb);
  document.getElementById('dock-export').addEventListener('click', exportBlueprint);

  // Layer 1 / 2 Builder Strip
  document.getElementById('builder-transport-eval').addEventListener('click', probeTransportBoundaries);
  document.getElementById('builder-lease-eval').addEventListener('click', () => {
    const mins = Number(document.getElementById('builder-lease-minutes').value);
    evaluateStudioLease(mins);
  });
  document.getElementById('builder-pqc-swap').addEventListener('click', () => {
    const alg = document.getElementById('builder-pqc-alg').value;
    swapPqcSlot(alg);
  });
  document.getElementById('layer2-validate-bp').addEventListener('click', async () => {
    try {
      const { validation } = await validateCurrentBlueprint({ commit: false });
      showToast(`${tr('ui.toasts.blueprintValid')} (${validation.shadowDigest.slice(0, 12)}...)`);
    } catch (err) {
      showToast(err.message, true);
    }
  });
  document.getElementById('layer2-open-modal').addEventListener('click', openInspector);

  const btnMove = document.getElementById('dock-mode-move');
  const btnDraw = document.getElementById('dock-mode-draw');
  btnMove.addEventListener('click', () => {
    state.drawMode = false;
    stage.classList.remove('pencil-cursor-active');
    btnMove.classList.add('btn-accent');
    btnDraw.classList.remove('btn-accent');
  });
  btnDraw.addEventListener('click', () => {
    state.drawMode = true;
    stage.classList.add('pencil-cursor-active');
    btnDraw.classList.add('btn-accent');
    btnMove.classList.remove('btn-accent');
  });
  document.getElementById('dock-clear-ink').addEventListener('click', () => {
    inkLayer.innerHTML = '';
  });

  document.querySelectorAll('.ink-swatch').forEach((sw) => {
    sw.addEventListener('click', () => {
      document.querySelectorAll('.ink-swatch').forEach((s) => s.classList.remove('active'));
      sw.classList.add('active');
      state.inkColor = sw.dataset.ink;
      pencilTip.setAttribute('fill', state.inkColor);
    });
  });

  // Right-click Switchboard context menu
  const ctxMenu = document.getElementById('context-menu');
  stage.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    ctxMenu.style.left = `${Math.min(window.innerWidth - 230, ev.clientX)}px`;
    ctxMenu.style.top = `${Math.min(window.innerHeight - 250, ev.clientY)}px`;
    ctxMenu.classList.add('open');
  });
  window.addEventListener('click', () => ctxMenu.classList.remove('open'));
  ctxMenu.addEventListener('click', (ev) => {
    const action = ev.target.dataset.action;
    if (action === 'toggle-draw') btnDraw.click();
    if (action === 'clone-perimeter' && state.capsules[0]) cloneCapsule(state.capsules[0]);
    if (action === 'flip-all') state.capsules.forEach((c) => c.btnFlip.click());
    if (action === 'perturb') triggerPerturb();
    if (action === 'open-onboard') document.getElementById('modal-onboard').classList.add('open');
    if (action === 'open-relay') document.getElementById('modal-relay').classList.add('open');
    if (action === 'export-json') exportBlueprint();
  });

  // Global Escape key closes modals / context menu / port selection
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') closeOpenModals();
  });

  // Track whether user manually edited relay-m2m input
  const relayM2mInput = document.getElementById('relay-m2m');
  relayM2mInput.addEventListener('input', () => {
    relayM2mInput.dataset.userEdited = '1';
  });

  // Onboarding Modal
  document.getElementById('btn-onboard').addEventListener('click', () => {
    document.getElementById('modal-onboard').classList.add('open');
  });
  document.getElementById('onboard-cancel').addEventListener('click', () => {
    document.getElementById('modal-onboard').classList.remove('open');
  });
  document.getElementById('onboard-launch').addEventListener('click', async () => {
    const tier = Number(document.getElementById('onboard-role').value);
    const pack = document.getElementById('onboard-pack').value;
    const grid = document.getElementById('onboard-grid').value;
    const studioAccuracyPct = Number(document.getElementById('onboard-accuracy').value);
    const overrideLatencyMs = Number(document.getElementById('onboard-latency').value);
    const out = document.getElementById('onboard-output');

    if (!Number.isFinite(studioAccuracyPct) || !Number.isFinite(overrideLatencyMs)) {
      const msg = tr('ui.errors.validationFailed', { reason: 'Non-finite onboarding metric' });
      out.style.display = 'block';
      out.textContent = msg;
      showToast(msg, true);
      return;
    }

    document.body.dataset.grid = grid;
    document.getElementById('select-grid').value = grid;
    try {
      const { data: cert } = await apiFetchJson('/api/v1/workforce/certify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operatorId: `op-tier${tier}`,
          tier,
          templatePack: pack,
          studioAccuracyPct,
          overrideLatencyMs,
          locale: state.locale,
        }),
      });
      out.style.display = 'block';
      out.textContent = JSON.stringify(cert, null, 2);
      showToast(`Article 14 Cert: ${cert.status} (${cert.tierLabel})`);
    } catch (err) {
      out.style.display = 'block';
      out.textContent = err.message;
      showToast(err.message, true);
    }
  });

  // Relay & Studio Lease Modal
  document.getElementById('btn-relay').addEventListener('click', () => {
    document.getElementById('modal-relay').classList.add('open');
  });
  document.getElementById('relay-close').addEventListener('click', () => {
    document.getElementById('modal-relay').classList.remove('open');
  });
  document.getElementById('relay-verify-ledger').addEventListener('click', async () => {
    const out = document.getElementById('relay-output');
    try {
      const { data } = await apiFetchJson('/api/v1/ledger/verify');
      out.textContent = JSON.stringify(data, null, 2);
      await refreshAuthorityCue();
    } catch (err) {
      out.textContent = err.message;
      showToast(err.message, true);
    }
  });
  document.getElementById('relay-submit').addEventListener('click', async () => {
    const out = document.getElementById('relay-output');
    const shiftHours = Number(document.getElementById('relay-hours').value);
    const pendingExceptions = Number(document.getElementById('relay-pending').value);
    const m2mAbsorbedCount = Number(document.getElementById('relay-m2m').value);
    if (!Number.isInteger(shiftHours) || !Number.isInteger(pendingExceptions) || !Number.isInteger(m2mAbsorbedCount)) {
      const msg = tr('ui.errors.validationFailed', { reason: 'Non-integer relay field' });
      out.textContent = msg;
      showToast(msg, true);
      return;
    }
    try {
      const { data } = await apiFetchJson('/api/v1/workforce/handover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromRegion: document.getElementById('relay-from').value,
          shiftHours,
          operatorId: document.getElementById('relay-op').value,
          pendingExceptions,
          m2mAbsorbedCount,
        }),
      });
      out.textContent = JSON.stringify(data, null, 2);
      await refreshAuthorityCue();
    } catch (err) {
      out.textContent = err.message;
      showToast(err.message, true);
    }
  });
  document.getElementById('relay-eval-lease-btn').addEventListener('click', async () => {
    const mins = Number(document.getElementById('relay-elapsed-min').value);
    const res = await evaluateStudioLease(mins);
    if (res) {
      document.getElementById('relay-output').textContent = JSON.stringify(res, null, 2);
    }
  });

  // Layer 2 Inspector Modal Actions
  document.getElementById('dock-inspector').addEventListener('click', openInspector);
  document.getElementById('inspector-close').addEventListener('click', () => {
    document.getElementById('modal-inspector').classList.remove('open');
  });
  document.getElementById('inspector-pqc-swap').addEventListener('click', async () => {
    const alg = document.getElementById('builder-pqc-alg').value === 'SLH-DSA-256s' ? 'ML-DSA-65' : 'SLH-DSA-256s';
    document.getElementById('builder-pqc-alg').value = alg;
    const res = await swapPqcSlot(alg);
    if (res) document.getElementById('inspector-output').textContent = JSON.stringify(res, null, 2);
  });
  document.getElementById('inspector-transport-eval').addEventListener('click', async () => {
    const res = await probeTransportBoundaries();
    if (res) document.getElementById('inspector-output').textContent = JSON.stringify(res, null, 2);
  });
  document.getElementById('inspector-blueprint-validate').addEventListener('click', async () => {
    try {
      const res = await validateCurrentBlueprint({ commit: false });
      document.getElementById('inspector-output').textContent = JSON.stringify(res.validation, null, 2);
      showToast(tr('ui.toasts.blueprintValid'));
    } catch (err) {
      document.getElementById('inspector-output').textContent = err.message;
      showToast(err.message, true);
    }
  });
}

async function openInspector() {
  const out = document.getElementById('inspector-output');
  document.getElementById('modal-inspector').classList.add('open');
  try {
    const [snapRes, vdrRes, pqcRes, wfRes] = await Promise.all([
      apiFetchJson('/api/v1/telemetry/snapshot'),
      apiFetchJson('/api/v1/aiss/vdrs'),
      apiFetchJson('/api/v1/pqc/status'),
      apiFetchJson('/api/v1/workforce/state'),
    ]);
    out.textContent = JSON.stringify(
      {
        schema: 'veklom.workspace.blueprint/v3',
        windowCrossOriginIsolated: window.crossOriginIsolated,
        browserSabActive: state.browserSabAvailable,
        browserSeqlockSeq: state.lastSeq,
        browserTearCount: state.tearCount,
        measuredBrowserFrameMs: Number(state.measuredFrameMs.toFixed(2)),
        serverSeqlock: {
          strideBytes: snapRes.data.cacheLineStride,
          seqlockS: snapRes.data.seqlockS,
          committedSlot: snapRes.data.committedSlot,
          readUs: snapRes.data.readUs,
          hardwareProfile: snapRes.data.hardwareProfile,
          timestampNs: snapRes.data.timestampNs,
        },
        aissV2: {
          did: vdrRes.data.did,
          capabilities: vdrRes.data.capabilities,
          chain: vdrRes.data.chain,
          confidenceDistribution: vdrRes.data.confidenceDistribution,
        },
        pqcVTable: pqcRes.data,
        workforceState: {
          studioLeaseOptimalMinutes: wfRes.data.studioLeaseOptimalMinutes,
          studioLeaseCapMinutes: wfRes.data.studioLeaseCapMinutes,
          watchShiftHoursRange: wfRes.data.watchShiftHoursRange,
          recentHandovers: wfRes.data.handovers.length,
        },
        cliEquivalent: 'node bin/rcpt-1410.mjs prove --json',
        mcpTools: ['telemetry_snapshot_get', 'pqc_status_get', 'workforce_state_get'],
      },
      null,
      2
    );
  } catch (err) {
    out.textContent = err.message;
    showToast(err.message, true);
  }
}

function layoutDefaultCapsules() {
  const w = window.innerWidth;
  if (w < 960) {
    state.capsules = [
      new CapsuleInstance({ id: 'cap-perimeter', kind: 'perimeter', x: 12, y: 16 }),
      new CapsuleInstance({ id: 'cap-seqlock', kind: 'seqlock', x: 12, y: 328 }),
      new CapsuleInstance({ id: 'cap-manifold', kind: 'manifold', x: 12, y: 640 }),
      new CapsuleInstance({ id: 'cap-stability', kind: 'stability', x: 12, y: 952 }),
    ];
  } else {
    const col2 = Math.min(w - 468, 492);
    state.capsules = [
      new CapsuleInstance({ id: 'cap-perimeter', kind: 'perimeter', x: 24, y: 16 }),
      new CapsuleInstance({ id: 'cap-seqlock', kind: 'seqlock', x: col2, y: 16 }),
      new CapsuleInstance({ id: 'cap-manifold', kind: 'manifold', x: 24, y: 328 }),
      new CapsuleInstance({ id: 'cap-stability', kind: 'stability', x: col2, y: 328 }),
    ];
  }
}

// 11. Boot Stage
function isLocalRuntimeOrigin() {
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '::1';
}

function boot() {
  initActivityCues();
  initBrowserSab();
  applyLocale('en-CA');
  initInkOverlay();
  wireUi();

  layoutDefaultCapsules();
  updateBusWires();

  if (isLocalRuntimeOrigin()) {
    connectWebSocketStream();
    connectSseMirror();
    // Initial backend truth probes (present !== verified)
    refreshReadyCue();
    refreshDiscoveryCue();
    refreshAuthorityCue();
    setInterval(updateTransportCueAndSyncBadge, 500);
  } else {
    state.readyStatus = 'present';
    state.discoveryStatus = 'present';
    state.authorityStatus = 'present';
    state.cues.discovery?.setState({ condition: 'present', liveness: 'healthy', detail: 'Static Edge Mode' });
    state.cues.authority?.setState({ condition: 'present', liveness: 'healthy', detail: 'Static Edge Mode' });
    state.cues.transport?.setState({ condition: 'present', liveness: 'healthy', detail: 'Cloud Edge' });
    updateSystemCue();
  }
  switchLocale('en-CA', { silent: true });

  window.addEventListener('resize', updateBusWires);

  function frameLoop(perfNow) {
    if (state.lastFramePerfMs > 0) {
      const dt = perfNow - state.lastFramePerfMs;
      state.measuredFrameMs = state.measuredFrameMs * 0.85 + dt * 0.15;
    }
    state.lastFramePerfMs = perfNow;

    const frame = readSeqlockFrame();
    updateExecutionCue(frame);
    for (const c of state.capsules) c.render(frame);
    requestAnimationFrame(frameLoop);
  }
  requestAnimationFrame(frameLoop);
}

boot();
