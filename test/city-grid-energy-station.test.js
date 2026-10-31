import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRID_STATION, GRID_NAVIGATION_ROUTES, createGridStation, createGridActivity, nearGridConsole } from '../src/city/grid-energy-station.js';
import { CORE_CENTER } from '../src/city/core-data-center.js';
import { roadWidth } from '../src/city/districts.js';
import { PLAYER_RADIUS, isWalkable } from '../src/city/navigation.js';
import { createControls } from '../src/city/controls.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { cityPlaces } from '../src/city/city-places.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true),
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
  const loader = new GLTFLoader(); loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(GRID_STATION.x - 3, 6, GRID_STATION.z - 18); camera.lookAt(GRID_STATION.x, 1, GRID_STATION.z);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 1000 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `walking to ${x},${z} blocked at ${controls.position.toArray()}`);
}
const local = (x, z) => [GRID_STATION.x - x, GRID_STATION.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('the energy model can be reached, switched through three simulated scenarios and exited', () => {
  const { scene, city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·GRID 城市能源调度站入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  const record = city.buildings.find((item) => item.type === 'gridStation');
  assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [112.5, 832.5, Math.PI, 1, 1, 1]);
  walkTo(controls, ...local(0, 7.8)); walkTo(controls, ...local(0, 2.6));
  assert.ok(nearGridConsole(controls.position));
  camera.position.copy(controls.position); city.update(0, 0.1, controls.position, camera.position, camera);
  const bars = [1, 2, 3].map((index) => scene.getObjectByName(`GRID simulated energy bar ${index}`));
  assert.ok(bars.every(Boolean));
  const states = [bars.map((bar) => bar.scale.y)];
  for (const mode of ['储能', '高峰', '均衡']) {
    assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, new RegExp(`模拟电网：${mode}`));
    states.push(bars.map((bar) => bar.scale.y));
  }
  assert.notDeepEqual(states[0], states[1]); assert.notDeepEqual(states[1], states[2]); assert.deepEqual(states[0], states[3]);
  for (const point of [[4, 2.6], [4, -4.2], [-4, -4.2], [-4, 2.6], [0, 2.6], [0, 10.25]]) walkTo(controls, ...local(...point));
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02);
});

