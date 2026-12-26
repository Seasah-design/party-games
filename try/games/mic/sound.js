// التقط المايك - short sounds for the big screen, made by the browser itself.
let context = null;

/** Browsers only allow sound after a click, so call this from one. */
export function wake() {
  try {
    context = context || new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === "suspended") context.resume().catch(() => {});
  } catch (e) { /* no sound, fine */ }
}

function tone(frequencies, seconds, type, volume, delay = 0) {
  if (!context || context.state !== "running") return;
  const at = context.currentTime + delay;
  for (const f of frequencies) {
    const oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = f;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + seconds);
  }
}

export const sounds = {
  tick: () => tone([660], 0.12, "square", 0.08),
  open: () => tone([880, 1320], 0.35, "square", 0.12),
  buzz: () => { tone([220, 277, 330], 0.5, "sawtooth", 0.12); tone([440], 0.3, "square", 0.08, 0.05); },
  timeUp: () => tone([300], 0.4, "square", 0.1),
  right: () => { tone([523], 0.15, "triangle", 0.25); tone([659], 0.15, "triangle", 0.25, 0.12); tone([784, 1046], 0.4, "triangle", 0.25, 0.24); },
  wrong: () => tone([140, 147], 0.6, "sawtooth", 0.15),
  end: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone([f], 0.25, "triangle", 0.2, i * 0.14)),
};
