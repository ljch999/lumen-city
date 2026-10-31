import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCivicLandmark } from '../src/city/civic-landmarks.js';
import { isWalkable } from '../src/city/navigation.js';

const noop = () => {};
const context = new Proxy({
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
  measureText: (text) => ({ width: text.length * 9 }),
}, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: (tag) => tag === 'canvas' ? { getContext: () => context } : {} };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};

test('airport terminal has two open entrances while walls, furniture and planes remain solid', () => {
  const airport = createCivicLandmark('airport');
  const walkable = (x, z) => isWalkable(x, z, airport.colliders, 1000);
  for (const x of [-121.4, -120, -118.6]) for (let z = 32; z >= -49; z -= 0.05) {
    assert.ok(walkable(x, z), `airport route blocked at (${x.toFixed(2)}, ${z.toFixed(2)})`);
  }
  assert.equal(walkable(-138, 3), false, 'front glazing should block passage');
  assert.equal(walkable(-152, -19), false, 'side wall should block passage');
  assert.equal(walkable(-112, -10), false, 'check-in desk should block passage');
  assert.equal(walkable(-57, 58), false, 'parked plane should block passage');
});

test('the hangar connects to the apron and allows walking around its maintenance aircraft', () => {
  const airport = createCivicLandmark('airport');
  const walkable = (x, z) => isWalkable(x, z, airport.colliders, 1000);
  for (let z = 4; z <= 40; z += 0.1) assert.ok(walkable(-120, z), `terminal exit blocked at ${z.toFixed(1)}`);
  for (let x = -120; x <= -104; x += 0.1) assert.ok(walkable(x, 40), `apron connector blocked at ${x.toFixed(1)}`);
  for (let z = 40; z <= 80.5; z += 0.1) assert.ok(walkable(-104, z), `hangar approach blocked at ${z.toFixed(1)}`);
  for (const z of [80.5, 101.5]) for (let x = -104; x >= -147; x -= 0.1) {
    assert.ok(walkable(x, z), `hangar aisle blocked at (${x.toFixed(1)}, ${z})`);
  }
  assert.equal(walkable(-134, 91), false, 'maintenance aircraft should block passage');
  assert.equal(walkable(-153, 91), false, 'back wall should block passage');
  assert.equal(walkable(-133, 108), false, 'side wall should block passage');
});

test('the integrated terminal connects airport road and apron, with nearby passengers and lighting', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene);
  const x = -930;
  for (let z = -778; z >= -859; z -= 0.05) {
    const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(x, z, obstacles, city.limit), `terminal street-to-apron route blocked at (${x}, ${z.toFixed(2)})`);
    assert.notEqual(city.groundHeight(x, z), null);
  }
  for (let x = -930; x <= -918; x += 0.05) {
    const obstacles = city.nearbyObstacles(x, -859).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(x, -859, obstacles, city.limit), `terminal-to-apron connector blocked at ${x.toFixed(2)}`);
    assert.ok(city.groundHeight(x, -859) >= 0.049, 'terminal-to-apron connector has no raised pavement');
  }
  for (const z of [-729.5, -708.5]) for (let x = -914; x >= -957; x -= 0.2) {
    const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(x, z, obstacles, city.limit), `real hangar aisle blocked at (${x.toFixed(1)}, ${z})`);
    assert.notEqual(city.groundHeight(x, z), null);
  }
  const terminal = scene.getObjectByName('Lumen airport terminal');
  assert.ok(terminal, 'terminal missing from city');
  const lights = terminal.children.filter((item) => item.isPointLight);
  assert.equal(lights.length, 2);
  const player = new THREE.Vector3(-930, 1.78, -825);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player);
  city.advanceTime();
  let seenPassenger = false;
  for (let tick = 0; tick < 1200; tick += 1) {
    city.update(tick * 0.05, 0.05, player, camera.position, camera);
    if (city.pedestrianObstacles.some((box) => box.minX > -936 && box.maxX < -924 && box.minZ > -851 && box.maxZ < -807)) seenPassenger = true;
    if (tick % 20 === 0) for (let z = -850; z <= -808; z += 0.5) {
      assert.ok(isWalkable(x, z, city.pedestrianObstacles, city.limit), 'passengers blocked the central terminal aisle');
    }
  }
  assert.ok(seenPassenger, 'no pedestrians used the terminal');
  assert.ok(lights.some((light) => light.visible && light.intensity > 0), 'night lighting was not active near the terminal');
  const hangar = scene.getObjectByName('Lumen aircraft hangar');
  assert.ok(hangar, 'hangar missing from city');
  const hangarLights = hangar.children.filter((item) => item.isPointLight);
  player.set(-943, 1.7, -729.5);
  city.update(60.5, 0.05, player, camera.position, camera);
  assert.ok(hangarLights.some((light) => light.visible && light.intensity > 0), 'night lighting was not active in the hangar');
  player.set(-700, 1.7, -800);
  city.update(61, 0.05, player, camera.position, camera);
  assert.ok(lights.every((light) => !light.visible), 'terminal lighting stayed active far from the player');
  assert.ok(hangarLights.every((light) => !light.visible), 'hangar lighting stayed active far from the player');
});
