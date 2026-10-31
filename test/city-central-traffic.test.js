import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createTraffic, hasTrafficSignal, SIGNAL_INTERSECTIONS } from '../src/city/traffic.js';
import { createPedestrians } from '../src/city/pedestrians.js';
import { CROSSWALK_OFFSET, insideReserved, isRiver, roadWidth } from '../src/city/districts.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => { target[key] = value; return true; },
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

const center = (box) => ({ x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 });
const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

test('the central crossing approaches remain clear of real city fixtures', () => {
  const city = createCity(new THREE.Scene());
  for (const junction of [{ x: 0, z: -45 }, { x: 0, z: -405 }]) for (const axis of ['x', 'z']) for (const side of [-1, 1]) for (const direction of [-1, 1]) {
    const road = axis === 'x' ? junction.z : junction.x, cross = axis === 'x' ? junction.x : junction.z;
    const sidewalk = road + side * (roadWidth(road) / 2 + 1.35), zebra = road + side * (roadWidth(road) / 2 + CROSSWALK_OFFSET);
    const edge = roadWidth(cross) / 2 + CROSSWALK_OFFSET, end = roadWidth(cross) / 2 + 1.6;
    const point = (lateral, along) => axis === 'x' ? { x: along, z: lateral } : { x: lateral, z: along };
    const points = [point(sidewalk, cross - direction * end), point(zebra, cross - direction * edge),
      point(zebra, cross + direction * edge), point(sidewalk, cross + direction * end)];
    for (let segment = 1; segment < points.length; segment += 1) {
      const start = points[segment - 1], finish = points[segment], steps = Math.ceil(Math.hypot(finish.x - start.x, finish.z - start.z) / 0.15);
      for (let step = 0; step <= steps; step += 1) {
        const x = THREE.MathUtils.lerp(start.x, finish.x, step / steps), z = THREE.MathUtils.lerp(start.z, finish.z, step / steps);
        assert.notEqual(city.groundHeight(x, z), null, 'the crossing has no walkable ground');
        for (const box of city.nearbyObstacles(x, z)) {
          if (box.kind === 'vehicle' || box.kind === 'player-vehicle') continue;
          const dx = Math.max(box.minX - x, 0, x - box.maxX), dz = Math.max(box.minZ - z, 0, z - box.maxZ);
          assert.ok(Math.hypot(dx, dz) >= 0.25 - 1e-8, `${junction.x},${junction.z} ${axis}/${side}/${direction} crossing is blocked by ${box.kind}`);
        }
      }
    }
  }
});

