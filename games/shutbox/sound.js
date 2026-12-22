// أغلق الصندوق (Shut the Box) - dice and wood, made by the browser itself. The clapping is also for the winner's phone.
let context = null;

/** Browsers only allow sound after a click, so call this from one. */
export function wake() {
  try {
    context = context || new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === "suspended") context.resume().catch(() => {});
  } catch (e) { /* no sound, fine */ }
}

const ready = () => context && context.state === "running";

/** A short knock: noise through a filter. A low pitch sounds like wood, a high one like dice. */
function knock(delay, pitch, volume, seconds = 0.06) {
  if (!ready()) return;
  const at = context.currentTime + delay;
  const size = Math.ceil(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, size, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 3;
  const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.value = pitch;
  filter.Q.value = 3;
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(at);
}

function tone(frequency, delay, seconds = 0.25, volume = 0.14) {
  if (!ready()) return;
  const at = context.currentTime + delay;
  const oscillator = context.createOscillator(), gain = context.createGain();
  oscillator.type = "triangle";
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(at);
  oscillator.stop(at + seconds);
}
const tune = (notes, gap, delay = 0) => notes.forEach((n, i) => tone(n, delay + i * gap));

/** People clapping: each has their own rhythm and their own hands. Exported so that it can be checked without ears. */
export function clapping(rate, seconds) {
  const out = new Float32Array(Math.ceil(rate * seconds));
  for (let person = 0; person < 14; person++) {
    const pitch = 900 + Math.random() * 1300, pace = 0.19 + Math.random() * 0.09, loud = 0.4 + Math.random() * 0.6;
    const k = 2 * Math.PI * pitch / rate, ring = 0.93;
    for (let t = Math.random() * 0.5; t < seconds - 0.1; t += pace * (0.9 + Math.random() * 0.2)) {
      const fade = Math.min(1, t / 0.4, (seconds - t) / 1.6);
      let a = 0, b = 0;
      for (let i = 0, at = Math.floor(t * rate), n = Math.floor(rate * 0.05); i < n && at + i < out.length; i++) {
        const hit = (Math.random() * 2 - 1) * Math.exp(-i / (rate * 0.008));
        const y = hit + 2 * ring * Math.cos(k) * a - ring * ring * b;
        b = a; a = y;
        out[at + i] += y * loud * fade;
      }
    }
  }
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return out.map((v) => (v / peak) * 0.8);
}

function clap() {
  if (!ready()) return;
  const samples = clapping(context.sampleRate, 6);
  const buffer = context.createBuffer(1, samples.length, context.sampleRate);
  buffer.getChannelData(0).set(samples);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
}

export const sounds = {
  // The knocks fall where the dice hit the box in parts.js.
  roll: (dice) => {
    for (let d = 0; d < dice; d++) {
      [0.48, 0.62, 0.8, 1.02, 1.14, 1.24, 1.3].forEach((t, i) =>
        knock(t + d * 0.05 + Math.random() * 0.03, 1500 + Math.random() * 900, 1.6 - i * 0.18));
    }
  },
  shut: () => { knock(0.45, 420, 3, 0.09); knock(0.6, 500, 1.2); },
  stuck: () => tune([330, 262, 196], 0.16),
  turn: () => tune([523, 784], 0.09),
  clap,
};
