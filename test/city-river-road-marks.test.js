import test from 'node:test';
import assert from 'node:assert/strict';
import { bridgeAt, isRiver, riverCenter } from '../src/city/districts.js';
import { clipRiverRoadMarks } from '../src/city/river-road-marks.js';

test('road markings stop at non-bridge riverbanks while bridge markings remain continuous', () => {
  const z = riverCenter(45);
  const vertical = clipRiverRoadMarks([[45, 0.07, z, 0.24, 0.14, 70]]);
  assert.equal(vertical.length, 2, 'the river should divide a non-bridge curb');
  for (const [x, , center, , , depth] of vertical) for (let p = center - depth / 2; p <= center + depth / 2; p += 0.25) {
    assert.equal(isRiver(x, p), false, 'a curb still crosses the river');
  }
  const bridge = clipRiverRoadMarks([[0, 0.07, riverCenter(0), 0.24, 0.14, 70]]);
  assert.equal(bridge.length, 1);
  assert.equal(bridge[0][5], 70, 'the curb on the bridge was removed');
  const horizontal = clipRiverRoadMarks([[0, 0.08, riverCenter(0), 110, 0.02, 0.1]]);
  assert.ok(horizontal.length > 0, 'the bridge road marking disappeared');
  for (const [center, , pz, width] of horizontal) for (let x = center - width / 2; x <= center + width / 2; x += 0.25) {
    assert.ok(!isRiver(x, pz) || bridgeAt(x), `road marking remains in the river at ${x.toFixed(2)}`);
  }
});
