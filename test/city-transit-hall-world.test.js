import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createTransitHall } from '../src/city/transit-hall.js';
import { createControls } from '../src/city/controls.js';
import { busStopStatus } from '../src/city/live-transit-displays.js';
import { isWalkable } from '../src/city/navigation.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
globalThis.window = new Surface(); window.innerHeight = 800;
globalThis.matchMedia = () => ({ matches: false });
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

test('the actual transit hall connects to both streets and preserves the C1 stops', () => {
  const scene = new THREE.Scene(), city = createCity(scene), hall = createTransitHall();
  const site = city.buildings.find((record) => record.type === 'transitHall');
  assert.ok(site && site.x === 157.5 && site.z === -22.5 && site.rotation === 0, 'the hall is missing or rotated');
  const stops = city.map.busStops.filter((stop) => stop.name === 'CENTRAL EAST');
  assert.equal(stops.length, 2);
  assert.ok(stops.every((stop) => stop.road === 135 && stop.z === -22.5), 'the C1 stops moved away from the hall');
  const walkable = (x, z) => isWalkable(x, z, city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle'), city.limit);
  for (const route of hall.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let step = 0; step <= steps; step += 1) {
      const x = site.x + THREE.MathUtils.lerp(a.x, b.x, step / steps), z = site.z + THREE.MathUtils.lerp(a.z, b.z, step / steps);
      assert.ok(walkable(x, z), `the hall route is blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  const camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  canvas.requestPointerLock = noop;
  camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x, 20, site.z - 15);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.abs(controls.position.x - site.x) > 6.6 || Math.abs(controls.position.z - site.z + 0.9675) > 5.9, 'flight travel entered the upper tower');
  controls.position.set(site.x, 70, site.z - 15);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.hypot(controls.position.x - site.x, controls.position.z - site.z) < 0.01, 'flight travel was blocked above the tower');

  city.toggleWeather();
  camera.position.set(site.x, 1.7, site.z);
  city.update(0.5, 0.5, camera.position, camera.position, camera);
  assert.equal(city.underRainRoof, true, 'rain was not sheltered inside the hall');
  camera.position.set(site.x, 1.7, site.z + 15);
  city.update(1, 0.5, camera.position, camera.position, camera);
  assert.equal(city.underRainRoof, false, 'the open street was incorrectly sheltered');
});

test('a visitor enters the real hall, pauses and returns to a street', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const site = city.buildings.find((record) => record.type === 'transitHall');
  const routes = createTransitHall().routes;
  const viewer = new THREE.Vector3(site.x + 12, 1.7, site.z + 10);
  const camera = new THREE.PerspectiveCamera(); camera.position.copy(viewer);
  const outside = routes.map(() => new Set()), reached = routes.map(() => new Map());
  let completed = false;
  for (let tick = 0; tick < 6000 && !completed; tick += 1) {
    city.update(tick * 0.1, 0.1, viewer, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2 - site.x, z = (person.minZ + person.maxZ) / 2 - site.z;
      for (const [index, route] of routes.entries()) {
        const first = route.points[0], end = route.points.at(-1);
        if (Math.hypot(x - first.x, z - first.z) < 0.35) {
          if ((reached[index].get(person) || 0) >= 20) completed = true;
          outside[index].add(person);
        }
        if (outside[index].has(person) && Math.hypot(x - end.x, z - end.z) < 0.12) reached[index].set(person, (reached[index].get(person) || 0) + 1);
      }
    }
  }
  assert.ok(completed, 'no visitor entered, paused and returned to the street');
});

test('the C1 hall board follows walking visitors and unloads with the detailed building', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const site = city.buildings.find((record) => record.type === 'transitHall');
  const position = new THREE.Vector3(site.x - 1.45, 1.7, site.z - 5.35);
  const camera = new THREE.PerspectiveCamera(); camera.position.set(site.x, 3, site.z + 2);
  assert.ok(isWalkable(position.x, position.z, city.nearbyObstacles(position.x, position.z), city.limit), 'the real hall marker is blocked');
  city.update(0, 0.05, position, camera.position, camera, position, true);
  assert.equal(city.transitHall.group.visible, true);
  for (const bus of city.busService.buses) {
    const stop = bus.stops.find((item) => item.z === -472.5);
    assert.ok(city.transitHall.hint(position).includes(busStopStatus(bus, stop).join(' ')), 'the board did not select the northern stop');
  }
  assert.ok(scene.getObjectByName('transit hall live display').material.map.version > 1, 'the board did not update for the selected station');
  position.x = site.x + 1.45;
  city.update(0.05, 0.05, position, camera.position, camera, position, true);
  for (const bus of city.busService.buses) {
    const stop = bus.stops.find((item) => item.z === 382.5);
    assert.ok(city.transitHall.hint(position).includes(busStopStatus(bus, stop).join(' ')), 'the board did not select the southern stop');
  }
  position.set(500, 1.7, 500); camera.position.copy(position);
  city.update(0.1, 0.05, position, camera.position, camera, position, true);
  assert.equal(city.transitHall.group.visible, false, 'the display survived its detailed building');
});
