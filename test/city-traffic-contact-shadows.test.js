import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTraffic } from '../src/city/traffic.js';
import { createTrafficContactShadows } from '../src/city/traffic-contact-shadows.js';
import { createDriving } from '../src/city/driving.js';
import { railCrossingHeight, RAIL_Z, riverCenter } from '../src/city/districts.js';
import { bridgeGroundHeight } from '../src/city/waterways.js';
import { terracedParkingGround } from '../src/city/terraced-parking.js';

const ground = (x, z) => terracedParkingGround(x - 67.5, z + 202.5) ?? 0;

function fixture(type = 4, x = 0, z = 0, height = 0, pitch = 0) {
  const scene = new THREE.Scene(), obstacles = [], traffic = createTraffic(scene, obstacles, { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.vehicleType === type && item.axis === 'z');
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  obstacles.splice(0, obstacles.length, car.obstacle);
  car.parked = true; car.travelSpeed = 0;
  car.model.position.set(x, height, z); car.model.rotation.set(pitch, 0, 0, 'YXZ');
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  Object.assign(car.obstacle, { minX: x - width, maxX: x + width, minZ: z - length, maxZ: z + length });
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 500);
  camera.position.set(x + 5, height + 5, z + 7); camera.lookAt(x, height, z);
  const player = { x: 900, y: 1.7, z: 900 };
  return { scene, obstacles, traffic, car, camera, player };
}

test('contact shadows share one mesh, follow wheel placement and steering, and disappear with the vehicle', () => {
  const { scene, traffic, car, camera, player } = fixture();
  const shadows = createTrafficContactShadows(scene, traffic.vehicles, () => 0);
  traffic.update(0, player, camera); shadows.update(camera);
  const mesh = scene.getObjectByName('traffic wheel contact shadows'), positions = mesh.geometry.attributes.position;
  assert.equal(mesh.geometry.drawRange.count, 5 * 4 * 4 * 6);
  const original = new THREE.Vector3().fromBufferAttribute(positions, 4).sub(new THREE.Vector3().fromBufferAttribute(positions, 0));
  car.wheelSteer = 0.45; shadows.update(camera);
  const steered = new THREE.Vector3().fromBufferAttribute(positions, 4).sub(new THREE.Vector3().fromBufferAttribute(positions, 0));
  assert.ok(Math.abs(original.z) < 0.001 && Math.abs(steered.z) > 0.1, 'front contact did not follow steering');
  car.visualFade = 0.4; shadows.update(camera);
  assert.ok(Math.abs(mesh.geometry.attributes.strength.getX(0) - 0.4) < 0.001);
  car.visualFade = 0; shadows.update(camera);
  assert.equal(mesh.geometry.drawRange.count, 0);
  assert.equal(mesh.visible, false);
  car.visualFade = 1; car.role = 'bus'; shadows.update(camera);
  assert.equal(mesh.geometry.drawRange.count, 0, 'bus replacement retained a car shadow');
});

test('shadows follow real bridge, rail and parking slopes without going beneath the surface', () => {
  const scenarios = [
    { x: 3.4, z: riverCenter(0) - 27.5, surface: (x, z) => bridgeGroundHeight(x, z) ?? 0.005 },
    { x: 3.4, z: RAIL_Z - 4.5, surface: (x, z) => railCrossingHeight(x, z) ?? 0.005 },
    { x: 59.5, z: -202.5, surface: ground },
  ];
  for (const scenario of scenarios) for (const type of [0, 1, 2, 3, 4]) {
    const h = scenario.surface(scenario.x, scenario.z);
    const pitch = Math.atan2(scenario.surface(scenario.x, scenario.z - 0.5) - scenario.surface(scenario.x, scenario.z + 0.5), 1);
    const { scene, traffic, camera, player } = fixture(type, scenario.x, scenario.z, h, pitch);
    const shadows = createTrafficContactShadows(scene, traffic.vehicles, scenario.surface);
    traffic.update(0, player, camera); shadows.update(camera);
    const mesh = scene.getObjectByName('traffic wheel contact shadows'), geo = mesh.geometry;
    assert.ok(geo.drawRange.count >= 4 * 4 * 4 * 6 && geo.drawRange.count <= 5 * 4 * 4 * 6, `missing contact on slope for type ${type}`);
    const vertex = (i) => new THREE.Vector3().fromBufferAttribute(geo.attributes.position, geo.index.getX(i));
    for (let i = 0; i < geo.drawRange.count; i += 3) {
      const vertices = [vertex(i), vertex(i + 1), vertex(i + 2)];
      for (const weights of [[1 / 3, 1 / 3, 1 / 3], [0.7, 0.15, 0.15], [0.15, 0.7, 0.15], [0.15, 0.15, 0.7]]) {
        const sample = vertices.reduce((point, value, index) => point.addScaledVector(value, weights[index]), new THREE.Vector3());
        const clearance = sample.y - scenario.surface(sample.x, sample.z);
        assert.ok(clearance > 0 && clearance < 0.03, `contact escaped the slope by ${clearance} m`);
      }
    }
  }
});

test('taxi shadows follow takeover, driving and parking on the upper ramp', () => {
  const x = 59.5, z = -202.5, height = ground(x, z), pitch = Math.atan((2.8 - 0.05) / 14);
  const { scene, obstacles, traffic, car, camera, player } = fixture(4, x, z, height, pitch);
  const city = { traffic, obstacles, hour: 12, limit: 1079, pedestrianObstacles: [], nearbyObstacles: () => obstacles,
    addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
  const driving = createDriving(scene, city, ground), shadows = createTrafficContactShadows(scene, traffic.vehicles, ground);
  traffic.update(0, player, camera); shadows.update(camera);
  const mesh = scene.getObjectByName('traffic wheel contact shadows');
  assert.equal(mesh.geometry.drawRange.count, 480);
  assert.equal(driving.enter({ x: x - 1.8, y: ground(x - 1.8, z) + 1.7, z }).ok, true);
  for (let i = 0; i < 20; i += 1) {
    driving.update(0.05, 1, 0, false);
    traffic.update(0.05, player, camera); shadows.update(camera);
    assert.ok(mesh.geometry.drawRange.count >= 384, 'wheel contact disappeared while driving on the ramp');
  }
  driving.park(); traffic.update(0, player, camera); shadows.update(camera);
  assert.ok(mesh.geometry.drawRange.count >= 384, 'wheel contact disappeared when parking');
  assert.equal(car.controlled, false);
});

test('underbody shadow is hidden across an uneven surface while the wheels remain grounded', () => {
  const { scene, traffic, camera, player } = fixture(4, 0, 0, 0.01);
  const shadows = createTrafficContactShadows(scene, traffic.vehicles, (x, z) => z > 0 ? 0.02 : 0);
  traffic.update(0, player, camera); shadows.update(camera);
  const mesh = scene.getObjectByName('traffic wheel contact shadows');
  assert.equal(mesh.geometry.drawRange.count, 384, 'underbody shadow bridged a surface step');
});

test('contacts are suppressed for absent or vertically unrelated surfaces', () => {
  const { scene, traffic, camera, player } = fixture();
  const shadows = createTrafficContactShadows(scene, traffic.vehicles, () => null);
  traffic.update(0, player, camera); shadows.update(camera);
  assert.equal(scene.getObjectByName('traffic wheel contact shadows').geometry.drawRange.count, 0);
  const otherScene = new THREE.Scene(), above = createTrafficContactShadows(otherScene, traffic.vehicles, () => 2.8);
  above.update(camera);
  assert.equal(otherScene.getObjectByName('traffic wheel contact shadows').geometry.drawRange.count, 0);
});
