import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { isWalkable } from '../src/city/navigation.js';
import { createLightArtCenter, LIGHT_ART_BASE, LIGHT_ART_UPPER, LIGHT_ART_ROOF } from '../src/city/light-art-center.js';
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

test('the real gallery keeps its street entrance, pedestrian approaches and nearby transit clear', () => {
  const scene = new THREE.Scene(), city = createCity(scene), model = createLightArtCenter();
  const site = city.buildings.find((record) => record.type === 'lightArtCenter');
  assert.ok(site && site.x === 202.5 && site.z === -67.5 && site.rotation === 0, 'the art center is missing or rotated');
  const stops = city.map.busStops.filter((stop) => stop.name === 'CENTRAL EAST');
  assert.equal(stops.length, 2);
  assert.ok(stops.every((stop) => stop.road === 135 && stop.z === -22.5), 'the C1 stops moved');
  const walkable = (x, z) => {
    const fixed = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
    const ground = city.nearbyLayerObstacles(x, z).filter((box) => box.minY < 1.8 && box.maxY > 0);
    return isWalkable(x, z, fixed.concat(ground), city.limit);
  };
  for (const route of model.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let step = 0; step <= steps; step += 1) {
      const x = site.x + THREE.MathUtils.lerp(a.x, b.x, step / steps), z = site.z + THREE.MathUtils.lerp(a.z, b.z, step / steps);
      assert.ok(walkable(x, z), `gallery route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  assert.equal(city.groundHeight(site.x, -45), 0, 'the building footprint intruded into the road');
  assert.equal(city.groundHeight(site.x, site.z + 8), LIGHT_ART_BASE);
  assert.equal(city.walkSurface(site.x, site.z + 8, LIGHT_ART_UPPER), LIGHT_ART_UPPER);
  assert.equal(city.walkSurface(site.x, site.z + 8, LIGHT_ART_ROOF), LIGHT_ART_ROOF);
  for (const height of [LIGHT_ART_UPPER, LIGHT_ART_ROOF]) {
    assert.ok(city.cameraSlabs.some((slab) => Math.abs(slab.maxY - height) < 0.001 && slab.minX < site.x && slab.maxX > site.x && slab.minZ < site.z && slab.maxZ > site.z), `missing camera slab at ${height}`);
  }
  const camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  canvas.requestPointerLock = noop; camera.position.set(site.x, 1.7, site.z + 16);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  assert.equal(controls.travelTo(site.x, site.z + 8), true);
  assert.ok(Math.abs(controls.position.y - 1.7 - LIGHT_ART_BASE) < 0.01, 'map travel missed the ground floor');
  assert.equal(controls.toggleObservation(), true);
  camera.position.set(site.x, LIGHT_ART_UPPER + 1.7, site.z + 8);
  assert.equal(controls.travelToObservation(), true);
  assert.ok(Math.abs(controls.position.y - 1.7 - LIGHT_ART_UPPER) < 0.01, 'observation travel missed the upper gallery');
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x, LIGHT_ART_ROOF + 3, site.z + 8);
  assert.equal(controls.toggleFlight(), true);
  assert.ok(Math.abs(controls.position.y - 1.7 - LIGHT_ART_ROOF) < 0.01, 'flight missed the roof');
  controls.position.set(site.x + 3, LIGHT_ART_UPPER + 1.7, site.z + 3.2);
  const color = city.lightArt.group.children[1].material.color.getHex();
  assert.equal(controls.toggleDrive(), true);
  assert.notEqual(city.lightArt.group.children[1].material.color.getHex(), color, 'the real console did not alter the sculpture');
  assert.match(controls.state.driveNotice, /霓虹/);
  city.toggleWeather();
  for (const [y, sheltered] of [[1.7, true], [LIGHT_ART_UPPER + 1.7, true], [LIGHT_ART_ROOF + 2, false]]) {
    camera.position.set(site.x, y, site.z + 8);
    city.update(y, 0.5, camera.position, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain cover at ${y}`);
  }
});

test('a visitor enters the real gallery, pauses by an exhibit and returns to the street', () => {
  const scene = new THREE.Scene(), city = createCity(scene), model = createLightArtCenter();
  const site = city.buildings.find((record) => record.type === 'lightArtCenter');
  const viewer = new THREE.Vector3(site.x + 12, 1.7, site.z + 10), camera = new THREE.PerspectiveCamera();
  camera.position.copy(viewer);
  const outside = model.routes.map(() => new Set()), reached = model.routes.map(() => new Map());
  let completed = false;
  for (let tick = 0; tick < 6000 && !completed; tick += 1) {
    city.update(tick * 0.1, 0.1, viewer, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2 - site.x, z = (person.minZ + person.maxZ) / 2 - site.z;
      for (const [index, route] of model.routes.entries()) {
        const first = route.points[0], end = route.points.at(-1);
        if (Math.hypot(x - first.x, z - first.z) < 0.35) {
          if ((reached[index].get(person) || 0) >= 20) completed = true;
          outside[index].add(person);
        }
        if (outside[index].has(person) && Math.hypot(x - end.x, z - end.z) < 0.12) reached[index].set(person, (reached[index].get(person) || 0) + 1);
      }
    }
  }
  assert.ok(completed, 'no gallery visitor entered, paused and returned to the street');
});
