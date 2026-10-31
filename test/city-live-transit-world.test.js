import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const noop = () => {};
function canvas() {
  const image = { text: [] };
  const context = new Proxy({
    fillRect(x, y) { if (x === 0 && y === 0) image.text = []; },
    fillText(text) { image.text.push(text); },
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    measureText: (text) => ({ width: text.length * 9 }),
  }, {
    get: (target, key) => key in target ? target[key] : noop,
    set: (target, key, value) => (target[key] = value, true),
  });
  image.getContext = () => context;
  return image;
}
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: canvas };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};

test('real C1 stops display the position of their own direction in the running city', async () => {
  const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
    import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
  ]);
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene);
  const displays = scene.getObjectByName('city live transit displays');
  const stops = city.map.busStops;
  assert.equal(displays.children.length, stops.length, 'a served station is missing its live board');
  const camera = new THREE.PerspectiveCamera();
  for (const bus of city.busService.buses) {
    const stop = bus.stops[1];
    bus.phase = 'running'; bus.target = null; bus.served = null;
    bus.car.along = stop.z - bus.car.direction * 120;
    bus.car.wrapPending = false; bus.car.parked = false;
    bus.lastZ = bus.car.along;
    city.traffic.pose(bus.car);
    const board = displays.children.find((root) => root.position.x === stop.x && root.position.z === stop.z)
      .getObjectByName('C1 live transit display');
    camera.position.set(stop.x, 1.7, stop.z + 2);
    const player = new THREE.Vector3(stop.x + 18, 1.7, stop.z);
    for (let tick = 0; tick < 12; tick += 1) city.update(tick * 0.05, 0.05, player, camera.position, camera);
    const text = board.material.map.image.text.join(' / ');
    assert.match(text, bus.car.direction > 0 ? /南行/ : /北行/);
    assert.match(text, /车辆距本站/);
    assert.ok(bus.stops.every((station) => station.label), 'the running city did not provide localized stop names');
    const destination = bus.model.group.getObjectByName('bus destination display').material.map.image.text.join(' / ');
    assert.ok(destination.includes(bus.stops.at(-1).label), 'the bus destination did not match its route');
    const onboard = bus.model.group.getObjectByName('bus onboard station display').material.map.image.text.join(' / ');
    assert.ok(onboard.includes(`下一站：${stop.label}`), 'the onboard display did not follow the actual next stop');
    const metres = Number(text.match(/(\d+) 米/)?.[1]);
    const actual = (stop.z - bus.car.along) * bus.car.direction;
    assert.ok(Number.isFinite(metres) && metres >= actual - 0.1 && metres <= actual + 10.5,
      `board distance ${metres} does not match its bus at ${actual}`);
  }
});
