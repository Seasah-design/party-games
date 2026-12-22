// من أول ثانية - the record player on the big screen: clips of exactly one, two and three seconds.
//
// The song runs through a volume control: it opens when the sound really runs and closes on the
// browser's own audio clock, so a slow start doesn't shorten a clip.
const HEAD = 1500000;   // bytes at the start of a file, to find where the music begins
const QUIET = 0.02;     // softer than this is silence
const MIDDLE = 0.35;    // of the song: usually in the middle of the singing
const LOAD_TIME = 15000;
const FADE = 0.012;     // no click at the ends

let context = null;
const audioContext = () => (context = context || new (window.AudioContext || window.webkitAudioContext)());

/** Browsers only allow sound after a click on the page, so call this from one. */
export function wakeDeck() { try { const c = audioContext(); if (c.state === "suspended") c.resume().catch(() => {}); } catch (e) { /* no sound */ } }
export const deckAsleep = () => audioContext().state !== "running";

let audio = null, gate = null, cleanUp = null, key = "", start = 0, clipNo = 0, ready = false;

/** Where the music begins: many files have some silence first. */
async function musicStart(file) {
  if (!file) return 0;
  try {
    const sound = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await file.slice(0, HEAD).arrayBuffer());
    const data = sound.getChannelData(0);
    for (let i = 0; i < data.length; i++) if (Math.abs(data[i]) > QUIET) return Math.max(0, i / sound.sampleRate - 0.02);
  } catch (e) { /* a format that can't be read in parts: from the very beginning */ }
  return 0;
}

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

  /** Puts a song on, to play from the beginning or from the middle. Resolves to true when it can play, false when it can't, null when another one came first. */
  async load(newKey, song, middle) {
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
      const [done, begin] = await Promise.all([song.attach(audio), song.start || middle ? 0 : musicStart(song.file), loaded]);
      if (key !== newKey) { if (done) done(); return null; }
      cleanUp = done || null;
      const length = Number.isFinite(audio.duration) ? audio.duration : 0;
      const at = song.start || (middle ? length * MIDDLE : begin);
      start = at < length - 4 ? at : 0;
      audio.currentTime = start;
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
    const length = ready && Number.isFinite(audio.duration) ? audio.duration : 0;
    if (length < seconds + 10) return;
    start = start + seconds < length - 10 ? start + seconds : 0; // past the end: from the beginning again
    audio.currentTime = start;
  },
};
