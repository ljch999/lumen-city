import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VEIL_PAVILION } from '../src/city/veil-pavilion.js';
import { ATLAS_TOWER, ATLAS_NAVIGATION_ROUTES, ATLAS_SLABS, createAtlasTower, nearAtlasControl, atlasSurface } from '../src/city/atlas-tower.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
import { createRoadRouter } from '../src/city/road-routing.js';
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
function fixed(city, x, z) {
  return city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
}


function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 800 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z);
    controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11,
    `walking to ${x}, ${z} was blocked at ${controls.position.toArray()}`);
}

function local(x, z) { return [ATLAS_TOWER.x - x, ATLAS_TOWER.z - z]; }

test('the entrance reaches the city model and changes visible simulated scenarios', () => {
  const { city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·ATLAS 数字孪生中心入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  walkTo(controls, ...local(0, 1)); assert.ok(nearAtlasControl(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(city.atlas.group.visible, true);
  city.atlas.group.updateMatrixWorld(true);
  const table = createAtlasTower().colliders.find((box) => Math.abs(box.minX - 0.4) < 0.001 && Math.abs(box.maxZ + 0.95) < 0.001);
  assert.ok(table, 'model table collision is missing');
  for (const name of ['Traffic scenario', 'Green space scenario', 'Rainwater scenario']) {
    const bounds = new THREE.Box3().setFromObject(city.atlas.group.getObjectByName(name));
    assert.ok(bounds.min.x >= ATLAS_TOWER.x - table.maxX && bounds.max.x <= ATLAS_TOWER.x - table.minX &&
      bounds.min.z >= ATLAS_TOWER.z - table.maxZ && bounds.max.z <= ATLAS_TOWER.z - table.minZ && bounds.max.y <= table.walkMaxY,
    `${name} leaves the model-table collision: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  }
  for (const [name, description] of [['Green space scenario', '绿色空间'], ['Rainwater scenario', '雨水通路'], ['Traffic scenario', '交通连线']]) {
    assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, new RegExp(description));
    assert.equal(city.atlas.group.getObjectByName(name).visible, true);
  }
  walkTo(controls, ATLAS_TOWER.entranceX, ATLAS_TOWER.entranceZ);
});

test('both stair flights lead to the upper gallery and return to the entrance', () => {
  const { controls } = fixture(); assert.equal(controls.travelTo(ATLAS_TOWER.entranceX, ATLAS_TOWER.entranceZ), true);
  const forward = [[0,7], [-7.9,7], [-7.9,-4], [-5.3,-4], [-5.3,6.3], [0,6.3], [0,-5]];
  for (const point of forward) walkTo(controls, ...local(...point));
  assert.ok(Math.abs(controls.position.y - 4.9) < 0.02, `gallery height: ${controls.position.y}`);
  const reverse = [[0,6.3], [-5.3,6.3], [-5.3,-4], [-7.9,-4], [-7.9,7], [0,7], [0,10.25]];
  for (const point of reverse) walkTo(controls, ...local(...point));
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02, `return height: ${controls.position.y}`);
});

test('the visible treads support the player and the guards stop falls on both flights', () => {
  const { city, camera, controls } = fixture(), model = createAtlasTower(); model.group.updateMatrixWorld(true);
  for (const [x, z, reference] of [[-7.9,4.1,0.35], [-7.9,-2.3,1.6], [-5.3,-4,1.6], [-5.3,0.1,2.24], [0,6.5,3.2]]) {
    const height = atlasSurface(x, z, reference);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, height + 0.03, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(model.group, true)[0];
    assert.ok(hit && Math.abs(hit.point.y - height) < 0.04, `tread mismatch at ${x},${z}`);
  }
  for (const [startX, startZ, feet, targetX, targetZ, check] of [
    [-2.8, 0, 3.2, -5.3, 0, (x) => x > -3.7], [-7.9, -6, 3.2, -7.9, -3.5, (x, z) => z < -5.3],
    [-7.9, 6.4, 3.2, -7.9, 3.5, (x, z) => z > 5.3], [-7.9, 1, atlasSurface(-7.9, 1, 1), -5.3, 1, (x) => x < -6.95],
  ]) {
    const [sx, sz] = local(startX, startZ), [tx, tz] = local(targetX, targetZ);
    controls.position.set(sx, feet + 1.7, sz); camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
    controls.state.yaw = Math.atan2(sx - tx, sz - tz); key('keydown', 'KeyW');
    for (let tick = 0; tick < 100; tick += 1) controls.update(0.02); key('keyup', 'KeyW');
    assert.ok(check(ATLAS_TOWER.x - controls.position.x, ATLAS_TOWER.z - controls.position.z), `guard crossed: ${controls.position.toArray()}`);
    assert.ok(Math.abs(controls.position.y - feet - 1.7) < 0.02, 'player fell through the guard');
  }
  for (const [x, z, reference] of [[-7.9,1,1], [-5.3,1,2.6], [-7.9,-4,1.6]]) {
    const feet = atlasSurface(x, z, reference), [wx, wz] = local(x, z);
    controls.position.set(wx, feet + 1.7, wz); camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
    assert.equal(controls.jump(), true);
    for (let tick = 0; tick < 200 && controls.state.jumping; tick += 1) controls.update(0.02);
    assert.equal(controls.state.jumping, false); assert.ok(Math.abs(controls.position.y - feet - 1.7) < 0.03);
    assert.ok(Math.hypot(controls.position.x - wx, controls.position.z - wz) < 0.05);
  }
});

test('the three upper-gallery samples remain within the table collision', () => {
  const model = createAtlasTower(); model.group.updateMatrixWorld(true);
  const table = model.layerColliders.find((box) => box.kind === 'landmark' && Math.abs(box.minX - 2.3) < 0.001);
  assert.ok(table, 'upper-gallery table collision is missing');
  for (const x of [3.1, 4.3, 5.5]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, table.maxY - 0.01, -1.8), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(model.group, true)[0];
    assert.ok(hit && hit.point.y > 4.2 && hit.point.y < table.maxY, `sample missing or above collision at ${x}`);
  }
});

test('the neighboring buildings and street furniture remain clear of the tower', () => {
  const { city } = fixture(), model = createAtlasTower(), record = city.buildings.find((item) => item.type === 'atlasTower');
  assert.ok(record); assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [382.5, 382.5, Math.PI, 1, 1, 1]);
  model.group.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -11.001 && bounds.max.x <= 11.001 && bounds.min.z >= -11.001 && bounds.max.z <= 11.001 && bounds.max.y <= 38.301,
    `tower exceeds the plot: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  for (const [x, z] of [[366.15,373.5], [395.85,391.5], [395.85,346.5]]) assert.ok(fixed(city, x, z).some((box) => box.kind === 'streetlight' && box.minX < x && box.maxX > x));
  assert.ok(city.buildings.some((item) => item.type === 'veilPavilion' && item.x === VEIL_PAVILION.x));
  assert.ok(city.buildings.some((item) => item.type === 'tideCafe' && item.x === 337.5 && item.z === 382.5));
});

test('the four-sided facade remains outside the tower skin and inside its existing collision envelope', () => {
  const model = createAtlasTower(), candidates = model.layerColliders.filter((box) => box.minY >= 8.35 && box.maxY <= 34 && box.maxY - box.minY > 4);
  const tiers = candidates.slice(0, 3), envelopes = candidates.slice(3, 6), faces = tiers.map(() => new Set());
  assert.equal(tiers.length, 3); assert.equal(envelopes.length, 3);
  const matrix = new THREE.Matrix4(), geometryBounds = new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5));
  model.group.traverse((object) => {
    if (!object.isInstancedMesh || !object.material.name.startsWith('ATLAS facade')) return;
    for (let i = 0; i < object.count; i += 1) {
      object.getMatrixAt(i, matrix); const bounds = geometryBounds.clone().applyMatrix4(matrix);
      const index = envelopes.findIndex((box) => bounds.min.x >= box.minX - 1e-5 && bounds.max.x <= box.maxX + 1e-5 &&
        bounds.min.z >= box.minZ - 1e-5 && bounds.max.z <= box.maxZ + 1e-5 && bounds.min.y >= box.minY - 1e-5 && bounds.max.y <= box.maxY + 1e-5);
      assert.notEqual(index, -1, `facade exceeds the equipment envelope: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
      const tier = tiers[index];
      if (bounds.min.z > tier.maxZ + 0.001) faces[index].add('front');
      else if (bounds.max.z < tier.minZ - 0.001) faces[index].add('back');
      else if (bounds.min.x > tier.maxX + 0.001) faces[index].add('right');
      else if (bounds.max.x < tier.minX - 0.001) faces[index].add('left');
      else assert.fail(`facade intersects the tower skin: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
    }
  });
  for (const seen of faces) assert.deepEqual([...seen].sort(), ['back', 'front', 'left', 'right']);
});

test('facade lighting follows each city through day, night, and detail reloads', () => {
  const first = fixture(), second = fixture();
  const near = new THREE.Vector3(ATLAS_TOWER.entranceX, 1.7, ATLAS_TOWER.entranceZ);
  const far = new THREE.Vector3(0, 1.7, 0);
  const update = (item, position) => { item.camera.position.copy(position); item.city.update(0, 0, position, position, item.camera, position); };
  const lightIn = (scene) => {
    let light = null;
    scene.traverse((object) => { if (object.isInstancedMesh && object.material.name === 'ATLAS facade light') light = object.material; });
    return light;
  };
  update(first, near); update(second, near);
  const firstLight = lightIn(first.scene), secondLight = lightIn(second.scene);
  assert.ok(firstLight && secondLight); assert.notEqual(firstLight, secondLight);
  assert.equal(firstLight.emissiveIntensity, 0); assert.equal(secondLight.emissiveIntensity, 0);
  first.city.advanceTime(); update(first, near);
  assert.ok(firstLight.emissiveIntensity > 0); assert.equal(secondLight.emissiveIntensity, 0);
  update(first, far); assert.equal(lightIn(first.scene), null);
  update(first, near); assert.equal(lightIn(first.scene), firstLight); assert.ok(firstLight.emissiveIntensity > 0);
  first.city.advanceTime(); first.city.advanceTime(); update(first, near);
  assert.equal(firstLight.emissiveIntensity, 0);
  second.city.advanceTime(); update(second, near);
  assert.ok(secondLight.emissiveIntensity > 0); assert.equal(firstLight.emissiveIntensity, 0);
});

test('VEIL and ATLAS connect across the marked crossing without fixed obstacles', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city);
  for (const path of ATLAS_NAVIGATION_ROUTES) for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `blocked path at ${x},${z}`);
    }
  }
  const forward = router.route({ x: VEIL_PAVILION.entranceX, z: VEIL_PAVILION.entranceZ }, { x: ATLAS_TOWER.entranceX, z: ATLAS_TOWER.entranceZ }, 'walk');
  const reverse = router.route({ x: ATLAS_TOWER.entranceX, z: ATLAS_TOWER.entranceZ }, { x: VEIL_PAVILION.entranceX, z: VEIL_PAVILION.entranceZ }, 'walk');
  for (const route of [forward, reverse]) {
    assert.equal(route.ok, true, route.reason);
    assert.ok(route.path.some(({ x, z }) => Math.abs(x - 396.5) < 0.15 && z >= 351.4 && z <= 365.6), `route missed crossing: ${JSON.stringify(route.path)}`);
  }
  assert.equal(controls.travelTo(VEIL_PAVILION.entranceX, VEIL_PAVILION.entranceZ), true);
  for (const point of forward.path) walkTo(controls, point.x, point.z);
  for (const point of reverse.path) walkTo(controls, point.x, point.z);
});

test('both gallery floors have rain cover and upper equipment volumes block map placement', () => {
  const { city, camera, controls } = fixture(); city.toggleWeather();
  for (const [x, y, z, sheltered] of [[382.5,1.7,382.5,true], [382.5,4.9,382.5,true], [382.5,1.7,372.9,true], [382.5,1.7,370.5,false]]) {
    camera.position.set(x, y, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain cover at ${x},${y},${z}`);
  }
  assert.equal(controls.toggleFlight(), true); assert.equal(controls.travelTo(381.5,383.5,16), true);
  assert.ok(!ATLAS_SLABS.some((box) => controls.position.x > box.minX && controls.position.x < box.maxX && controls.position.z > box.minZ && controls.position.z < box.maxZ && controls.position.y > box.minY && controls.position.y < box.maxY), 'flight position entered a sealed equipment floor');
  const [x, z] = local(0, 6.3); controls.position.set(x, 5.4, z);
  assert.equal(controls.toggleFlight(), true); assert.ok(Math.abs(controls.position.y - 4.9) < 0.02, `upper landing height ${controls.position.y}`);
});
