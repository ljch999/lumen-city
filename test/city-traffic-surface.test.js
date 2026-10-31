import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { riverCenter } from '../src/city/districts.js';
import { bridgeGroundHeight } from '../src/city/waterways.js';
import { createTraffic } from '../src/city/traffic.js';
import { createTrafficVehicle } from '../src/city/traffic-vehicles.js';

test('traffic vehicles follow both bridge approaches smoothly with their wheels on the slope', () => {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  const center = riverCenter(0);
  for (const direction of [-1, 1]) {
    const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === direction);
    car.fixed = -direction * 3.4;
    let lastHeight = 0;
    for (let distance = 32; distance >= 16; distance -= 0.1) {
      car.along = center - direction * distance;
      const model = traffic.pose(car);
      assert.ok(model.position.y >= lastHeight - 0.001, `vehicle went down while approaching the bridge: ${distance}`);
      assert.ok(model.position.y - lastHeight < 0.02, `vehicle jumped at the bridge entrance: ${distance}`);
      lastHeight = model.position.y;
    }
    car.along = center - direction * 26.5;
    let model = traffic.pose(car);
    assert.ok(model.rotation.x > 0.02, 'front wheels did not rise on the approach');
    const axle = 1.36 * car.size.z;
    const front = bridgeGroundHeight(car.fixed, car.along + direction * axle);
    const rear = bridgeGroundHeight(car.fixed, car.along - direction * axle);
    assert.ok(Math.abs(model.position.y + Math.sin(model.rotation.x) * axle - front) < 0.002);
    assert.ok(Math.abs(model.position.y - Math.sin(model.rotation.x) * axle - rear) < 0.002);
    car.along = center + direction * 26.5;
    model = traffic.pose(car);
    assert.ok(model.rotation.x < -0.02, 'front wheels did not descend after the bridge');
  }
});

test('each vehicle type keeps its wheels on bridge slopes in both driving directions', () => {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  const center = riverCenter(0), point = new THREE.Vector3();
  for (const [type, name] of ['sedan', 'hatchback', 'service', 'suv', 'taxi'].entries()) {
    const car = traffic.vehicles.find((vehicle) => vehicle.vehicleType === type);
    const wheels = createTrafficVehicle(name).wheels;
    car.axis = 'z'; car.road = 0;
    for (const direction of [-1, 1]) {
      car.direction = direction; car.fixed = -direction * 3.4;
      for (let distance = 32; distance >= 18; distance -= 0.2) {
        car.along = center - direction * distance;
        const model = traffic.pose(car);
        model.updateMatrixWorld(true);
        for (const wheel of wheels) {
          point.set(wheel.x, 0, wheel.z).applyMatrix4(model.matrixWorld);
          const ground = bridgeGroundHeight(point.x, point.z) ?? 0;
          assert.ok(Math.abs(point.y - ground) < 0.05, `${name} wheel missed bridge at ${point.toArray()} by ${point.y - ground}`);
        }
      }
    }
  }
});
