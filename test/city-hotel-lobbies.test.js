import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBuilding } from '../src/city/buildings.js';
import { createBuildingProxy } from '../src/city/building-proxies.js';
import { createShopLighting } from '../src/city/shop-lighting.js';
import { isWalkable } from '../src/city/navigation.js';
import { createControls } from '../src/city/controls.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();

const types = ['hotel', 'hotelHarbor', 'hotelPark'];
const noop = () => {};
class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  requestPointerLock() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
globalThis.window = new Surface();
window.innerHeight = 800;
globalThis.matchMedia = () => ({ matches: false });
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};

test('hotel lobbies have open entrances and solid furnishings while staying in their plot', () => {
  for (const type of types) {
    const model = createBuilding(type);
    model.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model.group);
    assert.ok(bounds.min.x >= -model.width / 2 && bounds.max.x <= model.width / 2, `${type} exceeds its plot width`);
    assert.ok(bounds.min.z >= -model.depth / 2 && bounds.max.z <= model.depth / 2, `${type} exceeds its plot depth`);
    assert.ok(bounds.max.y <= model.height, `${type} exceeds its model height`);
    for (let z = 12; z >= -8; z -= 0.05) assert.ok(isWalkable(0, z, model.colliders, 100), `${type} entrance blocked at ${z.toFixed(2)}`);
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObject(model.group, true)[0];
    assert.ok(hit && hit.distance > 20, `${type} entrance is visually closed`);
    for (const name of ['hotel reception desk', 'hotel lounge seat', 'hotel lounge table']) {
      const item = model.group.getObjectByName(name);
      const point = item.getWorldPosition(new THREE.Vector3());
      assert.equal(isWalkable(point.x, point.z, model.colliders, 100), false, `${type} ${name} has no collision`);
    }
    const record = { type, width: model.width, height: model.height, depth: model.depth };
    const proxy = createBuildingProxy(record);
    assert.ok(proxy && proxy.length > 0, `${type} lacks its far model`);
    for (const part of proxy) {
      assert.ok(Math.abs(part.x) + part.w / 2 <= model.width / 2 + 0.001, `${type} far model exceeds its width`);
      assert.ok(Math.abs(part.z) + part.d / 2 <= model.depth / 2 + 0.001, `${type} far model exceeds its depth`);
      assert.ok(part.y + part.h / 2 <= model.height + 0.001, `${type} far model exceeds its height`);
    }
  }
});

test('all hotel styles use one pooled lobby light that turns off outside', () => {
  const scene = new THREE.Scene();
  const records = types.map((type, i) => ({ type, x: i * 40, z: 0, rotation: i === 1 ? Math.PI : 0, scaleX: 1, scaleY: 1, scaleZ: 1 }));
  const update = createShopLighting(scene, records);
  const lights = scene.children.filter((object) => object.isPointLight);
  assert.equal(lights.length, 1);
  for (const record of records) {
    update({ x: record.x, y: 1.7, z: record.z });
    assert.ok(lights[0].visible);
    assert.equal(lights[0].position.x, record.x);
  }
  update({ x: 1000, y: 1.7, z: 1000 });
  assert.equal(lights[0].visible, false);
});

test('hotel entrances connect to real sidewalks and preserve nearby transit shelters', async () => {
  const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
    import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
  ]);
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const city = createCity(new THREE.Scene());
  const records = city.buildings.filter((record) => types.includes(record.type));
  assert.ok(records.length > 100);
  assert.ok(types.every((type) => records.some((record) => record.type === type)));
  assert.ok(records.some((record) => record.rotation === Math.PI) && records.some((record) => record.rotation === 0));
  const stops = city.obstacles.filter((item) => item.kind === 'transit-stop');
  for (const record of records) {
    const direction = record.rotation === 0 ? 1 : -1;
    for (let localZ = 20; localZ >= -8; localZ -= 0.1) {
      const x = record.x, z = record.z + direction * localZ * record.scaleZ;
      const fixed = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
      assert.ok(isWalkable(x, z, fixed, city.limit), `${record.type} approach blocked at ${record.x},${record.z}, local ${localZ.toFixed(1)}`);
      assert.notEqual(city.groundHeight(x, z), null);
    }
    const entry = record.entrancePassages[0];
    for (const stop of stops) assert.ok(stop.maxX <= entry.minX || stop.minX >= entry.maxX || stop.maxZ <= entry.minZ || stop.minZ >= entry.maxZ,
      `transit stop blocks ${record.type} at ${record.x},${record.z}`);
  }
});

