import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStadiumActivity } from '../src/city/stadium-activity.js';
import { isWalkable } from '../src/city/navigation.js';

const noop = () => {};
function canvas() {
  const context = new Proxy({
    text: [],
    fillText(value) { this.text.push(String(value)); },
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    measureText: (value) => ({ width: value.length * 9 }),
  }, { get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true) });
  return { getContext: () => context };
}
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: () => canvas() };
globalThis.window = {};

function pitch() {
  const activity = createStadiumActivity(0, 0);
  const ball = activity.group.getObjectByName('stadium football');
  const board = activity.group.getObjectByName('stadium live scoreboard');
  return { activity, ball, text: board.material.map.image.getContext('2d').text };
}

test('walking into the football moves it and it keeps rolling after the player stops', () => {
  const { activity, ball } = pitch();
  const player = new THREE.Vector3(-1, 1.775, 0);
  activity.update(0.05, player, []);
  for (let i = 0; i < 10; i += 1) activity.update(0.05, player, []);
  assert.equal(ball.position.x, 0, 'the ball moved while the player stood still');
  player.x = -0.5;
  activity.update(0.05, player, []);
  assert.ok(ball.position.x > 0.2, 'walking into the ball did not move it');
  const afterKick = ball.position.x;
  player.x = -10;
  for (let i = 0; i < 10; i += 1) activity.update(0.05, player, []);
  assert.ok(ball.position.x > afterKick + 0.3, 'the ball stopped immediately instead of rolling');
});

test('a player can score and the scoreboard updates before the ball resets', () => {
  const { activity, ball, text } = pitch();
  const player = new THREE.Vector3(-1, 1.775, 0);
  activity.update(0.05, player, []);
  let scored = false;
  for (let tick = 0; tick < 2500 && !scored; tick += 1) {
    player.x = Math.min(player.x + 0.2, ball.position.x - 0.54);
    activity.update(0.05, player, []);
    scored = text.at(-3) === '1' && text.at(-2) === '0';
  }
  assert.ok(scored, `the player could not score; ball stopped at ${ball.position.x}`);
  assert.ok(ball.position.x > 52.5, 'the score changed before the ball crossed the goal line');
  player.set(-20, 1.775, 20);
  for (let tick = 0; tick < 60; tick += 1) activity.update(0.05, player, []);
  assert.ok(Math.hypot(ball.position.x, ball.position.z) < 0.001, 'the ball did not return to the center');
  assert.equal(text.at(-3), '1', 'the scoreboard lost the score when the ball reset');
});

test('the ball stays out of nearby pedestrians and stadium walls', () => {
  const { activity, ball } = pitch();
  const player = new THREE.Vector3(-1, 1.775, 0);
  const person = { minX: 0.75, maxX: 1.25, minZ: -0.25, maxZ: 0.25 };
  activity.update(0.05, player, [person]);
  player.x = -0.5;
  for (let tick = 0; tick < 40; tick += 1) {
    activity.update(0.05, player, [person]);
    assert.ok(Math.hypot(ball.position.x - 1, ball.position.z) >= 0.509, 'the ball entered a pedestrian');
  }
  ball.position.set(52.1, ball.position.y, 12);
  player.set(51.6, 1.775, 12);
  activity.update(0.05, player, []);
  player.x += 0.25;
  for (let tick = 0; tick < 20; tick += 1) activity.update(0.05, player, []);
  assert.ok(ball.position.x <= 52.25, 'the ball escaped through the stands');
});

test('the stadium entrance, playing surface, and football work in the real city', async () => {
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
  const scene = new THREE.Scene(), city = createCity(scene), centerX = -315, centerZ = 382.5;
  const ball = scene.getObjectByName('stadium football');
  assert.ok(ball && scene.getObjectByName('stadium goal nets'), 'the interactive pitch is not in the city');
  for (let z = centerZ + 85; z >= centerZ; z -= 0.5) {
    assert.ok(isWalkable(centerX, z, city.nearbyObstacles(centerX, z), city.limit), `stadium entrance blocked at ${z}`);
  }
  assert.equal(city.groundHeight(centerX, centerZ), 0.075, 'the player stands below the playing surface');
  const player = new THREE.Vector3(centerX - 1, 1.775, centerZ), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(centerX, 5, centerZ + 10); camera.lookAt(centerX, 0, centerZ);
  city.update(0, 0.05, player, camera.position, camera);
  player.x += 0.5;
  city.update(0.05, 0.05, player, camera.position, camera);
  assert.ok(ball.position.x > 0.2, 'the city does not update the football when the player walks into it');
});