test('central cars circulate on connected streets with pedestrians in the complete city', (t) => {
  const city = createCity(new THREE.Scene()), player = new THREE.Vector3(67.5, 1.7, -67.5);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(67.5, 6, -45); camera.lookAt(67.5, 1, -90);
  const cars = city.traffic.vehicles.filter((car) => car.centralTraffic);
  assert.equal(cars.length, 4);
  const last = cars.map((car) => center(car.obstacle)), distance = cars.map(() => 0);
  const stopped = cars.map(() => 0), longest = cars.map(() => 0), turns = cars.map(() => 0);
  const uniqueSignals = new Set(SIGNAL_INTERSECTIONS.map(({ x, z }) => `${x},${z}`));
  assert.equal(uniqueSignals.size, SIGNAL_INTERSECTIONS.length, 'shared junctions gained duplicate signals');
  for (const x of [0, 45, 90, 135]) for (const z of [-135, -90, -45]) assert.ok(hasTrafficSignal(x, z), `missing central signal at ${x},${z}`);
  let visible = 0, pedestrians = 0;
  for (let tick = 0; tick < 10000; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    pedestrians += city.pedestrianObstacles.filter((box) => Math.hypot(center(box).x - player.x, center(box).z - player.z) < 45).length;
    cars.forEach((car, index) => {
      const { x, z } = center(car.obstacle), step = Math.hypot(x - last[index].x, z - last[index].z);
      assert.ok(step < 2, `central car ${car.id} jumped ${step.toFixed(2)} m`);
      distance[index] += step;
      stopped[index] = step < 0.0001 ? stopped[index] + 0.1 : 0;
      longest[index] = Math.max(longest[index], stopped[index]);
      turns[index] = car.turnCount;
      assert.ok(x > -10 && x < 145 && z > -145 && z < -35, `central car ${car.id} left its streets at ${x},${z}`);
      const onStreet = [0, 45, 90, 135].some((road) => Math.abs(x - road) < roadWidth(road) / 2) ||
        [-135, -90, -45].some((road) => Math.abs(z - road) < roadWidth(road) / 2);
      assert.ok(onStreet && !insideReserved(x, z) && !isRiver(x, z), `central car ${car.id} left a real road at ${x},${z}`);
      for (const obstacle of city.nearbyObstacles(x, z).concat(city.pedestrianObstacles)) {
        if (obstacle !== car.obstacle) assert.ok(!overlap(car.obstacle, obstacle), `central car ${car.id} overlapped ${obstacle.kind} at ${x},${z}`);
      }
      if (car.visualFade > 0 && Math.hypot(x - player.x, z - player.z) < 50) visible += 1;
      last[index] = { x, z };
    });
  }
  assert.ok(distance.every((meters) => meters > 200), `a central car became stuck: ${distance.map(Math.round)}`);
  assert.ok(longest.every((seconds) => seconds < 120), `a central car stopped too long: ${longest.map(Math.round)}`);
  assert.ok(turns.every((count) => count > 0), 'a central car never turned');
  assert.ok(visible > 0 && pedestrians > 0, 'the nearby district lacked visible traffic or pedestrians');
  t.diagnostic(`1000 s; central travel ${distance.map(Math.round).join(', ')} m; longest stops ${longest.map((value) => value.toFixed(1)).join(', ')} s; turns ${turns.join(', ')}; visible frames ${visible}`);
});

test('a main-road car can turn into the central streets and another can return to the main road', () => {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => !item.localTraffic && !item.centralTraffic && item.axis === 'z' && item.road === 0 && item.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  const player = { x: 5000, y: 1.7, z: 5000 }, camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(5000, 8, 5000);
  function place(axis, road, direction, along) {
    Object.assign(car, { axis, road, direction, fixed: road + (direction < 0 ? 3.4 : -3.4), along, travelSpeed: 0, turnCount: 0 });
    const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
    Object.assign(car.obstacle, axis === 'z'
      ? { minX: car.fixed - width, maxX: car.fixed + width, minZ: along - length, maxZ: along + length }
      : { minX: along - length, maxX: along + length, minZ: car.fixed - width, maxZ: car.fixed + width });
  }
  car.id = 3; place('z', 0, 1, -104);
  for (let tick = 0; tick < 1000 && car.turnCount === 0; tick += 1) traffic.update(0.05, player, camera);
  assert.ok(car.axis === 'x' && car.road === -90 && car.direction === 1, 'a main-road car could not turn into the central streets');
  car.id = 8; place('x', -90, -1, 14);
  Object.assign(car, { begin: 0, end: 270, plan: null, turn: null, candidate: null, skipTurn: null });
  for (let tick = 0; tick < 1000 && car.turnCount === 0; tick += 1) traffic.update(0.05, player, camera);
  assert.ok(car.axis === 'z' && car.road === 0 && car.begin < -1000 && car.end > 1000, 'a central-street car could not return to the main road');
});

test('a real passing vehicle fills a central fleet vacancy without spawning or jumping', () => {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const local = traffic.vehicles.find((car) => car.centralTraffic);
  const through = traffic.vehicles.find((car) => !car.localTraffic && !car.centralTraffic && car.axis === 'z' && car.road === 0 && car.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, local, through);
  const player = { x: 5000, y: 1.7, z: 5000 }, camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(5000, 8, 5000);
  const width = 1.1 * through.size.x, length = 2.3 * through.size.z;
  through.along = -112.5; through.travelSpeed = 0;
  Object.assign(through.obstacle, { minX: through.fixed - width, maxX: through.fixed + width, minZ: through.along - length, maxZ: through.along + length });
  traffic.update(0.05, player, camera);
  assert.ok(!through.centralTraffic, 'a passing car joined despite a full central fleet');
  local.travelSpeed = 0;
  assert.equal(traffic.takeControl(local), true);
  traffic.releaseControl(local);
  const before = through.along, count = traffic.vehicles.length;
  traffic.update(0.05, player, camera);
  assert.ok(through.centralTraffic, 'the passing car did not fill the central vacancy');
  assert.equal(traffic.vehicles.length, count);
  assert.ok(through.along >= before && through.along - before < 1, 'the joining car changed position abruptly');
  assert.ok(local.parked && !local.controlled && !local.centralTraffic);
});

