import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createControls } from '../src/city/controls.js';
import { isWalkable } from '../src/city/navigation.js';
import { createLightArtCenter, createLightArtInstallation, lightArtSlabs, lightArtSurface, LIGHT_ART_BASE, LIGHT_ART_UPPER, LIGHT_ART_ROOF } from '../src/city/light-art-center.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) },
  { get: (target, key) => key in target ? target[key] : noop, set: () => true });
class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
}

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
  globalThis.matchMedia = () => ({ matches: false });
  const building = createLightArtCenter(), lightArt = createLightArtInstallation(0, 0), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const canvas = new Surface(), start = new Surface(), joystick = new Surface(), dynamic = [];
  canvas.requestPointerLock = noop;
  joystick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  scene.add(building.group, lightArt.group); camera.position.set(0, 1.7, 14);
  const isLayeredArea = (x, z) => Math.abs(x) <= 11.1 && Math.abs(z) <= 11.1;
  const city = {
    hour: 12, limit: 100, pedestrianObstacles: [], traffic: { vehicles: [] }, obstacles: building.colliders,
    railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight: (x, z) => isLayeredArea(x, z) ? LIGHT_ART_BASE : 0,
    walkSurface: (x, z, feet) => isLayeredArea(x, z) ? lightArtSurface(x, z, feet) : 0,
    isLayeredArea, cameraSlabs: lightArtSlabs(0, 0), nearbyObstacles: () => building.colliders.concat(dynamic),
    nearbyLayerObstacles: () => building.layerColliders, addDynamicObstacle(box) { dynamic.push(box); },
  };
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick, knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  return { building, controls, lightArt };
}

function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
}

function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let i = 0; i < 500 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; i += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z);
    controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11,
    `walk blocked before ${x}, ${z}: ${controls.position.x}, ${controls.position.y}, ${controls.position.z}`);
}

test('visitors can use the real staircase to reach the upper gallery and return to the street', () => {
  const { building, controls } = fixture();
  const up = [[0, 8], [-9.35, 8], [-9.35, -9.5], [-6.55, -9.5], [-6.55, 8], [0, 8], [3, 3.2]];
  for (const [x, z] of up) walkTo(controls, x, z);
  assert.ok(Math.abs(controls.position.y - 1.7 - LIGHT_ART_UPPER) < 0.01);
  for (const [x, z] of [[0, 8], [-6.55, 8], [-6.55, -9.5], [-9.35, -9.5], [-9.35, 8], [0, 8], [0, 14]]) walkTo(controls, x, z);
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.01);
  building.group.updateMatrixWorld(true);
  for (const [x, z, feet] of [[-9.35, 3.2, 0.6], [-9.35, -5.2, 1.8], [-6.55, -4.2, 3], [-6.55, 2.2, 4.28]]) {
    const height = lightArtSurface(x, z, feet);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, height + 0.03, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(building.group, true)[0];
    assert.ok(hit && Math.abs(hit.point.y - height) < 0.04, `tread geometry disagrees with walking support at ${x}, ${z}`);
  }
});

test('ground-floor exhibits and upstairs fixtures do not block one another or their visitor routes', () => {
  const { building, controls } = fixture();
  const groundObstacles = building.colliders.concat(building.layerColliders.filter((box) => box.minY < 1.8 && box.maxY > 0));
  for (const route of building.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    for (let j = 0; j <= steps; j += 1) {
      const t = j / steps, x = THREE.MathUtils.lerp(a.x, b.x, t), z = THREE.MathUtils.lerp(a.z, b.z, t);
      assert.ok(isWalkable(x, z, groundObstacles, 100), `visitor route blocked at ${x}, ${z}`);
    }
  }
  controls.position.set(3, 1.7 + LIGHT_ART_BASE, 1.7);
  assert.equal(controls.jump(), true);
  let highest = controls.position.y;
  for (let i = 0; i < 200 && controls.state.jumping; i += 1) {
    controls.update(0.02); highest = Math.max(highest, controls.position.y);
  }
  assert.ok(highest < LIGHT_ART_UPPER + 1.7 - 0.2, 'jumping crossed the upper floor slab');
  assert.ok(Math.abs(controls.position.y - 1.7 - LIGHT_ART_BASE) < 0.01, 'jumping attached the player to the upper floor');
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(0, 7, 8);
  assert.equal(controls.toggleFlight(), true);
  assert.ok(Math.abs(controls.position.y - 1.7 - LIGHT_ART_UPPER) < 0.01, 'flight landed on the wrong level');
});

