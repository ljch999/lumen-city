import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAtelierTower } from '../src/city/buildings.js';
import { ATELIER_STUDIO, nearAtelierConsole } from '../src/city/atelier-studio.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
import { createRoadRouter, createNavigationTracker } from '../src/city/road-routing.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
class Surface extends EventTarget {
  style = {}; hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  requestPointerLock() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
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

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(10.5, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { city, camera, controls, scene };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkUntil(controls, code, arrived) {
  key('keydown', code);
  for (let i = 0; i < 400 && !arrived(); i += 1) controls.update(0.05);
  key('keyup', code);
  assert.ok(arrived(), `walking was blocked at ${controls.position.toArray()}`);
}

test('a visitor walks both flights to the gallery and returns to the street', () => {
  const { city, controls } = fixture(), site = ATELIER_STUDIO;
  const place = cityPlaces(city).find(([name]) => name === 'ATELIER 城市影像工坊·入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z + 7.1);
  walkUntil(controls, 'KeyA', () => controls.position.x < site.x - 5.4);
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 9.1);
  assert.ok(Math.abs(controls.position.y - 3.8) < 0.02, 'first flight did not reach the landing');
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x - 2.9);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 6.1);
  assert.ok(Math.abs(controls.position.y - 5.9) < 0.02, 'second flight did not reach the gallery');
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x - 0.2);
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z + 3.0);
  assert.equal(city.walkSurface(controls.position.x, controls.position.z, site.level), site.level);
  assert.equal(controls.toggleFlight(), true);
  controls.position.y += 0.3;
  assert.equal(controls.toggleFlight(), true, 'could not land on the upper gallery');
  assert.ok(Math.abs(controls.position.y - site.level - 1.7) < 1e-6);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 6.1);
  walkUntil(controls, 'KeyA', () => controls.position.x < site.x - 2.7);
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 9.1);
  walkUntil(controls, 'KeyA', () => controls.position.x < site.x - 5.4);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 7.0);
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02, 'did not return to the ground floor');
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x - 0.2);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.entranceZ);
});

test('a reachable studio camera pauses and resumes the rotating still life', () => {
  const { scene, city, camera, controls } = fixture(), site = ATELIER_STUDIO;
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z + 2.4);
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x + 4.25);
  walkUntil(controls, 'KeyW', () => nearAtelierConsole(controls.position));
  const turntable = scene.getObjectByName('Atelier rotating still life');
  assert.ok(turntable); let time = 0;
  const step = (delta) => { city.update(time, delta, controls.position, camera.position, camera); time += delta; };
  step(0.2); const moving = turntable.rotation.y;
  step(0.5); assert.notEqual(turntable.rotation.y, moving);
  assert.equal(controls.toggleDrive(), true); const paused = turntable.rotation.y;
  step(0.5); assert.equal(turntable.rotation.y, paused);
  assert.equal(controls.toggleDrive(), true); step(0.5); assert.notEqual(turntable.rotation.y, paused);
  controls.state.started = false; assert.equal(controls.toggleDrive(), false); controls.state.started = true;
  assert.equal(controls.toggleObservation(), true); assert.equal(controls.toggleDrive(), false); assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleFlight(), true); assert.equal(controls.toggleDrive(), false);
});

