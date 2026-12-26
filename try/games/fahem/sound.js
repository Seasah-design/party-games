// عامل حالو فاهم - short sounds for the big screen, made by the browser itself.
let context = null;

/** Browsers only allow sound after a click, so call this from one. */
export function wake() {
  try {
    context = context || new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === "suspended") context.resume().catch(() => {});
  } catch (e) { /* no sound, fine */ }
}

export function beep(frequency = 660, seconds = 0.12, type = "sine", volume = 0.15, delay = 0) {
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

export const jingle = (notes, gap = 110) => notes.forEach((n, i) => beep(n, 0.18, "triangle", 0.15, (i * gap) / 1000));
