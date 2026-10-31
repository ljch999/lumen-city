import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LUME_SALON, LUME_NAVIGATION_ROUTES, createLumeSalon, nearLumeWash } from '../src/city/lume-salon.js';
import { VOLT_CENTER } from '../src/city/volt-center.js';
import { PLAYER_RADIUS, isWalkable } from '../src/city/navigation.js';
import { createControls } from '../src/city/controls.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { cityPlaces } from '../src/city/city-places.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true),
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
  camera.position.set(LUME_SALON.x - 3, 6, LUME_SALON.z - 18); camera.lookAt(LUME_SALON.x, 1, LUME_SALON.z);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 1000 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `walking to ${x},${z} blocked at ${controls.position.toArray()}`);
}
const local = (x, z) => [LUME_SALON.x - x, LUME_SALON.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

test('the map entrance leads to the wash station and the real control toggles the water', () => {
  const { city, camera, controls } = fixture(), place = cityPlaces(city).find(([name]) => name === '滨海·LUME 理发工作室入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  for (const point of [[0, 7], [3.75, 7], [3.75, -1.4]]) walkTo(controls, ...local(...point));
  assert.ok(nearLumeWash(controls.position));
  camera.position.copy(controls.position); camera.lookAt(LUME_SALON.x, 2, LUME_SALON.z);
  city.update(0, 0.1, controls.position, camera.position, camera);
  assert.equal(city.lume.group.visible, false);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /开启/);
  city.update(0.1, 0.1, controls.position, camera.position, camera);
  assert.equal(city.lume.group.visible, true);
  const stream = city.lume.group.getObjectByName('LUME water stream'), surface = city.lume.group.getObjectByName('LUME water surface');
  assert.ok(stream.position.y - stream.scale.y / 2 <= surface.position.y + surface.scale.y / 2, 'water stream does not reach the basin surface');
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /关闭/);
  city.update(0.2, 0.1, controls.position, camera.position, camera);
  assert.equal(city.lume.group.visible, false);
  for (const point of [[3.75, 7], [0, 7], [0, 10.25]]) walkTo(controls, ...local(...point));
});

