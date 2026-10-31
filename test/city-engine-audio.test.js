import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityAudio } from '../src/city/city-audio.js';

let context;
class Parameter {
  constructor() { this.value = 0; }
  cancelScheduledValues() {}
  setTargetAtTime(value) { this.value = value; }
  setValueAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.value = value; }
}
class Node {
  connect(node) { this.connected = node; return node; }
  disconnect() { this.connected = null; }
}
class Source extends Node {
  constructor() { super(); this.frequency = new Parameter(); this.frequency.value = 440; this.started = false; this.stopped = false; }
  start() { this.startFrequency = this.frequency.value; this.started = true; }
  stop() { this.stopped = true; }
}
class AudioContext {
  constructor() { this.destination = {}; this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 8000; this.oscillators = []; this.sources = []; this.gains = []; context = this; }
  createGain() { const node = new Node(); node.gain = new Parameter(); this.gains.push(node); return node; }
  createBiquadFilter() { const node = new Node(); node.frequency = new Parameter(); return node; }
  createOscillator() { const node = new Source(); this.oscillators.push(node); return node; }
  createBufferSource() { const node = new Source(); this.sources.push(node); return node; }
  createBuffer(channels, length) { const samples = new Float32Array(length); return { getChannelData: () => samples }; }
  createMediaElementSource() { return new Node(); }
  async decodeAudioData() { return { duration: 10 }; }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
}
globalThis.window = { AudioContext };
globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
const track = () => ({ play: async () => {}, pause() {} });
const sound = () => createCityAudio(track(), track(), track(), { traffic: { vehicles: [] }, rainStrength: 0, underRainRoof: false });
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

test('engine responds to acceleration and coasting without creating duplicate voices', async () => {
  const audio = sound();
  await audio.enable();
  audio.drive(0.1, false, 0);
  assert.equal(context.oscillators.length, 0, 'walking started the engine');
  audio.drive(0.1, true, 0, 'combustion');
  const [motor, sub] = context.oscillators, idle = motor.frequency.value;
  assert.equal(context.oscillators.length, 2);
  assert.ok(motor.started && sub.started && context.sources[0].started);
  assert.ok(Math.abs(motor.startFrequency - idle) < 1, 'engine began at an unrelated pitch before settling to idle');
  audio.drive(0.1, true, 5, 'combustion');
  const accelerating = motor.frequency.value;
  assert.ok(accelerating > idle, 'engine pitch did not rise with acceleration');
  audio.drive(0.1, true, 4.5, 'combustion');
  assert.ok(motor.frequency.value < accelerating, 'engine pitch did not settle while coasting');
  assert.equal(context.oscillators.length, 2, 'updates created duplicate engine voices');
  audio.drive(0.1, false, 0);
  audio.drive(0.1, true, 0, 'combustion');
  await delay(250);
  assert.equal(context.oscillators.length, 2, 'rapid re-entry duplicated the engine');
  assert.ok(!motor.stopped && !sub.stopped, 'rapid re-entry stopped the active engine');
  audio.drive(0.1, false, 0);
  await delay(250);
  assert.ok(motor.stopped && sub.stopped && context.sources[0].stopped, 'leaving the car left engine sources running');
  await audio.disable();
});

test('mute and backgrounding stop every engine source and restore only when driving resumes', async () => {
  const audio = sound();
  await audio.enable();
  audio.drive(0.05, true, 4, 'combustion');
  const first = context.oscillators.slice(), firstNoise = context.sources[0];
  assert.ok(Math.abs(first[0].startFrequency - first[0].frequency.value) < 1, 'engine began at an unrelated pitch when already moving');
  await audio.suspend();
  assert.ok(first.every((source) => source.stopped) && firstNoise.stopped);
  audio.drive(0.05, true, 4, 'combustion');
  assert.equal(context.oscillators.length, 2, 'engine restarted in the background');
  await audio.resume();
  audio.drive(0.05, false, 0);
  assert.equal(context.oscillators.length, 2, 'returning on foot restarted the engine');
  audio.drive(0.05, true, 4, 'combustion');
  const second = context.oscillators.slice(2);
  assert.equal(second.length, 2);
  await audio.disable();
  assert.ok(second.every((source) => source.stopped));
  audio.drive(0.05, true, 4, 'combustion');
  await audio.resume();
  assert.equal(context.oscillators.length, 4, 'muted audio restarted');
});