test('a waiting pedestrian gives a turning car space only when the sidewalk is clear', () => {
  let first = true, expanded = false, obstacles = [], aspect = 'green';
  const player = { x: 180, y: 1.7, z: -112 };
  const pedestrians = createPedestrians(new THREE.Scene(), {
    limit: 1079, coastX: 450, obstaclesAt: () => obstacles, trafficAspect: () => aspect,
    canSpawn(x, z) {
      if (x < (expanded ? 172.4 : 173.3) || x > 175) return false;
      if (!first) return z > -172.5 && z < -97.5;
      return Math.abs(z + 173.4) < 0.2 || Math.abs(z + 144.6) < 0.2 || z > -153.5 && z < -152.5;
    },
  });
  let person, frame = 0;
  for (; frame < 2000 && !person; frame += 1) {
    pedestrians.update(frame * 0.05, 0.05, player);
    first = false;
    person = pedestrians.obstacles.find((box) => Math.abs(center(box).x - 173.65) < 1 && Math.abs(center(box).z + 144.6) < 0.25);
  }
  assert.ok(person, 'no pedestrian reached the sidewalk corner');
  expanded = true;
  const before = center(person), wall = { minX: person.minX - 2, maxX: person.minX - 0.02, minZ: person.minZ - 2, maxZ: person.maxZ + 2, kind: 'building' };
  const car = { minX: person.maxX + 0.9, maxX: person.maxX + 3, minZ: person.minZ - 2, maxZ: person.maxZ + 2, kind: 'vehicle',
    trafficMovement: { turn: { x: 180, z: -135, samples: [] } } };
  const parked = { minX: person.minX - 3, maxX: person.minX - 1.05, minZ: person.minZ - 2, maxZ: person.maxZ + 2, kind: 'vehicle' };
  obstacles = [parked, car];
  for (let tick = 0; tick < 100; tick += 1) {
    pedestrians.update((frame + tick) * 0.05, 0.05, player);
    assert.ok(person.minX - parked.maxX >= 1 - 1e-6, 'the pedestrian moved within one meter of a parked vehicle');
  }
  obstacles = [wall, car];
  for (let tick = 0; tick < 100; tick += 1) {
    pedestrians.update((frame + 100 + tick) * 0.05, 0.05, player);
    assert.ok(!overlap(person, wall) && !overlap(person, car), 'the waiting pedestrian crossed an obstacle');
    assert.ok(center(person).z < -143, 'the waiting pedestrian entered the road');
  }
  assert.ok(Math.abs(center(person).x - before.x) < 0.1, 'the pedestrian pushed through a blocked sidewalk');
  obstacles = [car];
  for (let tick = 0; tick < 100; tick += 1) {
    pedestrians.update((frame + 200 + tick) * 0.05, 0.05, player);
    assert.ok(!overlap(person, car), 'the pedestrian entered the car while moving aside');
  }
  assert.ok(center(person).x < before.x - 0.2, 'the pedestrian did not use the cleared sidewalk');
  aspect = 'red';
  let returned = false;
  for (let tick = 0; tick < 1000 && !returned; tick += 1) {
    pedestrians.update((frame + 300 + tick) * 0.05, 0.05, player);
    assert.ok(!overlap(person, car), 'the pedestrian returned through the blocked crossing');
    assert.ok(center(person).z < -143, 'the pedestrian returned through the road');
    returned = center(person).z < before.z - 0.5;
  }
  assert.ok(returned, 'the pedestrian did not return along the sidewalk after the crossing stayed blocked');
});
