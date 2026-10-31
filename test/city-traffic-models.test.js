import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTrafficVehicle } from '../src/city/traffic-vehicles.js';
import { createTraffic } from '../src/city/traffic.js';
import { createDriving } from '../src/city/driving.js';

const types = ['sedan', 'hatchback', 'service', 'suv', 'taxi'];
function meshes(group) {
  const found = [];
  group.traverse((item) => { if (item.isMesh) found.push(item); });
  return found;
}
function view() {
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 500);
  camera.position.set(0, 35, 0);
  camera.lookAt(0, 0, 0);
  return camera;
}
function vertexBounds(group) {
  const result = new THREE.Box3(), point = new THREE.Vector3();
  for (const mesh of meshes(group)) {
    const vertices = mesh.geometry.getAttribute('position');
    for (let i = 0; i < vertices.count; i += 1) result.expandByPoint(point.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld));
  }
  return result;
}

test('each vehicle and its steered wheels fit the collision footprint', () => {
  const vehicles = types.map(createTrafficVehicle);
  const shared = meshes(vehicles[0].wheels[0].spin).map((mesh) => mesh.geometry);
  const widths = [];
  for (const vehicle of vehicles) {
    const root = new THREE.Group(); root.add(vehicle.body, ...vehicle.wheels.map((wheel) => wheel.group));
    assert.equal(vehicle.wheels.length, 4);
    assert.equal(vehicle.wheels.filter((wheel) => wheel.front).length, 2);
    for (const wheel of vehicle.wheels) assert.deepEqual(meshes(wheel.spin).map((mesh) => mesh.geometry), shared);
    for (let steer = -0.6; steer <= 0.6001; steer += 0.1) for (let roll = 0; roll < 8; roll += 1) {
      for (const wheel of vehicle.wheels) { wheel.steer.rotation.y = wheel.front ? steer : 0; wheel.spin.rotation.x = roll * Math.PI / 4; }
      root.updateMatrixWorld(true);
      const bounds = vertexBounds(root);
      assert.ok(bounds.min.x >= -1.1 && bounds.max.x <= 1.1, `steered wheel outside collision width: ${bounds.min.x}, ${bounds.max.x}`);
      assert.ok(bounds.min.z >= -2.3 && bounds.max.z <= 2.3, `vehicle outside collision length: ${bounds.min.z}, ${bounds.max.z}`);
      assert.ok(bounds.min.y >= -0.001);
    }
    const bounds = vertexBounds(root);
    widths.push(bounds.max.y);
  }
  assert.ok(widths[0] < widths[1] && widths[1] < widths[3] && widths[3] < widths[2], 'vehicle silhouettes should differ');
});

test('each wheel sits in an open wheel well instead of intersecting the painted body', () => {
  const ray = new THREE.Raycaster();
  for (const type of types) {
    const { body, wheels } = createTrafficVehicle(type);
    body.updateMatrixWorld(true);
    for (const { x, z, radius } of wheels) {
      ray.set(new THREE.Vector3(Math.sign(x) * 2, radius, z), new THREE.Vector3(-Math.sign(x), 0, 0));
      ray.far = 4;
      assert.equal(ray.intersectObjects(meshes(body).filter((mesh) => mesh.userData.vehiclePaint)).length, 0, `${type} body blocks its wheel well at ${x}, ${z}`);
    }
  }
});

test('wheels roll only with movement and turn while the vehicle follows a corner', () => {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 }), camera = view();
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  car.id = 0; car.along = -14; car.travelSpeed = 0;
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
  const player = { x: 900, y: 1.7, z: 900 };
  traffic.update(0, player, camera);
  const wheels = scene.children.filter((mesh) => mesh.name.startsWith('traffic wheel'));
  assert.equal(wheels.length, 3);
  assert.ok(wheels.every((mesh) => mesh.count === 4));
  const before = new THREE.Matrix4(), after = new THREE.Matrix4(), p = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), scale = new THREE.Vector3();
  wheels[0].getMatrixAt(0, before); before.decompose(p, q1, scale);
  let maxSteer = 0;
  for (let i = 0; i < 80; i += 1) { traffic.update(0.05, player, camera); maxSteer = Math.max(maxSteer, Math.abs(car.wheelSteer)); }
  assert.notEqual(car.wheelSpin, 0);
  assert.ok(maxSteer > 0.05, 'front wheels did not respond to the corner');
  wheels[0].getMatrixAt(0, after); after.decompose(p, q2, scale);
  assert.ok(q1.angleTo(q2) > 0.05, 'rendered wheel orientation did not change');
  car.travelSpeed = 0;
  assert.equal(traffic.takeControl(car), true);
  const stoppedSpin = car.wheelSpin;
  for (let i = 0; i < 40; i += 1) traffic.update(0.05, player, camera);
  assert.equal(car.wheelSpin, stoppedSpin, 'stationary wheel kept spinning');
});