test('stairs, guards, gallery walls and studio objects agree with collision and support', () => {
  const { city } = fixture(), site = ATELIER_STUDIO, tower = createAtelierTower();
  tower.group.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 13), new THREE.Vector3(0, 0, -1)).intersectObject(tower.group, true)[0];
  assert.ok(hit && hit.distance > 10, 'the visible entrance is closed');
  const at = (x, z, y) => city.nearbyObstacles(site.x + x, site.z + z).filter((box) => box.walkMaxY === undefined || y < box.walkMaxY - 0.02)
    .concat(city.nearbyLayerObstacles(site.x + x, site.z + z).filter((box) => y < box.maxY - 0.02 && y + 1.8 > box.minY + 0.02));
  assert.equal(isWalkable(site.x, site.z + 8, at(0, 8, 0), 200), true);
  assert.equal(isWalkable(site.x + 4.4, site.z - 3, at(4.4, -3, 0), 200), false);
  assert.equal(city.walkSurface(site.x - 5.6, site.z + 2.1, 0.6), 0.6);
  assert.equal(city.walkSurface(site.x - 2.8, site.z - 4.0, 2.7), 2.7);
  assert.equal(city.walkSurface(site.x, site.z + 1, site.level), site.level);
  assert.equal(isWalkable(site.x - 1.4, site.z, at(-1.4, 0, site.level), 200), false, 'open stairwell has no guard');
  assert.equal(isWalkable(site.x - 1.4, site.z - 7.5, at(-1.4, -7.5, site.level), 200), false, 'upper landing edge has no guard');
  assert.equal(isWalkable(site.x + 8.1, site.z, at(8.1, 0, site.level), 200), false, 'upper facade has no collision');
  assert.equal(city.walkSurface(site.x + 9, site.z, site.level), null, 'upper podium roof incorrectly yielded a ground floor');
  for (const [x, z, feet] of [[-5.6, 3, 0.45], [-5.6, -5, 1.8], [-2.8, -5, 2.55], [-2.8, 4, 4.05]]) {
    const height = city.walkSurface(site.x + x, site.z + z, feet);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, height + 0.03, z), new THREE.Vector3(0, -1, 0));
    const support = ray.intersectObject(tower.group, true)[0];
    assert.ok(support && Math.abs(support.point.y - height) < 0.04, `visible tread differs from walking height at ${x}, ${z}`);
  }
});

test('a visitor cannot enter the solid side of a high stair tread from the ground floor', () => {
  const { controls } = fixture(), site = ATELIER_STUDIO;
  controls.position.set(site.x, 1.7, site.z - 3); controls.toggleView(); controls.state.yaw = 0;
  key('keydown', 'KeyA');
  for (let tick = 0; tick < 60; tick += 1) controls.update(0.05);
  key('keyup', 'KeyA');
  assert.ok(controls.position.x > site.x - 1.1, `entered a high step from its side at ${controls.position.x}`);
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02);
});

test('jumping sideways from the stairwell cannot cross the gallery floor edge', () => {
  const { city, controls } = fixture(), site = ATELIER_STUDIO;
  const feet = city.walkSurface(site.x - 2.0, site.z, 3.3);
  controls.position.set(site.x - 2.0, feet + 1.7, site.z); controls.toggleView(); controls.state.yaw = 0;
  assert.equal(controls.jump(), true);
  key('keydown', 'KeyD'); let farthest = controls.position.x;
  for (let tick = 0; tick < 150 && controls.state.jumping; tick += 1) {
    controls.update(0.02); farthest = Math.max(farthest, controls.position.x);
  }
  key('keyup', 'KeyD');
  assert.ok(farthest < site.x - 1.7, `jump crossed the floor edge at ${farthest}`);
  assert.ok(controls.position.y - 1.7 < site.level, 'jump snapped onto the gallery through the edge');
});

test('flight landing near the outer podium cannot pass through its roof to the ground floor', () => {
  const { controls } = fixture(), site = ATELIER_STUDIO;
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 9, site.level + 1.7, site.z);
  assert.equal(controls.toggleFlight(), true);
  const x = controls.position.x - site.x, z = controls.position.z - site.z, feet = controls.position.y - 1.7;
  assert.ok(feet > 4 || Math.abs(x) >= 10.4 || Math.abs(z) >= 10.4,
    `flight landed through the podium roof at ${x}, ${feet}, ${z}`);
});

