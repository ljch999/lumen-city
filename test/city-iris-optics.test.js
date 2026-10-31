import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { IRIS_OPTICS, IRIS_NAVIGATION_ROUTES, createIrisOptics, createIrisActivity, nearIrisChoice } from '../src/city/iris-optics.js';
import { LUME_SALON } from '../src/city/lume-salon.js';
import { VOLT_CENTER } from '../src/city/volt-center.js';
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
  camera.position.set(IRIS_OPTICS.x - 3, 6, IRIS_OPTICS.z - 18); camera.lookAt(IRIS_OPTICS.x, 1, IRIS_OPTICS.z);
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
const local = (x, z) => [IRIS_OPTICS.x - x, IRIS_OPTICS.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

test('the map entrance leads to a selectable three-frame display and back outside', () => {
  const { city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·IRIS 眼镜店入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  const record = city.buildings.find((item) => item.type === 'irisOptics');
  assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [382.5, 877.5, Math.PI, 1, 1, 1]);
  for (const point of [[0, 7], [3.1, 6], [3.1, 1.2]]) walkTo(controls, ...local(...point));
  assert.ok(nearIrisChoice(controls.position)); camera.position.copy(controls.position);
  city.update(0, 0.1, controls.position, camera.position, camera);
  assert.deepEqual(city.iris.group.children.map((item) => item.visible), [true, false, false]);
  for (const [index, name] of [[1, '方框'], [2, '椭圆框'], [0, '圆框']]) {
    assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, new RegExp(name));
    city.update(0.1, 0.1, controls.position, camera.position, camera);
    assert.equal(city.iris.group.children.findIndex((item) => item.visible), index);
    assert.equal(city.iris.group.children.filter((item) => item.visible).length, 1);
  }
  for (const point of [[3.1, 6], [0, 7], [0, 9.25]]) walkTo(controls, ...local(...point));
});

test('IRIS, VOLT and LUME connect both ways over marked crossings with a walkable route', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city);
  const inspect = (path) => {
    for (let index = 1; index < path.length; index += 1) {
      const a = path[index - 1], b = path[index], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let i = 0; i <= steps && steps; i += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, i / steps), z = THREE.MathUtils.lerp(a.z, b.z, i / steps);
        assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `static obstacle at ${x},${z}`);
        for (const road of [315, 360]) if (Math.abs(x - road) <= 5 + PLAYER_RADIUS)
          assert.ok(Math.abs(z - 860.5) + PLAYER_RADIUS <= 1.1 + 1e-6, `unmarked crossing at ${x},${z}`);
      }
    }
  };
  IRIS_NAVIGATION_ROUTES.forEach(inspect);
  const iris = { x: IRIS_OPTICS.entranceX, z: IRIS_OPTICS.entranceZ };
  for (const target of [VOLT_CENTER, LUME_SALON]) {
    const other = { x: target.entranceX, z: target.entranceZ };
    for (const [start, end] of [[iris, other], [other, iris]]) {
      const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason); inspect(route.path);
      assert.equal(controls.travelTo(start.x, start.z), true);
      for (const point of route.path) walkTo(controls, point.x, point.z);
    }
  }
});

