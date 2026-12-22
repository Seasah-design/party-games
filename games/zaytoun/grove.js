// إيقاع الزيتون - the tune, the sound, and the rules of picking (the pictures: paint.js). Used by the page
// for one player (index.html), by the big screen (host.js) and, for its notes, by the phones (player.js).

/* =====================================================================
   1. THE TUNE.  One tree = 8 beats: beats 0-4 the olives grow (call),
   beats 4-8 the hand passes and the player picks (response).
   Each note is [position in sixteenths 0..10, scale degree].
   Every tree is one phrase of the same melody in maqam bayati.
   ===================================================================== */
import { clamp, createPainter, olivePos } from "./paint.js";

const BPM = 100;
export const BEAT = 60 / BPM;
/* Oud register. Bayati on D; the second degree is the quarter-tone E. In the middle trees the
   fourth opens into jins hijaz on G (bayati shuri): A lowered, B natural. */
const BAYATI = [146.83, 159.8, 174.61, 196, 220, 233.08, 261.63, 293.66];
const SHURI  = [146.83, 159.8, 174.61, 196, 208.6, 244.5, 261.63, 293.66];
// n: the olives. fill: four quick low notes that lead into the next tree (the "lazma").
export const PHRASES = [
  { n: [[0,2],[4,1],[8,0]], fill: [3,2,1,0] },
  { n: [[0,0],[4,1],[8,2]], fill: [1,2,3,2] },
  { n: [[0,3],[2,2],[4,1],[8,0]], fill: [0,1,2,1] },
  { n: [[0,2],[4,3],[6,2],[8,1]], fill: [0,1,2,3] },
  { n: [[0,3],[2,4],[4,5],[8,6]], fill: [5,4,5,6], s: 1 },
  { n: [[0,7],[2,6],[4,5],[8,4]], fill: [3,4,5,6], s: 1 },
  { n: [[0,6],[3,5],[6,4],[10,3]], fill: [4,3,2,3], s: 1 },
  { n: [[0,3],[3,2],[6,1],[10,0]], fill: [1,2,3,4] },
  { n: [[0,4],[2,4],[4,5],[6,4],[10,3]], fill: [4,3,2,3] },
  { n: [[0,3],[2,2],[4,1],[6,2],[10,0]], fill: [0,1,2,1] },
  { n: [[0,2],[2,2],[3,3],[4,2],[8,1],[10,1]], fill: [0,1,2,3] },
  { n: [[0,3],[2,2],[3,3],[4,2],[6,1],[8,0]], fill: [2,1,0,0] }
];
export const freq = (ph, d) => (ph.s ? SHURI : BAYATI)[d];
export const PERFECT = .065, NEAR = .135;       // seconds either side of the beat

/* =====================================================================
   2. SOUND.  Recorded instruments only. Every function takes the start time.
   ===================================================================== */
