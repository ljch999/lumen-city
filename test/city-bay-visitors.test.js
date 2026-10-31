import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBayVisitors } from '../src/city/bay-visitors.js';
import { createDriving } from '../src/city/driving.js';
import { isWalkable } from '../src/city/navigation.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (value) => ({ width: value.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: () => ({ getContext: () => context }) };
globalThis.window = {};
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
const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
const routes = createBayVisitors(new THREE.Group());
const fixed = (x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
const center = (box) => ({ x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 });

test('visitors have continuous ground between the bridge, research center and coastal paths', () => {
  for (const route of routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i];
    const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.notEqual(city.groundHeight(x, z), null, `visitor route crosses water at ${x}, ${z}`);
      assert.ok(isWalkable(x, z, fixed(x, z), city.limit), `visitor route hits a fixed obstacle at ${x}, ${z}`);
    }
  }
});

test('real visitors use the bridge sidewalk without passing through the rails', () => {
  const player = new THREE.Vector3(560, city.groundHeight(560, -447) + 1.7, -447);
  camera.position.copy(player);
  const seen = new Map();
  let crossing = false;
  for (let tick = 0; tick < 2400 && !crossing; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const { x, z } = center(person);
      if (x < 450 || x > 630 || z < -462 || z > -438) continue;
      assert.ok(z >= -442.5 && z <= -438.3, `visitor left the bridge sidewalk at ${x}, ${z}`);
      assert.notEqual(city.groundHeight(x, z), null);
      assert.ok(isWalkable(x, z, fixed(x, z), city.limit), 'visitor touched a bridge rail');
      const previous = seen.get(person);
      const range = previous && Math.hypot(x - previous.x, z - previous.z) < 0.3 ? previous : { min: x, max: x };
      range.min = Math.min(range.min, x); range.max = Math.max(range.max, x); range.x = x; range.z = z;
      seen.set(person, range);
      if (range.min < 570 && range.max > 620) crossing = true;
    }
  }
  assert.ok(crossing, 'no visitor walked along the bridge sidewalk');
});

test('real visitors enter the research center, pause by the exhibit and leave', () => {
  const player = new THREE.Vector3(825, city.groundHeight(825, -410) + 1.7, -410);
  camera.position.copy(player);
  const reached = new Map(), departed = new Set();
  for (let tick = 0; tick < 3000 && !departed.size; tick += 1) {
    city.update(240 + tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const { x, z } = center(person);
      if (x < 790 || x > 850 || z > -335 || z < -465) continue;
      assert.notEqual(city.groundHeight(x, z), null, 'visitor entered the water');
      assert.ok(isWalkable(x, z, fixed(x, z), city.limit), `visitor entered a wall or exhibit at ${x}, ${z}`);
      if (Math.hypot(x - 825, z + 450) < 0.1) reached.set(person, (reached.get(person) || 0) + 1);
      if (reached.has(person) && z > -435) departed.add(person);
    }
  }
  assert.ok(reached.size, 'no visitor reached the research exhibit');
  assert.ok([...reached.values()].some((ticks) => ticks >= 20), 'visitors did not pause at the exhibit');
  assert.ok(departed.size, 'a visitor could not leave the research center');
});

test('a real visitor enters the coastal center, pauses and returns to the shore path', () => {
  const player = new THREE.Vector3(850, city.groundHeight(850, -310) + 1.7, -310);
  camera.position.copy(player);
  const reached = new Map(), departed = new Set();
  for (let tick = 0; tick < 3000 && !departed.size; tick += 1) {
    city.update(540 + tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const { x, z } = center(person);
      if (x < 850 || x > 890 || z < -310 || z > -290) continue;
      assert.notEqual(city.groundHeight(x, z), null, 'visitor entered the water');
      assert.ok(isWalkable(x, z, fixed(x, z), city.limit), `visitor entered a wall or exhibit at ${x}, ${z}`);
      if (Math.hypot(x - 883, z + 300) < 0.1) reached.set(person, (reached.get(person) || 0) + 1);
      if (reached.has(person) && x < 860) departed.add(person);
    }
  }
  assert.ok(reached.size, 'no visitor reached the coastal center');
  assert.ok([...reached.values()].some((ticks) => ticks >= 20), 'the visitor did not pause inside');
  assert.ok(departed.size, 'the visitor could not leave the coastal center');
});

