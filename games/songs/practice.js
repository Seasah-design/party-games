// من أول ثانية - made-up tunes, so that test mode has something to play without song files.
import strings from "../../strings.js";

const RATE = 22050, SECONDS = 45, NOTE = 0.25, COUNT = 24;
const SCALE = [0, 1, 4, 5, 7, 8, 10, 12]; // Hijaz

/** A plucked tune, always the same one for the same number, as a WAV file. */
function tune(number) {
  let seed = number * 7919 + 7;
  const random = (n) => { seed = (seed * 1664525 + 1013904223) >>> 0; return Math.floor((seed / 2 ** 32) * n); };
  const base = 196 * 2 ** (random(8) / 12);
  const notes = Array.from({ length: 16 }, () => base * 2 ** (SCALE[random(SCALE.length)] / 12));
  const count = RATE * SECONDS, wav = new DataView(new ArrayBuffer(44 + count * 2));
  const text = (at, s) => [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); wav.setUint32(4, 36 + count * 2, true); text(8, "WAVEfmt ");
  wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true);
  wav.setUint32(24, RATE, true); wav.setUint32(28, RATE * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true);
  text(36, "data"); wav.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i++) {
    const t = i / RATE, at = t % NOTE, w = 2 * Math.PI * notes[Math.floor(t / NOTE) % notes.length] * t;
    wav.setInt16(44 + i * 2, 9000 * Math.exp(-7 * at) * Math.min(1, at * 200) * (Math.sin(w) + 0.5 * Math.sin(2 * w) + 0.25 * Math.sin(3 * w)), true);
  }
  return new Blob([wav], { type: "audio/wav" });
}

export const practiceSongs = () => Array.from({ length: COUNT }, (_, i) => ({
  id: `practice-${i + 1}`, title: strings.songs.practiceTune(i + 1), artist: strings.songs.practiceBand, alts: [], year: 1950 + ((i * 37) % 75), start: 0,
  attach(audio) {
    const url = URL.createObjectURL(tune(i + 1));
    audio.src = url;
    return () => URL.revokeObjectURL(url);
  },
}));
