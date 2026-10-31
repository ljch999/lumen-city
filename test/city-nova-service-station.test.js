import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createNovaServiceStation, createNovaServiceProxy, setNovaServiceLighting } from '../src/city/nova-service-station.js';
import { createDriving } from '../src/city/driving.js';
import { isWalkable, movePlayer } from '../src/city/navigation.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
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
const { loadTreeModels } = await import('../src/city/realistic-trees.js');
const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
const { createCity } = await import('../src/city/world.js');
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function sampleRoute(route, visit) {
  for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let j = 0; j <= count; j += 1) visit(THREE.MathUtils.lerp(a.x, b.x, j / count), THREE.MathUtils.lerp(a.z, b.z, j / count));
  }
}

function makeCity() {
  const scene = new THREE.Scene();
  return { scene, city: createCity(scene) };
}

test('the market doorway, fixtures, canopy and distant model have coherent boundaries', () => {
  const station = createNovaServiceStation(), clear = (x, z) => isWalkable(x, z, station.colliders, 100);
  for (const x of [6.6, 7.7, 8.8]) for (let z = 14; z > 2; z -= 0.1) assert.ok(clear(x, z), `market doorway blocked at ${x},${z}`);
  for (let z = 2; z > -5.5; z -= 0.1) assert.ok(clear(7.7, z), `market aisle blocked at ${z}`);
  for (const [x, z] of [[4.35, -3], [10.3, -0.7], [8.5, -7.12], [3.1, 0], [4.6, 4], [-9.2, 0], [-11.45, -7.8]]) assert.equal(clear(x, z), false, `solid station feature missing at ${x},${z}`);
  for (const route of station.routes) sampleRoute(route, (x, z) => assert.ok(clear(x, z), `visitor route blocked at ${x},${z}`));
  station.group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(7.7, 1.6, 13), new THREE.Vector3(0, 0, -1));
  const hit = ray.intersectObject(station.group, true)[0];
  assert.ok(hit && hit.distance > 18, `the market entrance is visually blocked by ${hit?.object.name}`);
  const bounds = new THREE.Box3().setFromObject(station.group);
  assert.ok(bounds.min.x >= -13 && bounds.max.x <= 13 && bounds.min.z >= -13 && bounds.max.z <= 13 && bounds.max.y <= station.height);
  for (const part of createNovaServiceProxy()) assert.ok(Math.abs(part.x) + part.w / 2 <= 13 && Math.abs(part.z) + part.d / 2 <= 13 && part.y + part.h / 2 <= station.height);
  const material = station.group.getObjectByName('Nova station sign').material;
  setNovaServiceLighting(0); const day = material.emissiveIntensity;
  setNovaServiceLighting(1); assert.ok(material.emissiveIntensity > day);
});