test('GRID and CORE connect both ways across the 16-metre marked crossing', () => {
  const { scene, city, controls } = fixture(), router = createRoadRouter(city), marks = [], matrix = new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let index = 0; index < mesh.count; index += 1) {
      mesh.getMatrixAt(index, matrix); const e = matrix.elements;
      marks.push({ x: e[12], z: e[14], width: Math.abs(e[0]), depth: Math.abs(e[10]) });
    }
  });
  assert.equal(roadWidth(135), 16);
  assert.ok(marks.some(({ x, z, width, depth }) => Math.abs(z - 818.5) < 0.01 && Math.abs(x - 135) < 8 && Math.abs(width - 0.8) < 0.01 && Math.abs(depth - 2.2) < 0.01), 'missing road marking');
  const inspect = (path) => {
    let crossed = false;
    for (let index = 1; index < path.length; index += 1) {
      const a = path[index - 1], b = path[index], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let i = 0; i <= steps && steps; i += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, i / steps), z = THREE.MathUtils.lerp(a.z, b.z, i / steps);
        assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `static obstacle at ${x},${z}`);
        if (Math.abs(x - 135) <= roadWidth(135) / 2 + PLAYER_RADIUS) {
          crossed = true;
          assert.ok(Math.abs(z - 818.5) + PLAYER_RADIUS <= 1.1 + 1e-6, `player leaves the marked crossing at ${x},${z}`);
        }
      }
    }
    assert.ok(crossed, 'route did not cross x=135');
  };
  GRID_NAVIGATION_ROUTES.forEach(inspect);
  const grid = { x: GRID_STATION.entranceX, z: GRID_STATION.entranceZ }, core = { x: CORE_CENTER.entranceX, z: CORE_CENTER.entranceZ };
  for (const [start, end] of [[grid, core], [core, grid]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason); inspect(route.path);
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

test('tower, solar panels, cabinets and the miniature city have support', () => {
  const model = createGridStation(); model.group.updateMatrixWorld(true);
  const bounds = (name) => {
    const obj = model.group.getObjectByName(`GRID ${name}`); assert.ok(obj, `missing ${name}`);
    return new THREE.Box3().setFromObject(obj);
  };
  const touch = (a, b) => assert.ok(bounds(a).expandByScalar(0.0001).intersectsBox(bounds(b)), `${a} does not touch ${b}`);
  touch('podium roof', 'tower tier 1'); touch('tower tier 1', 'tower tier 2');
  for (const x of [-5, -2, 1]) for (const z of [-5, -2, 1]) touch('tower tier 2', `solar panel ${x} ${z}`);
  for (const x of [-2.65, 5.85]) {
    touch('porch roof', `porch post ${x}`);
    assert.ok(Math.abs(bounds(`porch post ${x}`).min.y) < 1e-5, 'porch post does not meet the ground');
  }
  for (const x of [-1.6, 0.5, 2.6, 4.7]) touch('porch roof', `porch solar panel ${x}`);
  const roof = bounds('porch roof'), matrix = new THREE.Matrix4(); let lamp = null;
  model.group.traverse((object) => {
    if (!object.isInstancedMesh || !object.material.emissive || object.material.emissive.getHex() !== 0x74dfbc) return;
    object.geometry.computeBoundingBox();
    for (let index = 0; index < object.count; index += 1) {
      object.getMatrixAt(index, matrix); matrix.premultiply(object.matrixWorld);
      const box = object.geometry.boundingBox.clone().applyMatrix4(matrix);
      if (Math.abs(box.max.y - roof.min.y) < 1e-5 && box.max.x - box.min.x > 4 && box.max.z - box.min.z > 1) lamp = box;
    }
  });
  assert.ok(lamp, 'missing the porch underside light');
  assert.ok(model.layerColliders.some((volume) => lamp.min.x >= volume.minX - 1e-5 && lamp.max.x <= volume.maxX + 1e-5 &&
    lamp.min.z >= volume.minZ - 1e-5 && lamp.max.z <= volume.maxZ + 1e-5 && lamp.min.y >= volume.minY - 1e-5 && lamp.max.y <= volume.maxY + 1e-5), 'porch light lacks collision coverage');
  touch('tower tier 2', 'energy ring base'); touch('energy ring base', 'energy ring');
  touch('energy ring', 'energy ring crossbar'); touch('energy ring crossbar', 'energy ring core');
  for (const name of ['storage cabinet', 'switchgear cabinet']) touch(`${name} base`, name);
  touch('display base', 'display top');
  for (const [building, lead] of [[-1.9, -1.8], [-0.9, -0.9], [0.35, 0.35], [1.55, 1.55]]) {
    touch('display top', `city model ${building}`); touch(`city model ${building}`, `city model lead ${lead}`); touch(`city model lead ${lead}`, 'micro grid trunk');
  }
  touch('display top', 'micro grid trunk');
  touch('display top', 'micro solar foundation'); touch('micro solar foundation', 'micro solar support');
  touch('micro solar support', 'micro solar panel'); touch('micro solar foundation', 'micro solar lead'); touch('micro solar lead', 'micro grid trunk');
  touch('display top', 'micro wind base'); touch('micro wind base', 'micro wind mast');
  touch('micro wind mast', 'micro wind nacelle'); touch('micro wind base', 'micro wind lead'); touch('micro wind lead', 'micro grid trunk');
  const support = bounds('micro solar support'), panel = model.group.getObjectByName('GRID micro solar panel');
  const origin = new THREE.Vector3((support.min.x + support.max.x) / 2, support.max.y - 0.02, (support.min.z + support.max.z) / 2);
  const contact = new THREE.Raycaster(origin, new THREE.Vector3(0, 1, 0), 0, 0.04).intersectObject(panel, false)[0];
  assert.ok(contact && contact.point.y <= support.max.y + 0.001, 'solar support does not meet the panel surface');
  const table = bounds('display top');
  for (const part of ['micro solar foundation', 'micro solar support', 'micro solar panel', 'micro solar lead']) {
    const box = bounds(part);
    assert.ok(box.min.x >= table.min.x + 0.05 && box.max.x <= table.max.x - 0.05 &&
      box.min.z >= table.min.z + 0.05 && box.max.z <= table.max.z - 0.05, `${part} is too close to the display edge`);
    for (const x of [-1.9, -0.9, 0.35, 1.55]) {
      const building = bounds(`city model ${x}`);
      assert.equal(box.intersectsBox(building), false, `${part} overlaps a city model`);
      if (part === 'micro solar panel') {
        const gap = Math.hypot(Math.max(building.min.x - box.max.x, box.min.x - building.max.x, 0),
          Math.max(building.min.y - box.max.y, box.min.y - building.max.y, 0), Math.max(building.min.z - box.max.z, box.min.z - building.max.z, 0));
        assert.ok(gap >= 0.02, `solar panel is only ${gap} from a city model`);
      }
    }
  }
  const building = new THREE.Box3().setFromObject(model.group);
  assert.ok(building.max.y <= model.height + 1e-5 && building.min.x >= -model.width / 2 - 1e-5 && building.max.x <= model.width / 2 + 1e-5);
  assert.ok(building.min.z >= -model.depth / 2 - 1e-5 && building.max.z <= model.depth / 2 + 1e-5);
});

test('glazing, rooftop solar and canopy match flight and rain behavior', () => {
  const { city, camera, controls } = fixture(), site = GRID_STATION;
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  assert.equal(controls.toggleFlight(), true);
  function flyIn(localX) {
    const [x,z] = local(localX, 11); assert.equal(controls.travelTo(x, z, 2.5), true);
    controls.state.yaw = Math.PI; key('keydown', 'KeyW');
    for (let tick = 0; tick < 140; tick += 1) { controls.state.yaw = Math.PI; controls.update(0.02); }
    key('keyup', 'KeyW'); return controls.position.z;
  }
  assert.ok(flyIn(0) > site.z - 8, 'cannot fly through the open entrance');
  assert.ok(flyIn(5) < site.z - 9 - PLAYER_RADIUS + 0.02, 'flight crossed the glazing');
  const [canopyX, canopyZ] = local(1.6, 10.15);
  assert.equal(controls.travelTo(canopyX, canopyZ, 2.5), true);
  controls.state.flySpeed = 120; controls.setVertical(1);
  for (let i = 0; i < 4; i += 1) controls.update(0.05);
  controls.setVertical(0);
  assert.ok(controls.position.y > 3.43 && controls.position.y < 3.485, `flight crossed the porch light at ${controls.position.y}`);
  assert.equal(controls.travelTo(canopyX, canopyZ, 8), true);
  controls.state.flySpeed = 120; controls.setVertical(-1);
  for (let i = 0; i < 4; i += 1) controls.update(0.05);
  controls.setVertical(0);
  assert.ok(controls.position.y > 5.7, `flight crossed the solar porch at ${controls.position.y}`);
  const [x,z] = local(-2, -2);
  assert.equal(controls.travelTo(x, z, 32), true);
  controls.state.flySpeed = 120; controls.setVertical(-1);
  for (let i = 0; i < 4; i += 1) controls.update(0.05);
  controls.setVertical(0);
  assert.ok(controls.position.y > 25.8, `flight crossed solar panels at ${controls.position.y}`);
  city.toggleWeather();
  for (const [px, y, pz, sheltered] of [[site.x, 1.7, site.z, true], [site.x, 1.7, site.z - 9.65, true],
    [site.x - 1.6, 1.7, site.z - 11.4, true], [site.x + 3.4, 1.7, site.z - 11.4, false], [site.x, 1.7, site.z - 12, false]]) {
    camera.position.set(px, y, pz); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `rain shelter at ${px},${y},${pz}`);
  }
});