test('flight lands outside the solid upper hotel and third-person cameras stay under lobby ceilings', async () => {
  const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
    import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
  ]);
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene);
  const records = city.buildings.filter((record) => types.includes(record.type));
  const camera = new THREE.PerspectiveCamera(), start = new Surface();
  camera.position.set(0, 1.7, 0);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  for (const type of types) for (const rotation of [0, Math.PI]) {
    const record = records.find((item) => item.type === type && item.rotation === rotation && item.scaleX === 1);
    assert.ok(record, `${type} is missing for rotation ${rotation}`);
    controls.position.set(record.x, 1.7, record.z);
    controls.state.pitch = -1.2;
    controls.update(0.1);
    assert.ok(camera.position.y <= 4.7 * record.scaleY, `${type} third-person camera escaped through its ceiling`);
    assert.equal(city.walkSurface(record.x, record.z, 0), 0);
    assert.equal(city.walkSurface(record.x, record.z, 50), null, `${type} accepts a high landing beneath the roof`);
    const direction = rotation === 0 ? 1 : -1;
    const canopyZ = record.z + direction * 10.1 * record.scaleZ;
    assert.equal(city.walkSurface(record.x, canopyZ, 10), null, `${type} accepts a high landing beneath its canopy`);
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(record.x, 60, record.z);
    assert.equal(controls.toggleFlight(), true, `${type} has no safe landing nearby`);
    const x = Math.abs((controls.position.x - record.x) / record.scaleX);
    const z = Math.abs((controls.position.z - record.z) / record.scaleZ);
    assert.ok(x > 10.1 || z > 9.5 || controls.position.y - 1.7 >= 4.7 * record.scaleY,
      `${type} landed below its roof`);
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(record.x + 30, 10, record.z);
    assert.equal(controls.travelTo(record.x, record.z), true);
    assert.ok(Math.abs((controls.position.x - record.x) / record.scaleX) > 9.1 ||
      Math.abs((controls.position.z - record.z) / record.scaleZ) > 8.1, `${type} map travel entered its solid tower`);
    assert.equal(controls.toggleObservation(), true);
    camera.position.set(record.x, 10, record.z);
    assert.equal(controls.travelToObservation(), true);
    assert.ok(Math.abs((controls.position.x - record.x) / record.scaleX) > 9.1 ||
      Math.abs((controls.position.z - record.z) / record.scaleZ) > 8.1, `${type} observer travel entered its solid tower`);
    assert.equal(controls.toggleFlight(), true);
  }
});

test('hotel flight travel clears low furnishings while their walking collisions remain solid', async () => {
  const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
    import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
  ]);
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface();
  camera.position.set(0, 1.7, 0);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  assert.equal(controls.toggleFlight(), true);
  for (const type of types) for (const rotation of [0, Math.PI]) {
    const choices = city.buildings.filter((record) => record.type === type && record.rotation === rotation && record.scaleX === 1)
      .sort((a, b) => a.scaleY - b.scaleY);
    assert.ok(choices.length);
    for (const record of [choices[0], choices[choices.length - 1]]) {
      const direction = rotation === 0 ? 1 : -1, deskX = type === 'hotelHarbor' ? 5.8 : -5.8;
      for (const [name, localX, localZ] of [['desk', deskX, -4.8], ['seat', -deskX, -1], ['table', -deskX, 0.65], ['plant', 8.8, 7.1]]) {
        const x = record.x + direction * localX * record.scaleX, z = record.z + direction * localZ * record.scaleZ;
        controls.position.set(record.x + direction * 20, 3.9 * record.scaleY, record.z);
        assert.equal(controls.travelTo(x, z), true);
        assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 1e-6, `${type} ${name} blocked air above it`);
        assert.equal(controls.toggleFlight(), true, `${type} ${name} prevented a safe landing`);
        assert.ok(isWalkable(controls.position.x, controls.position.z, city.nearbyObstacles(controls.position.x, controls.position.z), city.limit),
          `${type} landed inside ${name}`);
        assert.equal(controls.toggleFlight(), true);
        controls.position.set(record.x + direction * 20, 1.8, record.z);
        assert.equal(controls.travelTo(x, z), true);
        assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) > 0.3, `${type} flew into ${name}`);
      }
    }
  }
});

