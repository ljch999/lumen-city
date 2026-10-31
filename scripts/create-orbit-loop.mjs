import { writeFile } from 'node:fs/promises';

const output = process.argv[2];
if (!output) throw new Error('请指定唱片试听音频的输出路径');

const sampleRate = 32000;
const beat = 60 / 92;
const length = Math.round(16 * beat * sampleRate);
const dry = new Float64Array(length);

function note(midi, startBeat, seconds, volume, decay) {
  const frequency = 440 * 2 ** ((midi - 69) / 12);
  const start = Math.round(startBeat * beat * sampleRate);
  const count = Math.round(seconds * sampleRate);
  for (let index = 0; index < count; index += 1) {
    const time = index / sampleRate;
    const envelope = (1 - Math.exp(-time * 65)) * Math.exp(-time * decay);
    const phase = 2 * Math.PI * frequency * time;
    const tone = Math.sin(phase) + 0.3 * Math.exp(-time * 2.8) * Math.sin(phase * 2) + 0.12 * Math.exp(-time * 5) * Math.sin(phase * 3);
    dry[(start + index) % length] += volume * envelope * tone;
  }
}

const chords = [[52, 55, 59, 62], [48, 52, 55, 59], [43, 47, 50, 54], [50, 54, 57, 61]];
for (let bar = 0; bar < chords.length; bar += 1) {
  const start = bar * 4;
  for (const beatOffset of [0, 2]) {
    chords[bar].forEach((pitch, index) => note(pitch, start + beatOffset + index * 0.018, 1.5, 0.045, 2.1));
    note(chords[bar][0] - 12, start + beatOffset, 1.1, 0.11, 2.8);
  }
}
const melody = [71, 67, 64, 66, 67, 64, 62, 60, 62, 67, 71, 74, 69, 66, 64, 62];
melody.forEach((pitch, index) => note(pitch, index + 0.5, 0.85, 0.055, 3.4));

const delayed = (index, seconds) => dry[(index - Math.round(seconds * sampleRate) + length) % length];
const mixed = new Float64Array(length);
let peak = 0;
for (let index = 0; index < length; index += 1) {
  mixed[index] = dry[index] + 0.17 * delayed(index, 0.19) + 0.09 * delayed(index, 0.37);
  peak = Math.max(peak, Math.abs(mixed[index]));
}
if (peak === 0) throw new Error('唱片试听音频为空');
const scale = 0.68 / peak;
const wav = Buffer.alloc(44 + length * 2);
wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(sampleRate, 24); wav.writeUInt32LE(sampleRate * 2, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(length * 2, 40);
let squares = 0;
for (let index = 0; index < length; index += 1) {
  const sample = mixed[index] * scale;
  squares += sample * sample;
  wav.writeInt16LE(Math.round(sample * 32767), 44 + index * 2);
}
await writeFile(output, wav);
console.log(JSON.stringify({ durationSeconds: length / sampleRate, sampleRate, peak: 0.68, rms: Math.sqrt(squares / length) }));
