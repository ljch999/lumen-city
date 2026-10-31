import { preloadTestAvatar, shoeSamples } from './character-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';

await preloadTestAvatar();

class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
}
const noop = () => {};
const drawing = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: (type) => type === 'canvas' ? { getContext: () => drawing } : {} };
globalThis.matchMedia = () => ({ matches: false });
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};

function key(type, code) {
  const event = new Event(type);
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
}

async function fixture(mode) {
  globalThis.window = new Surface();
  window.innerHeight = 800;
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  let time = 0;
  function frame() {
    controls.update(0.05);
    city.update(time, 0.05, controls.position, camera.position, camera);
    controls.syncPassengerCamera(0.05);
    time += 0.05;
  }
  let vehicle;
  if (mode === 'bus') {
    const bus = city.busService.buses.find((item) => item.car.direction > 0);
    for (let i = 0; i < 12000 && !(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1) && bus.doors >= 0.95); i += 1) frame();
    assert.ok(bus.phase === 'dwell' && bus.doors >= 0.95, 'bus did not reach a boardable stop');
    bus.model.group.updateWorldMatrix(true, false);
    const outside = bus.model.group.localToWorld(new THREE.Vector3(2.4, 0, -3.4));
    controls.position.set(outside.x, city.groundHeight(outside.x, outside.z) + 1.7, outside.z);
    vehicle = bus.model.group;
  } else {
    controls.position.set(-366.9, city.groundHeight(-366.9, -616.8) + 1.7, -616.8);
    for (let i = 0; i < 20; i += 1) frame();
    vehicle = scene.getObjectByName('Lumen Central train');
  }
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, mode);
  controls.toggleView();
  controls.state.yaw = mode === 'bus' ? 0 : -Math.PI / 2;
  const avatar = scene.getObjectByName('city explorer');
  const hips = ['thigh_l', 'thigh_r'].map((name) => avatar.getObjectByName(name));
  const soles = shoeSamples(avatar);
  return { scene, city, controls, frame, vehicle, avatar, hips, soles };
}

for (const mode of ['bus', 'train']) test(`a ${mode} passenger animates only while moving inside the moving vehicle`, async () => {
  const { city, controls, frame, vehicle, avatar, hips, soles } = await fixture(mode);
  const steps = [];
  avatar.addEventListener('footstep', (event) => steps.push(event.mode));
  const origin = controls.position.clone();
  for (let i = 0; i < 4000 && controls.position.distanceTo(origin) < 10; i += 1) frame();
  const bus = mode === 'bus' && city.busService.buses.find((item) => item.model.group === vehicle);
  assert.ok(controls.position.distanceTo(origin) >= 10, `${mode} did not depart: ${bus && JSON.stringify({ phase: bus.phase, wait: bus.wait, along: bus.car.along, speed: bus.car.travelSpeed, riders: bus.riders.map((rider) => ({ phase: rider.transit.phase, x: rider.x, z: rider.z })) })}`);
  for (let i = 0; i < 30; i += 1) frame();
  const standing = hips.map((hip) => hip.quaternion.clone());
  for (let i = 0; i < 30; i += 1) {
    frame();
    assert.ok(hips.every((hip, j) => hip.quaternion.angleTo(standing[j]) < 0.05), `a standing ${mode} passenger moved their legs`);
  }
  assert.equal(steps.length, 0, `a standing ${mode} passenger produced footsteps`);
  let biggestSwing = 0, before = null, samples = 0, slip = 0;
  key('keydown', 'KeyW');
  for (let i = 0; i < 18; i += 1) {
    frame();
    biggestSwing = Math.max(biggestSwing, ...hips.map((hip, j) => hip.quaternion.angleTo(standing[j])));
    vehicle.updateWorldMatrix(true, false);
    const points = soles.bottoms().map((point) => vehicle.worldToLocal(point));
    const floor = mode === 'bus' ? 1.35 : 1.5;
    if (before) for (let j = 0; j < 2; j += 1) if (Math.abs(points[j].y - floor) < 0.02 && Math.abs(before[j].y - floor) < 0.02) {
      samples += 1;
      slip += Math.hypot(points[j].x - before[j].x, points[j].z - before[j].z);
    }
    before = points;
  }
  key('keyup', 'KeyW');
  assert.ok(biggestSwing > 0.1, `walking inside the ${mode} did not animate the legs`);
  assert.ok(samples > 0 && slip / samples < 0.06, `the planted foot slid inside the ${mode}`);
  assert.ok(steps.length > 0 && steps.every((step) => step === mode), `walking inside the ${mode} did not produce footsteps`);
});

for (const mode of ['bus', 'train']) test(`leaving a ${mode} and map travel do not retain old foot anchors`, async () => {
  const { controls, frame, avatar, soles } = await fixture(mode);
  key('keydown', 'KeyW');
  for (let i = 0; i < 3; i += 1) frame();
  key('keyup', 'KeyW');
  key('keydown', 'KeyS');
  for (let i = 0; i < 3; i += 1) frame();
  key('keyup', 'KeyS');
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'walk');
  key('keydown', 'KeyW');
  for (let i = 0; i < 5; i += 1) frame();
  key('keyup', 'KeyW');
  function feetNearGround() {
    avatar.updateWorldMatrix(true, true);
    for (const point of soles.bottoms()) {
      const height = point.y - (controls.position.y - 1.7);
      assert.ok(height > -0.03 && height < 0.3, `an old vehicle anchor displaced a foot by ${height} m`);
    }
  }
  feetNearGround();
  assert.equal(controls.travelTo(40, 40), true);
  frame();
  feetNearGround();
  key('keydown', 'KeyW');
  for (let i = 0; i < 10; i += 1) frame();
  key('keyup', 'KeyW');
  feetNearGround();
});
