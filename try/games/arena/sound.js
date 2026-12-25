// الساحة - short sounds for the big screen, made by the browser itself.
let context = null;

/** Browsers only allow sound after a click, so call this from one. */
export function wake() {
  try {
    context = context || new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === "suspended") context.resume().catch(() => {});
  } catch (e) { /* no sound, fine */ }
}

function tone(frequency, seconds = 0.12, type = "sine", volume = 0.15, delay = 0) {
  if (!context || context.state !== "running") return;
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
const tune = (notes, gap = 0.11, type = "triangle") => notes.forEach((n, i) => tone(n, 0.2, type, 0.15, i * gap));

export const sounds = {
  start: () => tune([392, 523, 659, 784]),
  spin: () => tone(330, 0.08, "square", 0.05),
  tick: () => tone(880, 0.04, "square", 0.04),
  up: () => tune([523, 784], 0.09),
  beep: () => tune([440, 440, 440, 880], 1),
  go: () => tune([523, 659, 784, 1046], 0.07, "sawtooth"),
  ok: () => tune([784, 1046], 0.07),
  pass: () => tone(160, 0.3, "sawtooth", 0.12),
  win: () => tune([523, 659, 784, 1046, 1318], 0.1),
  end: () => tune([523, 659, 784, 1046, 784, 1046, 1318], 0.14),
};
