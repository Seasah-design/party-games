// من أول ثانية - the record player on the big screen: clips of exactly one, two and three seconds.
//
// The song runs through a volume control: it opens when the sound really runs and closes on the
// browser's own audio clock, so a slow start doesn't shorten a clip. Sound from another site that the page
// may not read can't go through Web Audio: such a song is switched on and off instead (see bank.js).
const HEAD = 1500000;   // bytes at the start of a file, to find where the music begins
const QUIET = 0.02;     // softer than this is silence
const MIDDLE = 0.35;    // of the song: usually in the middle of the singing
const LOAD_TIME = 30000;
const FADE = 0.012;     // no click at the ends

let context = null;
const audioContext = () => (context = context || new (window.AudioContext || window.webkitAudioContext)());

/** Browsers only allow sound after a click on the page, so call this from one. */
export function wakeDeck() { try { const c = audioContext(); if (c.state === "suspended") c.resume().catch(() => {}); } catch (e) { /* no sound */ } }
export const deckAsleep = () => audioContext().state !== "running";

let audio = null, gate = null;
let through = null, direct = null; // the two <audio> elements: with a volume control, and without one
let url = "", next = null, key = "", start = 0, clipNo = 0, ready = false;

/** Where the music begins: many files have some silence first. */
async function musicStart(file) {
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

const inTime = (promise) => Promise.race([promise, new Promise((resolve, reject) => { setTimeout(() => reject(new Error("slow")), LOAD_TIME); })]);

/** The element for a file, or for an address the page may not read. */
function element(file) {
  if (file && !through) {
    through = { audio: new Audio(), gate: audioContext().createGain() };
    through.gate.gain.value = 0;
    audioContext().createMediaElementSource(through.audio).connect(through.gate).connect(audioContext().destination);
  }
  direct = direct || new Audio();
  gate = file ? through.gate : null;
  return file ? through.audio : direct;
}

function volume(v) {
  if (gate) { gate.gain.cancelScheduledValues(0); gate.gain.value = v; } else { audio.muted = !v; audio.volume = v || 1; }
}

export const deck = {
  get key() { return key; },
  get ready() { return ready; },

  /** Puts a song on, to play from the beginning or from the middle. Resolves to true when it can play, false when it can't, null when another one came first. */
  async load(newKey, song, middle) {
    this.stop();
    key = newKey;
    ready = false;
    if (url) URL.revokeObjectURL(url);
    url = "";
    try {
      const sound = await inTime(next && next.id === song.id ? next.sound : song.open());
      next = null;
      if (key !== newKey) return null;
      audio = element(sound.blob);
      if (sound.blob) url = URL.createObjectURL(sound.blob);
      audio.preload = "auto";
      const loaded = once(audio, "canplay", "error", LOAD_TIME);
      audio.src = url || sound.url;
      const [begin] = await Promise.all([song.start || middle || !sound.blob ? 0 : musicStart(sound.blob), loaded]);
      if (key !== newKey) return null;
      const length = Number.isFinite(audio.duration) ? audio.duration : 0;
      const at = song.start || (middle ? length * MIDDLE : begin);
      start = at < length - 4 ? at : 0;
      audio.currentTime = start;
      ready = true;
      return true;
    } catch (e) { return key === newKey ? false : null; }
  },

  /** Fetches the next song while this one is played, so that nobody waits for it. */
  warm(song) {
    if (!song || (next && next.id === song.id)) return;
    next = { id: song.id, sound: Promise.resolve().then(() => song.open()) };
    next.sound.catch(() => { if (next && next.id === song.id) next = null; }); // tried again when it is its turn
  },

  /** Plays the first `ms` of the song, then calls done(). */
  async clip(ms, done) {
    const mine = ++clipNo;
    try {
      volume(0);
      audio.currentTime = start;
      await audio.play();
      const from = audio.currentTime;
      while (mine === clipNo && audio.currentTime <= from) await new Promise((r) => setTimeout(r, 5)); // until it really runs
      if (mine !== clipNo) return;
      audio.currentTime = start; // the bit that ran silently belongs to the clip
      if (audio.seeking) await once(audio, "seeked", "error", 3000);
      if (mine !== clipNo) return;
      const over = () => { if (mine === clipNo) { this.stop(); done(); } };
      if (!gate) {
        audio.muted = false;
        const until = performance.now() + ms;
        while (mine === clipNo && performance.now() < until) await new Promise((r) => setTimeout(r, Math.min(20, Math.max(1, until - performance.now()))));
        over();
        return;
      }
      const g = gate.gain, t = context.currentTime, end = t + ms / 1000;
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(1, t + FADE);
      g.setValueAtTime(1, end - FADE);
      g.linearRampToValueAtTime(0, end);
      setTimeout(over, ms + 60);
    } catch (e) { if (mine === clipNo) { this.stop(); done(); } }
  },

  /** The song itself, once its name is out. */
  full() {
    if (!ready) return;
    clipNo++;
    volume(0.8);
    audio.currentTime = start;
    audio.play().catch(() => {});
  },

  stop() {
    clipNo++;
    if (!audio) return;
    volume(0);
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
