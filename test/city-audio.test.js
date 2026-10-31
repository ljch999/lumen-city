import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCityAudio } from '../src/city/city-audio.js';
import { createBayPatrol } from '../src/city/bay-patrol.js';
import { createCityWeather } from '../src/city/weather.js';
import { createPlayerAvatar } from '../src/city/realistic-player-avatar.js';
import { ORBIT_SOUND, ORBIT_TURNTABLE } from '../src/city/orbit-sound.js';
import { preloadTestAvatar } from './character-fixture.js';

let context;
globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
globalThis.window = { AudioContext: class {
  constructor() { this.destination = {}; this.gains = []; this.voices = []; this.state = 'suspended'; this.currentTime = 0; context = this; }
  createGain() {
    const node = { gain: { value: 1, setValueAtTime(value) { this.value = value; }, linearRampToValueAtTime(value) { this.value = value; } }, connect() {} };
    this.gains.push(node.gain); return node;
  }
  createMediaElementSource() { return { connect() {} }; }
  async decodeAudioData() { return { duration: 10.01 }; }
  createBufferSource() {
    const source = { connect() {}, start(...args) { this.started = args; }, stop() { this.stopped = true; this.onended(); } };
    this.voices.push(source); return source;
  }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
} };

function track() {
  return {
    currentTime: 10, duration: 100, playing: false, starts: 0,
    async play() { this.starts += 1; this.playing = true; },
    pause() { this.playing = false; },
  };
}

test('footsteps play only while sound is active and stop on mute or backgrounding', async () => {
  const sound = createCityAudio(track(), track(), track(), { traffic: { vehicles: [] }, rainStrength: 0, underRainRoof: false });
  sound.step(5.2);
  await sound.enable();
  sound.step(5.2); sound.step(9.62);
  assert.equal(context.voices.length, 2);
  assert.notEqual(context.voices[0].started[1], context.voices[1].started[1], 'successive footfalls reused the same recording');
  await sound.suspend();
  assert.ok(context.voices.every((voice) => voice.stopped));
  sound.step(5.2);
  assert.equal(context.voices.length, 2, 'a footstep played while the page was suspended');
  await sound.resume();
  sound.step(5.2);
  assert.equal(context.voices.length, 3);
  await sound.disable();
  assert.ok(context.voices[2].stopped);
  sound.step(5.2);
  assert.equal(context.voices.length, 3, 'a footstep played after muting');
});

test('the skinned city explorer produces playable footfalls while walking', async () => {
  await preloadTestAvatar();
  const sound = createCityAudio(track(), track(), track(), { traffic: { vehicles: [] }, rainStrength: 0, underRainRoof: false });
  const avatar = createPlayerAvatar(() => 0);
  avatar.group.addEventListener('footstep', ({ speed }) => sound.step(speed));
  await sound.enable();
  avatar.update(false, 1 / 60, 'walk');
  for (let frame = 0; frame < 180; frame += 1) {
    avatar.group.position.z -= 3 / 60;
    avatar.update(true, 1 / 60, 'walk');
  }
  assert.ok(context.voices.length >= 2, 'walking did not start recorded footfalls');
  await sound.disable();
  assert.ok(context.voices.every((voice) => voice.stopped));
});