test('electric motor responds to speed and replaces a combustion voice without overlap', async () => {
  const audio = sound();
  await audio.enable();
  audio.drive(0.1, true, 0, 'combustion');
  const combustion = [...context.oscillators, ...context.sources];
  audio.drive(0.1, false, 0);
  audio.drive(0.1, true, 0, 'electric');
  const electric = context.oscillators.slice(2), motor = electric[0];
  assert.ok(combustion.every((source) => source.stopped && !source.connected), 'previous engine remained active');
  assert.equal(electric.length, 2);
  assert.ok(electric.every((source) => source.started && source.type === 'sine'));
  const idlePitch = motor.frequency.value, idleVolume = motor.connected.connected.gain.value;
  audio.drive(0.1, true, 8, 'electric');
  assert.ok(motor.frequency.value > idlePitch && motor.connected.connected.gain.value > idleVolume, 'electric sound did not follow speed');
  audio.drive(0.1, true, 0, 'combustion');
  assert.ok(electric.every((source) => source.stopped && !source.connected), 'electric motor remained active during combustion');
  const current = [...context.oscillators.slice(4), ...context.sources.slice(1)];
  await delay(250);
  assert.ok(current.every((source) => source.started && !source.stopped), 'old release timer stopped the new engine');
  await audio.disable();
  assert.ok(current.every((source) => source.stopped));
});

test('electric motor stops on background and mute and restarts only while driving', async () => {
  const audio = sound();
  await audio.enable();
  audio.drive(0.05, true, 4, 'electric');
  const first = context.oscillators.slice();
  await audio.suspend();
  assert.ok(first.every((source) => source.stopped));
  audio.drive(0.05, true, 4, 'electric');
  assert.equal(context.oscillators.length, 2, 'backgrounding restarted the motor');
  await audio.resume();
  audio.drive(0.05, false, 0);
  assert.equal(context.oscillators.length, 2, 'returning on foot restarted the motor');
  audio.drive(0.05, true, 4, 'electric');
  const second = context.oscillators.slice(2);
  await audio.disable();
  assert.equal(second.length, 2);
  assert.ok(second.every((source) => source.stopped));
  audio.drive(0.05, true, 4, 'electric');
  assert.equal(context.oscillators.length, 4, 'mute restarted the motor');
});

test('engine startup failure is reported and leaves no playing sources', async () => {
  const audio = sound();
  await audio.enable();
  const makeOscillator = context.createOscillator.bind(context);
  context.createOscillator = () => {
    const node = makeOscillator();
    if (context.oscillators.length === 2) node.start = () => { throw new Error('device unavailable'); };
    return node;
  };
  assert.throws(() => audio.drive(0.05, true, 0, 'combustion'), (error) => error.message === '车辆引擎声音无法播放' && error.cause?.cause?.message === 'device unavailable');
  assert.ok(context.oscillators[0].stopped, 'partially started engine was not stopped');
  assert.ok(context.oscillators.every((source) => !source.connected), 'failed engine remained connected');
  await audio.disable();
});

test('a context that cannot resume fails visibly instead of silently enabling sound', async () => {
  const audio = sound(), starting = audio.enable();
  context.state = 'interrupted';
  await assert.rejects(starting, (error) => error.cause?.message === '音频上下文未运行');
  assert.equal(audio.enabled, false);
});

test('horn voices finish, and mute or backgrounding stops them without duplication', async () => {
  const audio = sound();
  await audio.enable();
  audio.horn();
  const first = context.oscillators.slice();
  assert.deepEqual(first.map((source) => source.startFrequency), [350, 440]);
  assert.ok(first.every((source) => source.started && source.connected), 'the horn did not start');
  audio.horn();
  assert.equal(context.oscillators.length, 2, 'a repeated press overlapped the active horn');
  first.forEach((source) => source.onended());
  assert.ok(first.every((source) => !source.connected), 'finished horn voices stayed connected');
  audio.horn();
  const second = context.oscillators.slice(2);
  await audio.suspend();
  assert.ok(second.every((source) => source.stopped && !source.connected), 'backgrounding left the horn connected');
  audio.horn();
  assert.equal(context.oscillators.length, 4, 'the horn played in the background');
  await audio.resume();
  audio.horn();
  const third = context.oscillators.slice(4);
  await audio.disable();
  assert.ok(third.every((source) => source.stopped && !source.connected), 'mute left the horn connected');
  audio.horn();
  assert.equal(context.oscillators.length, 6, 'the muted horn played');
});

test('horn startup failure reports the cause and cleans up the partial voice', async () => {
  const audio = sound();
  await audio.enable();
  const makeOscillator = context.createOscillator.bind(context);
  context.createOscillator = () => {
    const node = makeOscillator();
    if (context.oscillators.length === 2) node.start = () => { throw new Error('device unavailable'); };
    return node;
  };
  assert.throws(() => audio.horn(), (error) => error.message === '鸣笛声音无法播放' && error.cause?.message === 'device unavailable');
  assert.ok(context.oscillators[0].stopped, 'the partially started horn kept playing');
  assert.ok(context.oscillators.every((source) => !source.connected), 'the failed horn stayed connected');
  await audio.disable();
});
