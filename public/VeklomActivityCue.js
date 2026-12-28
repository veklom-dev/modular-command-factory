/**
 * VEKLOM Activity Cue (v3) — Same-Origin ES Module Component
 * Supports all 5 canonical domains (discovery, authority, execution, transport, system),
 * epistemic conditions (unknown, active, present, verified, degraded, failed),
 * liveness motion scaling (healthy, waiting, stalled, disconnected),
 * and literal DOMAIN.CONDITION tokens for machine-facing / grayscale surfaces.
 */

export const VAC_KINDS = Object.freeze(['discovery', 'authority', 'execution', 'transport', 'system']);
export const VAC_CONDITIONS = Object.freeze(['unknown', 'active', 'present', 'verified', 'degraded', 'failed']);
export const VAC_LIVENESS = Object.freeze(['healthy', 'waiting', 'stalled', 'disconnected']);

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

function buildGlyphSvg(kind) {
  if (kind === 'discovery') {
    // Dual-orbit quantum partnership ring + quantum eye blink
    const svg = svgEl('svg', {
      class: 'vac-glyph',
      width: 22,
      height: 22,
      viewBox: '0 0 48 48',
      'aria-hidden': 'true',
    });
    const orbit = svgEl('g', { class: 'vac-orbit' });
    orbit.append(
      svgEl('circle', {
        cx: 24,
        cy: 24,
        r: 19,
        fill: 'none',
        stroke: 'var(--vac-color)',
        'stroke-width': 1.8,
        'stroke-dasharray': '18 8 10 8',
        opacity: 0.72,
      }),
      svgEl('circle', { cx: 43, cy: 24, r: 2.3, fill: 'var(--vac-color)' }),
      svgEl('circle', { cx: 5, cy: 24, r: 2.3, fill: 'var(--vac-color)', opacity: 0.75 })
    );
    const eye = svgEl('g', { class: 'vac-eye' });
    eye.append(
      svgEl('path', {
        d: 'M10,24 Q24,11 38,24 Q24,37 10,24 Z',
        fill: 'none',
        stroke: 'var(--vac-color)',
        'stroke-width': 2.5,
        'stroke-linejoin': 'round',
      }),
      svgEl('circle', {
        cx: 24,
        cy: 24,
        r: 4.5,
        fill: 'var(--vac-color)',
      })
    );
    svg.append(orbit, eye);
    return svg;
  }

  if (kind === 'authority') {
    // Governance hexagon + V-pulse trust emblem
    const svg = svgEl('svg', {
      class: 'vac-glyph',
      width: 20,
      height: 20,
      viewBox: '0 0 48 48',
      'aria-hidden': 'true',
    });
    const hex = svgEl('g', { class: 'vac-hex' });
    hex.append(
      svgEl('polygon', {
        points: '24,3 42,14 42,35 24,45 6,35 6,14',
        fill: 'none',
        stroke: 'var(--vac-color)',
        'stroke-width': 2.4,
        'stroke-linejoin': 'round',
      })
    );
    const vpulse = svgEl('path', {
      class: 'vac-vpulse',
      d: 'M15,16 L24,34 L33,16',
      fill: 'none',
      stroke: 'var(--vac-color)',
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    svg.append(hex, vpulse);
    return svg;
  }

  if (kind === 'execution') {
    // Kinetic orb + obstacle-clearing glide arc
    const svg = svgEl('svg', {
      class: 'vac-glyph',
      width: 22,
      height: 22,
      viewBox: '0 0 48 48',
      'aria-hidden': 'true',
    });
    svg.append(
      svgEl('line', {
        x1: 8,
        y1: 38,
        x2: 40,
        y2: 38,
        stroke: 'var(--vac-color)',
        'stroke-width': 1.8,
        opacity: 0.4,
        'stroke-linecap': 'round',
      }),
      svgEl('path', {
        class: 'vac-arc',
        d: 'M8,34 Q24,8 40,34',
        fill: 'none',
        stroke: 'var(--vac-color)',
        'stroke-width': 2.4,
        'stroke-linecap': 'round',
      }),
      svgEl('circle', {
        class: 'vac-orb',
        cx: 24,
        cy: 21,
        r: 6.2,
        fill: 'var(--vac-color)',
      })
    );
    return svg;
  }

  if (kind === 'transport') {
    // 4-node VLink / quantum-bus wave
    const svg = svgEl('svg', {
      class: 'vac-glyph',
      width: 24,
      height: 16,
      viewBox: '0 0 48 24',
      'aria-hidden': 'true',
    });
    svg.append(
      svgEl('line', {
        x1: 7,
        y1: 12,
        x2: 41,
        y2: 12,
        stroke: 'var(--vac-color)',
        'stroke-width': 1.5,
        opacity: 0.35,
      }),
      svgEl('circle', { class: 'vac-dot', cx: 7, cy: 12, r: 3.8, fill: 'var(--vac-color)' }),
      svgEl('circle', { class: 'vac-dot vac-dot-2', cx: 18.5, cy: 12, r: 3.8, fill: 'var(--vac-color)' }),
      svgEl('circle', { class: 'vac-dot vac-dot-3', cx: 30, cy: 12, r: 3.8, fill: 'var(--vac-color)' }),
      svgEl('circle', { class: 'vac-dot vac-dot-4', cx: 41.5, cy: 12, r: 3.8, fill: 'var(--vac-color)' })
    );
    return svg;
  }

  // 'system' (default): hybrid Orbital Ring + Veklom V
  const svg = svgEl('svg', {
    class: 'vac-glyph',
    width: 24,
    height: 24,
    viewBox: '0 0 48 48',
    'aria-hidden': 'true',
  });
  svg.append(
    svgEl('circle', {
      class: 'vac-ring',
      cx: 24,
      cy: 24,
      r: 12,
      fill: 'none',
      stroke: 'var(--vac-color)',
      'stroke-width': 2,
    }),
    svgEl('circle', {
      cx: 24,
      cy: 24,
      r: 18,
      fill: 'none',
      stroke: 'var(--vac-color)',
      'stroke-width': 1.4,
      opacity: 0.45,
    }),
    svgEl('path', {
      class: 'vac-vmark',
      d: 'M15,17 L24,33 L33,17',
      fill: 'none',
      stroke: 'var(--vac-color)',
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    })
  );
  return svg;
}

export class VeklomActivityCue {
  constructor({
    kind = 'system',
    condition = 'unknown',
    liveness = 'healthy',
    showToken = true,
    label = '',
    surface = 'dark',
    element = null,
    container = null,
  } = {}) {
    this.kind = VAC_KINDS.includes(kind) ? kind : 'system';
    this.condition = VAC_CONDITIONS.includes(condition) ? condition : 'unknown';
    this.liveness = VAC_LIVENESS.includes(liveness) ? liveness : 'healthy';
    this.showToken = Boolean(showToken);
    this.label = label;
    this.surface = surface;
    this.detail = '';

    this.el = element || document.createElement('span');
    this.el.classList.add('vac-root');
    this.el.setAttribute('role', 'status');
    this.el.innerHTML = '';

    this.svg = buildGlyphSvg(this.kind);
    this.el.appendChild(this.svg);

    this.labelEl = null;
    if (this.label) {
      this.labelEl = document.createElement('span');
      this.labelEl.className = 'vac-label';
      this.labelEl.textContent = this.label;
      this.el.appendChild(this.labelEl);
    }

    this.tokenEl = document.createElement('span');
    this.tokenEl.className = 'vac-token';
    if (!this.showToken) {
      this.tokenEl.style.display = 'none';
    }
    this.el.appendChild(this.tokenEl);

    if (container && !this.el.parentElement) {
      container.appendChild(this.el);
    }

    this.syncDom();
  }

  get tokenText() {
    return `${this.kind.toUpperCase()}.${this.condition.toUpperCase()}`;
  }

  setState({ condition, liveness, label, showToken, detail, surface } = {}) {
    if (condition !== undefined && VAC_CONDITIONS.includes(condition)) {
      this.condition = condition;
    }
    if (liveness !== undefined && VAC_LIVENESS.includes(liveness)) {
      this.liveness = liveness;
    }
    if (label !== undefined) {
      this.label = String(label);
    }
    if (showToken !== undefined) {
      this.showToken = Boolean(showToken);
    }
    if (detail !== undefined) {
      this.detail = String(detail);
    }
    if (surface !== undefined) {
      this.surface = String(surface);
    }
    this.syncDom();
    return this;
  }

  syncDom() {
    this.el.dataset.kind = this.kind;
    this.el.dataset.condition = this.condition;
    this.el.dataset.liveness = this.liveness;
    this.el.dataset.surface = this.surface;

    const token = this.tokenText;
    this.tokenEl.textContent = token;
    this.tokenEl.style.display = this.showToken ? '' : 'none';

    if (this.label) {
      if (!this.labelEl) {
        this.labelEl = document.createElement('span');
        this.labelEl.className = 'vac-label';
        this.el.insertBefore(this.labelEl, this.tokenEl);
      }
      this.labelEl.textContent = this.label;
    } else if (this.labelEl) {
      this.labelEl.remove();
      this.labelEl = null;
    }

    const summary = this.detail ? `${token} (${this.liveness}) — ${this.detail}` : `${token} (${this.liveness})`;
    this.el.setAttribute('aria-label', summary);
    this.el.title = summary;
  }
}

export function createVeklomActivityCue(options) {
  return new VeklomActivityCue(options);
}
