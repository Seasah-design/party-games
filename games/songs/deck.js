// من أول ثانية - the record player on the big screen: clips of exactly one, two and three seconds.
//
// The song runs through a volume control: it opens when the sound really runs and closes on the
// browser's own audio clock, so a slow start doesn't shorten a clip.
import { source } from "./source.js";

const LOAD_TIME = 15000;
const FADE = 0.012;     // no click at the ends

let context = null;
const audioContext = () => (context = context || new (window.AudioContext || window.webkitAudioContext)());

/** Browsers only allow sound after a click on the page, so call this from one. */
export function wakeDeck() { try { const c = audioContext(); if (c.state === "suspended") c.resume().catch(() => {}); } catch (e) { /* no sound */ } }
export const deckAsleep = () => audioContext().state !== "running";

let audio = null, gate = null, cleanUp = null, key = "", start = 0, clipNo = 0, ready = false;

function once(target, good, bad, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(reject), ms);
    const yes = () => done(resolve), no = () => done(reject);
    function done(end) { clearTimeout(timer); target.removeEventListener(good, yes); target.removeEventListener(bad, no); end(new Error(bad)); }
    target.addEventListener(good, yes);
    target.addEventListener(bad, no);
  });
}

export const deck = {
  get key() { return key; },
  get ready() { return ready; },

  /** Puts a song on. Resolves to true when it can play, false when it can't, null when another one came first. */
  async load(newKey, id) {
    this.stop();
    key = newKey;
    ready = false;
    if (cleanUp) cleanUp();
    cleanUp = null;
    if (!audio) {
      audio = new Audio();
      gate = audioContext().createGain();
      gate.gain.value = 0;
      audioContext().createMediaElementSource(audio).connect(gate).connect(audioContext().destination);
    }
    try {
      audio.preload = "auto";
      const loaded = once(audio, "canplay", "error", LOAD_TIME);
      const [done] = await Promise.all([source.attach(id, audio), loaded]);
      if (key !== newKey) { if (done) done(); return null; }
      cleanUp = done || null;
      start = 0;
      ready = true;
      return true;
    } catch (e) { return key === newKey ? false : null; }
  },

  /** Plays the first `ms` of the song, then calls done(). */
  async clip(ms, done) {
    const mine = ++clipNo;
    const g = gate.gain;
    try {
      g.cancelScheduledValues(0);
      g.value = 0;
      audio.currentTime = start;
      await audio.play();
      const from = audio.currentTime;
      while (mine === clipNo && audio.currentTime <= from) await new Promise((r) => setTimeout(r, 5)); // until it really runs
      if (mine !== clipNo) return;
      audio.currentTime = start; // the bit that ran silently belongs to the clip
      if (audio.seeking) await once(audio, "seeked", "error", 3000);
      if (mine !== clipNo) return;
      const t = context.currentTime, end = t + ms / 1000;
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(1, t + FADE);
      g.setValueAtTime(1, end - FADE);
      g.linearRampToValueAtTime(0, end);
      setTimeout(() => { if (mine === clipNo) { audio.pause(); done(); } }, ms + 60);
    } catch (e) { if (mine === clipNo) { audio.pause(); done(); } }
  },

  /** The song itself, once its name is out. */
  full() {
    if (!ready) return;
    clipNo++;
    gate.gain.cancelScheduledValues(0);
    gate.gain.value = 0.8;
    audio.currentTime = start;
    audio.play().catch(() => {});
  },

  stop() {
    clipNo++;
    if (!audio) return;
    gate.gain.cancelScheduledValues(0);
    gate.gain.value = 0;
    audio.pause();
  },

  /** Begins further on, when the beginning is too hard. */
  move(seconds) {
    if (!ready || !(start + seconds < (audio.duration || 0) - 10)) return;
    start += seconds;
    audio.currentTime = start;
  },
};