test('the salon and VOLT are connected both ways by the marked crossing without static obstructions', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city);
  function inspect(path) {
    for (let index = 1; index < path.length; index += 1) {
      const a = path[index - 1], b = path[index], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let i = 0; i <= steps && steps; i += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, i / steps), z = THREE.MathUtils.lerp(a.z, b.z, i / steps);
        assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `static obstacle at ${x},${z}`);
        if (Math.abs(x - 315) <= 5 + PLAYER_RADIUS) assert.ok(Math.abs(z - 860.5) + PLAYER_RADIUS <= 1.1 + 1e-6, `unmarked crossing at ${x},${z}`);
      }
    }
  }
  for (const path of LUME_NAVIGATION_ROUTES) inspect(path);
  const salon = { x: LUME_SALON.entranceX, z: LUME_SALON.entranceZ }, volt = { x: VOLT_CENTER.entranceX, z: VOLT_CENTER.entranceZ };
  for (const [start, end] of [[salon, volt], [volt, salon]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason); inspect(route.path);
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

test('the doorway is open while visible facade, furnishings and roof have collision', () => {
  const model = createLumeSalon(), { city } = fixture(); model.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -10.001 && bounds.max.x <= 10.001 && bounds.min.z >= -10.501 && bounds.max.z <= 10.501 && bounds.max.y <= model.height + 0.001);
  const door = new THREE.Raycaster(new THREE.Vector3(0, 2, 10.5), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true);
  assert.ok(!door.some((hit) => hit.point.z > 9 && hit.point.z < 9.4));
  assert.ok(isWalkable(...local(0, 9.2), fixed(city, ...local(0, 9.2)), city.limit));
  for (const [origin, direction] of [
    [[5, 2, 10.5], [0, 0, -1]], [[0, 4.1, 10.5], [0, 0, -1]], [[10, 2, 1], [-1, 0, 0]],
    [[-10, 2, 1], [1, 0, 0]], [[0, 2, -10], [0, 0, 1]], [[-5, 1, 0], [0, 0, -1]],
    [[0, 7.4, 10.5], [0, 0, -1]], [[0, 14, 0], [0, -1, 0]],
  ]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction)).intersectObject(model.group, true)[0];
    assert.ok(hit, `missing model geometry at ${origin}`);
    const [x, z] = local(hit.point.x, hit.point.z), y = hit.point.y;
    const boxes = [...city.nearbyObstacles(x, z), ...city.nearbyLayerObstacles(x, z, y - 0.02, y + 0.02)];
    assert.ok(boxes.some((box) => box.kind === 'building' && x >= box.minX - 0.001 && x <= box.maxX + 0.001 &&
      z >= box.minZ - 0.001 && z <= box.maxZ + 0.001 && y >= (box.minY ?? -Infinity) - 0.001 &&
      y <= (box.maxY ?? box.flightMaxY ?? Infinity) + 0.001), `visible geometry has no collision at ${hit.point.toArray()}`);
  }
  assert.ok(model.group.getObjectByName('LUME wash basin'));
  for (const x of [-5, -1, 3]) {
    const seat = model.group.getObjectByName(`LUME styling seat ${x}`), back = model.group.getObjectByName(`LUME styling back ${x}`);
    const base = model.group.getObjectByName(`LUME styling base ${x}`), lift = model.group.getObjectByName(`LUME styling lift ${x}`);
    const footrest = model.group.getObjectByName(`LUME styling footrest ${x}`);
    assert.ok(new THREE.Box3().setFromObject(seat).intersectsBox(new THREE.Box3().setFromObject(back)), 'styling chair back is detached');
    assert.ok(new THREE.Box3().setFromObject(lift).intersectsBox(new THREE.Box3().setFromObject(base)) &&
      new THREE.Box3().setFromObject(lift).intersectsBox(new THREE.Box3().setFromObject(seat)), 'styling seat is detached from its base');
    for (const dx of [-0.35, 0.35]) {
      const rail = model.group.getObjectByName(`LUME styling rail ${x} ${dx}`), railBounds = new THREE.Box3().setFromObject(rail);
      const hit = new THREE.Raycaster(new THREE.Vector3(x + dx, 0.12, -4.55), new THREE.Vector3(0, 0, -1)).intersectObject(base)[0];
      assert.ok(hit && hit.point.z >= railBounds.min.z && railBounds.intersectsBox(new THREE.Box3().setFromObject(footrest)), 'footrest is detached from its base');
    }
    assert.ok(back.position.z > seat.position.z, 'styling chair faces away from its mirror');
  }
  const washSeat = model.group.getObjectByName('LUME wash seat'), washBack = model.group.getObjectByName('LUME wash back');
  const headrest = model.group.getObjectByName('LUME wash headrest');
  const washBase = model.group.getObjectByName('LUME wash base'), washLift = model.group.getObjectByName('LUME wash lift');
  const backBounds = new THREE.Box3().setFromObject(washBack);
  assert.ok(backBounds.intersectsBox(new THREE.Box3().setFromObject(washSeat)) && backBounds.intersectsBox(new THREE.Box3().setFromObject(headrest)), 'wash chair has a detached seat or headrest');
  assert.ok(new THREE.Box3().setFromObject(washLift).intersectsBox(new THREE.Box3().setFromObject(washBase)) &&
    new THREE.Box3().setFromObject(washLift).intersectsBox(new THREE.Box3().setFromObject(washSeat)), 'wash chair is detached from its base');
  assert.ok(washBack.localToWorld(new THREE.Vector3(0, 0.5, 0)).z < washBack.localToWorld(new THREE.Vector3(0, -0.5, 0)).z, 'wash chair does not recline toward the basin');
  const basin = model.group.getObjectByName('LUME wash basin'), counter = model.group.getObjectByName('LUME wash countertop');
  const stem = model.group.getObjectByName('LUME faucet stem'), arm = model.group.getObjectByName('LUME faucet arm'), nozzle = model.group.getObjectByName('LUME faucet nozzle');
  const basinSupport = new THREE.Raycaster(new THREE.Vector3(6.08, 1.08, -1.393), new THREE.Vector3(0, 1, 0)).intersectObject(basin)[0];
  assert.ok(basinSupport && basinSupport.point.y <= new THREE.Box3().setFromObject(counter).max.y, 'basin does not touch its counter');
  assert.ok(new THREE.Box3().setFromObject(stem).intersectsBox(new THREE.Box3().setFromObject(counter)) &&
    new THREE.Box3().setFromObject(stem).intersectsBox(new THREE.Box3().setFromObject(arm)) &&
    new THREE.Box3().setFromObject(arm).intersectsBox(new THREE.Box3().setFromObject(nozzle)), 'faucet has a detached part');
  assert.ok(city.buildings.some((item) => item.type === 'voltCenter' && item.x === VOLT_CENTER.x && item.z === VOLT_CENTER.z));
});