test('hotel flight travel respects visible upper details without filling open balcony or roof air', async () => {
  const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
    import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
  ]);
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface();
  camera.position.set(0, 1.7, 0);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  assert.equal(controls.toggleFlight(), true);
  for (const type of types) for (const rotation of [0, Math.PI]) {
    const choices = city.buildings.filter((record) => record.type === type && record.rotation === rotation && record.scaleX === 1)
      .sort((a, b) => a.scaleY - b.scaleY);
    assert.ok(choices.length);
    for (const record of [choices[0], choices[choices.length - 1]]) {
      const direction = rotation === 0 ? 1 : -1;
      const samples = [
        ['roof equipment', -5.5, -4.4, 43 * record.scaleY + 1.8, false],
        ['roof sign', 0, 8.2, 43 * record.scaleY + 1.8, false],
        ['open roof', 0, 2, 43 * record.scaleY + 1.8, true],
        ['side fin', 9.7, -6.4, 10 * record.scaleY, false],
      ];
      if (type === 'hotelHarbor') samples.push(
        ['balcony upright', 5.5, -9.2, 9 * record.scaleY, false],
        ['open balcony', 4.6, -8.75, 8.24 * record.scaleY + 1.85, true],
      );
      if (type === 'hotelPark') samples.push(['planted ledge', 0, -8.7, 9 * record.scaleY, false]);
      for (const [name, localX, localZ, eye, open] of samples) {
        const x = record.x + direction * localX * record.scaleX, z = record.z + direction * localZ * record.scaleZ;
        controls.position.set(record.x + direction * 20, eye, record.z);
        assert.equal(controls.travelTo(x, z), true, `${type} ${name} has no nearby flight position`);
        const displacement = Math.hypot(controls.position.x - x, controls.position.z - z);
        assert.ok(open ? displacement < 1e-6 : displacement > 0.001, `${type} ${name} moved ${displacement.toFixed(3)} m`);
      }
    }
  }
});

test('hotel window sills block placement while the curved spaces between them stay open', async () => {
  const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
    import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
  ]);
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface();
  camera.position.set(0, 1.7, 0);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  assert.equal(controls.toggleFlight(), true);
  for (const type of types) for (const rotation of [0, Math.PI]) {
    const choices = city.buildings.filter((record) => record.type === type && record.rotation === rotation && record.scaleX === 1)
      .sort((a, b) => a.scaleY - b.scaleY);
    assert.ok(choices.length);
    for (const record of new Set([choices[0], choices[choices.length - 1]])) {
      const direction = rotation === 0 ? 1 : -1;
      const frontX = type === 'hotelHarbor' ? 1.4 : type === 'hotelPark' ? 2.4 : 7.2;
      const samples = [];
      for (const side of [-1, 1]) {
        samples.push(['front sill', frontX, side * 8.6, 11.713 * record.scaleY + 1, false]);
        samples.push(['side sill', side * 9.6, 1.2333333333, 11.713 * record.scaleY + 1, false]);
        if (type === 'hotelHarbor') for (const x of [-5.6, 5.6]) {
          samples.push(['between sills', x, side * 8.65, 8.24 * record.scaleY + 1.85, true]);
        }
      }
      for (const [name, localX, localZ, eye, open] of samples) {
        const x = record.x + direction * localX * record.scaleX, z = record.z + direction * localZ * record.scaleZ;
        controls.position.set(record.x + direction * 20, eye, record.z);
        assert.equal(controls.travelTo(x, z), true, `${type} ${name} has no nearby flight position`);
        const displacement = Math.hypot(controls.position.x - x, controls.position.z - z);
        assert.ok(open ? displacement < 1e-6 : displacement > 0.01, `${type} ${name} moved ${displacement.toFixed(3)} m`);
      }
    }
  }
});