export function makeSound(ctx, buf){
  const master = ctx.createGain(); master.gain.value = .62;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .16;
  const outG = ctx.createGain(); outG.gain.value = .72; master.connect(comp).connect(outG).connect(ctx.destination);
  const len = ctx.sampleRate * .9 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * .35; d[i] = lp * Math.pow(1 - i / len, 3.2); } }
  const rev = ctx.createConvolver(); rev.buffer = ir; const rg = ctx.createGain(); rg.gain.value = .35; rev.connect(rg).connect(master);
  function play(name, t, vol = 1, o = {}){
    const s = ctx.createBufferSource(); s.buffer = buf[name]; s.playbackRate.value = o.rate || 1;
    if (o.slide) s.playbackRate.exponentialRampToValueAtTime((o.rate || 1) * o.slide, t + (o.dur || .3));
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t);
    if (o.dur) { g.gain.setValueAtTime(vol, t + o.dur * .5); g.gain.linearRampToValueAtTime(0, t + o.dur); }
    let out = g; if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    s.connect(g); out.connect(master); if (o.wet) { const w = ctx.createGain(); w.gain.value = o.wet; out.connect(w).connect(rev); }
    s.start(t); if (o.dur) s.stop(t + o.dur + .02);
  }
  const OUD = [38, 45, 50, 52, 55, 59, 64, 69];
  // one oud note: a pair of strings a hair apart in tuning and time, with the click of the risha (pick)
  function string(f, t, vol, o = {}){
    const m = 69 + 12 * Math.log2(f / 440), s = OUD.reduce((a, b) => Math.abs(b - m) < Math.abs(a - m) ? b : a), r = Math.pow(2, (m - s) / 12) * (o.bend || 1);
    play("o" + s, t, vol * .62, { ...o, rate: r * 1.0018 }); play("o" + s, t + .007, vol * .5, { ...o, rate: r * .9982 });
    if (!o.quiet) play("ka", t, vol * .1, { rate: 1.7, dur: .05 });
  }
  let alt = 0; const rr = a => a[alt++ % a.length];
  return {
    call: (f, t) => { string(f, t, 1, { wet: .35, pan: .2 }); string(f * 2, t, .24, { wet: .35, quiet: 1 }); },
    pick: (f, t) => { string(f, t, 1.1, { wet: .35 }); string(f * 2, t, .42, { wet: .35, quiet: 1 }); },
    squash: (f, t) => { string(f, t, .8, { bend: .95, slide: .88, dur: .17 }); play("thud", t, .5, { rate: 1.3 }); },
    empty: t => play("thud", t, .7, { rate: .85 }),
    bass: (f, t, v = .5) => string(f, t, v, { dur: .7, quiet: 1 }),
    low: (f, t, v) => string(f, t, v, { dur: .32, pan: .2 }),
    drum: (k, t, v) => k === "D" ? play(rr(["doum1", "doum2"]), t, .8 * v) : k === "T" ? play(rr(["tak1", "tak2"]), t, .5 * v, { pan: -.12 }) : play("ka", t, .3 * v, { pan: .12 }),
    riq: (t, v) => play("riq", t, .3 * v, { pan: -.35 }), shake: (t, v) => play("shake", t, .5 * v, { pan: -.35 }),
    clap: (t, v) => { play("clap1", t, .24 * v, { pan: .3, wet: .3 }); play("clap2", t + .009, .2 * v, { pan: -.3, wet: .3 }); },
    frame: (t, v) => play("frame", t, .7 * v),
    happy: t => { [0, .125, .25].forEach((b, i) => play("clap" + (1 + i % 2), t + b * BEAT * 2, .22, { wet: .3, pan: i % 2 ? .3 : -.3 })); play("riq", t, .35); },
    sad: t => string(BAYATI[1] / 2, t, .7, { slide: .84, dur: .5 }),
    finale: t => { [3, 2, 1, 0].forEach((d, i) => string(BAYATI[d], t + i * BEAT / 4, .8, { wet: .35 })); [73.42, 146.83].forEach(f => string(f, t + BEAT, 1, { wet: .4 })); ["doum1", "frame", "riq", "clap1"].forEach(k => play(k, t + BEAT, .7)); }
  };
}
/* The band for one tree. Maqsum (D T . T D . T .) with the small "ka" strokes a drummer adds between.
   Sixteenths of one bar; capitals are the main strokes. Layers join as the song goes on. */
const MAQSUM = "D.T.kkT.D.kkT.kk", MAQSUM2 = "D.T.k.TkD.k.T.k.";
function band(i, add){
  const lvl = Math.max(0, i), ph = PHRASES[lvl];
  for (let bar = 0; bar < 2; bar++) for (let e = 0; e < 16; e++) {
    const b = bar * 4 + e / 4, k = (lvl % 2 ? MAQSUM2 : MAQSUM)[e], v = bar ? .95 : .62;
    if (bar === 1 && e >= 12) continue;
    if (k !== "." && (k !== "k" || lvl > 0)) add(b, "drum", k, v * (e === 0 ? 1.1 : 1));
    if (lvl >= 3 && e % 4 === 2) add(b, "shake", v * .7);
    if (lvl >= 6 && (e === 4 || e === 12)) add(b, "clap", v);
  }
  add(0, "frame", .7); add(4, "frame", .8);
  const low = ph.s ? 98 : 73.42; add(0, "bass", low, .42); add(4, "bass", low, .5); add(3, "low", low * 2, .4); add(3.5, "low", low, .45);
  ph.fill.forEach((d, k) => add(7 + k / 4, "low", freq(ph, d), .55));
  "DkTkTkkk".split("").forEach((k, n) => { if (n < 4 || lvl > 1) add(n < 4 ? 7 + n / 4 : 7.5 + (n - 4) / 8, "drum", k, .75); });
  if (lvl >= 2) add(7, "riq", 1);
}

/* =====================================================================
   3. GAME.  Time runs on the audio clock; pictures and judging use the
   moment the sound is really heard.
   ===================================================================== */
