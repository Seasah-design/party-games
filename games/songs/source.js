// من أول ثانية - where the sound of the songs comes from. Only this file knows.
//
// A source is an object with:
//   note              shown in the settings, or ""
//   has(id)           whether it can play this song of songs.csv
//   attach(id, audio) gives the <audio> element the song: set audio.src, or connect a stream to it.
//                     Returns a function that cleans up, or a promise of one. Throw if it can't be played.
//                     The sound goes through Web Audio, so another site's files need CORS (set audio.crossOrigin).
//
// No service has been chosen yet. Until then the game only runs in test mode, with made-up tunes.
import strings from "../../strings.js";
import { testNet } from "../../engine/ui.js";

const RATE = 22050, SECONDS = 45, NOTE = 0.25;
const SCALE = [0, 1, 4, 5, 7, 8, 10, 12]; // Hijaz

/** A plucked tune, always the same one for the same song, as a WAV file. */
function tune(id) {
  let seed = [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const random = (n) => { seed = (seed * 1664525 + 1013904223) >>> 0; return Math.floor((seed / 2 ** 32) * n); };
  const base = 196 * 2 ** (random(8) / 12);
  const notes = Array.from({ length: 16 }, () => (random(5) ? base * 2 ** (SCALE[random(SCALE.length)] / 12) : 0));
  const count = RATE * SECONDS, wav = new DataView(new ArrayBuffer(44 + count * 2));
  const text = (at, s) => [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); wav.setUint32(4, 36 + count * 2, true); text(8, "WAVEfmt ");
  wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true);
  wav.setUint32(24, RATE, true); wav.setUint32(28, RATE * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true);
  text(36, "data"); wav.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i++) {
    const t = i / RATE, at = t % NOTE, w = 2 * Math.PI * (notes[Math.floor(t / NOTE) % notes.length] || notes[0] || base) * t;
    wav.setInt16(44 + i * 2, 9000 * Math.exp(-7 * at) * Math.min(1, at * 200) * (Math.sin(w) + 0.5 * Math.sin(2 * w) + 0.25 * Math.sin(3 * w)), true);
  }
  return new Blob([wav], { type: "audio/wav" });
}

const practice = {
  note: strings.songs.practice,
  has: () => true,
  attach(id, audio) {
    const url = URL.createObjectURL(tune(id));
    audio.src = url;
    return () => URL.revokeObjectURL(url);
  },
};

export const source = testNet ? practice : null;
