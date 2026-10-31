import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
import { createRoadRouter, roadGuidance, walkingNavigationAreas } from '../src/city/road-routing.js';
import { createHarborPierWayfinding } from '../src/city/harbor-pier-wayfinding.js';
import { createPierEntrance } from '../src/city/pier-entrance.js';
import { DRIFT_ROBOTICS } from '../src/city/drift-robotics.js';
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
globalThis.window = new Surface(); window.innerHeight = 800;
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
const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface();
const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
start.dispatchEvent(new Event('click')); controls.update(0); controls.toggleView();
const fixed = (x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkUntil(arrived) {
  key('keydown', 'KeyW');
  for (let i = 0; i < 500 && !arrived(); i += 1) {
    controls.update(0.05);
    assert.notEqual(city.groundHeight(controls.position.x, controls.position.z), null, 'walking route entered water');
  }
  key('keyup', 'KeyW');
  assert.ok(arrived(), `walking route blocked at ${controls.position.toArray()}`);
}

test('the harbor and pier map entries connect in both directions on real walkable ground', () => {
  const places = cityPlaces(city), router = createRoadRouter(city);
  const harbor = places.find(([name]) => name === '滨海·HARBOR 海港公共服务站入口');
  const entrance = places.find(([name]) => name === '滨海·观景码头入口');
  const lookout = places.find(([name]) => name === '滨海·码头观景平台');
  assert.ok(harbor && entrance && lookout);
  for (const [from, to] of [[harbor, entrance], [harbor, lookout], [lookout, harbor]]) {
    const route = router.route({ x: from[1], z: from[2] }, { x: to[1], z: to[2] }, 'walk');
    assert.ok(route.ok, route.reason);
    assert.ok(route.start.connected && route.end.connected && route.start.distance < 0.01 && route.end.distance < 0.01, 'a destination is not connected to its footpath');
    let crossedRoad = false;
    for (let i = 1; i < route.path.length; i += 1) {
      const a = route.path[i - 1], b = route.path[i], length = Math.hypot(b.x - a.x, b.z - a.z);
      if ((a.x < 405 && b.x >= 405) || (b.x < 405 && a.x >= 405)) {
        const z = a.z + (b.z - a.z) * (405 - a.x) / (b.x - a.x);
        assert.ok(Math.abs(z - 185.5) <= 1.1, `route crosses outside the marked crosswalk at z=${z}`);
        crossedRoad = true;
      }
      for (let j = 0, count = Math.max(1, Math.ceil(length / 0.25)); j <= count; j += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, j / count), z = THREE.MathUtils.lerp(a.z, b.z, j / count);
        assert.notEqual(city.groundHeight(x, z), null, `navigation crosses water at ${x},${z}`);
        assert.ok(isWalkable(x, z, fixed(x, z), city.limit), `navigation intersects an obstacle at ${x},${z}`);
      }
    }
    assert.ok(crossedRoad, 'route never reached the x=405 crossing');
  }
});

test('a player walks from the service station to the pier platform and returns', () => {
  assert.equal(controls.travelTo(382.5, 191.8), true);
  controls.state.yaw = 0; walkUntil(() => controls.position.z < 185.7);
  controls.state.yaw = -Math.PI / 2; walkUntil(() => controls.position.x > 439.8);
  controls.state.yaw = Math.PI; walkUntil(() => controls.position.z > 202.3);
  controls.state.yaw = -Math.PI / 2; walkUntil(() => controls.position.x > 534.5);
  assert.ok(Math.abs(controls.position.y - city.groundHeight(controls.position.x, controls.position.z) - 1.7) < 0.01);
  controls.state.yaw = Math.PI / 2; walkUntil(() => controls.position.x < 440.2);
  controls.state.yaw = 0; walkUntil(() => controls.position.z < 185.7);
  controls.state.yaw = Math.PI / 2; walkUntil(() => controls.position.x < 382.7);
  controls.state.yaw = Math.PI; walkUntil(() => controls.position.z > 191.6);
});

