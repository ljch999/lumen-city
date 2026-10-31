import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRAIN_CANTEEN as site, nearGrainWater } from '../src/city/grain-canteen.js';
import { roadWidth } from '../src/city/districts.js';
import { createControls } from '../src/city/controls.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
class Surface extends EventTarget {
  style = {}; hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  requestPointerLock() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
globalThis.matchMedia = () => ({ matches: false });
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(site.x - 3, 6, site.z - 18); camera.lookAt(site.x, 1, site.z);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  controls.position.set(site.x - 5.8, 1.7, site.z - 6.1);
  const hips = scene.getObjectByName('pedestrians hips'), nose = scene.getObjectByName('pedestrians nose');
  const shoes = scene.getObjectByName('pedestrians shoes'), matrix = new THREE.Matrix4(), index = hips.count - 2;
  let time = 0;
  function frame(delta = 0.1) {
    controls.update(delta);
    city.update(time, delta, controls.position, camera.position, camera, controls.focusPosition, false, controls.state.mode, controls.flightPath);
    controls.syncPassengerCamera(delta); time += delta;
  }
  function visitor() {
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.9) return null;
    hips.getMatrixAt(index, matrix);
    const position = new THREE.Vector3().setFromMatrixPosition(matrix);
    nose.getMatrixAt(index, matrix); const face = new THREE.Vector3().setFromMatrixPosition(matrix);
    const feet = [0, 1].map((side) => { shoes.getMatrixAt(index * 2 + side, matrix); return new THREE.Vector3().setFromMatrixPosition(matrix); });
    return { position, face, feet };
  }
  return { city, controls, frame, visitor, scene };
}

const seat = new THREE.Vector3(site.x + 5.1, 0, site.z - 1.9);
const entrance = new THREE.Vector3(site.x + 10, 0, site.z - 12.5);
const isSeated = ({ position }) => position.y < 0.72 && Math.hypot(position.x - seat.x, position.z - seat.z) < 0.06;

test('a diner enters, sits facing the table with feet on the floor, and returns twice', () => {
  const { city, controls, frame, visitor } = fixture();
  let visits = 0, departures = 0, seatedFrames = 0, wasSeated = false, previous;
  for (let tick = 0; tick < 3600 && departures < 2; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    const { position, face, feet } = person;
    if (previous) assert.ok(previous.distanceTo(position) < 0.23, 'diner moved discontinuously');
    previous = position;
    if (isSeated(person)) {
      if (!wasSeated) { visits += 1; wasSeated = true; }
      seatedFrames += 1;
      assert.ok(position.y > 0.52 && position.y < 0.7, 'diner does not rest on the stool');
      assert.ok(face.z > position.z + 0.05, 'diner faces away from the table');
      for (const foot of feet) assert.ok(foot.y > 0.025 && foot.y < 0.12, 'diner foot is not on the floor');
    }
    if (wasSeated && Math.hypot(position.x - entrance.x, position.z - entrance.z) < 0.2) {
      departures += 1; wasSeated = false;
    }
    const obstacle = city.pedestrianObstacles.reduce((closest, box) => {
      const x = Math.max(box.minX, Math.min(position.x, box.maxX)), z = Math.max(box.minZ, Math.min(position.z, box.maxZ));
      const distance = Math.hypot(x - position.x, z - position.z);
      return !closest || distance < closest.distance ? { box, distance } : closest;
    }, null);
    assert.ok(obstacle && obstacle.distance < 0.001, 'diner collision did not cover their visible body');
    const occupied = obstacle.box;
    assert.ok(occupied.minX >= 315 + roadWidth(315) / 2 + 0.3 && occupied.maxX <= 360 - roadWidth(360) / 2 - 0.3 &&
      occupied.minZ >= 810 + roadWidth(810) / 2 + 0.3 && occupied.maxZ <= 855 - roadWidth(855) / 2 - 0.3,
    'diner entered a traffic lane');
    for (const box of city.nearbyObstacles(position.x, position.z)) {
      const stool = seat.x >= box.minX && seat.x <= box.maxX && seat.z >= box.minZ && seat.z <= box.maxZ && box.walkMaxY < 0.6;
      if (stool && Math.hypot(position.x - seat.x, position.z - seat.z) <= 0.73) continue;
      const dx = Math.max(box.minX - position.x, 0, position.x - box.maxX), dz = Math.max(box.minZ - position.z, 0, position.z - box.maxZ);
      assert.ok(dx * dx + dz * dz >= 0.25 ** 2 - 1e-6, `diner walked through an obstacle at ${position.x}, ${position.z}`);
    }
    assert.ok(Math.hypot(position.x - controls.position.x, position.z - controls.position.z) >= 0.79, 'diner walked through the player');
  }
  assert.equal(visits, 2, 'diner did not sit twice');
  assert.equal(departures, 2, 'diner did not leave twice');
  assert.ok(seatedFrames >= 60, 'diner did not pause at the table');
});

test('the water demonstration remains usable while the diner is seated', () => {
  const { city, controls, frame, visitor } = fixture();
  let seated = false;
  for (let tick = 0; tick < 1800 && !seated; tick += 1) {
    frame(); const person = visitor(); seated = Boolean(person && isSeated(person));
  }
  assert.ok(seated, 'diner never reached the table');
  assert.ok(nearGrainWater(controls.position));
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /接水.*模拟/);
  frame(); assert.equal(city.grain.group.visible, true);
});

