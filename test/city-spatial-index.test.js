import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpatialIndex, createLayerSpatialIndex } from '../src/city/spatial.js';

test('nearby queries preserve obstacle order and remain independent when a caller changes its result', () => {
  const crossing = { minX: -1, maxX: 11, minZ: -1, maxZ: 11 },
    east = { minX: 11, maxX: 12, minZ: 11, maxZ: 12 },
    west = { minX: -12, maxX: -11, minZ: -12, maxZ: -11 };
  const nearby = createSpatialIndex([crossing, east, west], 10);
  const found = nearby(0, 0, 12);
  assert.deepEqual(found, [west, crossing, east]);
  found.splice(0, found.length);
  assert.deepEqual(nearby(0, 0, 12), [west, crossing, east]);
  assert.deepEqual(nearby(0, 0, 0), [crossing]);
  crossing.label = 'updated';
  assert.equal(nearby(0, 0, 12)[1].label, 'updated');
  for (let i = 0; i < 600; i += 1) nearby(1000 + i * 20, 1000, 0);
  assert.deepEqual(nearby(0, 0, 12), [west, crossing, east]);
});

test('height-limited queries keep camera bounds and tall or unknown obstacles without filling other floors', () => {
  const footprint = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };
  const layer = (minY, maxY) => ({ ...footprint, minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY });
  const low = layer(0, 1), seam = layer(3.95, 4.05), high = layer(22, 24), tall = layer(0, 200);
  const cameraExtension = { ...layer(20, 21), cameraMinY: 1, cameraMaxY: 25 };
  const unknown = { ...footprint, minY: 30, maxY: 31, flightMaxY: 31 };
  const nearby = createLayerSpatialIndex([low, seam, high, tall, cameraExtension, unknown]);
  const ground = nearby(0, 0, 0, 2);
  assert.ok([low, tall, cameraExtension, unknown].every((item) => ground.includes(item)));
  assert.ok(!ground.includes(high));
  const crossing = nearby(0, 0, 3.99, 4.01);
  assert.ok(crossing.includes(seam));
  crossing.length = 0;
  assert.ok(nearby(0, 0, 3.99, 4.01).includes(seam));
  assert.deepEqual(new Set(nearby(0, 0)), new Set([low, seam, high, tall, cameraExtension, unknown]));
  assert.deepEqual(nearby(0, 0, undefined, 4), nearby(0, 0));
  assert.deepEqual(nearby(0, 0, -100, 100), nearby(0, 0));
});
