import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { createBasketballCourt } from '../src/city/basketball-court.js';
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

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(157.5, 1.82, 28);
  const canvas = new Surface(), start = new Surface(), joystick = new Surface();
  canvas.requestPointerLock = noop;
  joystick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick, knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  let time = 0;
  function step(delta = 0.05) {
    time += delta;
    controls.update(delta);
    city.update(time, delta, controls.position, camera.position, camera, controls.focusPosition);
  }
  step();
  return { scene, city, camera, controls, step };
}

test('the real court opens to the street and its visitor routes stay clear of city obstacles', () => {
  const { scene, city, camera, controls } = fixture();
  const site = city.buildings.find((record) => record.type === 'basketballCourt');
  assert.ok(site && site.x === 157.5 && site.z === 22.5 && site.rotation === 0);
  assert.equal(city.groundHeight(157.5, 22.5), 0.12);
  assert.ok(scene.getObjectByName('Arc city basketball court'));
  for (let z = 42; z >= 27; z -= 0.25) {
    assert.ok(isWalkable(157.5, z, city.nearbyObstacles(157.5, z), city.limit), `court entrance blocked at ${z}`);
  }
  for (const route of createBasketballCourt().routes) {
    for (let index = 1; index < route.points.length; index += 1) {
      const a = route.points[index - 1], b = route.points[index];
      for (let t = 0; t <= 1; t += 0.05) {
        const x = 157.5 + THREE.MathUtils.lerp(a.x, b.x, t), z = 22.5 + THREE.MathUtils.lerp(a.z, b.z, t);
        assert.ok(isWalkable(x, z, city.nearbyObstacles(x, z), city.limit), `visitor path blocked at ${x}, ${z}`);
      }
    }
  }
  assert.ok(isWalkable(controls.position.x, controls.position.z, city.nearbyObstacles(controls.position.x, controls.position.z), city.limit));
  city.toggleWeather();
  camera.position.set(147.15, 1.8, 23.4);
  city.update(1, 0.5, controls.position, camera.position, camera);
  assert.equal(city.underRainRoof, true, 'the spectator canopy does not shelter rain');
  camera.position.set(157.5, 1.82, 28);
  city.update(1.5, 0.5, controls.position, camera.position, camera);
  assert.equal(city.underRainRoof, false, 'the open court is incorrectly sheltered');
  const matrix = new THREE.Matrix4(), proxy = site.proxyParts[0];
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] < -900, 'near and far models overlap');
  controls.position.set(500, 2, 500); camera.position.copy(controls.position);
  city.update(2, 0.05, controls.position, camera.position, camera);
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] > 0, 'the distant court silhouette is missing');
});

test('failed map travel and observation keep the ball; successful travel or flight release it', () => {
  const { scene, city, camera, controls, step } = fixture();
  const ball = scene.getObjectByName('basketball');
  assert.equal(controls.toggleDrive(), true);
  step();
  assert.match(city.basketball.hint(controls.position), /正前方/);
  assert.equal(controls.travelTo(city.limit + 10, 0), false);
  assert.match(city.basketball.hint(controls.position), /正前方/);
  assert.equal(controls.toggleObservation(), true);
  camera.position.set(city.limit + 10, 5, 0);
  assert.equal(controls.travelToObservation(), false);
  assert.match(city.basketball.hint(controls.position), /正前方/);
  camera.position.set(20, 15, 100);
  const observationBall = ball.position.clone();
  assert.equal(controls.travelToObservation(), true);
  step();
  assert.ok(ball.position.distanceTo(observationBall) < 1, 'observer travel took the ball to the destination');

  controls.position.set(157.5, 1.82, 28);
  step();
  assert.equal(controls.toggleDrive(), true);
  step();
  const before = ball.position.clone();
  assert.equal(controls.travelTo(20, 100), true);
  step();
  assert.ok(ball.position.distanceTo(before) < 1, 'map travel took the ball to the destination');
  assert.doesNotMatch(city.basketball.hint(controls.position), /正前方/);

  controls.position.set(157.5, 1.82, 28);
  step();
  assert.equal(controls.toggleDrive(), true);
  step();
  const held = ball.position.clone();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(200, 15, 50);
  step();
  assert.ok(ball.position.distanceTo(held) < 1, 'flight carried the basketball away');
});

for (const mode of ['bike', 'lift']) test(`boarding a ${mode} leaves a held basketball at the court`, () => {
  const { scene, city, controls, step } = fixture();
  const ball = scene.getObjectByName('basketball');
  assert.equal(controls.toggleDrive(), true);
  step();
  const held = ball.position.clone();
  if (mode === 'bike') controls.position.set(10, 1.7, 30);
  else controls.position.set(-19.6, 1.7, -32);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, mode);
  step();
  assert.ok(ball.position.distanceTo(held) < 1, 'the basketball followed the passenger');
  assert.doesNotMatch(city.basketball.hint(controls.position), /正前方/);
});
