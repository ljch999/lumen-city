import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBusService } from '../src/city/bus-service.js';
import { createTraffic } from '../src/city/traffic.js';

function canvas() {
  const image = { text: [] };
  const context = {
    fillRect() { image.text = []; },
    fillText(text) { image.text.push(text); },
  };
  image.getContext = () => context;
  return image;
}
globalThis.document = { createElement: canvas };

test('each bus displays its own direction and follows the actual stop as it arrives and departs', () => {
  const stops = [
    { z: -472.5, name: 'NORTH EAST', label: '北城东站' },
    { z: -22.5, name: 'CENTRAL EAST', label: '中央东区站' },
    { z: 382.5, name: 'RIVER SOUTH', label: '河南区站' },
  ].flatMap((stop) => [-1, 1].map((side) => ({ ...stop, road: 135, side, x: 135 + side * 10.8 })));
  const scene = new THREE.Scene(), pedestrians = [];
  const traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles(pedestrians);
  const service = createBusService(scene, {
    traffic, stops, obstaclesAt: () => traffic.vehicles.map((car) => car.obstacle),
    pedestrians, groundHeight: () => 0,
  });
  traffic.vehicles.splice(0, traffic.vehicles.length, ...service.buses.map((bus) => bus.car));
  const player = new THREE.Vector3(5000, 1.7, 5000), camera = new THREE.PerspectiveCamera();
  camera.position.set(5000, 5, 5000);
  const text = (bus, name) => bus.model.group.getObjectByName(name).material.map.image.text.join(' / ');
  const texture = (bus, name) => bus.model.group.getObjectByName(name).material.map;

  for (const bus of service.buses) {
    const direction = bus.car.direction, middle = bus.stops[1], terminal = bus.stops.at(-1);
    assert.match(text(bus, 'bus destination display'), direction > 0 ? /南行.*河南区站/ : /北行.*北城东站/);
    const sides = bus.model.group.children.filter((child) => child.name === 'bus side destination display');
    assert.equal(sides.length, 2);
    assert.ok(sides.every((side) => side.material.map === texture(bus, 'bus destination display')));

    Object.assign(bus.car, { fixed: 135 + middle.side * 6.35, along: middle.z, parked: true });
    Object.assign(bus.car.obstacle, { minX: bus.car.fixed - 1.55, maxX: bus.car.fixed + 1.55, minZ: middle.z - 5.65, maxZ: middle.z + 5.65 });
    Object.assign(bus, { phase: 'dwell', target: middle, wait: 5, doors: 1, lastX: bus.car.fixed, lastZ: middle.z });
    service.update(0, player, camera);
    assert.match(text(bus, 'bus onboard station display'), /停靠站：中央东区站/);

    bus.phase = 'leaving';
    service.update(0, player, camera);
    assert.ok(text(bus, 'bus onboard station display').includes(`下一站：${terminal.label}`));
    const version = texture(bus, 'bus onboard station display').version;
    service.update(0, player, camera);
    assert.equal(texture(bus, 'bus onboard station display').version, version, 'an unchanged board was redrawn every frame');

    bus.phase = 'dwell'; bus.target = terminal; bus.wait = 5;
    service.update(0, player, camera);
    assert.ok(text(bus, 'bus onboard station display').includes(`终点站：${terminal.label}`));
    bus.phase = 'running'; bus.served = terminal; bus.car.along = terminal.z + direction * 10;
    bus.lastZ = bus.car.along;
    service.update(0, player, camera);
    assert.match(text(bus, 'bus onboard station display'), /本次行程结束/);
  }
  assert.notEqual(texture(service.buses[0], 'bus destination display'), texture(service.buses[1], 'bus destination display'));
});
