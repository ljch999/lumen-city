import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { preloadTestAvatar, shoeSamples } from './character-fixture.js';
import { createPlayerAvatar } from '../src/city/realistic-player-avatar.js';
import { terracedParkingGround } from '../src/city/terraced-parking.js';

await preloadTestAvatar();
const dt = 1 / 60;

function assertAllShoeVerticesAboveRamp(avatar) {
  avatar.group.updateWorldMatrix(true, true);
  const shoe = avatar.group.getObjectByName('shoes05'), point = new THREE.Vector3();
  for (let i = 0; i < shoe.geometry.attributes.position.count; i += 1) {
    shoe.localToWorld(shoe.getVertexPosition(i, point));
    const ground = terracedParkingGround(point.x, point.z);
    if (ground !== null) assert.ok(point.y - ground > -0.015, `shoe vertex is ${ground - point.y} m below the ramp at z=${point.z}`);
  }
}

test('both skinned shoes remain above the real parking ramp while standing and walking', () => {
  for (const direction of [-1, 1]) {
    const avatar = createPlayerAvatar(terracedParkingGround), shoes = shoeSamples(avatar.group);
    avatar.group.position.set(-8, terracedParkingGround(-8, direction < 0 ? 6.5 : -5.5), direction < 0 ? 6.5 : -5.5);
    avatar.group.rotation.y = direction < 0 ? 0 : Math.PI;
    avatar.update(false, dt, 'walk');
    for (let i = 0; i < 135; i += 1) {
      avatar.group.position.z += direction * 5.2 * dt;
      avatar.group.position.y = terracedParkingGround(-8, avatar.group.position.z);
      avatar.update(true, dt, 'walk');
      assertAllShoeVerticesAboveRamp(avatar);
    }
    for (let i = 0; i < 30; i += 1) avatar.update(false, dt, 'walk');
    for (const point of shoes.bottoms()) {
      const gap = point.y - terracedParkingGround(point.x, point.z);
      assert.ok(Math.abs(gap) < 0.025, `idle shoe is ${gap} m from the ramp`);
    }
  }
});

test('transit cabin feet use the vehicle floor without querying outside terrain', () => {
  let calls = 0;
  const avatar = createPlayerAvatar(() => { calls += 1; return 0; });
  const shoes = shoeSamples(avatar.group);
  avatar.group.position.y = 1.35;
  for (const mode of ['bus', 'train']) {
    avatar.update(false, dt, mode);
    for (let i = 0; i < 30; i += 1) {
      avatar.group.position.z -= 0.06;
      avatar.update(true, dt, mode);
      for (const point of shoes.bottoms()) assert.ok(point.y > 1.32, `${mode} shoe penetrated cabin floor`);
    }
  }
  assert.equal(calls, 0, 'transit animation queried outside terrain');
});

test('teleport and riding after landing discard old world-space foot anchors', () => {
  for (const ride of [false, true]) {
    const avatar = createPlayerAvatar(() => 0), shoes = shoeSamples(avatar.group);
    avatar.update(false, 0.05, 'walk');
    avatar.group.position.y = 0.5;
    avatar.update(false, 0.05, 'walk', 0.5, true);
    avatar.group.position.y = 0;
    avatar.update(false, 0.05, 'walk', 0, false);
    if (ride) for (let i = 0; i < 60; i += 1) avatar.update(true, 0.05, 'bike', 0, false, i / 6);
    avatar.group.position.set(200, 0, 200);
    for (let i = 0; i < 6; i += 1) {
      avatar.update(false, 0.05, 'walk', 0, false);
      for (const foot of shoes.bottoms()) {
        assert.ok(foot.y < 0.3 && Math.hypot(foot.x - 200, foot.z - 200) < 0.5,
          `old landing anchor distorted ${ride ? 'dismount' : 'teleport'} pose: ${foot.toArray()}`);
      }
    }
  }
});

test('a large movement while airborne does not invalidate takeoff interpolation', () => {
  const avatar = createPlayerAvatar(() => 0), shoes = shoeSamples(avatar.group);
  avatar.update(false, 0.05, 'walk');
  avatar.group.position.y = 0.4;
  avatar.update(false, 0.05, 'walk', 0.4, true);
  avatar.group.position.set(200, 0.6, 200);
  assert.doesNotThrow(() => avatar.update(false, 0.05, 'walk', 0.6, true));
  for (const foot of shoes.bottoms()) assert.ok([foot.x, foot.y, foot.z].every(Number.isFinite));
});
