// مولّد الحارة - pliers, steam and a bang, made by the browser itself. Big screen only.
let context = null;

/** Browsers only allow sound after a click, so call this from one. */
export function wake() {
  try {
    context = context || new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === "suspended") context.resume().catch(() => {});
  } catch (e) { /* no sound, fine */ }
}

const ready = () => context && context.state === "running";

/** Noise through a filter that slides from one pitch to another: a snip, steam or a bang. */
function noise(delay, seconds, from, to, volume, type = "bandpass") {
  if (!ready()) return;
  const at = context.currentTime + delay;
  const size = Math.ceil(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, size, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 2;
  const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
  source.buffer = buffer;
  filter.type = type;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + seconds);
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(at);
}

function tone(frequency, delay, seconds = 0.25, volume = 0.14, type = "triangle") {
  if (!ready()) return;
  const at = context.currentTime + delay;
  const oscillator = context.createOscillator(), gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(at);
  oscillator.stop(at + seconds);
}
const tune = (notes, gap, delay = 0) => notes.forEach((n, i) => tone(n, delay + i * gap));
const snip = () => { noise(0, 0.05, 3200, 2600, 2); noise(0.09, 0.07, 1500, 900, 2.5); };

export const sounds = {
  turn: () => tune([523, 784], 0.09),
  aim: () => [0, 0.45, 0.85, 1.2, 1.45, 1.65].forEach((t) => tone(196, t, 0.12, 0.16, "sine")), // a heartbeat that speeds up
  cut: () => { snip(); tune([659, 988], 0.1, 0.16); },
  wrong: () => { snip(); noise(0.15, 1.1, 5000, 1800, 0.5, "highpass"); tune([330, 262, 196], 0.16, 0.15); },
  boom: () => { noise(0, 1.8, 900, 40, 3, "lowpass"); tone(55, 0, 1.4, 0.5, "sine"); },
  end: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, i * 0.14, 0.25, 0.2)), // as in the other games
};