test('the upper landing protects the stair opening while the lower staircase stays usable', () => {
  const { building, controls } = fixture();
  const atFeet = (feet) => building.colliders.concat(building.layerColliders.filter((box) => feet < box.maxY - 0.02 && feet + 1.83 > box.minY + 0.02));
  assert.equal(isWalkable(-9.35, 5.5, atFeet(LIGHT_ART_BASE), 100), true, 'the upper guard blocked the ground-floor stairs');
  assert.equal(isWalkable(-9.35, 5.5, atFeet(LIGHT_ART_UPPER), 100), false, 'the upper opening lacks a guard');
  controls.position.set(-9.35, 1.7 + LIGHT_ART_BASE, 6.2);
  controls.toggleView(); controls.state.yaw = 0;
  key('keydown', 'ShiftLeft'); key('keydown', 'KeyW');
  for (let tick = 0; tick < 32; tick += 1) controls.update(0.05);
  assert.ok(controls.position.z < -9 && Math.abs(controls.position.y - 1.7 - 2.18) < 0.01, 'running uphill stalled');
  controls.state.yaw = Math.PI;
  for (let tick = 0; tick < 32; tick += 1) controls.update(0.05);
  key('keyup', 'KeyW'); key('keyup', 'ShiftLeft');
  assert.ok(controls.position.z > 6 && Math.abs(controls.position.y - 1.7 - LIGHT_ART_BASE) < 0.01, 'running downhill stalled');
  assert.equal(isWalkable(0, 11.1, atFeet(LIGHT_ART_ROOF), 100), false, 'the roof edge lacks a guard');
  assert.equal(isWalkable(0, 11.1, atFeet(LIGHT_ART_BASE), 100), true, 'the roof guard blocked the entrance');
  controls.position.set(0, 1.7 + LIGHT_ART_UPPER, 9);
  controls.state.yaw = Math.PI;
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 40; tick += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  assert.ok(controls.position.z < 10.7 && Math.abs(controls.position.y - 1.7 - LIGHT_ART_UPPER) < 0.01, 'the upper entrance edge can be walked through');
});

test('the upper-floor console changes the moving light sculpture only when a visitor reaches it', () => {
  const activity = createLightArtInstallation(202.5, -67.5);
  const far = new THREE.Vector3(205.5, 1.7 + LIGHT_ART_BASE, -64.3);
  const visitor = new THREE.Vector3(205.5, 1.7 + LIGHT_ART_UPPER, -64.3);
  assert.equal(activity.hint(far), '');
  assert.equal(activity.interact(far), null);
  assert.match(activity.hint(visitor), /切换光雕/);
  const ring = activity.group.children[1], firstColor = ring.material.color.getHex(), firstRotation = ring.rotation.y;
  activity.update(1, visitor, 0);
  assert.notEqual(ring.rotation.y, firstRotation, 'the sculpture did not move');
  assert.match(activity.interact(visitor).message, /霓虹/);
  assert.notEqual(ring.material.color.getHex(), firstColor, 'the sculpture did not visibly change');
  assert.match(activity.interact(visitor).message, /日出/);
  assert.match(activity.interact(visitor).message, /极光/);
  activity.update(1, new THREE.Vector3(1000, 2, 1000), 0);
  assert.equal(activity.group.visible, false);
  activity.update(1, visitor, 1);
  assert.equal(activity.group.visible, true);
});

test('the E key and the interaction control both operate the sculpture from its upper-floor console', () => {
  const { controls, lightArt } = fixture();
  controls.position.set(3, 1.7 + LIGHT_ART_UPPER, 3.2);
  const material = lightArt.group.children[1].material, first = material.color.getHex();
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  const second = material.color.getHex();
  assert.notEqual(second, first, 'the E key did not change the sculpture');
  assert.match(controls.state.driveNotice, /霓虹/);
  assert.equal(controls.toggleDrive(), true);
  assert.notEqual(material.color.getHex(), second, 'the interaction control did not change the sculpture');
  assert.match(controls.state.driveNotice, /日出/);
});