test('the wayfinding signs do not overlap existing fixed scenery or cover the marked crossing', () => {
  const { colliders } = createHarborPierWayfinding();
  for (const sign of colliders) {
    const x = (sign.minX + sign.maxX) / 2, z = (sign.minZ + sign.maxZ) / 2;
    const nearby = fixed(x, z);
    const same = (box) => box.minX === sign.minX && box.maxX === sign.maxX && box.minZ === sign.minZ && box.maxZ === sign.maxZ;
    assert.equal(nearby.filter(same).length, 1, 'the visible sign is missing its registered collision');
    for (const box of nearby.filter((item) => !same(item))) {
      assert.ok(sign.maxX <= box.minX || sign.minX >= box.maxX || sign.maxZ <= box.minZ || sign.minZ >= box.maxZ,
        `sign intersects ${box.kind} at ${x},${z}`);
    }
    assert.notEqual(city.groundHeight(x, z), null, 'sign is placed over water');
    assert.ok(sign.maxX < 397 || sign.minX > 413 || sign.minZ > 186.6 || sign.maxZ < 184.4, 'sign blocks the x=405 crosswalk');
  }
});

test('the shoreline railing joins both sides of the pier while the approach stays open', () => {
  const rail = scene.getObjectByName('Pier approach railing');
  assert.ok(rail, 'the pier approach railing is missing');
  scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  for (const z of [182, 187, 192, 195, 210, 215, 220, 223]) {
    ray.set(new THREE.Vector3(448, 1.12, z), new THREE.Vector3(1, 0, 0));
    assert.ok(ray.intersectObject(rail, true).some((hit) => hit.distance < 2), `visible shoreline railing has a gap at z=${z}`);
    const blockers = fixed(449.35, z).filter((box) => box.kind === 'landmark');
    assert.ok(!isWalkable(449.35, z, blockers, city.limit), `shoreline railing has no collision at z=${z}`);
  }
  for (const [z, direction] of [[195.5, 1], [209.5, -1]]) {
    ray.set(new THREE.Vector3(452, 1.12, z), new THREE.Vector3(0, 0, direction));
    assert.ok(ray.intersectObject(rail, true).some((hit) => hit.distance < 1.2), 'the shoreline railing does not join the pier');
  }
  for (const z of [190, 215]) {
    assert.equal(controls.travelTo(447.5, z), true);
    controls.state.yaw = -Math.PI / 2;
    key('keydown', 'KeyW');
    for (let i = 0; i < 50; i += 1) controls.update(0.05);
    assert.ok(controls.position.x < 449.35, `the player walked through the railing at z=${z}`);
    assert.equal(controls.jump(), true);
    for (let i = 0; i < 35; i += 1) controls.update(0.05);
    key('keyup', 'KeyW');
    assert.ok(controls.position.x < 449.35, `the player jumped through the shoreline railing at z=${z}`);
    assert.notEqual(city.groundHeight(controls.position.x, controls.position.z), null);
  }
  assert.ok(isWalkable(450, 202.5, fixed(450, 202.5), city.limit), 'the pier entrance is blocked');
});