let samples = null;
/** The recorded instruments: 1.3 MB, loaded once and only when they are needed. */
export function loadSamples(){
  samples = samples || new Promise((ok, no) => {
    const s = document.createElement("script"); s.src = new URL("samples.js", import.meta.url).href;
    s.onload = () => ok(window.SAMPLES); s.onerror = () => { samples = null; s.remove(); no(new Error("samples")); }; document.head.append(s);
  });
  return samples;
}
const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
export async function loadSounds(ctx){ const out = {}; await Promise.all(Object.entries(await loadSamples()).map(([k, v]) => new Promise((ok, no) => ctx.decodeAudioData(bytes(v), b => { out[k] = b; ok(); }, no)))); return out; }

/**
 * The grove on a canvas. onEnd(G) runs when a song is over; onPause() when the page was hidden.
 * A song is a list of {phrase, who}: `who` is the player whose tree it is, or nothing for the one-player game.
 * With players, taps come from their phones through tapFrom(), a little after they were made.
 */
export function createGrove(cv, { onEnd, onPause = () => {} }) {
const c = cv.getContext("2d");
let actx = null, snd = null, off = 0, nudge = 0, beats = null;
let G = null, mode = "title";
const clock = (p = performance.now()) => p / 1000 + off;
function syncClock(){ if (!actx) return; const e = actx.currentTime - clock(); if (Math.abs(e) > .08) off += e; else off += e * .05; }
const latency = () => Math.min(.3, actx.outputLatency || actx.baseLatency || 0);
const heard = p => clock(p) - latency();

function newTree(i, t0){
  const { phrase, who = null } = G.song[Math.max(0, i)], ph = PHRASES[phrase], T = { i, who, t0, kind: (i + 1) % 4, ph, ev: [], x: 0, stray: 0, mood: null, hurt: -9, joy: -9, kick: 0, kv: 0,
    ol: ph.n.map(([p, d], k) => ({ p, d, f: freq(ph, d), k, at: t0 + (p / 4) * BEAT, hit: t0 + (4 + p / 4) * BEAT, r: null, rt: 0, off: 0 })) };
  const add = (b, f, ...a) => T.ev.push({ t: t0 + b * BEAT, f, a });
  band(phrase, (b, f, ...a) => f === "drum" ? add(b, "drum1", ...a) : add(b, f, ...a));
  T.ol.forEach(o => T.ev.push({ t: o.at, f: "call", a: [o.f] }));
  T.ev.sort((a, b) => a.t - b.t);
  return T;
}
function fire(s, e){ if (e.f === "drum1") s.drum(e.a[0], e.t, e.a[1]); else if (e.f === "bass") s.bass(e.a[0], e.t, e.a[1]); else if (e.f === "call") s.call(e.a[0], e.t); else if (e.f === "low") s.low(e.a[0], e.t, e.a[1]); else s[e.f](e.t, e.a[0]); }

const ONE_PLAYER = PHRASES.map((_, phrase) => ({ phrase }));
/** Must run inside a click: browsers only allow sound after one. */
async function wake(){
  if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
  await actx.resume();
  if (!snd) snd = makeSound(actx, await loadSounds(actx));
  off = actx.currentTime - performance.now() / 1000;
}
async function start({ auto = false, song = ONE_PLAYER, practice = !auto } = {}){
  await wake(); beats = null;
  const t0 = actx.currentTime + .35 + 4 * BEAT;
  G = { auto, song, t0, trees: [], tries: 0, done: 0, count: [], res: { p: 0, g: 0, m: 0, x: 0 }, by: {}, offs: [], hand: { snap: -9, hold: null }, parts: [], basket: 0, fly: [], words: [], over: 0, lead: [] };
  for (const { who } of song) if (who) G.by[who] = { p: 0, g: 0, m: 0, x: 0, early: 0, late: 0 };
  for (const b of [0, 1, 2, 3]) G.lead.push({ t: t0 + (b - 4) * BEAT, f: "drum1", a: [b === 3 ? "T" : "D", 1] }, { t: t0 + (b - 4) * BEAT, f: "riq", a: [.8] });
  G.lead.push({ t: t0 - BEAT / 2, f: "drum1", a: ["T", .8] });
  G.trees.push(newTree(practice ? -1 : 0, t0));
  G.lead.sort((a, b) => a.t - b.t);
  mode = "play";
}
/** Plays n drum beats for everybody to tap along to. Resolves when the last one is over. */
async function playBeats(n, onReady){
  await wake(); mode = "title"; G = null;
  const LEAD = 3, t0 = actx.currentTime + LEAD; beats = { t0, n };
  for (let i = 0; i < n; i++) { snd.drum(i % 4 === 3 ? "T" : "D", t0 + i * BEAT, 1.1); snd.riq(t0 + i * BEAT, .8); }
  onReady();
  await new Promise(ok => setTimeout(ok, (LEAD + n * BEAT + .4) * 1000));
}
/** How far from the nearest drum beat a tap was made, in seconds. Late taps are more likely than early ones. */
function fromBeat(stamp){ const d = clock(stamp) - beats.t0, k = Math.round((d - .15) / BEAT); return { beat: k, off: d - k * BEAT }; }
const cur = () => G.trees[G.trees.length - 1];

// the practice tree repeats (three times at most) until two olives are picked
const nextIndex = T => T.i === -1 && G.tries < 2 && T.ol.filter(o => o.r === "p" || o.r === "g").length < 2 ? -1 : T.i + 1;
function pump(){
  const lim = actx.currentTime + .13;
  const run = q => { while (q.length && q[0].t < lim) { const e = q.shift(); if (e.t > actx.currentTime - .05) fire(snd, { ...e, t: Math.max(e.t, actx.currentTime) }); } };
  run(G.lead); G.trees.forEach(T => run(T.ev));
  const T = cur(), end = T.t0 + 8 * BEAT;
  if (!G.over && end < lim) {
    const next = nextIndex(T); if (T.i === -1) G.tries++;
    if (next >= G.song.length) { G.over = end; snd.finale(end); }
    else G.trees.push(newTree(next, end));
    if (G.trees.length > 2) G.trees.shift();
  }
}
function judge(o, r, t, d){
  const T = G.trees.find(x => x.ol.includes(o)), scored = T.i >= 0;
  o.r = r; o.rt = t; o.off = d;
  if (scored) G.res[r]++;
  if (T.who) { const m = G.by[T.who]; m[r]++; if (r === "g") m[d < 0 ? "early" : "late"]++; }
  const [x, y] = olivePos(o.p);
  if (r === "p") { T.joy = t; T.kv = 9; G.hand.hold = null; G.fly.push({ t, x, y, n: scored ? 1 : 0 }); burst(x, y - 30, "#5fa758", 3, 170, true); burst(x, y, "#ffe28a", 5, 240); }
  else if (r === "g") { T.hurt = t; T.kv = -11; burst(x, y, "#c3d94e", 12, 330); word(d < 0 ? "بدري!" : "متأخر!", o.p, t); }
  if (T.ol.every(q => q.r)) {
    const p = T.ol.filter(q => q.r === "p").length;
    T.mood = p === T.ol.length && !T.stray ? "happy" : p >= T.ol.length / 2 && T.stray < 3 ? "ok" : "sad"; T.moodAt = t;
    if (T.mood === "happy") { snd.happy(Math.max(actx.currentTime, T.t0 + 7 * BEAT)); }
    else if (T.mood === "sad") snd.sad(Math.max(actx.currentTime, T.t0 + 7 * BEAT));
    if (scored) G.count[T.i] = T.mood;
  }
}
function word(s, p, t){ const [x, y] = olivePos(clamp(p, 0, 10)); G.words.push({ s, x: x + 105, y: y + 78, t }); }
function tap(stamp){
  if (mode !== "play" || G.over) return;
  const t = heard(stamp) + nudge, now = actx.currentTime + .002;
  const all = G.trees.flatMap(T => T.ol).filter(o => !o.r); let best = null;
  for (const o of all) if (!best || Math.abs(t - o.hit) < Math.abs(t - best.hit)) best = o;
  const T = cur(), b = (t - T.t0) / BEAT;
  G.hand.snap = heard();
  if (best && Math.abs(t - best.hit) <= NEAR) {
    const d = t - best.hit, r = Math.abs(d) <= PERFECT ? "p" : "g";
    G.offs.push(d); snd[r === "p" ? "pick" : "squash"](best.f, now); judge(best, r, heard(), d);
  } else if (b > 3.3 && b < 7.2) {          // tapping while the olives are still growing is not punished
    T.stray++; if (T.i >= 0) G.res.x++;
    if (T.mood === "happy") { T.mood = "ok"; if (T.i >= 0) G.count[T.i] = "ok"; }
    T.hurt = heard(); T.kv = -7; snd.empty(now); const [x, y] = olivePos(clamp((b - 4) * 4, 0, 10)); burst(x, y, "#5fa758", 6, 220, true); word("فاضي!", (b - 4) * 4, heard());
  }
}
/** A tap from a phone. `stamp` is when the finger came down, on this page's clock; `late` is what the
    drum beats showed for this player: the delay of the TV, the phone and their own hand, in seconds. */
function tapFrom(who, stamp, late, silent){
  if (mode !== "play") return;
  const t = clock(stamp) - late, now = actx.currentTime + .002;
  let best = null;
  for (const T of G.trees) if (T.who === who) for (const o of T.ol) if (!o.r && (!best || Math.abs(t - o.hit) < Math.abs(t - best.hit))) best = o;
  if (best && Math.abs(t - best.hit) <= NEAR) {
    const d = t - best.hit, r = Math.abs(d) <= PERFECT ? "p" : "g";
    G.hand.snap = heard(); if (!silent) snd[r === "p" ? "pick" : "squash"](best.f, now); judge(best, r, heard(), d); return;
  }
  const T = G.trees.find(q => q.who === who && t > q.t0 + 3.3 * BEAT && t < q.t0 + 7.2 * BEAT); if (!T) return;
  T.stray++; G.res.x++; G.by[who].x++; G.hand.snap = heard();
  if (T.mood === "happy") G.count[T.i] = T.mood = "ok";
  const p = clamp(((t - T.t0) / BEAT - 4) * 4, 0, 10), [x, y] = olivePos(p);
  T.hurt = heard(); T.kv = -7; if (!silent) snd.empty(now); burst(x, y, "#5fa758", 6, 220, true); word("فاضي!", p, heard());
}
const lateOf = {}; // player -> seconds, the same number as in tapFrom
const WAIT = .15;  // how long a tap may be on its way before an olive counts as forgotten
function step(){
  const t = heard();
  if (G.auto) for (const T of G.trees) for (const o of T.ol) if (!o.r && t >= o.hit - latency() - .012) { snd.pick(o.f, Math.max(actx.currentTime, o.hit)); G.hand.snap = t; judge(o, "p", t, 0); }
  for (const T of G.trees) for (const o of T.ol) if (!o.r && (T.who ? clock() - (lateOf[T.who] || 0) - WAIT : t + Math.min(0, nudge)) > o.hit + NEAR) judge(o, "m", t, 0);
  if (G.over && t > G.over + 3.2 * BEAT) finish();
}
function finish(){ mode = "end"; onEnd(G); }

/* =====================================================================
   4. DRAWING.  The pictures are in paint.js; here is only what a tap throws into the air.
   ===================================================================== */
const TAU = Math.PI * 2, scene = createPainter(c);
function burst(x, y, col, n, v, leaf){ for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = v * (.4 + Math.random() * .7); G.parts.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q - 120, col, r: 4 + Math.random() * 6, life: leaf ? 1.1 : .55, leaf, a }); } }