test('flight avoids the rooftop ring while open air beside it remains passable', () => {
  const { controls } = fixture();
  assert.equal(controls.travelTo(GRID_STATION.entranceX, GRID_STATION.entranceZ), true);
  assert.equal(controls.toggleFlight(), true);
  controls.state.horizontalFlight = true; controls.state.flySpeed = 120;
  const flyAt = (localX) => {
    const [x, z] = local(localX, 5); assert.equal(controls.travelTo(x, z, 27), true);
    controls.state.yaw = Math.PI; key('keydown', 'KeyW');
    for (let frame = 0; frame < 4; frame += 1) controls.update(0.05);
    key('keyup', 'KeyW'); return GRID_STATION.z - controls.position.z;
  };
  assert.ok(flyAt(-3.4) > 2.9, 'flight crossed the visible ring');
  assert.ok(flyAt(0) < -5, 'the space beside the ring was blocked');
});

test('upper geometry matches flight volumes and near/far models do not overlap', () => {
  const model = createGridStation(), matrix = new THREE.Matrix4();
  model.group.updateMatrixWorld(true);
  const contained = (box) => model.layerColliders.some((volume) =>
    box.min.x >= volume.minX - 1e-5 && box.max.x <= volume.maxX + 1e-5 &&
    box.min.z >= volume.minZ - 1e-5 && box.max.z <= volume.maxZ + 1e-5 &&
    box.min.y >= volume.minY - 1e-5 && box.max.y <= volume.maxY + 1e-5);
  model.group.traverse((object) => {
    if (!object.isMesh) return;
    object.geometry.computeBoundingBox();
    const count = object.isInstancedMesh ? object.count : 1;
    for (let i = 0; i < count; i += 1) {
      if (object.isInstancedMesh) object.getMatrixAt(i, matrix); else matrix.identity();
      matrix.premultiply(object.matrixWorld);
      const box = object.geometry.boundingBox.clone().applyMatrix4(matrix);
      if (object.name === 'GRID energy ring') {
        const position = object.geometry.getAttribute('position'), point = new THREE.Vector3();
        for (let vertex = 0; vertex < position.count; vertex += 1) {
          point.fromBufferAttribute(position, vertex).applyMatrix4(matrix);
          assert.ok(contained(new THREE.Box3(point.clone(), point.clone())), `ring vertex has uncovered collision at ${point.toArray()}`);
        }
      } else if (box.min.y >= 5.5 - 1e-5 && box.max.y > 5.5 + 1e-5) {
        assert.ok(contained(box), `${object.name} has uncovered collision at ${box.min.toArray()} to ${box.max.toArray()}`);
      }
    }
  });
  const { scene, city, camera, controls } = fixture();
  const record = city.buildings.find((item) => item.type === 'gridStation'); assert.ok(record.proxyParts.length >= 6);
  const porch = record.proxyParts.find((part) => part.shape === 'box' && part.y > 3.7 && part.y < 3.9 && part.d > 2);
  assert.ok(porch, 'missing far porch');
  const actualPorch = new THREE.Box3().setFromObject(model.group.getObjectByName('GRID porch roof'));
  const farPorch = new THREE.Box3(new THREE.Vector3(porch.x - porch.w / 2, porch.y - porch.h / 2, porch.z - porch.d / 2),
    new THREE.Vector3(porch.x + porch.w / 2, porch.y + porch.h / 2, porch.z + porch.d / 2));
  assert.ok(actualPorch.min.distanceTo(farPorch.min) < 1e-5 && actualPorch.max.distanceTo(farPorch.max) < 1e-5, 'far porch differs from the detailed roof');
  controls.position.set(GRID_STATION.x, 1.7, GRID_STATION.entranceZ); camera.position.set(GRID_STATION.x, 6, GRID_STATION.entranceZ - 12);
  city.update(0, 0.1, controls.position, camera.position, camera);
  for (const part of record.proxyParts) { part.proxy.getMatrixAt(part.index, matrix); assert.equal(matrix.elements[13], -1000); }
  controls.position.set(-300, 1.7, -300); camera.position.set(-300, 6, -310);
  city.update(0.1, 0.1, controls.position, camera.position, camera);
  for (const part of record.proxyParts) { part.proxy.getMatrixAt(part.index, matrix); assert.ok(Math.abs(matrix.elements[13] - part.y) < 1e-4); }
  assert.equal(scene.getObjectByName('GRID energy dispatch station'), undefined);
});