test('the complete city keeps the shop reachable and prevents rain beneath its roofs', () => {
  const { scene, city } = makeCity(), station = createNovaServiceStation();
  const records = city.buildings.filter((record) => record.type === 'novaServiceStation');
  assert.equal(records.length, 1);
  const site = records[0]; assert.deepEqual([site.x, site.z], [202.5, -157.5]);
  assert.equal(city.districtAt(site.x, site.z), '星跃汽车服务站');
  assert.ok(site.entrancePassages.some((box) => box.minX <= 210.2 && box.maxX >= 210.2 && box.minZ <= -153.5 && box.maxZ >= -140));
  for (const route of station.routes) sampleRoute(route, (dx, dz) => {
    const x = site.x + dx, z = site.z + dz, fixed = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(x, z, fixed, city.limit), `complete city blocks market route at ${x},${z}`);
    assert.equal(city.groundHeight(x, z), 0);
  });
  const obstacles = city.obstacles.filter((box) => box.kind !== 'vehicle');
  const player = new THREE.Vector3(210.2, 1.7, -143.7);
  movePlayer(player, 0, -15.8, obstacles, city.limit, (x, z) => city.groundHeight(x, z) !== null);
  assert.ok(player.z < -159.4, `player failed to enter the market: ${player.z}`);
  movePlayer(player, 0, 15.8, obstacles, city.limit, (x, z) => city.groundHeight(x, z) !== null);
  assert.ok(player.z > -143.8, `player failed to leave the market: ${player.z}`);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  city.toggleWeather();
  for (const [name, x, z] of [['market', 210.2, -159], ['canopy', 198.2, -157.5]]) {
    player.set(x, 1.7, z); camera.position.copy(player);
    for (let i = 0; i < 25; i += 1) city.update(i * 0.1, 0.1, player, camera.position, camera);
    assert.equal(city.underRainRoof, true, `${name} roof does not shelter the player`);
  }
  const rain = scene.getObjectByName('city rainfall'), vertices = rain.geometry.getAttribute('position');
  let canopyDrops = 0, marketDrops = 0, outsideDrops = 0;
  for (let i = 0; i < vertices.count; i += 2) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const length = Math.hypot(vertices.getX(i + 1) - x, vertices.getY(i + 1) - y, vertices.getZ(i + 1) - z);
    if (x > 192 && x < 202 && z > -165 && z < -150 && y > 0 && y < 4.8) { canopyDrops += 1; assert.ok(length < 1e-5, 'rain appears under the canopy'); }
    else if (x > 206 && x < 214 && z > -165 && z < -154 && y > 0 && y < 4) { marketDrops += 1; assert.ok(length < 1e-5, 'rain appears inside the market'); }
    else if (length > 0.1) outsideDrops += 1;
  }
  assert.ok(rain.visible && canopyDrops > 0 && marketDrops > 0 && outsideDrops > 0);
  player.set(210.2, 1.7, -143.7); camera.position.copy(player); city.update(3, 0.5, player, camera.position, camera);
  assert.equal(city.underRainRoof, false);
  assert.ok(scene.getObjectByName('Nova market light') && scene.getObjectByName('Nova canopy light'));
  const matrix = new THREE.Matrix4(), proxy = site.proxyParts[0];
  proxy.proxy.getMatrixAt(proxy.index, matrix); assert.ok(matrix.elements[13] < -900);
  player.set(500, 1.7, 500); camera.position.copy(player); city.update(4, 0.1, player, camera.position, camera);
  assert.equal(scene.getObjectByName('Nova canopy light'), undefined);
  proxy.proxy.getMatrixAt(proxy.index, matrix); assert.ok(matrix.elements[13] > -1);
});

