import {
  EDGE_API_BASE,
  VeklomActivityCue,
  getLocale,
  getOrCreateMeterKey,
  mountVeklomKit,
} from "./kit/veklom-ecosystem-kit.js";

mountVeklomKit({
  header: "#vk-header",
  telemetry: "#vk-telemetry",
  downloads: "#vk-downloads",
  metering: "#vk-metering",
  monetization: "#vk-monetization",
  footer: "#vk-footer",
  activeProduct: "modular",
  productLabel: "Modular Factory",
  repo: "modular-command-factory",
  packageName: "@veklom/rcpt-1410-proof",
  cliCommand: "git clone https://github.com/veklom-dev/modular-command-factory.git",
  quickstartCmd: "npm test && npm run prove",
  primaryCtaHref: "#vk-demo",
});

const COPY = {
  "en-CA": {
    badge: "SEQLOCK SAB · SCITT RFC 9942 · FIPS-204 PQC",
    title: "Modular Command Factory — Zero-Copy Seqlock Runtime & SCITT Receipts",
    sub: "Multi-threaded SPSC double-buffered SharedArrayBuffer telemetry with LTTB downsampling, epoch-fenced HTTP 423 E-Stop, and RFC-8785 / GnomLedger audit receipts verified on Cloudflare Edge.",
    runBtn: "Run Seqlock + Edge Receipt",
    probeBtn: "Trigger Epoch E-Stop (423 · $0.00)",
    stageShowBtn: "Open Full Seqlock Spatial Stage ↓",
    stageHideBtn: "Collapse Spatial Stage ↑",
    demoKicker: "INTERACTIVE LIVE DEMO · MODULAR.VEKLOM.COM",
    presetLabel: "Verification Scenario",
    presets: {
      seqlock: "Seqlock 128B Frame + RFC-8785 Receipt",
      pqc: "ML-DSA-65 / SLH-DSA-256s RCU Slot Swap",
      estop: "Epoch-Fenced Rollback Probe (HTTP 423)",
    },
    payloadLabel: "Seqlock Telemetry / SCITT Envelope",
    outputLabel: "Verified SCITT Digest & D1 Meter State",
    statStride: "CACHE STRIDE",
    statProof: "MUTATION KILL",
    statImmunity: "423 IMMUNITY",
  },
  "fr-CA": {
    badge: "SEQLOCK SAB · SCITT RFC 9942 · FIPS-204 PQC",
    title: "Modular Command Factory — Exécution Seqlock zéro copie et reçus SCITT",
    sub: "Télémétrie SharedArrayBuffer SPSC à double tampon avec sous-échantillonnage LTTB, arrêt d’urgence HTTP 423 clôturé par époque et reçus d’audit RFC 8785 / GnomLedger vérifiés sur Edge.",
    runBtn: "Exécuter Seqlock + Reçu Edge",
    probeBtn: "Déclencher arrêt d’urgence (423 · 0,00 $)",
    stageShowBtn: "Ouvrir la scène spatiale Seqlock ↓",
    stageHideBtn: "Masquer la scène spatiale ↑",
    demoKicker: "DÉMO INTERACTIVE EN DIRECT · MODULAR.VEKLOM.COM",
    presetLabel: "Scénario de vérification",
    presets: {
      seqlock: "Trame Seqlock 128 o + Reçu RFC 8785",
      pqc: "Rotation PQC ML-DSA-65 / SLH-DSA-256s",
      estop: "Sonde de retour d’époque (HTTP 423)",
    },
    payloadLabel: "Télémétrie Seqlock / Enveloppe SCITT",
    outputLabel: "Empreinte SCITT vérifiée et compteur D1",
    statStride: "PAS CACHE",
    statProof: "TESTS MUTATION",
    statImmunity: "IMMUNITÉ 423",
  },
};

const PAYLOADS = {
  seqlock: '{"epoch":1410,"cacheLineStride":128,"seqlockS":2048,"coi":true,"lttbPoints":256,"rcpt":"RCPT-1410"}',
  pqc: '{"epoch":1411,"pqcProfile":"SLH-DSA-256s","worstCaseSigBytes":29792,"rcuEpoch":"grace-period-clean"}',
  estop: '{"epoch":1409,"command":"STALE_EPOCH_WRITE","expectedFailClosed":423}',
};

const heroRoot = document.getElementById("vk-modular-hero");
const stageWrap = document.getElementById("modular-stage-wrap");
let stageVisible = false;
let currentPreset = "seqlock";
let currentPayload = PAYLOADS.seqlock;
let lastOutput = "Ready. Run a Seqlock SPSC / SCITT receipt verification against Cloudflare Edge.";
let cueCondition = "present";
let busy = false;

const heroCue = new VeklomActivityCue({
  kind: "execution",
  condition: "present",
  liveness: "healthy",
  showToken: true,
});