test('visible cars are batched by model and wheels share three draws', () => {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 4000);
  camera.position.set(0, 1500, 0); camera.lookAt(0, 0, 0);
  traffic.update(0, { x: 10000, y: 10000, z: 10000 }, camera);
  const bodies = scene.children.filter((item) => item.name.includes(' body') && item.visible);
  const wheels = scene.children.filter((item) => item.name.startsWith('traffic wheel') && item.visible);
  assert.ok(types.every((type) => bodies.some((item) => item.name === `traffic ${type} body`)));
  assert.equal(wheels.length, 3);
  assert.ok(bodies.length <= types.length * 8, 'draws grew per car instead of per material');
  assert.ok(wheels.every((item) => item.count === traffic.vehicles.length * 4));
  const taxiPaint = bodies.find((item) => item.name === 'traffic taxi body' && item.instanceColor);
  const color = new THREE.Color(); taxiPaint.getColorAt(0, color);
  assert.ok(color.r > color.b * 1.5 && color.g > color.b * 1.5, 'taxi has lost its yellow livery');
  const taxiHead = bodies.find((item) => item.name === 'traffic taxi body' && item.userData.trafficLamp === 'head');
  taxiHead.geometry.computeBoundingBox();
  assert.ok(taxiHead.geometry.boundingBox.max.y > 1.8, 'taxi roof light is missing');
});

for (const [type, typeName] of types.entries()) test(`${typeName} wheels and brake lights respond to player driving after takeover`, () => {
  const scene = new THREE.Scene(), obstacles = [], traffic = createTraffic(scene, obstacles, { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.vehicleType === type);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  obstacles.splice(0, obstacles.length, car.obstacle);
  car.road = 0; car.fixed = -3.4; car.direction = 1;
  car.along = 100; car.travelSpeed = 0;
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
  const city = { traffic, obstacles, hour: 12, limit: 1079, pedestrianObstacles: [], nearbyObstacles: () => obstacles,
    addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
  const driving = createDriving(scene, city, () => 0), camera = view();
  camera.position.set(-3.4, 35, 100); camera.lookAt(-3.4, 0, 100);
  const walker = { x: car.fixed - 1.8, y: 1.7, z: car.along };
  traffic.update(0, walker, camera);
  assert.equal(driving.enter(walker).ok, true);
  const initialSpin = car.wheelSpin; let maxSteer = 0;
  for (let i = 0; i < 40; i += 1) {
    driving.update(0.05, 1, 0.5, false);
    traffic.update(0.05, { x: driving.group.position.x, y: 1.25, z: driving.group.position.z }, camera);
    maxSteer = Math.max(maxSteer, Math.abs(car.wheelSteer));
  }
  assert.notEqual(car.wheelSpin, initialSpin);
  assert.ok(maxSteer > 0.05);
  assert.equal(driving.group, car.model);
  assert.equal(driving.obstacle, car.obstacle);
  city.hour = 21;
  driving.update(0.05, -1, 0, false);
  const brake = scene.getObjectByName('vehicle brake lights');
  assert.equal(brake.visible, true, `${typeName} brake lights did not respond to braking`);
  const tail = scene.children.find((mesh) => mesh.name === `traffic ${typeName} body` && mesh.userData.trafficLamp === 'tail');
  tail.geometry.computeBoundingBox();
  for (const lamp of brake.children) {
    assert.ok(Number.isFinite(lamp.position.z), `${typeName} brake lights lost their rear position`);
    assert.ok(Math.abs(lamp.position.z - tail.geometry.boundingBox.max.z * car.size.z) < 0.03, `${typeName} brake lights detached from the rear lamps`);
  }
});
