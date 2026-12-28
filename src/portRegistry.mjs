/**
 * VEKLOM Master Zero-Overlap Port Registry & Fail-Closed Collision Guard
 *
 * Canonical Record Source: VEKLOM Full Launch Master Playbook (2026-12-09 / updated 2026-12-19).
 * Prevents any service from silently binding onto another VEKLOM division's locked port
 * or reserved CapabilityOS RC1 ranges (3000–3099 and 8000–8099).
 */

export const COMMAND_FACTORY_PORTS = Object.freeze({
  primary: 4140,
  smoke: 4149,
});

export const RESERVED_RANGES = Object.freeze([
  { id: 'capabilityos-core', product: 'CapabilityOS RC1 (reserved 3000–3099)', start: 3000, end: 3099 },
  { id: 'capabilityos-aux', product: 'CapabilityOS RC1 (reserved 8000–8099)', start: 8000, end: 8099 },
]);

export const VEKLOM_MASTER_PORT_REGISTRY = Object.freeze([
  { id: 'capabilityos-rc1', product: 'CapabilityOS RC1', ports: [3000, 3002, 3003, 8001, 8002, 8025, 8092], scope: 'public-tunnel', liveUrl: 'https://os.veklom.com/' },
  { id: 'vklm-diode-os', product: 'vklm-diode-os', ports: [3145, 3147, 9460], scope: 'enterprise-addon', liveUrl: null },
  { id: 'veklom-nexus', product: 'Veklom Nexus (x402 v2)', ports: [4020, 4029], scope: 'localhost', liveUrl: null },
  { id: 'command-factory-v3', product: 'Veklom Modular Command Factory v3 (RCPT-1410)', ports: [4140, 4149], scope: 'localhost-embed', liveUrl: null },
  { id: 'vektor', product: 'Vektor by VEKLOM', ports: [4317], scope: 'public-edge', liveUrl: 'https://veklom-vektor.pages.dev/' },
  { id: 'vswitch', product: 'VEKLOM VSwitch (UACP v5 / RealTerminal)', ports: [4400], scope: 'localhost', liveUrl: null },
  { id: 'skies', product: 'Skies by Veklom', ports: [5000, 5001, 5081, 5092], scope: 'public-tunnel', liveUrl: 'https://veklom.com' },
  { id: 'kinetic3d', product: 'Kinetic 3D', ports: [6000], scope: 'public-tunnel', liveUrl: 'https://preview.veklom.com/landing' },
  { id: 'triad', product: 'TRIAD Spatial Engine', ports: [7000], scope: 'localhost', liveUrl: null },
  { id: 'raftslab', product: 'RaftSlab', ports: [8100], scope: 'public-tunnel', liveUrl: 'https://command.veklom.com/' },
  { id: 'v-chip-sentinel', product: 'V-Chip Sentinel', ports: [8200], scope: 'localhost', liveUrl: null },
  { id: 'vgpu-fabric-os', product: 'vgpu-fabric-os', ports: [8300, 8399], scope: 'localhost', liveUrl: null },
  { id: 'strata-os', product: 'STRATA OS', ports: [9000], scope: 'offline', liveUrl: null },
  { id: 'activecore', product: 'Veklom ActiveCore', ports: [9500], scope: 'localhost', liveUrl: null },
  { id: 'ollama', product: 'Ollama (Local LLM)', ports: [11434], scope: 'localhost', liveUrl: null },
  { id: 'browser-agent', product: 'veklom-browser-agent (MCP Bridge)', ports: [47821], scope: 'loopback-only', liveUrl: null },
]);

export function findPortOwner(port) {
  for (const entry of VEKLOM_MASTER_PORT_REGISTRY) {
    if (entry.ports.includes(port)) {
      return { type: 'exact', id: entry.id, product: entry.product, port };
    }
  }
  for (const range of RESERVED_RANGES) {
    if (port >= range.start && port <= range.end) {
      return { type: 'range', id: range.id, product: range.product, port };
    }
  }
  return null;
}

export function assertPortAllowedForCommandFactory(port) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    const err = new RangeError(`Invalid TCP port: ${String(port)}`);
    err.code = 'VEKLOM_INVALID_PORT';
    throw err;
  }
  // 0 (ephemeral OS test port), 4140 (locked primary), 4149 (locked smoke)
  if (port === 0 || port === COMMAND_FACTORY_PORTS.primary || port === COMMAND_FACTORY_PORTS.smoke) {
    return { allowed: true, port, mode: port === 0 ? 'ephemeral' : port === 4149 ? 'smoke' : 'primary' };
  }
  const owner = findPortOwner(port);
  if (owner) {
    const err = new Error(
      `Port ${port} is reserved by ${owner.product} (${owner.id}). Command Factory v3 is locked to :${COMMAND_FACTORY_PORTS.primary} (smoke :${COMMAND_FACTORY_PORTS.smoke}).`
    );
    err.code = 'VEKLOM_PORT_COLLISION';
    err.owner = owner;
    err.httpStatus = 423;
    throw err;
  }
  return { allowed: true, port, mode: 'custom-unreserved' };
}

export function auditRegistryZeroOverlap() {
  const seen = new Map();
  const collisions = [];

  for (const entry of VEKLOM_MASTER_PORT_REGISTRY) {
    for (const p of entry.ports) {
      if (seen.has(p)) {
        collisions.push({ port: p, first: seen.get(p), second: entry.id });
      } else {
        seen.set(p, entry.id);
      }
      // Verify non-CapabilityOS entries do not intrude into reserved 3000–3099 or 8000–8099 ranges
      if (entry.id !== 'capabilityos-rc1') {
        for (const range of RESERVED_RANGES) {
          if (p >= range.start && p <= range.end) {
            collisions.push({ port: p, first: range.id, second: entry.id });
          }
        }
      }
    }
  }

  return {
    totalDivisions: VEKLOM_MASTER_PORT_REGISTRY.length,
    totalLockedPorts: seen.size,
    reservedRanges: RESERVED_RANGES,
    collisions,
    zeroCollisions: collisions.length === 0,
    token: collisions.length === 0 ? 'DISCOVERY.VERIFIED' : 'AUTHORITY.FAILED',
  };
}