test('each frame is physically supported, with lenses, bridge and temples joined', () => {
  const model = createIrisOptics(), activity = createIrisActivity();
  activity.group.position.set(0, 0, 0); activity.group.rotation.y = 0;
  model.group.updateMatrixWorld(true); activity.group.updateMatrixWorld(true);
  const bounds = (object) => new THREE.Box3().setFromObject(object).expandByScalar(0.00001);
  const support = bounds(model.group.getObjectByName('IRIS choice support'));
  const top = bounds(model.group.getObjectByName('IRIS choice top'));
  const plinth = bounds(model.group.getObjectByName('IRIS choice plinth'));
  assert.ok(support.intersectsBox(top) && top.intersectsBox(plinth), 'choice display is unsupported');
  for (const shape of ['round', 'square', 'oval']) {
    const frame = activity.group.getObjectByName(`IRIS ${shape} glasses`);
    assert.ok(support.intersectsBox(bounds(frame.getObjectByName(`IRIS ${shape} bridge`))), `${shape} floats above support`);
    for (const side of [-1, 1]) {
      const lens = frame.getObjectByName(`IRIS ${shape} lens ${side}`);
      const rim = frame.getObjectByName(shape === 'square' ? `IRIS square rim vertical ${side} 0.205` : `IRIS ${shape} rim ${side}`);
      const hinge = frame.getObjectByName(`IRIS ${shape} hinge ${side}`);
      const temple = frame.getObjectByName(`IRIS ${shape} temple ${side}`);
      const tip = frame.getObjectByName(`IRIS ${shape} tip ${side}`);
      const sampleX = 3.1 + side * 0.245 + (shape === 'square' ? 0.19 : 0.20);
      const ray = new THREE.Raycaster(new THREE.Vector3(sampleX, 1.8, 0.5), new THREE.Vector3(0, 0, -1));
      assert.ok(ray.intersectObject(lens).length && ray.intersectObject(rim).length, `${shape} lens does not reach rim`);
      assert.ok(bounds(hinge).intersectsBox(bounds(temple)) && bounds(temple).intersectsBox(bounds(tip)), `${shape} temple is detached`);
      if (shape === 'square') {
        const outer = frame.getObjectByName(`IRIS square rim vertical ${side} ${side * 0.205}`);
        assert.ok(bounds(hinge).intersectsBox(bounds(outer)), `${shape} hinge is detached`);
      } else assert.ok(bounds(hinge).intersectsBox(bounds(rim)), `${shape} hinge is detached`);
    }
  }
});

test('the frame wall label stays in front of the backboard at both lines', () => {
  const model = createIrisOptics(); model.group.updateMatrixWorld(true);
  for (const y of [3.86, 4.0]) {
    const hits = new THREE.Raycaster(new THREE.Vector3(-4.5, y, -6.5), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true);
    const surfaces = hits.filter((hit, index) => index === 0 || Math.abs(hit.distance - hits[index - 1].distance) > 0.0001);
    assert.equal(surfaces[0].object.name, 'IRIS sign FRAME WALL / 镜架', `label is obscured at y=${y}`);
    assert.ok(surfaces[1] && surfaces[1].distance - surfaces[0].distance > 0.01, `label overlaps its backing at y=${y}`);
  }
});

