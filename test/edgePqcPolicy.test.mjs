import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EDGE_TARGET_PROFILE,
  routeEdgePqcOperation,
} from '../src/edgePqcPolicy.mjs';

test('v5 edge PQC policy permits ML-KEM-512 on real-time edge and honestly marks reference profile', () => {
  assert.equal(EDGE_TARGET_PROFILE.measuredOnHost, false);
  const res = routeEdgePqcOperation({ primitive: 'ML-KEM-512', executionPlane: 'real_time_control_loop' });
  assert.equal(res.allowed, true);
  assert.equal(res.code, 'EDGE_ROUTE_PERMITTED');
  assert.equal(res.measuredOnHost, false);
});

test('v5 edge PQC policy rejects ML-DSA-65/87 on real-time control loops and offloads to gateway queue', () => {
  const rt = routeEdgePqcOperation({ primitive: 'ML-DSA-65', executionPlane: 'real_time_control_loop' });
  assert.equal(rt.allowed, false);
  assert.equal(rt.code, 'EDGE_REALTIME_STALL_REJECTED');
  assert.equal(rt.recommendedPlane, 'background_or_gateway_offload_queue');

  const offloaded = routeEdgePqcOperation({ primitive: 'ML-DSA-65', executionPlane: 'background_or_gateway_offload_queue' });
  assert.equal(offloaded.allowed, true);
});

test('v5 edge PQC policy fails closed on unknown primitive', () => {
  const res = routeEdgePqcOperation({ primitive: 'RSA-1024', executionPlane: 'real_time_control_loop' });
  assert.equal(res.allowed, false);
  assert.equal(res.code, 'UNKNOWN_EDGE_PRIMITIVE');
});
