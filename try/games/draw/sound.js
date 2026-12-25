// ارسم وخمّن - sounds, made on the spot. Only the big screen plays them.
let audio = null;
export const sound = { on: true };

function beep(frequency, seconds = 0.12, type = "sine", volume = 0.2, delay = 0) {
  if (!sound.on) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    const at = audio.currentTime + delay;
    const tone = audio.createOscillator(), gain = audio.createGain();
    tone.type = type;
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    tone.connect(gain).connect(audio.destination);
    tone.start(at);
    tone.stop(at + seconds);
  } catch (e) { /* no sound, fine */ }
}

export const play = {
  roll: () => { for (let i = 0; i < 10; i++) beep(300 + Math.random() * 300, 0.05, "square", 0.08, i * 0.09); },
  slip: () => [520, 390, 260].forEach((f, i) => beep(f, 0.2, "triangle", 0.2, i * 0.16)),
  step: () => beep(660, 0.06, "triangle"),
  card: () => beep(880, 0.15),
  start: () => beep(990, 0.2),
  last: () => beep(1200, 0.08),
  buzz: () => beep(140, 0.8, "sawtooth", 0.25),
  win: () => [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.25, "triangle", 0.2, i * 0.13)),
  award: () => [392, 523].forEach((f, i) => beep(f, 0.3, "triangle", 0.2, i * 0.18)),
};
