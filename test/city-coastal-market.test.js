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
import { COASTAL_MARKET as site } from '../src/city/coastal-market.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { HOVER_DELIVERY } from '../src/city/hover-delivery.js';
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

test('coastal market preserves its open shop and supports its added display', () => {
  const { city, controls } = fixture();
  const record = city.buildings.find((item) => item.x === site.x && item.z === site.z);
  assert.deepEqual([record.type, record.rotation, record.scaleX, record.scaleZ], ['rowhouseCoastalMarket', Math.PI, 1, 1]);
  assert.ok(cityPlaces(city).some(([name, x, z]) => name.includes('TIDELINE') && x === site.entranceX && z === site.entranceZ));
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  walkTo(controls, site.x - 1.8, site.z - 9.3);
  walkTo(controls, site.x - 1.8, site.z + 6);
  walkTo(controls, site.x - 1.8, site.z - 9.3);
  walkTo(controls, site.entranceX, site.entranceZ);
  const ordinary = createBuilding('rowhouse'), special = createBuilding('rowhouseCoastalMarket');
  assert.equal(ordinary.group.getObjectByName('coastal provisions rack'), undefined);
  const rack = special.group.getObjectByName('coastal provisions rack'); assert.ok(rack);
  special.group.updateMatrixWorld(true);
  const pieces = [];
  rack.traverse((mesh) => { if (mesh.isMesh) pieces.push(mesh); });
  const shelves = pieces.filter((mesh) => mesh.name === 'provisions shelf').map((mesh) => new THREE.Box3().setFromObject(mesh));
  const packages = pieces.filter((mesh) => ['coastal provisions package', 'coastal provisions bottle'].includes(mesh.name));
  assert.equal(packages.length, 15);
  for (const pack of packages) {
    const bounds = new THREE.Box3().setFromObject(pack);
    assert.ok(shelves.some((shelf) => Math.abs(bounds.min.y - shelf.max.y) < 0.0001 && bounds.min.z >= shelf.min.z && bounds.max.z <= shelf.max.z), 'package lacks supporting shelf');
  }
  const bottles = pieces.filter((mesh) => mesh.name === 'coastal provisions bottle');
  const caps = pieces.filter((mesh) => mesh.name === 'coastal bottle cap');
  assert.equal(caps.length, 6);
  for (let i = 0; i < bottles.length; i += 1) {
    const body = new THREE.Box3().setFromObject(bottles[i]), cap = new THREE.Box3().setFromObject(caps[i]);
    assert.ok(Math.abs(body.max.y - cap.min.y) < 0.0001, 'bottle cap is detached');
  }
  const collider = special.colliders.find((box) => box.minX === 2.41); assert.ok(collider);
  for (const mesh of pieces) {
    const bounds = new THREE.Box3().setFromObject(mesh);
    assert.ok(bounds.min.x >= collider.minX - 0.0001 && bounds.max.x <= collider.maxX + 0.0001 && bounds.min.z >= collider.minZ - 0.0001 && bounds.max.z <= collider.maxZ + 0.0001 && bounds.max.y <= collider.flightMaxY + 0.0001, `${mesh.name} exceeds collision`);
    const position = mesh.geometry.getAttribute('position'), vertex = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 1) {
      vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      assert.ok(special.flightLayers.some((box) => vertex.x >= box.minX - 1e-5 && vertex.x <= box.maxX + 1e-5 && vertex.y >= box.minY - 1e-5 && vertex.y <= box.maxY + 1e-5 && vertex.z >= box.minZ - 1e-5 && vertex.z <= box.maxZ + 1e-5), `${mesh.name} lacks flight coverage`);
    }
  }
});