test('pier entrance furniture fits the deck, keeps the route open and stops walking and jumping players', () => {
  const entrance = createPierEntrance(); entrance.group.updateMatrixWorld(true);
  const objects = ['Pier information post', 'Pier rescue cabinet'];
  for (const [index, local] of entrance.colliders.entries()) {
    const bounds = new THREE.Box3().setFromObject(entrance.group.getObjectByName(objects[index]));
    assert.ok(bounds.min.x >= local.minX - 0.001 && bounds.max.x <= local.maxX + 0.001 &&
      bounds.min.z >= local.minZ - 0.001 && bounds.max.z <= local.maxZ + 0.001 && bounds.max.y <= local.cameraMaxY + 0.001,
    'a visible entrance fixture extends beyond its collider');
    const box = { ...local, minX: local.minX + 495, maxX: local.maxX + 495, minZ: local.minZ + 202.5, maxZ: local.maxZ + 202.5 };
    const x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
    assert.equal(city.groundHeight(x, z), 0.16, 'entrance fixture is not on the pier deck');
    assert.ok(box.minZ > 196.5 && box.maxZ < 208.5, 'entrance fixture extends beyond the pier deck');
    const same = (item) => item.minX === box.minX && item.maxX === box.maxX && item.minZ === box.minZ && item.maxZ === box.maxZ;
    assert.equal(fixed(x, z).filter(same).length, 1, 'entrance fixture is missing its world collider');
    for (const other of fixed(x, z).filter((item) => !same(item))) {
      assert.ok(box.maxX <= other.minX || box.minX >= other.maxX || box.maxZ <= other.minZ || box.minZ >= other.maxZ,
        `entrance fixture intersects ${other.kind}`);
    }
    assert.equal(controls.travelTo(451.2, z), true);
    controls.state.yaw = -Math.PI / 2;
    key('keydown', 'KeyW');
    for (let i = 0; i < 50; i += 1) controls.update(0.05);
    key('keyup', 'KeyW');
    assert.ok(controls.position.x > 451.5 && controls.position.x <= box.minX - 0.33, 'player passed through the entrance fixture');
    assert.equal(controls.travelTo(451.2, z), true);
    key('keydown', 'Space'); key('keyup', 'Space');
    assert.equal(controls.state.jumping, true, 'player did not start jumping');
    key('keydown', 'KeyW');
    for (let i = 0; i < 50; i += 1) controls.update(0.05);
    key('keyup', 'KeyW');
    assert.ok(controls.position.x <= box.minX - 0.33, 'jumping player passed through the entrance fixture');
  }
  assert.equal(controls.travelTo(451, 202.5), true);
  controls.state.yaw = -Math.PI / 2; walkUntil(() => controls.position.x > 454.5);
});

