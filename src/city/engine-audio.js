const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createEngineAudio(context, powertrain) {
  if (powertrain !== 'electric' && powertrain !== 'combustion') throw new Error(`未知的车辆动力类型：${powertrain}`);
  let voice, noiseBuffer, stopTimer, lastSpeed = 0, load = 0;

  function target(param, value, time, smoothing = 0.08) {
    param.cancelScheduledValues(time);
    param.setTargetAtTime(value, time, smoothing);
  }

  function start(speed) {
    if (powertrain === 'combustion' && !noiseBuffer) {
      noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
    }
    const output = context.createGain(), engine = context.createOscillator(), sub = context.createOscillator();
    const engineGain = context.createGain(), subGain = context.createGain();
    const sources = [engine, sub], nodes = [engineGain, subGain, output];
    let filter, noiseGain;
    output.gain.value = 0;
    sub.type = 'sine';
    if (powertrain === 'electric') {
      engine.type = 'sine';
      engine.frequency.value = 70 + speed * 8; sub.frequency.value = engine.frequency.value * 2;
      engineGain.gain.value = 0.36; subGain.gain.value = 0.08;
      engine.connect(engineGain).connect(output); sub.connect(subGain).connect(output);
    } else {
      filter = context.createBiquadFilter();
      noiseGain = context.createGain();
      const noise = context.createBufferSource();
      sources.push(noise); nodes.push(filter, noiseGain);
      engine.type = 'sawtooth'; noise.buffer = noiseBuffer; noise.loop = true;
      engine.frequency.value = 29 + speed * 3.2; sub.frequency.value = engine.frequency.value / 2;
      engineGain.gain.value = 0.38; subGain.gain.value = 0.24; noiseGain.gain.value = 0.10;
      filter.type = 'lowpass'; filter.frequency.value = 360;
      engine.connect(engineGain).connect(filter); sub.connect(subGain).connect(filter); noise.connect(noiseGain).connect(filter);
      filter.connect(output);
    }
    output.connect(context.destination);
    const started = [];
    try {
      for (const source of sources) { source.start(); started.push(source); }
    } catch (error) {
      for (const source of started) source.stop();
      for (const node of [...sources, ...nodes]) node.disconnect();
      throw new Error('无法启动车辆引擎声音', { cause: error });
    }
    return { engine, sub, noiseGain, filter, output, sources, nodes };
  }

  function stop() {
    if (stopTimer) clearTimeout(stopTimer);
    stopTimer = undefined;
    if (voice) {
      for (const source of voice.sources) source.stop();
      for (const node of [...voice.sources, ...voice.nodes]) node.disconnect();
      voice = undefined;
    }
    lastSpeed = load = 0;
  }

  return {
    update(delta, speed) {
      if (stopTimer) clearTimeout(stopTimer);
      stopTimer = undefined;
      if (!voice) { voice = start(speed); lastSpeed = speed; }
      const rate = clamp(speed / 28, 0, 1), now = context.currentTime;
      if (powertrain === 'electric') {
        const frequency = 70 + speed * 8;
        target(voice.engine.frequency, frequency, now);
        target(voice.sub.frequency, frequency * 2, now);
        target(voice.output.gain, 0.004 + rate * 0.04, now);
        return;
      }
      const acceleration = delta > 0 ? (speed - lastSpeed) / delta : 0;
      load += (clamp(acceleration / 4, 0, 1) - load) * (1 - Math.exp(-7 * delta));
      lastSpeed = speed;
      const frequency = 29 + speed * 3.2 + load * 11;
      target(voice.engine.frequency, frequency, now);
      target(voice.sub.frequency, frequency / 2, now);
      target(voice.filter.frequency, 330 + rate * 260 + load * 180, now);
      target(voice.noiseGain.gain, 0.10 + load * 0.16, now);
      target(voice.output.gain, 0.10 + rate * 0.035 + load * 0.035, now);
    },
    release() {
      if (!voice || stopTimer) return;
      target(voice.output.gain, 0, context.currentTime, 0.04);
      stopTimer = setTimeout(stop, 220);
    },
    stop,
  };
}