test('coastal market connects HOVER through the actual zebra crossing', () => {
  const { city, controls, scene } = fixture(), router = createRoadRouter(city), marks = [], matrix = new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let i = 0; i < mesh.count; i += 1) { mesh.getMatrixAt(i, matrix); const e = matrix.elements; marks.push({ x: e[12], z: e[14], w: Math.abs(e[0]), d: Math.abs(e[10]) }); }
  });
  assert.ok(marks.some(({ x, z, w, d }) => Math.abs(x - 360) < 5 && Math.abs(z - 770.5) < 0.01 && Math.abs(w - 0.8) < 0.01 && Math.abs(d - 2.2) < 0.01), 'missing crossing at x=360');
  const market = { x: site.entranceX, z: site.entranceZ }, hover = { x: HOVER_DELIVERY.entranceX, z: HOVER_DELIVERY.entranceZ };
  for (const [start, end] of [[market, hover], [hover, market]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason);
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (let i = 1; i < route.path.length; i += 1) {
      const a = route.path[i - 1], b = route.path[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let j = 0; j <= count && count; j += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, j / count), z = THREE.MathUtils.lerp(a.z, b.z, j / count);
        const fixed = city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
        assert.ok(isWalkable(x, z, fixed, city.limit), `route blocked at ${x},${z}`);
        if (Math.abs(x - 360) <= roadWidth(360) / 2 + PLAYER_RADIUS) assert.ok(Math.abs(z - 770.5) + PLAYER_RADIUS <= 1.1 + 1e-6, `outside crossing at ${x},${z}`);
      }
    }
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

test('flying player and third-person camera respect the new provisions rack', () => {
  const { controls, camera } = fixture();
  assert.equal(controls.toggleFlight(), true);
  const rackX = site.x - 2.41;
  controls.position.set(site.x - 1.5, 1.7, site.z + 3.4);
  controls.state.horizontalFlight = true; controls.state.yaw = Math.PI / 2; controls.state.flySpeed = 20;
  key('keydown', 'KeyW'); for (let i = 0; i < 8; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(controls.position.x >= rackX + PLAYER_RADIUS - 0.06, `player crossed the rack: ${controls.position.toArray()}`);

  controls.position.set(site.x - 1.5, 1.7, site.z + 3.4);
  controls.state.view = 'third'; controls.state.yaw = -Math.PI / 2; controls.state.pitch = 0; controls.state.followDistance = 6.5;
  for (let i = 0; i < 25; i += 1) controls.update(0.05);
  assert.ok(camera.position.x >= rackX - 0.02, `camera crossed the rack: ${camera.position.toArray()}`);
});

test('TIDELINE sign has wall-supported backing covered by elevated collision', () => {
  const model = createBuilding('rowhouseCoastalMarket'); model.group.updateMatrixWorld(true);
  const sign = model.group.getObjectByName('tideline sign');
  const backing = model.group.getObjectByName('tideline sign backing');
  assert.ok(sign && backing, 'shop sign has no backing');
  const face = new THREE.Box3().setFromObject(sign), support = new THREE.Box3().setFromObject(backing);
  const wall = new THREE.Box3().setFromObject(sign.parent.getObjectByName('building shell'));
  assert.ok(support.intersectsBox(wall), 'sign backing is not fixed to the building');
  assert.ok(face.min.x >= support.min.x && face.max.x <= support.max.x && face.min.y >= support.min.y - 1e-5 && face.max.y <= support.max.y + 1e-5, 'backing does not support the full sign');
  assert.ok(face.min.z - support.max.z > 0 && face.min.z - support.max.z <= 0.015, 'sign is detached from backing');
  assert.ok(model.layerColliders.some((box) => box.minX <= support.min.x + 1e-5 && box.maxX >= support.max.x - 1e-5 && box.minY <= support.min.y + 1e-5 && box.maxY >= support.max.y - 1e-5 && box.minZ <= support.min.z + 1e-5 && box.maxZ >= support.max.z - 1e-5), 'sign backing lacks elevated collision');
  const { city } = fixture();
  const record = city.buildings.find((item) => item.x === site.x && item.z === site.z);
  const x = site.x, z = site.z - 8.78 * record.scaleZ, y = 4.16 * record.scaleY;
  assert.ok(city.nearbyLayerObstacles(x, z, y - 0.01, y + 0.01).some((box) =>
    box.minX <= x && box.maxX >= x && box.minZ <= z && box.maxZ >= z &&
    Math.abs(box.maxX - box.minX - 5.2 * record.scaleX) < 1e-4 && Math.abs(box.maxZ - box.minZ - 0.17 * record.scaleZ) < 1e-4), 'rotated sign backing is missing from the city collision index');
});

