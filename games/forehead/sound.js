// مكتوب عالجبين - short sounds, made by the browser itself. For the big screen and for the phone on the forehead.
let context = null;

/** Browsers only allow sound after a tap, so call this from one. */
export function wake() {
  try {
    context = context || new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === "suspended") context.resume().catch(() => {});
  } catch (e) { /* no sound, fine */ }
}

function beep(frequency, seconds, type = "triangle", volume = 0.2, delay = 0) {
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

export const right = () => { beep(784, 0.15); beep(1175, 0.3, "triangle", 0.2, 0.1); };
export const pass = () => beep(260, 0.25);
export const tick = () => beep(880, 0.08, "square", 0.06);
export const go = () => beep(1046, 0.4);
export const over = () => [523, 415, 330].forEach((n, i) => beep(n, 0.35, "triangle", 0.22, i * 0.18));
export const win = () => [523, 659, 784, 1046].forEach((n, i) => beep(n, 0.25, "triangle", 0.2, i * 0.12));
