import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ATLAS_TOWER } from '../src/city/atlas-tower.js';
import { SHELL_STATION, SHELL_NAVIGATION_ROUTES, SHELL_ROOFS, createShellStation, nearShellLocker } from '../src/city/shell-station.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
import { createRoadRouter } from '../src/city/road-routing.js';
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
  camera.position.set(10.5, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 800 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11,
    `walking to ${x}, ${z} was blocked at ${controls.position.toArray()}`);
}
function local(x, z) { return [SHELL_STATION.x - x, SHELL_STATION.z - z]; }
function fixed(city, x, z) {
  return city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
}

test('walk to the locker demonstration and open and close the door within the cabinet collision', () => {
  const { city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·SHELL 储物更衣站入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  walkTo(controls, ...local(0, 3)); walkTo(controls, ...local(-2.2, -4.5));
  assert.ok(nearShellLocker(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(city.shell.group.visible, true);
  const door = city.shell.group.getObjectByName('SHELL demo locker door');
  const colliders = createShellStation().colliders;
  assert.ok(door);
  for (const [message, angle] of [['打开', -Math.PI / 4], ['关闭', 0]]) {
    assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, new RegExp(`${message}.*模拟`)); assert.equal(door.rotation.y, angle);
    city.shell.group.updateMatrixWorld(true);
    door.traverse((part) => {
      if (!part.isMesh) return;
      const vertices = part.geometry.getAttribute('position');
      for (let i = 0; i < vertices.count; i += 1) {
        const point = city.shell.group.worldToLocal(new THREE.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(part.matrixWorld));
        assert.ok(colliders.some((box) => point.x >= box.minX - 0.001 && point.x <= box.maxX + 0.001 &&
          point.z >= box.minZ - 0.001 && point.z <= box.maxZ + 0.001 && point.y >= 0 && point.y <= box.walkMaxY), `door uncovered at ${point.toArray()}`);
      }
    });
  }
  walkTo(controls, SHELL_STATION.entranceX, SHELL_STATION.entranceZ);
});

test('both changing cubicles are reachable from the public aisle', () => {
  const { controls } = fixture(); assert.equal(controls.travelTo(SHELL_STATION.entranceX, SHELL_STATION.entranceZ), true);
  for (const point of [[0, 3], [1.5, 0], [1.5, -1.9], [4.2, -1.9], [4.2, -5.5], [4.2, -1.9],
    [7.5, -1.9], [7.5, -5.5], [7.5, -1.9], [1.5, -1.9], [1.5, 0], [0, 3], [0, 10.25]]) {
    walkTo(controls, ...local(...point));
  }
});

test('changing bays are screened from entrance and public aisle viewpoints', () => {
  const model = createShellStation(); model.group.updateMatrixWorld(true);
  for (const [x, z] of [[0, 9.5], [-3, 5], [0, 3], [1.5, 0], [5, 3], [8, 0.5]]) {
    for (const targetX of [3.6, 6.8]) {
      const origin = new THREE.Vector3(x, 1.7, z), target = new THREE.Vector3(targetX, 1.7, -6);
      const direction = target.clone().sub(origin), ray = new THREE.Raycaster(origin, direction.clone().normalize(), 0, direction.length() - 0.01);
      assert.ok(ray.intersectObject(model.group, true).some(({ object }) => object.material?.color?.getHex() === 0xd8ddd3),
        `changing bay at ${targetX} visible from ${x},${z}`);
    }
  }
});

test('the site preserves neighboring hotel, TIDE, streetlight and palm', () => {
  const { city } = fixture(), record = city.buildings.find((item) => item.type === 'shellStation'), model = createShellStation();
  assert.ok(record); assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [382.5,472.5,Math.PI,1,1,1]);
  model.group.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -10.001 && bounds.max.x <= 10.001 && bounds.min.z >= -10.501 && bounds.max.z <= 10.501 && bounds.max.y <= 7.501);
  assert.ok(city.buildings.some((item) => item.type === 'hotelHarbor' && item.x === 382.5 && item.z === 427.5));
  assert.ok(city.buildings.some((item) => item.type === 'tideGallery' && item.x === 337.5 && item.z === 427.5));
  for (const [x, z, kind] of [[366.15,463.5,'prop'], [395.85,481.5,'streetlight']]) {
    assert.ok(fixed(city, x, z).some((box) => box.kind === kind && box.minX < x && box.maxX > x && box.minZ < z && box.maxZ > z));
  }
});

test('ATLAS and the hotel connect to SHELL across both marked crossings', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city);
  for (const path of SHELL_NAVIGATION_ROUTES) for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `blocked path at ${x},${z}`);
    }
  }
  for (const [from, to, crossings] of [
    [{ x: ATLAS_TOWER.entranceX, z: ATLAS_TOWER.entranceZ }, { x: SHELL_STATION.entranceX, z: SHELL_STATION.entranceZ }, [405,450]],
    [{ x: 382.5, z: 417 }, { x: SHELL_STATION.entranceX, z: SHELL_STATION.entranceZ }, [450]],
  ]) {
    for (const [start, end] of [[from, to], [to, from]]) {
      const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason);
      for (const road of crossings) assert.ok(route.path.some(({ x, z }) => Math.abs(x - 396.5) < 0.15 && Math.abs(z - road) <= 7), `route missed crossing ${road}`);
      assert.equal(controls.travelTo(start.x, start.z), true);
      for (const point of route.path) walkTo(controls, point.x, point.z);
    }
  }
});

test('the sloped roof matches its collision slices and shields the interior and entrance', () => {
  const model = createShellStation(); model.group.updateMatrixWorld(true);
  for (const x of [-8, -4, 0, 4, 8]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 12, 0), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
    const [wx, wz] = local(x, 0), roof = SHELL_ROOFS.find((box) => wx > box.minX && wx < box.maxX && wz > box.minZ && wz < box.maxZ);
    assert.ok(hit && roof && hit.point.y >= roof.minY && hit.point.y <= roof.maxY, `roof mismatch at ${x}`);
    const backHit = new THREE.Raycaster(new THREE.Vector3(x, 12, -9.2), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
    assert.ok(backHit && backHit.point.y <= 5.5 + Math.abs(x) * 0.2 + 0.25, `back wall projects above roof at ${x}`);
  }
  const centerWall = model.layerColliders.find((box) => box.minX < 0 && box.maxX > 0 && box.minZ < -9.2 && box.maxZ > -9.2 && box.minY === 4.8);
  assert.ok(centerWall && centerWall.maxY < 5.5, 'back wall collision projects above the roof valley');
  const { city, camera, controls } = fixture(); city.toggleWeather();
  for (const [x, y, z, sheltered] of [[382.5,1.7,472.5,true], [382.5,1.7,462.5,true], [382.5,1.7,460,false]]) {
    camera.position.set(x, y, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain cover at ${x},${y},${z}`);
  }
  assert.equal(controls.toggleFlight(), true); assert.equal(controls.travelTo(382.5,472.5,5.5), true);
  assert.ok(!SHELL_ROOFS.some((roof) => controls.position.x > roof.minX && controls.position.x < roof.maxX && controls.position.z > roof.minZ && controls.position.z < roof.maxZ && controls.position.y > roof.minY && controls.position.y < roof.maxY));
});
