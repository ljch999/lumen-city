import { createEngineAudio } from './engine-audio.js';
import { ORBIT_SOUND, ORBIT_TURNTABLE, orbitSoundListening } from './orbit-sound.js';

const TRAFFIC_RADIUS = 85;
const STEP_OFFSETS = [0.37, 1.07, 2.47, 3.17, 5.40, 6.75, 7.48, 8.20, 8.94, 9.37];
const STEP_DURATION = 0.24;

function trafficLevel(vehicles, position) {
  let activity = 0;
  for (const car of vehicles) {
    const box = car.obstacle;
    const x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
    const near = Math.max(0, 1 - Math.hypot(x - position.x, z - position.z) / TRAFFIC_RADIUS);
    activity += near * near * (0.35 + Math.min(1, Math.abs(car.travelSpeed) / 6) * 0.65);
  }
  const height = Math.max(0, position.y - 8);
  return Math.min(1, activity / 2) / (1 + height / 40);
}

function loopFade(track) {
  if (!Number.isFinite(track.duration) || track.duration <= 2) return 1;
  return Math.min(1, Math.max(0, track.currentTime / 0.5), Math.max(0, (track.duration - track.currentTime) / 0.5));
}

export function createCityAudio(traffic, rainfall, record, city) {
  const tracks = [traffic, rainfall, record];
  for (const track of tracks) track.loop = true;
  let enabled = false, suspended = false, ready = false, trafficGain = 0, rainGain = 0, recordGain = 0, activity = 0, nextTrafficCheck = 0;
  let context, gains, engine, enginePowertrain, hornVoice, cancelPlay, contextRevision = 0, stepBuffer, stepRequest, stepIndex = 0;
  const activeSteps = new Set();

  function loadSteps() {
    if (!stepRequest) stepRequest = fetch('city-audio/footsteps.wav')
      .then((response) => {
        if (!response.ok) throw new Error(`脚步录音请求失败：${response.status}`);
        return response.arrayBuffer();
      })
      .then((bytes) => context.decodeAudioData(bytes))
      .then((buffer) => {
        if (buffer.duration < STEP_OFFSETS[STEP_OFFSETS.length - 1] + STEP_DURATION) throw new Error('脚步录音不完整');
        stepBuffer = buffer;
      })
      .catch((error) => { stepRequest = undefined; throw new Error('无法载入脚步录音', { cause: error }); });
    return stepRequest;
  }

  function stopSteps() {
    for (const source of activeSteps) source.stop();
    activeSteps.clear();
  }

  function stopHorn() {
    if (!hornVoice) return;
    const voice = hornVoice;
    hornVoice = undefined;
    for (const source of voice.sources) { source.onended = null; source.stop(); source.disconnect(); }
    voice.output.disconnect();
  }

  function cancelPendingPlay() {
    if (cancelPlay) cancelPlay();
    cancelPlay = undefined;
  }

  async function play() {
    cancelPendingPlay();
    ready = false;
    contextRevision += 1;
    let current = true;
    const canceled = new Promise((resolve) => {
      cancelPlay = () => { current = false; resolve(); };
    });
    try {
      if (!context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) throw new Error('浏览器不支持 Web Audio');
        const audioContext = new AudioContext();
        const audioGains = tracks.map((track) => {
          const gain = audioContext.createGain();
          gain.gain.value = 0;
          audioContext.createMediaElementSource(track).connect(gain);
          gain.connect(audioContext.destination);
          return gain.gain;
        });
        context = audioContext;
        gains = audioGains;
      }
      await Promise.race([Promise.all([context.resume(), ...tracks.map((track) => track.play()), loadSteps()]), canceled]);
      if (current && context.state !== 'running') throw new Error('音频上下文未运行');
      if (current) ready = true;
    } catch (error) {
      if (!current) return;
      enabled = false;
      ready = false;
      if (engine) engine.stop();
      for (const track of tracks) track.pause();
      throw new Error('城市环境声音频无法播放', { cause: error });
    } finally {
      if (current) cancelPlay = undefined;
    }
  }

  async function pauseContext() {
    const revision = ++contextRevision;
    if (!context) return;
    try { await context.suspend(); }
    catch (error) {
      if (revision !== contextRevision) return;
      throw new Error('城市环境声音频无法暂停', { cause: error });
    }
  }

  return {
    get enabled() { return enabled; },
    async enable() { enabled = true; if (!suspended) await play(); },
    disable() {
      enabled = false;
      ready = false;
      cancelPendingPlay();
      trafficGain = rainGain = recordGain = 0;
      stopSteps();
      stopHorn();
      if (engine) engine.stop();
      for (const gain of gains || []) gain.value = 0;
      for (const track of tracks) track.pause();
      return pauseContext();
    },
    suspend() {
      suspended = true;
      ready = false;
      cancelPendingPlay();
      stopSteps();
      stopHorn();
      if (engine) engine.stop();
      for (const track of tracks) track.pause();
      return pauseContext();
    },
    async resume() {
      suspended = false;
      if (!enabled) return;
      await play();
    },
    step(speed) {
      if (!enabled || suspended || !stepBuffer || context.state !== 'running') return;
      const source = context.createBufferSource(), gain = context.createGain();
      const now = context.currentTime, volume = Math.min(0.28, 0.12 + speed * 0.014);
      source.buffer = stepBuffer;
      source.connect(gain);
      gain.connect(context.destination);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.015);
      gain.gain.setValueAtTime(volume, now + STEP_DURATION - 0.045);
      gain.gain.linearRampToValueAtTime(0, now + STEP_DURATION);
      activeSteps.add(source);
      source.onended = () => activeSteps.delete(source);
      source.start(now, STEP_OFFSETS[stepIndex++ % STEP_OFFSETS.length], STEP_DURATION);
    },
    horn() {
      if (!enabled || suspended || !ready || hornVoice) return;
      if (context.state !== 'running') throw new Error('鸣笛声音的音频上下文已中断');
      const now = context.currentTime, output = context.createGain(), sources = [], started = [];
      try {
        output.gain.setValueAtTime(0, now);
        output.gain.linearRampToValueAtTime(0.045, now + 0.015);
        output.gain.setValueAtTime(0.045, now + 0.22);
        output.gain.linearRampToValueAtTime(0, now + 0.30);
        output.connect(context.destination);
        for (const frequency of [350, 440]) {
          const source = context.createOscillator();
          sources.push(source);
          source.type = 'sawtooth'; source.frequency.value = frequency; source.connect(output);
          source.start(now); started.push(source); source.stop(now + 0.30);
        }
        const voice = { sources, output, remaining: sources.length };
        hornVoice = voice;
        for (const source of sources) source.onended = () => {
          source.disconnect();
          voice.remaining -= 1;
          if (voice.remaining === 0) { output.disconnect(); if (hornVoice === voice) hornVoice = undefined; }
        };
      } catch (error) {
        for (const source of started) source.stop();
        for (const source of sources) source.disconnect();
        output.disconnect();
        throw new Error('鸣笛声音无法播放', { cause: error });
      }
    },
    drive(delta, driving, speed, powertrain) {
      if (!enabled || suspended || !ready) return;
      if (context.state !== 'running') throw new Error('车辆引擎声音的音频上下文已中断');
      if (!driving) { if (engine) engine.release(); return; }
      try {
        if (!engine || enginePowertrain !== powertrain) {
          if (engine) engine.stop();
          engine = createEngineAudio(context, powertrain);
          enginePowertrain = powertrain;
        }
        engine.update(delta, speed);
      } catch (error) { if (engine) engine.stop(); throw new Error('车辆引擎声音无法播放', { cause: error }); }
    },
    update(delta, position, playerPosition) {
      if (!enabled || !gains) return;
      nextTrafficCheck -= delta;
      if (nextTrafficCheck <= 0) {
        const patrol = city.bayPatrol;
        const vehicles = patrol && !patrol.parked && !patrol.controlled ? [...city.traffic.vehicles, patrol] : city.traffic.vehicles;
        activity = trafficLevel(vehicles, position);
        nextTrafficCheck = 0.25;
      }
      const cover = city.underRainRoof ? 0.4 : 1;
      const blend = 1 - Math.exp(-3 * delta);
      trafficGain += (0.12 * activity * cover - trafficGain) * blend;
      rainGain += (0.18 * city.rainStrength * cover - rainGain) * blend;
      const localPlayer = { x: ORBIT_SOUND.x - playerPosition.x, y: playerPosition.y, z: ORBIT_SOUND.z - playerPosition.z };
      const distance = Math.hypot(position.x - (ORBIT_SOUND.x - ORBIT_TURNTABLE.x), position.y - 1.5, position.z - (ORBIT_SOUND.z - ORBIT_TURNTABLE.z));
      const recordLevel = orbitSoundListening(localPlayer) ? Math.max(0, 1 - distance / 18) ** 2 : 0;
      recordGain += (0.22 * recordLevel - recordGain) * blend;
      gains[0].value = Math.max(0, Math.min(1, trafficGain * loopFade(traffic)));
      gains[1].value = Math.max(0, Math.min(1, rainGain * loopFade(rainfall)));
      gains[2].value = Math.max(0, Math.min(1, recordGain));
    },
  };
}