test('a diner blocked at the entrance can continue after the player moves', () => {
  const { controls, frame, visitor } = fixture();
  let blocked = false, frames = 0, seated = false;
  for (let tick = 0; tick < 2400 && !seated; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    const p = person.position;
    if (!blocked && Math.abs(p.x - site.x) < 0.15 && p.z > site.z - 10.3 && p.z < site.z - 9.7) {
      controls.position.set(p.x, 1.7, p.z + 1.1); blocked = true;
    } else if (blocked && frames < 35) {
      assert.ok(Math.hypot(p.x - controls.position.x, p.z - controls.position.z) >= 0.79, 'diner walked through the blocker');
      frames += 1;
      if (frames === 35) controls.position.set(site.x - 5.8, 1.7, site.z - 6.1);
    }
    seated ||= frames === 35 && isSeated(person);
  }
  assert.ok(blocked && frames === 35, 'the entrance obstruction was not exercised');
  assert.ok(seated, 'diner did not sit after the obstruction was removed');
});

test('a seated diner stands and leaves when the player approaches', () => {
  const { controls, frame, visitor } = fixture();
  let approached = false, stood = false, left = false;
  for (let tick = 0; tick < 2400 && !left; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    if (!approached && isSeated(person)) {
      controls.position.set(site.x + 6.1, 1.7, site.z - 3.1); approached = true;
    } else if (approached) {
      assert.ok(Math.hypot(person.position.x - controls.position.x, person.position.z - controls.position.z) > 0.7,
        'the seated diner intersected the approaching player');
      if (person.position.y > 0.84) { stood = true; controls.position.set(site.x - 5.8, 1.7, site.z - 6.1); }
      if (stood && Math.hypot(person.position.x - seat.x, person.position.z - seat.z) > 3) left = true;
    }
  }
  assert.ok(approached && stood && left, 'the diner did not stand and leave after the player approached');
});

test('a player jumping beside the stool cannot pass through the visible diner', () => {
  const { scene, controls, frame, visitor } = fixture();
  let seated = false;
  for (let tick = 0; tick < 1800 && !seated; tick += 1) { frame(); const person = visitor(); seated = Boolean(person && isSeated(person)); }
  assert.ok(seated, 'diner never reached the stool');
  assert.equal(controls.travelTo(seat.x + 1.4, seat.z + 0.08), true);
  assert.ok(Math.hypot(controls.position.x - (seat.x + 1.4), controls.position.z - (seat.z + 0.08)) < 0.02);
  controls.state.yaw = Math.PI / 2;
  assert.equal(controls.jump(), true);
  const event = new Event('keydown', { cancelable: true }); Object.defineProperty(event, 'code', { value: 'KeyW' }); window.dispatchEvent(event);
  const parts = ['torso', 'hips', 'head', 'arms', 'forearms', 'hands', 'legs', 'shins', 'shoes'];
  const hips = scene.getObjectByName('pedestrians hips'), index = hips.count - 2, matrix = new THREE.Matrix4(), bounds = new THREE.Box3();
  const transform = new THREE.Matrix4(), vertex = new THREE.Vector3();
  let intersection = null; scene.updateMatrixWorld(true);
  for (let tick = 0; tick < 45 && !intersection; tick += 1) {
    frame(0.02); const person = visitor(); if (!person) continue;
    const player = controls.position, feet = player.y - 1.7, top = feet + 1.8;
    for (const name of parts) {
      const mesh = scene.getObjectByName(`pedestrians ${name}`); if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const perPerson = mesh.count / hips.count;
      for (let slot = 0; slot < perPerson && !intersection; slot += 1) {
        mesh.getMatrixAt(index * perPerson + slot, matrix);
        transform.multiplyMatrices(mesh.matrixWorld, matrix);
        bounds.copy(mesh.geometry.boundingBox).applyMatrix4(transform);
        const dx = Math.max(bounds.min.x - player.x, 0, player.x - bounds.max.x), dz = Math.max(bounds.min.z - player.z, 0, player.z - bounds.max.z);
        if (dx * dx + dz * dz >= 0.34 ** 2 || feet >= bounds.max.y || top <= bounds.min.y) continue;
        const positions = mesh.geometry.getAttribute('position');
        for (let i = 0; i < positions.count; i += 1) {
          vertex.fromBufferAttribute(positions, i).applyMatrix4(transform);
          if ((vertex.x - player.x) ** 2 + (vertex.z - player.z) ** 2 < 0.34 ** 2 && vertex.y > feet && vertex.y < top) {
            intersection = { tick, name, player: player.toArray(), vertex: vertex.toArray() }; break;
          }
        }
      }
      if (intersection) break;
    }
  }
  const release = new Event('keyup', { cancelable: true }); Object.defineProperty(release, 'code', { value: 'KeyW' }); window.dispatchEvent(release);
  assert.equal(intersection, null, `player intersects a visible diner vertex: ${JSON.stringify(intersection)}`);
});