test('ordinary hotel roofs and canopies keep real rainfall outside at both street orientations', async () => {
  const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
    import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
  ]);
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
  const records = city.buildings.filter((record) => types.includes(record.type));
  const samples = new Set();
  for (const type of types) for (const rotation of [0, Math.PI]) {
    const choices = records.filter((record) => record.type === type && record.rotation === rotation).sort((a, b) => a.scaleY - b.scaleY);
    assert.ok(choices.length, `missing ${type} at rotation ${rotation}`);
    samples.add(choices[0]); samples.add(choices[choices.length - 1]);
  }
  const narrow = records.find((record) => record.scaleX !== 1 || record.scaleZ !== 1);
  if (narrow) samples.add(narrow);
  const rain = scene.getObjectByName('city rainfall');
  city.toggleWeather();
  let time = 0;
  for (const record of samples) {
    const direction = record.rotation === 0 ? 1 : -1;
    const halfWidth = record.type === 'hotelHarbor' ? 5.3 : record.type === 'hotelPark' ? 4.4 : 3.7;
    const point = (x, y, z) => camera.position.set(record.x + direction * x * record.scaleX, y, record.z + direction * z * record.scaleZ);
    const update = (delta = 0.1) => { time += delta; city.update(time, delta, camera.position, camera.position, camera); scene.updateMatrixWorld(true); };
    point(0, 1.7, 10.12);
    let canopyDrops = 0, lobbyDrops = 0, outdoorDrops = 0;
    for (let frame = 0; frame < 30; frame += 1) {
      update();
      const vertices = rain.geometry.getAttribute('position');
      for (let i = 0; i < vertices.count; i += 2) {
        const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
        const localX = direction * (x - record.x) / record.scaleX, localZ = direction * (z - record.z) / record.scaleZ;
        const length = Math.hypot(vertices.getX(i + 1) - x, vertices.getY(i + 1) - y, vertices.getZ(i + 1) - z);
        if (y < 0 || y >= 3.7 * record.scaleY || Math.abs(localX) >= halfWidth - 0.1) continue;
        if (localZ > 9.65 && localZ < 10.6) { canopyDrops += 1; assert.ok(length < 1e-5, `${record.type} rain leaked through its canopy`); }
        if (localZ > 8.5 && localZ < 9.2) { lobbyDrops += 1; assert.ok(length < 1e-5, `${record.type} rain leaked through its lobby roof`); }
        if (localZ > 10.85 && localZ < 11.6 && length > 0.1) outdoorDrops += 1;
      }
    }
    assert.ok(city.underRainRoof && rain.visible && canopyDrops > 0 && lobbyDrops > 0 && outdoorDrops > 0,
      `${record.type} canopy did not shelter the camera and rain while leaving the street exposed`);
    point(halfWidth - 0.2, 1.7, 10.12); update(0.5);
    assert.equal(city.underRainRoof, true, `${record.type} canopy edge is not sheltered`);
    point(0, 1.7, 11.5); update(0.5);
    assert.equal(city.underRainRoof, false, `${record.type} shelters the open street beyond its canopy`);
    point(0, 4.01 * record.scaleY + 0.3, 10.12); update(0.5);
    assert.equal(city.underRainRoof, false, `${record.type} shelters air above its canopy`);
    point(0, 1.7, 0); update(0.5);
    assert.equal(city.underRainRoof, true, `${record.type} lobby is not sheltered`);
    point(0, 20 * record.scaleY, 0); update(0.5);
    assert.equal(city.underRainRoof, true, `${record.type} upper tower is not sheltered`);
    point(0, 50 * record.scaleY, 0); update(0.5);
    assert.equal(city.underRainRoof, false, `${record.type} shelters air above its roof`);
  }
});

test('hotel guest routes connect the actual sidewalks to clear reception areas', async () => {
  const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }, { BLOCK_SIZE, roadWidth }] = await Promise.all([
    import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'), import('../src/city/districts.js'),
  ]);
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const city = createCity(new THREE.Scene());
  const records = city.buildings.filter((record) => types.includes(record.type));
  for (const record of records) {
    const direction = record.rotation === 0 ? 1 : -1;
    const points = createBuilding(record.type).routes[0].points.map((point) => ({
      x: record.x + direction * point.x * record.scaleX, z: record.z + direction * point.z * record.scaleZ,
    }));
    points[0].z = record.z + direction * (BLOCK_SIZE / 2 - roadWidth(record.z + direction * BLOCK_SIZE / 2) / 2 - 1.35);
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1], b = points[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let step = 0; step <= steps; step += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, step / steps), z = THREE.MathUtils.lerp(a.z, b.z, step / steps);
        const fixed = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle' && box.kind !== 'player-vehicle' && box.kind !== 'pedestrian');
        assert.ok(isWalkable(x, z, fixed, city.limit), `${record.type} guest path blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
        assert.notEqual(city.groundHeight(x, z), null);
      }
    }
  }
});

test('a hotel guest walks in from the sidewalk, pauses at reception and leaves', async () => {
  const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
    import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
  ]);
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene);
  const record = city.buildings.find((item) => item.type === 'hotelHarbor' && item.x === -427.5 && item.z === 22.5);
  assert.ok(record);
  const direction = record.rotation === 0 ? 1 : -1;
  const player = new THREE.Vector3(record.x + 14, 1.7, record.z + direction * 10);
  const camera = new THREE.PerspectiveCamera(); camera.position.copy(player);
  const outside = new Set(), entered = new Set();
  let guest = null, dwell = 0, departed = false;
  for (let tick = 0; tick < 6000 && !departed; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = direction * ((person.minX + person.maxX) / 2 - record.x) / record.scaleX;
      const z = direction * ((person.minZ + person.maxZ) / 2 - record.z) / record.scaleZ;
      if (Math.abs(x) < 0.5 && z > 11.2 && z < 15) outside.add(person);
      if (outside.has(person) && Math.abs(x) < 0.5 && z < 8.9 && z > 6) entered.add(person);
      if (entered.has(person) && Math.hypot(x - 5.8, z + 3.65) < 0.08) { guest = person; dwell += 1; }
      if (guest === person && dwell >= 20 && z > 11.2) departed = true;
    }
  }
  assert.ok(guest && dwell >= 20 && departed, 'no guest completed the reception visit and returned outside');
});
