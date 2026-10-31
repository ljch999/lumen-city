import { preloadTestAvatar } from './character-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { isWalkable } from '../src/city/navigation.js';

await preloadTestAvatar();

class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
}

test('the real city keeps pier movement and aerial map travel safe', async () => {
  const noop = () => {};
  const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
    get: (target, key) => key in target ? target[key] : noop,
    set: (target, key, value) => (target[key] = value, true),
  });
  globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: (type) => type === 'canvas' ? { getContext: () => context } : {} };
  globalThis.window = new Surface();
  window.innerHeight = 800;
  globalThis.matchMedia = () => ({ matches: false });
  THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
  GLTFLoader.prototype.loadAsync = async function (url) {
    const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
    const loader = new GLTFLoader();
    loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  };
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
  const hull = scene.getObjectByName('Electric boat hull'), lod = scene.getObjectByName('Electric boat detail levels');
  assert.ok(hull && lod, 'the moored electric boat is missing');
  scene.updateMatrixWorld(true);
  const hullBounds = new THREE.Box3().setFromObject(hull);
  assert.ok(hullBounds.min.y < 0.02 && hullBounds.max.y > 0.02, 'the boat does not meet the sea surface');
  assert.ok(hullBounds.max.z < 184.5 - 1, 'the hull overlaps the pier platform');
  const mooringLines = [];
  scene.getObjectByName('Pier electric patrol boat').traverse((object) => {
    if (object.name === 'Electric boat mooring line') mooringLines.push(object);
  });
  assert.equal(mooringLines.length, 2, 'the mooring lines are missing');
  for (const line of mooringLines) {
    const points = line.geometry.parameters.path.getPoints(200);
    const atRail = points.filter((point) => Math.abs(point.z + 18) <= 0.08);
    assert.ok(atRail.length > 0 && atRail.every((point) => point.y + 0.035 < 0.55 - 0.035), 'a mooring line intersects a horizontal pier rail');
    assert.ok([30, 33, 36, 39, 42, 45].every((post) => Math.abs(points[0].x - post) > 0.06 + 0.035), 'a mooring line intersects a pier rail post');
  }
  const boatBlockers = city.nearbyObstacles(532, 180.8).filter((box) => box.kind === 'landmark' && box.minX < 532 && box.maxX > 532 && box.minZ < 180.8 && box.maxZ > 180.8);
  assert.ok(boatBlockers.some((box) => box.flightMaxY >= 3.8), 'the cabin has no flight collision');
  for (const [x, z] of [[528, 185.5], [532, 185.5], [537, 185.5], [532, 190]]) {
    assert.notEqual(city.groundHeight(x, z), null, 'the pier surface was lost');
    assert.ok(isWalkable(x, z, city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle'), city.limit), `the moored boat blocked the pier at ${x},${z}`);
  }
  for (const [distance, detailed] of [[179, true], [181, false]]) {
    camera.position.set(532, 4, 180.8 + distance); camera.updateMatrixWorld(); lod.update(camera);
    assert.equal(lod.levels[0].object.visible, detailed, 'the near boat model has the wrong visibility');
    assert.equal(lod.levels[1].object.visible, !detailed, 'the distant boat model has the wrong visibility');
    const currentBlockers = city.nearbyObstacles(532, 180.8).filter((box) => box.kind === 'landmark' && box.minX < 532 && box.maxX > 532 && box.minZ < 180.8 && box.maxZ > 180.8);
    assert.deepEqual(currentBlockers, boatBlockers, 'the boat collider changed with visual detail');
  }
  camera.position.set(4, 1.7, 35);
  const start = new Surface();
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  controls.position.set(537, city.groundHeight(537, 202) + 1.7, 202);
  controls.state.yaw = Math.PI / 2;
  controls.state.pitch = -0.15;
  controls.update(0);
  const rail = city.nearbyObstacles(537, 202).find((box) => box.kind === 'landmark' && box.cameraMaxY === 1.2 && box.minX > 539);
  assert.ok(rail, 'pier railing height was not carried into the city');
  assert.equal(isWalkable(540, 202, [rail], city.limit), false, 'pier railing stopped blocking pedestrians');
  assert.ok(camera.position.x > 543, `camera stopped at the pier railing: ${camera.position.x}`);
  controls.position.x = rail.minX - 0.35;
  controls.update(0.05);
  assert.ok(camera.position.x - controls.position.x > 4, 'camera moved too close when the player approached the railing');
  assert.equal(scene.getObjectByName('city explorer').visible, true, 'player disappeared beside the railing');
  const down = new Event('keydown');
  Object.defineProperty(down, 'code', { value: 'KeyS' });
  window.dispatchEvent(down);
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.ok(controls.position.x < rail.minX, 'player crossed the pier railing');
  const jump = new Event('keydown');
  Object.defineProperty(jump, 'code', { value: 'Space' });
  window.dispatchEvent(jump);
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.ok(controls.position.x < rail.minX, 'jump crossed the railing towards water');
  assert.equal(controls.state.jumping, false, 'jump did not land safely beside the pier');
  assert.equal(controls.position.y, city.groundHeight(controls.position.x, controls.position.z) + 1.7);

  const up = new Event('keyup');
  Object.defineProperty(up, 'code', { value: 'KeyS' });
  window.dispatchEvent(up);
  controls.position.set(-562.5, city.groundHeight(-562.5, -832.5) + 1.7, -832.5);
  city.update(0, 0, controls.position, controls.position, camera);
  assert.ok(isWalkable(controls.position.x, controls.position.z, city.nearbyObstacles(controls.position.x, controls.position.z), city.limit));
  assert.equal(controls.jump(), true, 'could not jump inside the community center');
  let highest = controls.position.y;
  for (let i = 0; i < 20; i += 1) { controls.update(0.05); highest = Math.max(highest, controls.position.y); }
  assert.ok(highest > 2.7 && highest + 0.13 < 3.9, 'indoor jump did not remain under the community center ceiling');
  assert.equal(controls.position.y, city.groundHeight(controls.position.x, controls.position.z) + 1.7);

  const districtHotel = city.buildings.find((building) => building.type === 'hotel');
  assert.ok(districtHotel, 'the real city has no ordinary hotel');
  const flightBlockers = (x, z) => city.nearbyObstacles(x, z).concat(city.nearbyLayerObstacles(x, z))
    .filter((box) => box.kind === 'building' && (box.minY === undefined || box.minY <= 10) && (box.flightMaxY === undefined || box.flightMaxY >= 10));
  assert.ok(isWalkable(districtHotel.x, districtHotel.z, city.nearbyObstacles(districtHotel.x, districtHotel.z), city.limit), 'hotel lobby is not open at street level');
  for (const [x, z, name] of [[-72.7, -67.5, 'north house west wing'], [-62.3, -67.5, 'north house east wing'],
    [districtHotel.x, districtHotel.z, 'district hotel']]) {
    const blocker = flightBlockers(x, z).find((box) => !isWalkable(x, z, [box], city.limit));
    assert.ok(blocker, `${name} did not block travel through its upper floors`);
    controls.position.set(0, 400, 0);
    assert.equal(controls.toggleFlight(), true);
    const altitude = controls.position.y;
    assert.equal(controls.travelTo(x, z), true);
    assert.deepEqual(controls.position.toArray(), [x, altitude, z], `${name} shifted the overhead map target`);
    controls.position.set(0, 10, 0);
    assert.equal(controls.travelTo(x, z), true);
    assert.ok(isWalkable(controls.position.x, controls.position.z, flightBlockers(controls.position.x, controls.position.z), city.limit), `${name} let low-altitude flight enter its collider`);
    controls.position.set(10.5, 10, 35);
    assert.equal(controls.toggleFlight(), true);
  }
  controls.position.set(532, 1.86, 202);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(520, 3, 180.8);
  assert.equal(controls.travelTo(532, 180.8), true);
  assert.ok(isWalkable(controls.position.x, controls.position.z, boatBlockers, city.limit), 'low flight map travel entered the boat');
  controls.position.set(520, 10, 180.8);
  assert.equal(controls.travelTo(532, 180.8), true);
  assert.ok(Math.hypot(controls.position.x - 532, controls.position.z - 180.8) < 0.01, 'high flight map travel was blocked by the boat');
});