test('a player car can turn from the southern street, pass the energy island and rejoin the northern street', () => {
  const { scene, city } = makeCity();
  const staticCity = { limit: city.limit, traffic: { vehicles: [] }, pedestrianObstacles: [], get hour() { return city.hour; }, addDynamicObstacle: noop, nearbyObstacles: (x, z) => city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle') };
  const car = createDriving(scene, staticCity, city.groundHeight);
  car.group.position.set(190.5, 0, -138.4); car.group.rotation.y = -Math.PI / 2;
  assert.equal(car.enter({ x: 190.5, y: 1.7, z: -138.4 }).ok, true);
  function driveUntil(predicate, steer = 0) {
    for (let tick = 0; tick < 600; tick += 1) {
      car.update(0.05, car.speed < 4 ? 1 : 0.02, steer, false);
      if (predicate()) return;
    }
    assert.fail(`car stalled at (${car.group.position.x.toFixed(2)}, ${car.group.position.z.toFixed(2)}), heading ${car.heading.toFixed(2)}`);
  }
  driveUntil(() => car.group.position.x >= 193);
  driveUntil(() => car.heading >= -0.02, -1);
  driveUntil(() => car.group.position.z <= -157.3);
  const exit = car.findExit();
  assert.ok(exit, 'a parked driver cannot exit near the energy island');
  const player = new THREE.Vector3(exit.x, exit.y, exit.z), fixed = city.obstacles.filter((box) => box.kind !== 'vehicle').concat(car.obstacle);
  movePlayer(player, 0, -148 - player.z, fixed, city.limit);
  movePlayer(player, 210.2 - player.x, 0, fixed, city.limit);
  movePlayer(player, 0, -158 - player.z, fixed, city.limit);
  assert.ok(Math.abs(player.x - 210.2) < 0.1 && player.z < -157.9, `a driver cannot walk from the car into the market: ${player.x},${player.z}`);
  driveUntil(() => car.group.position.z <= -178.1);
  driveUntil(() => car.heading <= -Math.PI / 2 + 0.02, 1);
  driveUntil(() => car.group.position.x >= 209);
  assert.ok(Math.abs(car.group.position.z + 183.4) < 1.3, `car did not rejoin the northern road: ${car.group.position.z}`);
});

test('a real city visitor reaches the market and walks back out', () => {
  const { city } = makeCity(), viewer = new THREE.Vector3(215, 1.7, -141), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(viewer);
  let visitor = null, paused = 0, departed = false;
  for (let tick = 0; tick < 3500 && !departed; tick += 1) {
    city.update(tick * 0.1, 0.1, viewer, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      const distance = Math.hypot(x - 210.2, z + 160);
      if (distance < 0.06) { visitor = person; paused += 1; }
      if (visitor === person && z > -150) departed = true;
    }
  }
  assert.ok(visitor, 'no visitor reached the market');
  assert.ok(paused >= 20, 'the visitor did not pause');
  assert.ok(departed, 'the visitor could not leave');
});

test('a car can use the service station while city traffic and pedestrians are active', () => {
  const { scene, city } = makeCity(), car = createDriving(scene, city, city.groundHeight);
  const player = new THREE.Vector3(190.5, 1.25, -138.4), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  car.group.position.set(player.x, 0, player.z);
  car.group.rotation.set(0, -Math.PI / 2, 0, 'YXZ');
  Object.assign(car.obstacle, { minX: player.x - 2.27, maxX: player.x + 2.27, minZ: player.z - 1.12, maxZ: player.z + 1.12 });
  assert.equal(car.enter({ x: player.x, y: 1.7, z: player.z }).ok, true);
  let tick = 0, nearbyPeople = 0, trafficMoving = false;
  function driveUntil(predicate, steering = 0) {
    for (let i = 0; i < 1200; i += 1) {
      car.update(0.05, car.speed < 4 ? 1 : 0.02, steering, false);
      player.set(car.group.position.x, car.group.position.y + 1.25, car.group.position.z);
      camera.position.set(player.x + 6, player.y + 7, player.z + 8); camera.lookAt(player);
      city.update(tick++ * 0.05, 0.05, player, camera.position, camera);
      trafficMoving ||= city.traffic.vehicles.some((vehicle) => Math.abs(vehicle.travelSpeed) > 1);
      const c = Math.cos(car.heading), s = Math.sin(car.heading);
      for (const person of city.pedestrianObstacles) {
        const dx = (person.minX + person.maxX) / 2 - player.x, dz = (person.minZ + person.maxZ) / 2 - player.z;
        if (Math.hypot(dx, dz) > 12) continue;
        nearbyPeople += 1;
        const x = Math.abs(c * dx - s * dz), z = Math.abs(s * dx + c * dz);
        const distance = Math.hypot(Math.max(0, x - 1.12), Math.max(0, z - 2.27));
        assert.ok(distance >= 0.24, 'a pedestrian entered the moving car');
      }
      if (predicate()) return;
    }
    assert.fail(`car could not pass the station at ${car.group.position.x.toFixed(2)}, ${car.group.position.z.toFixed(2)}`);
  }
  driveUntil(() => car.group.position.x >= 193);
  driveUntil(() => car.heading >= -0.02, -1);
  driveUntil(() => car.group.position.z <= -178.1);
  driveUntil(() => car.heading <= -Math.PI / 2 + 0.02, 1);
  driveUntil(() => car.group.position.x >= 209);
  assert.ok(nearbyPeople > 0, 'the live city did not populate the station surroundings');
  assert.ok(trafficMoving, 'city traffic did not run during the drive');
});