test('the workshop and pier connect to the waterfront along walkable sidewalks and marked crossings', () => {
  const router = createRoadRouter(city), north = city.map.waterfrontRoutes[0][0];
  const workshop = { x: DRIFT_ROBOTICS.entranceX, z: DRIFT_ROBOTICS.entranceZ };
  for (const [from, to] of [[workshop, north], [north, workshop], [{ x: 450, z: 202.5 }, north]]) {
    const route = router.route(from, to, 'walk');
    assert.ok(route.ok && route.start.connected && route.end.connected, route.reason);
    let cross225 = false, cross270 = false, cross405 = false;
    for (let index = 1; index < route.path.length; index += 1) {
      const a = route.path[index - 1], b = route.path[index];
      if ((a.x < 405 && b.x >= 405) || (b.x < 405 && a.x >= 405)) {
        const z = a.z + (b.z - a.z) * (405 - a.x) / (b.x - a.x);
        assert.ok(Math.abs(z - 230.5) < 1.1, `route crosses the north-south road outside the marked crossing at z=${z}`);
        cross405 = true;
      }
      if ((a.z < 225 && b.z >= 225) || (b.z < 225 && a.z >= 225)) {
        const x = a.x + (b.x - a.x) * (225 - a.z) / (b.z - a.z);
        assert.ok(Math.abs(x - 413.5) < 1.1, `route crosses the pier road outside the marked crossing at x=${x}`);
        cross225 = true;
      }
      if ((a.z < 270 && b.z >= 270) || (b.z < 270 && a.z >= 270)) {
        const x = a.x + (b.x - a.x) * (270 - a.z) / (b.z - a.z);
        assert.ok(Math.abs(x - 413.5) < 1.1, `route crosses the waterfront road outside the marked crossing at x=${x}`);
        cross270 = true;
      }
      const count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
      for (let step = 0; step <= count; step += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
        assert.notEqual(city.groundHeight(x, z), null, `coastal path crosses water at ${x},${z}`);
        assert.ok(isWalkable(x, z, fixed(x, z), city.limit), `coastal path hits an obstacle at ${x},${z}`);
        if (z > 231.6 && z < 261.5) assert.ok(x < 396.85 || x > 413.15, `coastal path follows the road rather than the sidewalk at ${x},${z}`);
      }
    }
    assert.ok(cross270, 'the route did not reach the waterfront crossing');
    if (from === workshop || to === workshop) assert.ok(cross405, 'the route did not use the workshop crossing');
    else assert.ok(cross225, 'the route did not use the pier crossing');
  }
  const route = router.route(workshop, north, 'walk');
  for (const point of [{ x: 413.5, z: 230.5 }, { x: 415.8, z: 234 }, { x: 415.8, z: 239.9 }, { x: 414.5, z: 240.2 }]) {
    const { target } = roadGuidance(point, route.path, { mode: 'walk', areas: walkingNavigationAreas(city.map), start: route.start, end: route.end });
    const count = Math.max(1, Math.ceil(Math.hypot(target.x - point.x, target.z - point.z) / 0.2));
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(point.x, target.x, step / count), z = THREE.MathUtils.lerp(point.z, target.z, step / count);
      assert.ok(isWalkable(x, z, fixed(x, z), city.limit), `guidance points through the palm at ${x},${z}`);
    }
  }
  assert.equal(controls.travelTo(workshop.x, workshop.z), true);
  controls.state.yaw = 0; walkUntil(() => controls.position.z < 230.6);
  controls.state.yaw = -Math.PI / 2; walkUntil(() => controls.position.x > 415.7);
  controls.state.yaw = Math.PI; walkUntil(() => controls.position.z > 240.1);
  controls.state.yaw = Math.PI / 2; walkUntil(() => controls.position.x < 413.6);
  controls.state.yaw = Math.PI; walkUntil(() => controls.position.z > 294.8);
  controls.state.yaw = -Math.PI / 2; walkUntil(() => controls.position.x > 437.4);
  controls.state.yaw = 0; walkUntil(() => controls.position.z < 273.1);
  controls.state.yaw = Math.PI; walkUntil(() => controls.position.z > 294.8);
  controls.state.yaw = Math.PI / 2; walkUntil(() => controls.position.x < 413.6);
  controls.state.yaw = 0; walkUntil(() => controls.position.z < 240.3);
  controls.state.yaw = -Math.PI / 2; walkUntil(() => controls.position.x > 415.7);
  controls.state.yaw = 0; walkUntil(() => controls.position.z < 230.6);
  controls.state.yaw = Math.PI / 2; walkUntil(() => controls.position.x < 382.6);
  controls.state.yaw = Math.PI; walkUntil(() => controls.position.z > 237.2);
});

test('the cafe sea entrance joins the pavement without crossing the pier road away from its crossing', () => {
  const router = createRoadRouter(city), north = { x: 440, z: 230.5 }, south = { x: 440, z: 244.5 };
  for (const [from, to] of [[north, south], [south, north]]) {
    const route = router.route(from, to, 'walk');
    assert.ok(route.ok && route.start.connected && route.end.connected, route.reason);
    assert.ok(route.path.every((point) => Math.abs(point.x - 440) < 0.01 && point.z >= 230.5 && point.z <= 244.5), 'the coastal connection did not follow the pavement');
    for (let z = 230.5; z <= 244.5; z += 0.2) {
      assert.notEqual(city.groundHeight(440, z), null);
      assert.ok(isWalkable(440, z, fixed(440, z), city.limit), `coastal connection blocked at z=${z}`);
    }
  }
  assert.equal(controls.travelTo(north.x, north.z), true);
  controls.state.yaw = Math.PI; walkUntil(() => controls.position.z > 244.4);
  controls.state.yaw = 0; walkUntil(() => controls.position.z < 230.6);
});