test('flight landing cannot snap through the tower ceiling or the stairwell skylight', () => {
  for (const [dx, dz, startFeet] of [[0, 0, 9.3], [-5.6, -9, 9.3], [0, 0, 8.32], [-5.6, -9, 7.11], [0, 0, 7], [0, 0, 6.56], [-5.6, -9, 5.34]]) {
    const { controls } = fixture(), site = ATELIER_STUDIO;
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(site.x + dx, startFeet + 1.7, site.z + dz);
    const landed = controls.toggleFlight(), roof = dx === 0 ? 8.37 : 7.16;
    if (!landed && startFeet < roof && startFeet + 0.915 >= roof) {
      assert.equal(controls.state.mode, 'fly');
      continue;
    }
    assert.equal(landed, true);
    const x = controls.position.x - site.x, z = controls.position.z - site.z, feet = controls.position.y - 1.7;
    const crossedSkylight = x >= -7 && x <= -1.4 && z >= -10.4 && z < 5.5 && startFeet + 0.915 >= 7.16 && feet < 7.16;
    const crossedGalleryCeiling = Math.hypot(x, z) <= 8.1 && startFeet + 0.915 >= 8.37 && feet < 8.37;
    assert.ok(!crossedSkylight && !crossedGalleryCeiling,
      `flight crossed a roof from ${dx}, ${startFeet}, ${dz} before landing at ${x}, ${feet}, ${z}`);
    if (startFeet + 0.915 < roof && startFeet + 1.83 > roof) {
      assert.ok(Math.hypot(x - dx, z - dz) < 1e-6, 'a head overlapping the ceiling from below should land in place');
      assert.ok(Math.abs(feet - (dx === 0 ? site.level : 2.1)) < 1e-6, 'landing did not reach the supported floor below');
    }
  }
});

test('ordinary jumps land on the gallery and stairs without crossing their ceilings', () => {
  for (const [dx, dz, referenceFeet] of [[0, 0, 4.2], [-2.8, 4, 4.2]]) {
    const { city, camera, controls } = fixture(), site = ATELIER_STUDIO;
    const feet = city.walkSurface(site.x + dx, site.z + dz, referenceFeet);
    controls.position.set(site.x + dx, feet + 1.7, site.z + dz); controls.toggleView();
    camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
    assert.equal(controls.jump(), true);
    let highestHead = controls.position.y + 0.13;
    for (let tick = 0; tick < 150 && controls.state.jumping; tick += 1) {
      controls.update(0.02); highestHead = Math.max(highestHead, controls.position.y + 0.13);
    }
    assert.equal(controls.state.jumping, false, `jump did not land at ${dx}, ${dz}`);
    assert.ok(Math.abs(controls.position.y - 1.7 - feet) < 0.02, `jump landed at ${controls.position.y - 1.7} instead of ${feet} at ${dx}, ${dz}`);
    assert.ok(highestHead < (dx === 0 ? 8.37 : 7.16), `jump passed through a ceiling at ${dx}, ${dz}`);
  }
});

test('the upper gallery is hollow with clear sightlines to its transparent outer windows', () => {
  const tower = createAtelierTower(); tower.group.updateMatrixWorld(true);
  const glass = tower.group.getObjectByName('Atelier mezzanine perimeter glass');
  assert.ok(glass && glass.material.transparent && glass.material.side === THREE.DoubleSide);
  for (const direction of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(0, 5.9, 0), direction).intersectObject(tower.group, true)[0];
    assert.ok(hit && hit.distance > 7.8 && ['Atelier mezzanine perimeter glass', 'Atelier gallery window mullion'].includes(hit.object.name),
      `upper gallery view was blocked by ${hit?.object.name} at ${hit?.distance}`);
  }
});

test('both stair flights remain traversable at sprint speed in both directions', () => {
  const { controls } = fixture(), site = ATELIER_STUDIO;
  controls.position.set(site.x - 5.6, 1.7, site.z + 6.2); controls.toggleView(); controls.state.yaw = 0;
  key('keydown', 'ShiftLeft'); key('keydown', 'KeyW');
  for (let tick = 0; tick < 30; tick += 1) controls.update(0.05);
  assert.ok(controls.position.z < site.z - 7.5 && Math.abs(controls.position.y - 3.8) < 0.02, 'sprinting up the first flight stalled');
  controls.position.set(site.x - 2.8, 3.8, site.z - 8.2); controls.state.yaw = Math.PI;
  for (let tick = 0; tick < 30; tick += 1) controls.update(0.05);
  assert.ok(controls.position.z > site.z + 5.8 && Math.abs(controls.position.y - 5.9) < 0.02, 'sprinting up the second flight stalled');
  controls.state.yaw = 0;
  for (let tick = 0; tick < 30; tick += 1) controls.update(0.05);
  assert.ok(controls.position.z < site.z - 7.5 && Math.abs(controls.position.y - 3.8) < 0.02, 'sprinting down the second flight stalled');
  controls.position.set(site.x - 5.6, 3.8, site.z - 8.2); controls.state.yaw = Math.PI;
  for (let tick = 0; tick < 30; tick += 1) controls.update(0.05);
  key('keyup', 'KeyW'); key('keyup', 'ShiftLeft');
  assert.ok(controls.position.z > site.z + 5.8 && Math.abs(controls.position.y - 1.7) < 0.02, 'sprinting down the first flight stalled');
});