test('visible windows, mirrors and storefront sign do not overlap their backing surfaces', () => {
  const model = createLumeSalon(); model.group.updateMatrixWorld(true);
  for (const [origin, direction] of [
    [[5.65, 2, 11], [0, 0, -1]], [[-6, 7.4, 11], [0, 0, -1]],
    [[0.6, 4.12, 11], [0, 0, -1]], [[-1, 2.35, -7.8], [0, 0, -1]],
  ]) {
    const hits = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction)).intersectObject(model.group, true);
    const surfaces = [];
    for (const hit of hits) if (!surfaces.some((seen) => seen.object === hit.object && seen.instanceId === hit.instanceId && Math.abs(seen.distance - hit.distance) < 0.0001)) surfaces.push(hit);
    assert.ok(surfaces.length >= 2 && surfaces[1].distance - surfaces[0].distance > 0.005, `surfaces overlap at ${origin}`);
  }
});

test('the far building proxy hides when the detailed salon is visible', () => {
  const { city, camera } = fixture(), record = city.buildings.find((item) => item.type === 'lumeSalon'), matrix = new THREE.Matrix4();
  function proxyHeights(x, z) {
    camera.position.set(x, 4, z); camera.lookAt(record.x, 5, record.z); camera.updateMatrixWorld();
    city.update(0, 0.05, camera.position, camera.position, camera);
    return record.proxyParts.map((part) => { part.proxy.getMatrixAt(part.index, matrix); return matrix.elements[13]; });
  }
  assert.ok(proxyHeights(record.x, record.z + 20).every((y) => y < -900), 'far proxy overlaps the detailed salon');
  assert.ok(proxyHeights(10.5, 35).every((y) => y > 0), 'far proxy is missing');
});

test('the canopy shelters rain and flying enters the door but stops at the facade and roof', () => {
  const { city, camera, controls } = fixture(), site = LUME_SALON; city.toggleWeather();
  for (const [x, y, z, sheltered] of [[site.x, 1.7, site.z, true], [site.x, 1.7, site.z - 9.72, true], [site.x, 1.7, site.z - 12, false]]) {
    camera.position.set(x, y, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `rain shelter at ${x},${y},${z}`);
  }
  assert.equal(controls.toggleFlight(), true);
  function flyIn(localX) {
    const [x, z] = local(localX, 12); assert.equal(controls.travelTo(x, z, 2.5), true);
    controls.state.yaw = Math.PI; key('keydown', 'KeyW');
    for (let tick = 0; tick < 150; tick += 1) { controls.state.yaw = Math.PI; controls.update(0.02); }
    key('keyup', 'KeyW'); return controls.position.z;
  }
  assert.ok(flyIn(0) > site.z - 7, 'flight could not pass the doorway');
  assert.ok(flyIn(5.7) < site.z - 9.2 - PLAYER_RADIUS + 0.02, 'flight crossed the front glazing');
  assert.equal(controls.travelTo(site.x, site.z, 8), true);
  assert.ok(Math.hypot(controls.position.x - site.x, controls.position.z - site.z) > 0.01, 'flight entered the closed upper storey');
  assert.equal(controls.travelTo(site.x, site.z, 15), true);
  controls.state.flySpeed = 120; controls.setVertical(-1); controls.update(0.05); controls.update(0.05); controls.setVertical(0);
  assert.ok(controls.position.y > 10.2, `flight crossed the upper roof at ${controls.position.y}`);
});

test('pedestrians and street furniture remain clear of the new frontage', () => {
  const { city, camera, controls } = fixture(), site = LUME_SALON;
  controls.position.set(site.x, 1.7, site.z - 12.5); camera.position.set(site.x - 3, 6, site.z - 18); camera.lookAt(site.x, 1, site.z);
  let nearFrames = 0;
  for (let tick = 0; tick < 2400; tick += 1) {
    city.update(tick * 0.1, 0.1, controls.position, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      if (Math.hypot(x - site.x, z - site.z) > 16) continue;
      nearFrames += 1;
      const solids = fixed(city, x, z).filter((box) => box.kind === 'building' && box.minX < site.x + 10.5 && box.maxX > site.x - 10.5 && box.minZ < site.z + 10.7 && box.maxZ > site.z - 10.7);
      assert.ok(!solids.some((box) => overlap(box, person)), `pedestrian intersects the salon at ${x},${z}`);
    }
  }
  assert.ok(nearFrames > 0, 'no pedestrian was observed near the salon');
});