function renderHero() {
  if (!heroRoot) return;
  const loc = getLocale();
  const c = COPY[loc] || COPY["en-CA"];

  heroRoot.innerHTML = "";
  heroRoot.className = "vk-scope";

  const section = document.createElement("section");
  section.id = "vk-demo";
  section.style.cssText = "padding:44px 0;border-bottom:1px solid #1E3345;background:#0B1219;";

  section.innerHTML = `
    <div class="vk-container">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:28px;align-items:start;">
        <div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
            <span class="vk-badge vk-badge-cyan">${c.badge}</span>
            <span id="vk-hero-cue-slot"></span>
          </div>
          <h1 style="font-size:32px;font-weight:700;line-height:1.18;margin:0 0 14px;color:#FFFFFF;">${c.title}</h1>
          <p style="font-size:15px;line-height:1.6;color:#CBD5E1;margin:0 0 20px;">${c.sub}</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:20px;">
            <button id="vk-mod-run" type="button" class="vk-btn vk-btn-primary">${c.runBtn}</button>
            <button id="vk-mod-probe" type="button" class="vk-btn vk-btn-danger">${c.probeBtn}</button>
            <button id="vk-mod-toggle-stage" type="button" class="vk-btn">${stageVisible ? c.stageHideBtn : c.stageShowBtn}</button>
            <a href="#downloads" class="vk-btn">Download / CLI</a>
            <a href="#join" class="vk-btn vk-btn-verified">Sign Up &amp; Join</a>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;">
            <div class="vk-stat-box">
              <div class="vk-stat-label">${c.statStride}</div>
              <div class="vk-stat-val" style="color:#22D3EE;">64B / 128B</div>
            </div>
            <div class="vk-stat-box">
              <div class="vk-stat-label">${c.statProof}</div>
              <div class="vk-stat-val">3 / 3 PASS</div>
            </div>
            <div class="vk-stat-box">
              <div class="vk-stat-label">${c.statImmunity}</div>
              <div class="vk-stat-val" style="color:#10B981;">$0.00</div>
            </div>
          </div>
        </div>

        <div class="vk-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
            <div class="vk-kicker" style="margin:0;">${c.demoKicker}</div>
            <span class="vk-badge vk-badge-cyan">vgpu.veklom.com/api/demo/execute</span>
          </div>
          <div class="vk-stat-label" style="margin-bottom:6px;">${c.presetLabel}</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
            <button type="button" data-mod-preset="seqlock" class="vk-btn ${currentPreset === "seqlock" ? "vk-btn-primary" : ""}" style="padding:5px 10px;font-size:11.5px;">${c.presets.seqlock}</button>
            <button type="button" data-mod-preset="pqc" class="vk-btn ${currentPreset === "pqc" ? "vk-btn-primary" : ""}" style="padding:5px 10px;font-size:11.5px;">${c.presets.pqc}</button>
            <button type="button" data-mod-preset="estop" class="vk-btn ${currentPreset === "estop" ? "vk-btn-primary" : ""}" style="padding:5px 10px;font-size:11.5px;">${c.presets.estop}</button>
          </div>
          <div class="vk-stat-label" style="margin-bottom:6px;">${c.payloadLabel}</div>
          <textarea id="vk-mod-payload" rows="3" class="vk-input" style="margin-bottom:12px;"></textarea>
          <div class="vk-stat-label" style="margin-bottom:6px;">${c.outputLabel}</div>
          <pre id="vk-mod-output" class="vk-console"></pre>
        </div>
      </div>
    </div>
  `;

  heroRoot.append(section);
  const cueSlot = document.getElementById("vk-hero-cue-slot");
  if (cueSlot) cueSlot.append(heroCue.el);

  const payloadEl = document.getElementById("vk-mod-payload");
  if (payloadEl) {
    payloadEl.value = currentPayload;
    payloadEl.addEventListener("input", (e) => {
      currentPayload = e.target.value;
    });
  }
  const outputEl = document.getElementById("vk-mod-output");
  if (outputEl) outputEl.textContent = lastOutput;

  heroRoot.querySelectorAll("[data-mod-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentPreset = btn.getAttribute("data-mod-preset") || "seqlock";
      currentPayload = PAYLOADS[currentPreset] || PAYLOADS.seqlock;
      renderHero();
    });
  });

  document.getElementById("vk-mod-run")?.addEventListener("click", () => {
    void executeModularDemo(currentPreset === "estop");
  });
  document.getElementById("vk-mod-probe")?.addEventListener("click", () => {
    void executeModularDemo(true);
  });
  document.getElementById("vk-mod-toggle-stage")?.addEventListener("click", () => {
    stageVisible = !stageVisible;
    if (stageWrap) {
      stageWrap.style.display = stageVisible ? "block" : "none";
      if (stageVisible) stageWrap.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    renderHero();
  });
}

async function executeModularDemo(attackSimulation = false) {
  if (busy) return;
  busy = true;
  cueCondition = "active";
  heroCue.setState({ condition: "active", liveness: "healthy" });
  try {
    const meterKey = getOrCreateMeterKey();
    const res = await fetch(`${EDGE_API_BASE}/api/demo/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        meterKey,
        product: "modular",
        action: attackSimulation ? "epoch_estop_probe" : `modular_${currentPreset}`,
        payload: currentPayload,
        attackSimulation: Boolean(attackSimulation),
      }),
    });
    const data = await res.json();
    window.dispatchEvent(new CustomEvent("veklom:entitlement", { detail: data }));

    cueCondition = res.status === 423 ? "failed" : res.ok ? "verified" : "present";
    heroCue.setState({ condition: cueCondition, liveness: "healthy" });

    lastOutput = JSON.stringify(
      {
        httpStatus: res.status,
        epistemicState: data.epistemicState,
        crossOriginIsolated: window.crossOriginIsolated,
        sabSupported: typeof SharedArrayBuffer === "function",
        edgeColo: data.colo,
        payloadSha256: data.payloadSha256,
        receiptDigest: data.receiptDigest,
        shannonEntropy: data.metrics?.shannonEntropy,
        meter: data.meter
          ? {
              freeUsed: data.meter.freeUsed,
              freeLimit: data.meter.freeLimit,
              blockedCount: data.meter.blockedCount,
              billedUsd: data.meter.billedUsd,
            }
          : null,
      },
      null,
      2
    );
  } catch (err) {
    cueCondition = "failed";
    heroCue.setState({ condition: "failed", liveness: "healthy" });
    lastOutput = err instanceof Error ? err.message : "Edge execution error";
  } finally {
    busy = false;
    renderHero();
  }
}

window.addEventListener("veklom:langchange", () => {
  renderHero();
});

renderHero();
