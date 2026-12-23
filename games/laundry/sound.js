// نشر الغسيل - short sounds for the big screen, made by the browser itself.
let context = null;

/** Browsers only allow sound after a click, so call this from one. */
export function wake() {
  try {
    context = context || new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === "suspended") context.resume().catch(() => {});
  } catch (e) { /* no sound, fine */ }
}

/** One note; with `to` it slides there. */
function note(from, { to = from, seconds = 0.14, type = "triangle", volume = 0.14, delay = 0 } = {}) {
  if (!context || context.state !== "running") return;
  const at = context.currentTime + delay;
  const oscillator = context.createOscillator(), gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(at);
  oscillator.stop(at + seconds);
}
const tune = (notes, gap) => notes.forEach((n, i) => note(n, { seconds: 0.2, delay: i * gap }));

export const sounds = {
  tick: () => note(880, { seconds: 0.06, type: "square", volume: 0.05 }),
  got: () => note(620, { to: 930, seconds: 0.09 }),
  peg: () => { note(1500, { to: 700, seconds: 0.05, type: "square", volume: 0.07 }); note(1700, { to: 800, seconds: 0.05, type: "square", volume: 0.07, delay: 0.11 }); },
  laugh: () => note(500 + Math.random() * 400, { to: 1200, seconds: 0.08, type: "sine", volume: 0.06 }),
  round: () => tune([392, 494, 587, 784], 0.1),
  vote: () => tune([587, 440], 0.13),
  win: () => tune([523, 659, 784, 1047], 0.1),
  end: () => tune([523, 659, 784, 1047, 784, 1047, 1319], 0.13),
};