test('a missing footstep recording reports an error and allows a retry', async () => {
  const originalFetch = globalThis.fetch;
  const sound = createCityAudio(track(), track(), track(), { traffic: { vehicles: [] }, rainStrength: 0, underRainRoof: false });
  try {
    globalThis.fetch = async () => ({ ok: false, status: 404 });
    await assert.rejects(sound.enable(), (error) => error.cause?.message === '无法载入脚步录音');
    assert.equal(sound.enabled, false);
    globalThis.fetch = originalFetch;
    await sound.enable();
    sound.step(5.2);
    assert.equal(context.voices.length, 1, 'footstep playback did not recover after a retry');
    await sound.disable();
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('environment audio follows nearby traffic and rain, softens under a roof, and mutes completely', async () => {
  const traffic = track(), rain = track();
  const car = { obstacle: { minX: -2, maxX: 2, minZ: -2, maxZ: 2 }, travelSpeed: 8 };
  const city = { traffic: { vehicles: [car, car, car] }, rainStrength: 0, underRainRoof: false };
  const sound = createCityAudio(traffic, rain, track(), city), listener = { x: 0, y: 1.7, z: 0 };
  assert.equal(traffic.playing, false);
  await sound.enable();
  assert.ok(traffic.playing && rain.playing && traffic.loop && rain.loop);
  const [trafficGain, rainGain] = context.gains;
  sound.update(1, listener, listener);
  assert.ok(trafficGain.value > 0.1 && rainGain.value === 0);
  city.rainStrength = 1;
  sound.update(1, listener, listener);
  assert.ok(rainGain.value > 0.16);
  const outside = [trafficGain.value, rainGain.value];
  city.underRainRoof = true;
  sound.update(1, listener, listener);
  assert.ok(trafficGain.value < outside[0] / 2 && rainGain.value < outside[1] / 2);
  city.underRainRoof = false;
  listener.x = 500;
  sound.update(1, listener, listener);
  assert.ok(trafficGain.value < 0.01, 'traffic remained loud far from the cars');
  await sound.suspend();
  assert.ok(sound.enabled && !traffic.playing && !rain.playing);
  assert.equal(context.state, 'suspended');
  await sound.resume();
  assert.ok(traffic.playing && rain.playing);
  assert.equal(context.state, 'running');
  await sound.disable();
  assert.ok(!sound.enabled && !traffic.playing && !rain.playing && trafficGain.value === 0 && rainGain.value === 0);
  assert.equal(context.state, 'suspended');
});

test('the record music follows the visitor and listener and respects mute and backgrounding', async () => {
  const record = track(), city = { traffic: { vehicles: [] }, rainStrength: 0, underRainRoof: false };
  const sound = createCityAudio(track(), track(), record, city);
  const player = { x: ORBIT_SOUND.x - ORBIT_TURNTABLE.x, y: 1.7, z: ORBIT_SOUND.z - ORBIT_TURNTABLE.z };
  const listener = { ...player };
  sound.update(1, listener, player);
  assert.equal(record.playing, false, 'music played before sound was enabled');
  await sound.enable();
  assert.ok(record.playing && record.loop);
  const gain = context.gains[2];
  sound.update(1, listener, player);
  assert.ok(gain.value > 0.15, 'music was inaudible beside the active turntable');
  player.x += 40;
  sound.update(2, listener, player);
  assert.ok(gain.value < 0.001, 'music continued after the visitor left');
  player.x -= 40; listener.x += 40;
  sound.update(2, listener, player);
  assert.ok(gain.value < 0.001, 'music stayed loud when the listening camera moved away');
  listener.x -= 40;
  sound.update(1, listener, player);
  assert.ok(gain.value > 0.15);
  await sound.suspend();
  assert.ok(sound.enabled && !record.playing && context.state === 'suspended');
  await sound.resume();
  assert.ok(record.playing && context.state === 'running');
  await sound.disable();
  assert.ok(!record.playing && gain.value === 0, 'muting left the record playing');
});

test('the nearby autonomous bay patrol contributes traffic sound until taken or parked', async () => {
  const patrol = createBayPatrol(new THREE.Scene(), { groundHeight: () => 0, obstaclesAt: () => [], pedestrians: [], registerObstacle() {} });
  const city = { traffic: { vehicles: [] }, bayPatrol: patrol, rainStrength: 0, underRainRoof: false };
  const sound = createCityAudio(track(), track(), track(), city), listener = patrol.group.position.clone();
  await sound.enable();
  sound.update(1, listener, listener);
  const idleGain = context.gains[0].value;
  assert.ok(idleGain > 0.01, 'the nearby patrol was absent from traffic sound');
  assert.equal(patrol.takeControl(), true);
  sound.update(1, listener, listener);
  assert.ok(context.gains[0].value < idleGain / 10, 'a player-controlled patrol was counted as surrounding traffic');
  patrol.releaseControl();
  sound.update(1, listener, listener);
  assert.ok(context.gains[0].value < idleGain / 20, 'a parked patrol was counted as surrounding traffic');
  await sound.disable();
});

test('a media playback failure stops all tracks and reports the cause', async () => {
  const traffic = track(), rain = track(), record = track(), cause = new Error('unsupported audio');
  rain.play = async () => { throw cause; };
  const sound = createCityAudio(traffic, rain, record, { traffic: { vehicles: [] }, rainStrength: 0, underRainRoof: false });
  await assert.rejects(sound.enable(), (error) => error.message === '城市环境声音频无法播放' && error.cause === cause);
  assert.equal(sound.enabled, false);
  assert.equal(traffic.playing, false);
  assert.equal(rain.playing, false);
  assert.equal(record.playing, false);
});

test('a record playback failure stops the other environment sounds', async () => {
  const traffic = track(), rain = track(), record = track(), cause = new Error('record unavailable');
  record.play = async () => { throw cause; };
  const sound = createCityAudio(traffic, rain, record, { traffic: { vehicles: [] }, rainStrength: 0, underRainRoof: false });
  await assert.rejects(sound.enable(), (error) => error.message === '城市环境声音频无法播放' && error.cause === cause);
  assert.equal(sound.enabled, false);
  assert.equal(traffic.playing, false);
  assert.equal(rain.playing, false);
});

test('traffic remains muffled beneath a roof after rain stops and changes when leaving', async () => {
  const scene = new THREE.Scene(), roof = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10), new THREE.MeshBasicMaterial());
  roof.position.y = 5; roof.castShadow = true; scene.add(roof); scene.updateMatrixWorld(true);
  const weather = createCityWeather(scene, () => []);
  const car = { obstacle: { minX: 8, maxX: 12, minZ: -2, maxZ: 2 }, travelSpeed: 8 };
  const city = { traffic: { vehicles: [car, car, car] }, get rainStrength() { return weather.strength; }, get underRainRoof() { return weather.underRoof; } };
  const sound = createCityAudio(track(), track(), track(), city), listener = new THREE.Vector3(20, 1.7, 0);
  await sound.enable();
  const advance = (count) => { for (let i = 0; i < count; i += 1) { weather.update(0.1, listener); sound.update(0.1, listener, listener); } };
  advance(40);
  const outside = context.gains[0].value;
  listener.x = 0; advance(40);
  const inside = context.gains[0].value;
  assert.ok(weather.underRoof && inside < outside / 2, 'dry weather did not detect the roof');
  weather.toggle(); advance(60);
  weather.toggle(); advance(80);
  assert.equal(weather.strength, 0);
  assert.ok(weather.underRoof && context.gains[0].value < outside / 2, 'traffic became loud when rain stopped');
  listener.x = 20; advance(40);
  assert.ok(!weather.underRoof && context.gains[0].value > inside * 2, 'traffic stayed muffled after leaving the roof');
});

test('backgrounding during playback preserves the enabled state and ignores cancelled attempts', async () => {
  function delayedTrack() {
    const media = track();
    media.play = function () {
      this.starts += 1; this.playing = true;
      return new Promise((resolve, reject) => { this.pending = { resolve, reject }; });
    };
    media.pause = function () {
      this.playing = false;
      const pending = this.pending; this.pending = null;
      if (pending) pending.reject(new DOMException('Playback interrupted by pause', 'AbortError'));
    };
    media.finish = function () { const pending = this.pending; this.pending = null; pending.resolve(); };
    return media;
  }
  const traffic = delayedTrack(), rain = delayedTrack();
  const sound = createCityAudio(traffic, rain, track(), { traffic: { vehicles: [] }, rainStrength: 0, underRainRoof: false });
  const starting = sound.enable();
  assert.equal(sound.enabled, true);
  sound.suspend();
  await starting;
  assert.ok(sound.enabled && !traffic.playing && !rain.playing);
  const interrupted = sound.resume();
  sound.suspend();
  const restarting = sound.resume();
  traffic.finish(); rain.finish();
  await Promise.all([interrupted, restarting]);
  assert.ok(sound.enabled && traffic.playing && rain.playing);
  sound.suspend();
  const mutedWhileStarting = sound.resume();
  sound.disable();
  await mutedWhileStarting;
  const starts = traffic.starts;
  await sound.resume();
  assert.ok(!sound.enabled && !traffic.playing && !rain.playing);
  assert.equal(traffic.starts, starts, 'muted audio restarted on return to the foreground');
});

test('background cancellation completes even if the audio context has not resumed', async () => {
  const traffic = track(), rain = track();
  const sound = createCityAudio(traffic, rain, track(), { traffic: { vehicles: [] }, rainStrength: 0, underRainRoof: false });
  await sound.enable();
  sound.suspend();
  let finishContext;
  context.resume = () => new Promise((resolve) => { finishContext = resolve; });
  const pending = sound.resume();
  sound.suspend();
  await pending;
  assert.ok(sound.enabled && !traffic.playing && !rain.playing);
  context.resume = async () => { context.state = 'running'; };
  await sound.resume();
  finishContext();
  assert.ok(sound.enabled && traffic.playing && rain.playing);
});

test('a real playback failure while returning from the background is reported', async () => {
  const traffic = track(), rain = track(), cause = new Error('audio became unavailable');
  const sound = createCityAudio(traffic, rain, track(), { traffic: { vehicles: [] }, rainStrength: 0, underRainRoof: false });
  await sound.enable();
  sound.suspend();
  rain.play = async () => { throw cause; };
  await assert.rejects(sound.resume(), (error) => error.message === '城市环境声音频无法播放' && error.cause === cause);
  assert.ok(!sound.enabled && !traffic.playing && !rain.playing);
});

test('outdated context suspension failures do not override a later resume', async () => {
  const traffic = track(), rain = track();
  const sound = createCityAudio(traffic, rain, track(), { traffic: { vehicles: [] }, rainStrength: 0, underRainRoof: false });
  await sound.enable();
  let rejectSuspension;
  context.suspend = () => new Promise((resolve, reject) => { rejectSuspension = reject; });
  const stopping = sound.suspend();
  await sound.resume();
  rejectSuspension(new Error('outdated suspension'));
  await stopping;
  assert.ok(sound.enabled && traffic.playing && rain.playing);
  assert.equal(context.state, 'running');
});

test('a current context suspension failure is reported without losing sound preference', async () => {
  const traffic = track(), rain = track(), cause = new Error('audio device could not be released');
  const sound = createCityAudio(traffic, rain, track(), { traffic: { vehicles: [] }, rainStrength: 0, underRainRoof: false });
  await sound.enable();
  context.suspend = async () => { throw cause; };
  await assert.rejects(sound.suspend(), (error) => error.message === '城市环境声音频无法暂停' && error.cause === cause);
  assert.ok(sound.enabled && !traffic.playing && !rain.playing);
  await sound.resume();
  assert.ok(sound.enabled && traffic.playing && rain.playing);
});
