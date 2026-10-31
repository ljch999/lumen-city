import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { preloadTestAvatar, shoeSamples } from './character-fixture.js';
import { createExplorerAvatar, createPlayerAvatar } from '../src/city/realistic-player-avatar.js';

await preloadTestAvatar();

test('the dressed explorer stays grounded after riding without replacing the pedestrian model', () => {
  const avatar = createExplorerAvatar(() => 0), npc = createPlayerAvatar(() => 0);
  const soles = shoeSamples(avatar.group), point = new THREE.Vector3();
  assert.ok(avatar.group.getObjectByName('explorer-jacket'));
  assert.ok(npc.group.getObjectByName('male_casualsuit01'));
  assert.equal(npc.group.getObjectByName('explorer-jacket'), undefined);
  for (const mode of ['walk', 'bike', 'drive', 'walk']) {
    for (let frame = 0; frame < 60; frame += 1) {
      const moving = mode === 'walk' && frame < 40;
      if (moving) avatar.group.position.z -= .04;
      avatar.update(moving, 1 / 60, mode, 0, false, frame * .1, .15);
      avatar.group.updateWorldMatrix(true, true);
      avatar.group.traverse((mesh) => {
        if (!mesh.isSkinnedMesh) return;
        const positions = mesh.geometry.attributes.position;
        for (let vertex = 0; vertex < positions.count; vertex += 37) {
          mesh.getVertexPosition(vertex, point);
          assert.ok(point.toArray().every(Number.isFinite), `${mode}: invalid ${mesh.name} deformation`);
        }
      });
    }
    if (mode === 'walk') {
      for (const sole of soles.bottoms()) assert.ok(Math.abs(sole.y) < .02, `shoe clearance ${sole.y}`);
    }
  }
});