test('all simulated energy modes and moving wind blades stay supported and within the display', () => {
  const model = createGridStation(), activity = createGridActivity();
  activity.group.position.set(0, 0, 0); activity.group.rotation.set(0, 0, 0);
  const top = model.group.getObjectByName('GRID display top'); model.group.updateMatrixWorld(true);
  const topBox = new THREE.Box3().setFromObject(top), nacelle = new THREE.Box3().setFromObject(model.group.getObjectByName('GRID micro wind nacelle'));
  const trunk = new THREE.Box3().setFromObject(model.group.getObjectByName('GRID micro grid trunk'));
  const rotor = activity.group.getObjectByName('GRID micro wind rotor'), hub = activity.group.getObjectByName('GRID micro wind hub');
  const pulse = activity.group.getObjectByName('GRID simulated energy flow');
  const blades = rotor.children.filter((child) => child.name.startsWith('GRID micro wind blade '));
  const bars = activity.group.children.filter((child) => child.name.startsWith('GRID simulated energy bar '));
  const staticModels = ['micro solar foundation', 'micro solar support', 'micro solar panel', 'micro wind base', 'micro wind mast', 'micro wind nacelle',
    ...[-1.9, -0.9, 0.35, 1.55].map((x) => `city model ${x}`)].map((name) => new THREE.Box3().setFromObject(model.group.getObjectByName(`GRID ${name}`)));
  const covered = (box) => model.layerColliders.some((volume) => box.min.x >= volume.minX && box.max.x <= volume.maxX &&
    box.min.z >= volume.minZ && box.max.z <= volume.maxZ && box.min.y >= volume.minY - 1e-5 && box.max.y <= volume.maxY);
  assert.equal(blades.length, 3); assert.equal(bars.length, 3);
  for (let mode = 0; mode < 3; mode += 1) {
    activity.update(0, true); activity.group.updateMatrixWorld(true);
    for (const bar of bars) {
      const box = new THREE.Box3().setFromObject(bar);
      assert.ok(Math.abs(box.min.y - topBox.max.y) < 1e-5, `${bar.name} floats or penetrates the display`);
      assert.ok(covered(box), `${bar.name} lacks collision coverage`);
      for (const other of staticModels) assert.equal(box.intersectsBox(other), false, `${bar.name} intersects a static model`);
    }
    for (let frame = 0; frame <= 158; frame += 1) {
      activity.update(frame ? 0.05 : 0, true); activity.group.updateMatrixWorld(true);
      assert.ok(new THREE.Box3().setFromObject(hub).intersectsBox(nacelle), 'wind hub detached from nacelle');
      const energy = new THREE.Box3().setFromObject(pulse);
      assert.ok(energy.min.x >= trunk.min.x && energy.max.x <= trunk.max.x && energy.max.z >= trunk.min.z && energy.min.z <= trunk.max.z &&
        energy.min.y >= trunk.max.y, 'flow left or entered its grid line');
      for (const other of staticModels) assert.equal(energy.intersectsBox(other), false, 'flow intersects a static model');
      for (const bar of bars) assert.equal(energy.intersectsBox(new THREE.Box3().setFromObject(bar)), false, 'flow intersects a simulated bar');
      for (const blade of blades) {
        const box = new THREE.Box3().setFromObject(blade);
        assert.ok(covered(box), `${blade.name} lacks collision coverage`);
        assert.ok(box.min.x >= topBox.min.x + 0.05 && box.max.x <= topBox.max.x - 0.05 &&
          box.min.z >= topBox.min.z + 0.05 && box.max.z <= topBox.max.z - 0.05, `${blade.name} is too close to the display edge`);
        for (const bar of bars) assert.equal(box.intersectsBox(new THREE.Box3().setFromObject(bar)), false, `${blade.name} hits a simulated bar`);
        for (const other of staticModels) assert.equal(box.intersectsBox(other), false, `${blade.name} hits a static model`);
        assert.equal(box.intersectsBox(energy), false, `${blade.name} hits the flow indicator`);
      }
    }
    activity.interact();
  }
});

