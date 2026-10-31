import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { setRoadBounds } from '../src/city/traffic-networks.js';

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
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

const gap = (a, b) => Math.hypot(Math.max(a.minX - b.maxX, b.minX - a.maxX, 0), Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ, 0));
function place(car) {
  const w = 1.1 * car.size.x, l = 2.3 * car.size.z;
  Object.assign(car.obstacle, car.axis === 'x'
    ? { minX: car.along - l, maxX: car.along + l, minZ: car.fixed - w, maxZ: car.fixed + w }
    : { minX: car.fixed - w, maxX: car.fixed + w, minZ: car.along - l, maxZ: car.along + l });
  setRoadBounds(car, 1079, 450);
}

test('a released player car at the north turn clears safely in the full city with live traffic', () => {
  const scene = new THREE.Scene(), city = createCity(scene), traffic = city.traffic;
  const leader = traffic.vehicles.find((car) => car.id === 26), cross = traffic.vehicles.find((car) => car.id === 25);
  const playerCar = traffic.vehicles.find((car) => car.id === 33);
  Object.assign(leader, { axis: 'z', road: 360, direction: 1, fixed: 356.6, along: -1048.2, travelSpeed: 0,
    turn: null, plan: null, candidate: null, wrapPending: false, northLoop: true });
  Object.assign(cross, { parked: true, controlled: false, axis: 'x', road: -1035, direction: 1,
    fixed: -1038.4, along: 300, travelSpeed: 0, turn: null, plan: null, candidate: null, wrapPending: false });
  place(leader); place(cross);
  const player = new THREE.Vector3(420, 1.7, -1060), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(372, 6, -1050); camera.lookAt(leader.fixed, 1, leader.along);
  let time = 0, minVehicleGap = Infinity, minJunctionGap = Infinity, minStaticGap = Infinity, minPedestrianGap = Infinity, pedestrianFrames = 0;
  function step() {
    city.update(time, 0.05, player, camera.position, camera);
    time += 0.05;
    for (const other of traffic.vehicles) if (other !== leader) {
      const distance = gap(leader.obstacle, other.obstacle);
      minVehicleGap = Math.min(minVehicleGap, distance);
      assert.ok(distance >= 1 - 1e-6, `another vehicle approached within one meter: ${other.id} at ${time}`);
    }
    const nearby = traffic.vehicles.filter(({ obstacle }) => Math.abs((obstacle.minX + obstacle.maxX) / 2 - 360) < 32 &&
      Math.abs((obstacle.minZ + obstacle.maxZ) / 2 + 1035) < 32);
    for (let i = 0; i < nearby.length; i += 1) for (let j = i + 1; j < nearby.length; j += 1) {
      const distance = gap(nearby[i].obstacle, nearby[j].obstacle);
      minJunctionGap = Math.min(minJunctionGap, distance);
      assert.ok(distance >= 1 - 1e-6, `junction vehicles ${nearby[i].id} and ${nearby[j].id} approached within one meter at ${time}`);
    }
    const x = (leader.obstacle.minX + leader.obstacle.maxX) / 2, z = (leader.obstacle.minZ + leader.obstacle.maxZ) / 2;
    for (const box of city.nearbyObstacles(x, z).filter((item) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(item.kind))) {
      const distance = gap(leader.obstacle, box);
      minStaticGap = Math.min(minStaticGap, distance);
      assert.ok(distance >= 0.1 - 1e-6, `the car approached a fixed obstacle at ${time}`);
    }
    for (const person of city.pedestrianObstacles) {
      const distance = gap(leader.obstacle, person);
      if (distance < 25) { pedestrianFrames += 1; minPedestrianGap = Math.min(minPedestrianGap, distance); }
      assert.ok(distance > 0, `a pedestrian overlapped the turning car at ${time}`);
    }
  }
  for (let i = 0; i < 2000 && !(leader.turn?.progress > 0.1); i += 1) step();
  assert.ok(leader.turn?.progress > 0.1, 'the north turn did not start in the real city');
  const endpoint = leader.turn.samples.at(-1);
  playerCar.travelSpeed = 0;
  assert.equal(traffic.takeControl(playerCar), true, 'the traffic vehicle could not be taken over');
  Object.assign(playerCar.obstacle, { minX: endpoint.minX, maxX: endpoint.maxX, minZ: endpoint.minZ, maxZ: endpoint.maxZ });
  traffic.releaseControl(playerCar);
  assert.equal(playerCar.parked, true);
  assert.equal(playerCar.controlled, false);
  assert.equal(playerCar.obstacle.kind, 'vehicle');
  assert.ok(gap(leader.obstacle, playerCar.obstacle) >= 1, 'the player car was placed too close');
  Object.assign(cross, { parked: false, along: 340, speed: 5.5 }); place(cross);
  let reversed = false, cleared = false, crossWaited = false, crossAdvanced = false;
  for (let i = 0; i < 3000 && !crossAdvanced; i += 1) {
    step();
    reversed ||= Boolean(leader.turn?.reversing);
    cleared ||= reversed && !leader.turn && leader.along < -1048;
    crossWaited ||= cross.along >= 346 && cross.along <= 347.01 && cross.travelSpeed === 0;
    crossAdvanced = cleared && cross.along > 348;
  }
  assert.ok(reversed && cleared && crossWaited && crossAdvanced, 'the car did not free the junction while the player car stayed parked');
  Object.assign(playerCar.obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  let passed = false;
  for (let i = 0; i < 2000 && !passed; i += 1) { step(); passed = cross.axis === 'x' && cross.along > 370; }
  assert.ok(passed, 'the cross vehicle did not pass after the player car left');
  console.log('full city reverse', JSON.stringify({ time, reversed, cleared, crossWaited, crossAdvanced, passed,
    minVehicleGap, minJunctionGap, minStaticGap, pedestrianFrames, minPedestrianGap: Number.isFinite(minPedestrianGap) ? minPedestrianGap : null,
    vehicles: traffic.vehicles.length, fixedObstacles: city.obstacles.filter((box) => box.kind !== 'vehicle').length }));
});