test('door, glazing, furnishings, roof and canopy match walk and flight collisions', () => {
  const model = createIrisOptics(), { city, camera, controls } = fixture(); model.group.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(model.group);
  assert.ok(size.min.x >= -model.width / 2 - 0.001 && size.max.x <= model.width / 2 + 0.001 &&
    size.min.z >= -model.depth / 2 - 0.001 && size.max.z <= model.depth / 2 + 0.001 && size.max.y <= model.height + 0.001);
  const doorway = new THREE.Raycaster(new THREE.Vector3(0, 2, 10), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true);
  assert.ok(!doorway.some((hit) => hit.point.z > 7.9 && hit.point.z < 8.3));
  assert.ok(isWalkable(...local(0, 8.1), fixed(city, ...local(0, 8.1)), city.limit));
  for (const [origin, direction] of [
    [[5, 2, 10], [0, 0, -1]], [[0, 4.02, 10], [0, 0, -1]], [[9, 2, 1], [-1, 0, 0]],
    [[-9, 2, 1], [1, 0, 0]], [[0, 2, -10], [0, 0, 1]], [[3.1, 1.2, 3], [0, 0, -1]],
    [[-4.8, 10, -3.8], [0, -1, 0]], [[0, 10, 0], [0, -1, 0]],
  ]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction)).intersectObject(model.group, true)[0];
    assert.ok(hit, `missing geometry at ${origin}`);
    const [x, z] = local(hit.point.x, hit.point.z), y = hit.point.y;
    const boxes = [...city.nearbyObstacles(x, z), ...city.nearbyLayerObstacles(x, z, y - 0.02, y + 0.02)];
    assert.ok(boxes.some((box) => box.kind === 'building' && x >= box.minX - 0.001 && x <= box.maxX + 0.001 &&
      z >= box.minZ - 0.001 && z <= box.maxZ + 0.001 && y >= (box.minY ?? -Infinity) - 0.001 &&
      y <= (box.maxY ?? box.flightMaxY ?? Infinity) + 0.001), `visible geometry lacks collision at ${hit.point.toArray()}`);
  }
  city.toggleWeather();
  for (const [x, y, z, sheltered] of [[IRIS_OPTICS.x, 1.7, IRIS_OPTICS.z, true], [IRIS_OPTICS.x, 1.7, IRIS_OPTICS.z - 8.75, true], [IRIS_OPTICS.x, 1.7, IRIS_OPTICS.z - 11.5, false]]) {
    camera.position.set(x, y, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `rain shelter at ${x},${y},${z}`);
  }
  assert.equal(controls.toggleFlight(), true);
  function flyIn(localX) {
    const [x, z] = local(localX, 11); assert.equal(controls.travelTo(x, z, 2.5), true);
    controls.state.yaw = Math.PI; key('keydown', 'KeyW');
    for (let tick = 0; tick < 140; tick += 1) { controls.state.yaw = Math.PI; controls.update(0.02); }
    key('keyup', 'KeyW'); return controls.position.z;
  }
  assert.ok(flyIn(0) > IRIS_OPTICS.z - 7, 'flight could not pass through doorway');
  assert.ok(flyIn(5) < IRIS_OPTICS.z - 8.1 - PLAYER_RADIUS + 0.02, 'flight crossed front glazing');
  assert.equal(controls.travelTo(IRIS_OPTICS.x, IRIS_OPTICS.z, 15), true);
  controls.state.flySpeed = 120; controls.setVertical(-1); controls.update(0.05); controls.update(0.05); controls.setVertical(0);
  assert.ok(controls.position.y > 4.72, `flight crossed roof at ${controls.position.y}`);
  assert.ok(city.cameraSlabs.some((box) => IRIS_OPTICS.x >= box.minX && IRIS_OPTICS.x <= box.maxX &&
    IRIS_OPTICS.z >= box.minZ && IRIS_OPTICS.z <= box.maxZ && box.minY < 4.45 && box.maxY > 4.72));
});

test('the third-person flight camera stays inside the glazing and below the ceiling', () => {
  const { controls, camera } = fixture(); assert.equal(controls.toggleFlight(), true);
  const [x, z] = local(5, 7.4);
  controls.position.set(x, 2.5, z); controls.state.yaw = Math.PI; controls.state.pitch = 0; controls.state.followDistance = 5;
  controls.update(0);
  assert.ok(camera.position.z >= IRIS_OPTICS.z - 8.1 + 0.3, `camera crossed glazing at ${camera.position.toArray()}`);
  controls.position.set(IRIS_OPTICS.x, 2.5, IRIS_OPTICS.z); controls.state.pitch = -0.8;
  for (let i = 0; i < 12; i += 1) controls.update(0.1);
  assert.ok(camera.position.y < 4.375, `camera crossed ceiling at ${camera.position.toArray()}`);
});

test('street furniture and pedestrians coexist with the new frontage', () => {
  const { city, camera, controls } = fixture(), site = IRIS_OPTICS;
  controls.position.set(site.x, 1.7, site.z - 12.5); camera.position.set(site.x - 3, 6, site.z - 18); camera.lookAt(site.x, 1, site.z);
  let nearFrames = 0;
  for (let tick = 0; tick < 2400; tick += 1) {
    city.update(tick * 0.1, 0.1, controls.position, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      if (Math.hypot(x - site.x, z - site.z) > 15) continue;
      nearFrames += 1;
      const solids = fixed(city, x, z).filter((box) => box.kind === 'building' && box.minX < site.x + 9 && box.maxX > site.x - 9 && box.minZ < site.z + 9.8 && box.maxZ > site.z - 9.8);
      assert.ok(!solids.some((box) => overlap(box, person)), `pedestrian intersects shop at ${x},${z}`);
    }
  }
  assert.ok(nearFrames > 0, 'no pedestrian was observed near the shop');
});