test('the miniature solar array and wind rotor are visible from the console and approach', () => {
  const model = createGridStation(), activity = createGridActivity(), scene = new THREE.Group();
  activity.group.position.set(0, 0, 0); activity.group.rotation.set(0, 0, 0); activity.update(0, true);
  scene.add(model.group, activity.group); scene.updateMatrixWorld(true);
  const solar = model.group.getObjectByName('GRID micro solar panel');
  const rotor = activity.group.getObjectByName('GRID micro wind rotor'), hub = activity.group.getObjectByName('GRID micro wind hub');
  const targets = [
    { name: 'solar array', point: new THREE.Vector3(0, 0.5, 0).applyMatrix4(solar.matrixWorld), includes: (object) => object === solar || object.parent === solar },
    { name: 'wind rotor', point: hub.getWorldPosition(new THREE.Vector3()), includes: (object) => object === hub || object.parent === rotor },
  ];
  for (const view of [new THREE.Vector3(0, 1.7, 2.6), new THREE.Vector3(3.5, 2.5, 7.7)]) for (const target of targets) {
    const direction = target.point.clone().sub(view), distance = direction.length();
    const ray = new THREE.Raycaster(view, direction.normalize(), 0, distance + 0.05);
    const first = ray.intersectObject(scene, true)[0];
    assert.ok(first && target.includes(first.object), `${target.name} is obscured from ${view.toArray()} by ${first ? first.object.name : 'nothing'}`);
    if (target.name === 'solar array') {
      const panel = ray.intersectObject(solar, false)[0];
      assert.ok(panel && panel.face, 'solar array has no visible surface');
      const normal = panel.face.normal.clone().transformDirection(solar.matrixWorld);
      const top = new THREE.Vector3(0, 1, 0).transformDirection(solar.matrixWorld);
      assert.ok(normal.dot(top) > 0.99, `view ${view.toArray()} sees the solar panel edge rather than its top`);
    }
  }
});

test('the station lights and occupied windows brighten at night', () => {
  const model = createGridStation(), materials = new Set();
  model.group.traverse((object) => { if (object.isMesh && object.material.isMeshStandardMaterial) materials.add(object.material); });
  const windows = [...materials].find((material) => material.emissive.getHex() === 0xc4a66c);
  const lighting = [...materials].filter((material) => material.emissive.getHex() === 0x74dfbc);
  assert.ok(windows && lighting.length);
  model.setNight(0); const day = Math.max(...lighting.map((material) => material.emissiveIntensity));
  assert.equal(windows.emissiveIntensity, 0);
  model.setNight(1);
  assert.ok(windows.emissiveIntensity > 0 && Math.max(...lighting.map((material) => material.emissiveIntensity)) > day);
});
