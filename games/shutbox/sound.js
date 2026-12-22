// أغلق الصندوق (Shut the Box) - dice and wood, made by the browser itself. Big screen only.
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

export const sounds = {
  // The knocks fall where the dice hit the box in parts.js.
  roll: (dice) => {
    for (let d = 0; d < dice; d++) {
      [0.48, 0.62, 0.8, 1.02, 1.14, 1.24, 1.3].forEach((t, i) =>
        knock(t + d * 0.05 + Math.random() * 0.03, 1500 + Math.random() * 900, 1.6 - i * 0.18));
    }
  },
  shut: (flaps) => { for (let i = 0; i < flaps; i++) { knock(0.28 + i * 0.12, 420, 3, 0.09); knock(0.4 + i * 0.12, 500, 1.2); } },
  stuck: () => tune([330, 262, 196], 0.16),
  boxed: () => { knock(0.4, 220, 4, 0.18); tune([523, 659, 784, 1046, 1318], 0.1, 0.6); },
  turn: () => tune([523, 784], 0.09),
  end: () => tune([523, 659, 784, 1046, 784, 1046, 1318], 0.13, 0.5),
};