test('gallery and stairwell shelter rain while flight map travel avoids the tower', () => {
  const { city, camera, controls } = fixture(), site = ATELIER_STUDIO; city.toggleWeather();
  for (const [dx, y, dz, sheltered] of [[0, 1.7, 0, true], [0, 1.7, 10.8, true], [-5.6, 3.4, -7, true], [0, 5.9, 1, true], [0, 1.7, 13, false]]) {
    camera.position.set(site.x + dx, y, site.z + dz);
    city.update(0.5, 0.5, controls.position, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${dx}, ${y}, ${dz}`);
  }
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 25, 10, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  const boxes = city.nearbyLayerObstacles(controls.position.x, controls.position.z).filter((box) => box.minY < 10 && box.maxY > 10);
  assert.ok(isWalkable(controls.position.x, controls.position.z, boxes, city.limit));
});

test('the round tower and upper stair guards are covered by their layered collision volumes', () => {
  const tower = createAtelierTower(); tower.group.updateMatrixWorld(true);
  const names = new Set(['curved curtain wall', 'curved reflective windows', 'lit curved offices', 'Atelier mezzanine perimeter glass', 'Atelier gallery window mullion',
    'Atelier upper stair guard', 'Atelier upper west guard', 'Atelier upper flight guard']);
  const instance = new THREE.Matrix4(), matrix = new THREE.Matrix4(), point = new THREE.Vector3(); let checked = 0;
  tower.group.traverse((mesh) => {
    if (!mesh.isMesh || !names.has(mesh.name)) return;
    const positions = mesh.geometry.getAttribute('position');
    for (let index = 0; index < (mesh.isInstancedMesh ? mesh.count : 1); index += 1) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(index, instance); matrix.multiplyMatrices(mesh.matrixWorld, instance); }
      else matrix.copy(mesh.matrixWorld);
      for (let vertex = 0; vertex < positions.count; vertex += 1) {
        point.fromBufferAttribute(positions, vertex).applyMatrix4(matrix);
        checked += 1;
        assert.ok(tower.layerColliders.some((box) => point.y >= box.minY - 0.04 && point.y <= box.maxY + 0.04 &&
          point.x >= box.minX - 0.04 && point.x <= box.maxX + 0.04 && point.z >= box.minZ - 0.04 && point.z <= box.maxZ + 0.04),
        `visible ${mesh.name} is outside collision at ${point.x}, ${point.y}, ${point.z}`);
      }
    }
  });
  assert.ok(checked > 100);
});

test('the mapped entrance connects to the street without crossing fixed obstacles', () => {
  const { city } = fixture(), site = ATELIER_STUDIO;
  const tracker = createNavigationTracker(createRoadRouter(city), city.districtAt);
  const destination = { x: site.entranceX, z: site.entranceZ }; tracker.setDestination(destination);
  const route = tracker.update(new THREE.Vector3(-45, 1.7, -135), 'walk').route;
  assert.equal(route.ok, true, route.reason);
  assert.ok(Math.hypot(route.path.at(-1).x - destination.x, route.path.at(-1).z - destination.z) < 0.01);
  for (let i = 1; i < route.path.length; i += 1) {
    const a = route.path[i - 1], b = route.path[i], steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
    for (let step = 0; step <= steps; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / steps), z = THREE.MathUtils.lerp(a.z, b.z, step / steps);
      const fixed = city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
      assert.ok(isWalkable(x, z, fixed, city.limit), `route intersects an obstacle at ${x}, ${z}`);
    }
  }
});