for (const [name, view, end, departed] of [
  ['east lookout', { x: 975, z: -445 }, { x: 990, z: -450 }, (x) => x < 982],
  ['south shore', { x: 825, z: -290 }, { x: 820, z: -265 }, (_, z) => z < -273],
]) test(`real visitors reach and leave the ${name}`, () => {
  const player = new THREE.Vector3(view.x, city.groundHeight(view.x, view.z) + 1.7, view.z);
  camera.position.copy(player);
  const reached = new Set(), returned = new Set();
  for (let tick = 0; tick < 2600 && !returned.size; tick += 1) {
    city.update(600 + tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const { x, z } = center(person);
      if (Math.hypot(x - view.x, z - view.z) > 140) continue;
      assert.notEqual(city.groundHeight(x, z), null, 'visitor stepped into the sea');
      assert.ok(isWalkable(x, z, fixed(x, z), city.limit), 'visitor intersected a coast fixture');
      if (Math.hypot(x - end.x, z - end.z) < 0.15) reached.add(person);
      if (reached.has(person) && departed(x, z)) returned.add(person);
    }
  }
  assert.ok(reached.size, `no visitor reached the ${name}`);
  assert.ok(returned.size, `a visitor could not leave the ${name}`);
});

test('driving on the bridge avoids a real pedestrian on the sidewalk', () => {
  const drivingScene = new THREE.Scene(), drivingCity = createCity(drivingScene), viewCamera = new THREE.PerspectiveCamera();
  const observer = new THREE.Vector3(560, drivingCity.groundHeight(560, -447) + 1.7, -447);
  viewCamera.position.copy(observer);
  let person, start;
  for (let tick = 0; tick < 600 && !person; tick += 1) {
    drivingCity.update(tick * 0.05, 0.05, observer, viewCamera.position, viewCamera);
    for (const candidate of drivingCity.pedestrianObstacles) {
      const { x, z } = center(candidate), behind = x - 14;
      if (x < 565 || x > 620 || Math.abs(z + 440) > 0.1 || behind < 455) continue;
      if (drivingCity.pedestrianObstacles.some((other) => other !== candidate && Math.hypot(center(other).x - behind, center(other).z + 440) < 5)) continue;
      person = candidate; start = behind; break;
    }
  }
  assert.ok(person, 'no visitor appeared on the bridge sidewalk');
  const car = createDriving(drivingScene, drivingCity, drivingCity.groundHeight);
  car.group.position.set(start, drivingCity.groundHeight(start, -440), -440);
  car.group.rotation.y = -Math.PI / 2;
  const driver = new THREE.Vector3(start, drivingCity.groundHeight(start, -440) + 1.7, -440);
  assert.equal(car.enter(driver).ok, true, 'the player could not enter the bridge vehicle');
  let closest = Infinity, distanceDriven = 0;
  for (let tick = 0; tick < 240; tick += 1) {
    driver.set(car.group.position.x, car.group.position.y + 1.7, car.group.position.z);
    viewCamera.position.copy(driver);
    drivingCity.update(30 + tick * 0.05, 0.05, driver, viewCamera.position, viewCamera, driver, false, 'drive');
    const before = car.group.position.x;
    car.update(0.05, 1, 0, false);
    distanceDriven += Math.abs(car.group.position.x - before);
    for (const other of drivingCity.pedestrianObstacles) {
      const a = car.obstacle, b = other;
      assert.ok(!(a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ), 'the car overlapped a pedestrian');
      closest = Math.min(closest, Math.hypot(center(other).x - car.group.position.x, center(other).z - car.group.position.z));
    }
  }
  assert.ok(distanceDriven > 5 && closest < 5.5, `the vehicle never approached a visitor: driven ${distanceDriven.toFixed(2)}, closest ${closest.toFixed(2)}`);
});
