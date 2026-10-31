import test from 'node:test';
import assert from 'node:assert/strict';
import { createMapViewport } from '../src/city/map-viewport.js';

test('zooming keeps the point under the pointer aligned with the drawn map and selection', () => {
  const view = createMapViewport(1080);
  const anchor = view.worldAt(0.32, 0.68);
  view.zoomAt(4, 0.32, 0.68);
  const after = view.worldAt(0.32, 0.68);
  assert.ok(Math.hypot(after.x - anchor.x, after.z - anchor.z) < 1e-8);
  for (const [u, v] of [[0, 0], [0.23, 0.77], [0.5, 0.5], [1, 1]]) {
    const position = view.project(view.worldAt(u, v));
    assert.ok(Math.abs(position.x - u) < 1e-8 && Math.abs(position.y - v) < 1e-8, 'a drawn location maps to a different destination');
  }
});

test('panning and recentering stay inside the city while revealing keyboard selections', () => {
  const view = createMapViewport(1080);
  view.zoomAt(16);
  view.centerOn({ x: 5000, z: -5000 });
  assert.deepEqual(view.worldAt(1, 0), { x: 1080, z: -1080 });
  view.centerOn({ x: 0, z: 0 });
  const target = { x: 60, z: -58 };
  view.reveal(target);
  const location = view.project(target);
  assert.ok(location.x <= 0.92 + 1e-8 && location.y >= 0.08 - 1e-8, 'keyboard selection left the visible map');
  view.zoomAt(1);
  assert.equal(Math.hypot(view.center.x, view.center.z), 0);
  assert.deepEqual(view.worldAt(0, 0), { x: -1080, z: -1080 });
});
