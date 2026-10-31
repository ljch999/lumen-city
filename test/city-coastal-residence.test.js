import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { preloadTestAvatar } from './character-fixture.js';
import { createBuilding } from '../src/city/buildings.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable, PLAYER_RADIUS } from '../src/city/navigation.js';
import { COASTAL_RESIDENCE as site } from '../src/city/coastal-residence.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { ACCESS_CENTER } from '../src/city/access-center.js';
import { PLUVIA_CENTER } from '../src/city/pluvia-flood-center.js';
import { roadWidth } from '../src/city/districts.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, { get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true) });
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
  const loader = new GLTFLoader(); loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(site.x, 1.7, site.entranceZ);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, controls, camera };
}
function key(type, code) { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event); }
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 1000 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `blocked at ${controls.position.toArray()}`);
}

test('the coastal residence keeps its original entrance and lets a player approach the parcel station', () => {
  const { city, controls } = fixture();
  const record = city.buildings.find((item) => item.x === site.x && item.z === site.z);
  assert.deepEqual([record.type, record.rotation, record.scaleX, record.scaleY, record.scaleZ], ['residentialRiverCoastal', Math.PI, 1, 0.88, 1]);
  assert.ok(cityPlaces(city).some(([name, x, z]) => name.includes('RIVER HOUSE 住宅大堂') && x === site.entranceX && z === site.entranceZ));
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  walkTo(controls, site.x, site.z - 5);
  walkTo(controls, site.x - 7.8, site.z - 2);
  walkTo(controls, site.x, site.z - 5);
  walkTo(controls, site.entranceX, site.entranceZ);
  const x = site.x - 9.43, z = site.z - 1.8;
  assert.equal(isWalkable(x, z, city.nearbyObstacles(x, z), city.limit), false, 'parcel cabinet is not solid');
});

test('parcel lockers are supported, covered by collision and unique to this residence', () => {
  const original = createBuilding('residentialRiver'), model = createBuilding('residentialRiverCoastal');
  assert.equal(original.group.getObjectByName('coastal residence parcel station'), undefined);
  model.group.updateMatrixWorld(true);
  const station = model.group.getObjectByName('coastal residence parcel station'); assert.ok(station);
  const cabinet = station.getObjectByName('parcel cabinet'), bounds = new THREE.Box3().setFromObject(cabinet);
  assert.ok(Math.abs(bounds.min.y) < 1e-6, 'cabinet does not touch the floor');
  const lockerDoors = []; station.traverse((object) => { if (object.name === 'parcel locker door') lockerDoors.push(object); });
  assert.equal(lockerDoors.length, 10);
  const entranceLights = []; model.group.traverse((object) => { if (object.name === 'coastal entrance light') entranceLights.push(object); });
  assert.equal(entranceLights.length, 2);
  for (const light of entranceLights) {
    const lightBounds = new THREE.Box3().setFromObject(light);
    assert.ok(model.colliders.some((box) => box.minX <= lightBounds.min.x && box.maxX >= lightBounds.max.x && box.minZ <= lightBounds.min.z && box.maxZ >= lightBounds.max.z && box.flightMaxY >= lightBounds.max.y), 'entrance light is not covered by the glazing collision');
  }
  const collider = model.colliders.find((box) => box.minX === 8.805); assert.ok(collider);
  station.traverse((object) => {
    if (!object.isMesh || !object.geometry.getAttribute('position')) return;
    const position = object.geometry.getAttribute('position'), point = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
      assert.ok(point.x >= collider.minX - 1e-5 && point.x <= collider.maxX + 1e-5 && point.z >= collider.minZ - 1e-5 && point.z <= collider.maxZ + 1e-5 && point.y <= collider.flightMaxY + 1e-5, `${object.name} escapes cabinet collision`);
    }
  });
});

test('residence route reaches neighbouring places through usable paths', () => {
  const { scene, city, controls } = fixture(), router = createRoadRouter(city), marks = [], matrix = new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let i = 0; i < mesh.count; i += 1) { mesh.getMatrixAt(i, matrix); const e = matrix.elements; marks.push({ x: e[12], z: e[14], w: Math.abs(e[0]), d: Math.abs(e[10]) }); }
  });
  assert.ok(marks.some(({ x, z, w, d }) => Math.abs(x - 45) < 5 && Math.abs(z - 770.5) < 0.01 && Math.abs(w - 0.8) < 0.01 && Math.abs(d - 2.2) < 0.01), 'missing crossing north of residence');
  const a = { x: site.entranceX, z: site.entranceZ };
  for (const b of [ACCESS_CENTER, PLUVIA_CENTER].map(({ entranceX: x, entranceZ: z }) => ({ x, z }))) for (const [start, end] of [[a, b], [b, a]]) {
    const route = router.route(start, end, 'walk');
    assert.equal(route.ok, true, route.reason);
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (let i = 1; i < route.path.length; i += 1) {
      const p = route.path[i - 1], q = route.path[i], steps = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.1);
      for (let j = 0; j <= steps && steps; j += 1) {
        const x = THREE.MathUtils.lerp(p.x, q.x, j / steps), z = THREE.MathUtils.lerp(p.z, q.z, j / steps);
        const fixed = city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
        assert.ok(isWalkable(x, z, fixed, city.limit), `route blocked at ${x},${z}`);
        if (Math.abs(x - 45) <= roadWidth(45) / 2 + PLAYER_RADIUS) assert.ok(Math.min(Math.abs(z - 770.5), Math.abs(z - 818.5)) + PLAYER_RADIUS <= 1.1 + 1e-6, `outside x=45 crossing ${x},${z}`);
        if (Math.abs(z - 810) <= roadWidth(810) / 2 + PLAYER_RADIUS) assert.ok(Math.abs(x - 50.5) + PLAYER_RADIUS <= 1.1 + 1e-6, `outside z=810 crossing ${x},${z}`);
      }
    }
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

test('a flying player is stopped by the parcel cabinet while the approach is clear', () => {
  const { controls } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x - 7.9, 1.8, site.z - 1.8);
  controls.state.yaw = Math.PI / 2; controls.state.pitch = 0;
  controls.state.horizontalFlight = true; controls.state.flySpeed = 30;
  key('keydown', 'KeyW'); for (let i = 0; i < 5; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(controls.position.x >= site.x - 8.805 + PLAYER_RADIUS - 0.06, `flew through cabinet: ${controls.position.toArray()}`);
});

test('third-person flying camera cannot pass through the parcel cabinet', () => {
  const { controls, camera } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x - 7.9, 1.7, site.z - 1.8);
  controls.state.view = 'third'; controls.state.yaw = -Math.PI / 2;
  controls.state.pitch = 0; controls.state.followDistance = 6.5;
  for (let i = 0; i < 25; i += 1) controls.update(0.05);
  const start = new THREE.Vector3(controls.position.x, 1.3, controls.position.z);
  const delta = camera.position.clone().sub(start), length = delta.length();
  const bounds = new THREE.Box3(new THREE.Vector3(site.x - 9.98, 0, site.z - 4), new THREE.Vector3(site.x - 8.805, 2.46 * 0.88, site.z + 0.4));
  const hit = new THREE.Ray(start, delta.clone().normalize()).intersectBox(bounds, new THREE.Vector3());
  assert.ok(!hit || start.distanceTo(hit) >= length - 0.01, `camera segment crossed cabinet: ${camera.position.toArray()}`);
});
