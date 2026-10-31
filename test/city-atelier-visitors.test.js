import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { ATELIER_STUDIO as site } from '../src/city/atelier-studio.js';
import { roadWidth } from '../src/city/districts.js';
import { preloadTestAvatar, shoeSamples } from './character-fixture.js';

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
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }, { loadDetailedPedestrianModels }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'), import('../src/city/detailed-pedestrians.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks(), loadDetailedPedestrianModels()]);

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(10.5, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  assert.equal(controls.travelTo(site.x + 2.5, site.z + 6), true);
  controls.state.yaw = 0;
  controls.toggleView(); controls.update(0);
  const hips = scene.getObjectByName('pedestrians hips'), index = hips.count - 15, matrix = new THREE.Matrix4();
  let time = 0;
  function frame(delta = 0.1, updateControls = false, visual = controls.position) {
    if (updateControls) controls.update(delta);
    city.update(time, delta, controls.position, camera.position, camera, visual);
    time += delta;
  }
  function detailAt(x, z) {
    return scene.getObjectByName('city pedestrians').children.find((object) => object.name === 'detailed pedestrian' && object.visible &&
      Math.hypot(object.position.x - x, object.position.z - z) < 0.01);
  }
  function visitor() {
    hips.getMatrixAt(index, matrix);
    const x = matrix.elements[12], z = matrix.elements[14];
    const box = city.pedestrianObstacles.find((item) => Math.abs((item.minX + item.maxX) / 2 - x) < 0.001 && Math.abs((item.minZ + item.maxZ) / 2 - z) < 0.001);
    if (!box) return null;
    return { x, z, box, detail: detailAt(x, z) };
  }
  return { scene, city, camera, controls, hips, index, frame, visitor };
}
function sendKey(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function outsideObstacle(x, z, box, radius = 0.25) {
  const dx = Math.max(box.minX - x, 0, x - box.maxX), dz = Math.max(box.minZ - z, 0, z - box.maxZ);
  return dx * dx + dz * dz >= radius * radius - 1e-7;
}

test('a studio visitor enters, studies the camera, yields to the player and leaves', () => {
  const { scene, city, camera, controls, index, frame, visitor } = fixture();
  city.enableDetailedPedestrians(camera);
  assert.equal(controls.state.view, 'first');
  const nose = scene.getObjectByName('pedestrians nose'), torso = scene.getObjectByName('pedestrians torso'), matrix = new THREE.Matrix4();
  let sidewalk = false, entered = false, departed = false, blocked = false, feetChecked = false, blockingFrames = 0, still = 0, pause = 0, blockGap = Infinity, previous;
  for (let tick = 0; tick < 1500 && !(departed && pause >= 4 && feetChecked); tick += 1) {
    frame(0.1, true);
    const person = visitor();
    if (!person) continue;
    assert.ok(person.z + 0.25 <= -135 - roadWidth(-135) / 2 + 1e-7, 'visitor entered the road');
    const layers = city.nearbyLayerObstacles(person.x, person.z).filter((box) => box.minY < 1.8 && box.maxY > 0);
    for (const box of city.nearbyObstacles(person.x, person.z).concat(layers)) {
      assert.ok(outsideObstacle(person.x, person.z, box), `visitor intersected an obstacle at ${person.x}, ${person.z}`);
    }
    assert.ok(Math.hypot(person.x - controls.position.x, person.z - controls.position.z) >= 0.59 - 1e-5, 'visitor intersected the player');
    for (const other of city.pedestrianObstacles) if (other !== person.box) {
      assert.ok(Math.hypot(person.x - (other.minX + other.maxX) / 2, person.z - (other.minZ + other.maxZ) / 2) >= 0.5 - 1e-5, 'visitor intersected another pedestrian');
    }
    if (previous) assert.ok(Math.hypot(person.x - previous.x, person.z - previous.z) < 0.2, 'visitor teleported');
    if (person.z > site.z + 12) sidewalk = true;
    if (sidewalk && person.z < site.z + 9.8) entered = true;
    if (entered && person.z > site.z + 10.8) departed = true;
    still = previous && Math.hypot(person.x - previous.x, person.z - previous.z) < 0.001 ? still + 0.1 : 0;
    if (Math.hypot(person.x - (site.x + 4.4), person.z - (site.z + 1.15)) < 0.1) {
      pause = Math.max(pause, still);
      if (still >= 4) {
        torso.getMatrixAt(index, matrix);
        const facing = new THREE.Vector3(0, 0, -1).transformDirection(matrix);
        assert.ok(facing.z < -0.9, 'visitor body did not face the studio camera');
        nose.getMatrixAt(index, matrix);
        assert.ok(matrix.elements[14] < person.z - 0.04, 'visitor did not face the studio camera');
        if (person.detail) {
          const feet = shoeSamples(person.detail).bottoms(), ground = city.groundHeight(person.x, person.z);
          assert.ok(feet.every((point) => Math.abs(point.y - ground) < 0.06), `detailed visitor feet do not meet the floor: ${feet.map((point) => point.y)}`);
          assert.ok(camera.position.distanceTo(controls.position) < 0.05, 'the camera is not in the player first-person view');
          feetChecked = true;
        }
      }
    }
    if (!blocked && entered && person.z < site.z + 8.8 && person.z > site.z + 7.8) {
      assert.equal(controls.travelTo(person.x + 1.3, person.z - 0.1), true);
      sendKey('keydown', 'KeyA'); blocked = true; blockingFrames = 1;
    } else if (blocked && blockingFrames > 0 && blockingFrames < 35) {
      blockGap = Math.min(blockGap, Math.hypot(person.x - controls.position.x, person.z - controls.position.z));
      blockingFrames += 1;
      if (blockingFrames === 35) {
        sendKey('keyup', 'KeyA');
        assert.equal(controls.travelTo(site.x + 2.5, site.z + 6), true);
      }
    }
    previous = person;
  }
  assert.ok(sidewalk && entered && departed, 'visitor did not complete a sidewalk-to-studio-and-back journey');
  assert.ok(blocked && blockingFrames === 35, 'the player did not test the visitor path');
  assert.ok(blockGap < 1, `the controlled player did not approach the visitor: ${blockGap.toFixed(2)}m`);
  assert.ok(feetChecked, 'the visitor did not retain a detailed model in the first-person view');
  assert.ok(pause >= 4 && pause <= 7.2, `visitor paused by the camera for ${pause.toFixed(1)} seconds`);
});

test('the studio visitor and building follow the nearby player or observer', () => {
  const { scene, camera, controls, hips, index, frame, visitor } = fixture();
  let appeared = false;
  for (let i = 0; i < 200 && !appeared; i += 1) { frame(); appeared = Boolean(visitor()); }
  assert.ok(appeared, 'visitor did not appear near the player');
  assert.ok(scene.getObjectByName('Atelier photography studio'), 'the studio detail was not loaded nearby');
  controls.position.set(500, 1.7, 500); camera.position.set(500, 6, 500);
  for (let i = 0; i < 20; i += 1) frame();
  assert.equal(visitor(), null, 'visitor remained visible far from the player and observer');
  assert.equal(hips.geometry.getAttribute('instanceFade').getX(index), 0, 'visitor mesh remained visible far away');
  assert.equal(scene.getObjectByName('Atelier photography studio'), undefined, 'studio detail remained loaded far away');
  camera.position.set(site.x + 2.5, 6, site.z + 6);
  let returned = false;
  for (let i = 0; i < 200 && !returned; i += 1) { frame(0.1, false, camera.position); returned = Boolean(visitor()); }
  assert.ok(returned, 'visitor did not return near a remote observer');
  assert.ok(scene.getObjectByName('Atelier photography studio'), 'studio detail did not load near the observer');
  camera.position.set(500, 6, 500); controls.position.set(site.x + 2.5, 1.7, site.z + 6);
  for (let i = 0; i < 20; i += 1) frame(0.1, false, camera.position);
  assert.ok(visitor(), 'a remote camera removed the visitor near the player');
});

test('the studio visitor completes three consecutive visits without resets or obstruction', () => {
  const { city, controls, frame, visitor } = fixture();
  let started = 0, completed = 0, waiting = 0, reached = false, previous;
  for (let tick = 0; tick < 3500 && completed < 3; tick += 1) {
    frame();
    const person = visitor();
    if (!person) continue;
    assert.ok(person.z + 0.25 <= -135 - roadWidth(-135) / 2 + 1e-7, 'visitor entered the road');
    if (previous) assert.ok(Math.hypot(person.x - previous.x, person.z - previous.z) < 0.2, 'visitor reset during a nearby visit');
    const obstacles = city.nearbyObstacles(person.x, person.z).concat(city.nearbyLayerObstacles(person.x, person.z).filter((box) => box.minY < 1.8 && box.maxY > 0));
    assert.ok(obstacles.every((box) => outsideObstacle(person.x, person.z, box)), 'visitor crossed a fixed or moving obstacle');
    assert.ok(Math.hypot(person.x - controls.position.x, person.z - controls.position.z) >= 0.59, 'visitor crossed the player');
    const atCamera = Math.hypot(person.x - site.x - 4.4, person.z - site.z - 1.15) < 0.1;
    waiting = atCamera && previous && Math.hypot(person.x - previous.x, person.z - previous.z) < 0.001 ? waiting + 0.1 : 0;
    if (!reached && waiting >= 4) { reached = true; started += 1; }
    if (reached && Math.hypot(person.x - site.x + 9, person.z - site.z - 14) < 0.15) { completed += 1; reached = false; }
    previous = person;
  }
  assert.equal(started, 3, 'visitor did not reach the camera three times');
  assert.equal(completed, 3, 'visitor did not return to the sidewalk after each visit');
});

test('a player blocking the sidewalk does not push the visitor into the road', () => {
  const { city, controls, frame, visitor } = fixture();
  let blocked = false, observed = 0, diverted = false;
  for (let tick = 0; tick < 300 && observed < 80; tick += 1) {
    frame();
    const person = visitor();
    if (!person) continue;
    if (!blocked && person.x > site.x - 7.5 && person.x < site.x - 5 && person.z > site.z + 13.9) {
      assert.equal(controls.travelTo(person.x + 1.3, person.z), true);
      blocked = true;
    } else if (blocked) {
      observed += 1;
      diverted ||= person.z < site.z + 13.5;
      assert.ok(person.z + 0.25 <= -135 - roadWidth(-135) / 2 + 1e-7, 'visitor entered the road while avoiding the player');
      assert.ok(Math.hypot(person.x - controls.position.x, person.z - controls.position.z) >= 0.59, 'visitor crossed the player');
      assert.ok(city.nearbyObstacles(person.x, person.z).every((box) => outsideObstacle(person.x, person.z, box)), 'visitor crossed a sidewalk obstacle');
    }
  }
  assert.ok(blocked && observed === 80, 'the sidewalk obstruction was not exercised');
  assert.ok(diverted, 'the visitor did not divert into the forecourt');
});

test('a nearby studio visitor can use the existing detailed pedestrian model', () => {
  const { scene, city, camera, controls, hips, index, frame } = fixture();
  camera.position.set(site.x + 2.5, 2.2, site.z + 9);
  camera.lookAt(site.x - 9, 1, site.z + 14);
  camera.updateProjectionMatrix();
  city.enableDetailedPedestrians(camera);
  let detailed;
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 100 && !detailed; i += 1) {
    frame(0.05, false, controls.position);
    hips.getMatrixAt(index, matrix);
    detailed = scene.getObjectByName('city pedestrians').children.find((object) => object.name === 'detailed pedestrian' && object.visible &&
      Math.hypot(object.position.x - matrix.elements[12], object.position.z - matrix.elements[14]) < 0.01);
  }
  assert.ok(detailed, 'the nearby studio visitor did not obtain a detailed model');
  const visibleMeshes = [];
  detailed.traverse((object) => { if (object.isSkinnedMesh && object.visible) visibleMeshes.push(object.name); });
  assert.ok(visibleMeshes.some((name) => name === 'skin' || name === 'skin-alternate'), 'the detailed visitor has no visible skin');
});