let last = 0;
function draw(ts){
  requestAnimationFrame(draw);
  const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
  if (!cv.isConnected) { if (G || beats) quit(); return; }
  const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  // portrait phones crop the empty sides so the tree stays large
  const need = w < h ? 900 : 1280, mid = w < h ? 632 : 640, k = Math.min(cv.width / need, cv.height / 720);
  c.setTransform(k, 0, 0, k, cv.width / 2 - mid * k, (cv.height - 720 * k) / 2);
  if (beats) syncClock();
  if (mode === "play") { syncClock(); pump(); step(); }
  scene({ G: mode === "title" ? null : G, t: mode === "title" ? (beats ? heard() - beats.t0 + 100 * BEAT : ts / 1000) : heard(), dt, narrow: need < 1280, BEAT, nextIndex });
}
document.addEventListener("visibilitychange", () => { if (document.hidden && cv.isConnected && pause()) onPause(); });
requestAnimationFrame(draw);

function pause(){ if (mode !== "play") return false; mode = "paused"; actx.suspend(); return true; }
async function resume(){ if (mode !== "paused") return; await actx.resume(); off = actx.currentTime - performance.now() / 1000; mode = "play"; }
/** The canvas left the page (back to the room): also drops the notes that were already planned. */
function quit(){ mode = "title"; G = null; beats = null; if (actx) actx.close(); actx = snd = null; }
function stop(){ mode = "title"; G = null; beats = null; if (actx) actx.resume(); }

return {
  start, stop, pause, resume, tap, tapFrom, playBeats, fromBeat, lateOf, heard, latency: () => latency(), wake,
  /** The moment on the audio clock, in milliseconds of performance.now(). */
  stampOf: t => (t - off) * 1000,
  /** Which tree the big screen is at: its number in the song, and its olives. */
  get tree(){ return G && mode !== "title" ? cur() : null; },
  get G(){ return G; }, get mode(){ return mode; },
  get nudge(){ return nudge; }, set nudge(v){ nudge = Math.max(-.12, Math.min(.12, v || 0)); },
};
}
