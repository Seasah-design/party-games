// إيقاع الزيتون - the tune, the sound, the rules of picking and the drawing. Used by the page
// for one player (index.html), by the big screen (host.js) and, for its notes, by the phones (player.js).

/* =====================================================================
   1. THE TUNE.  One tree = 8 beats: beats 0-4 the olives grow (call),
   beats 4-8 the hand passes and the player picks (response).
   Each note is [position in sixteenths 0..10, scale degree].
   Every tree is one phrase of the same melody in maqam bayati.
   ===================================================================== */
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
  if (r === "p") { T.joy = t; T.kv = 9; G.hand.hold = null; G.fly.push({ t, x, y, n: scored ? 1 : 0 }); burst(x, y - 30, "#94a470", 3, 170, true); burst(x, y, "#fff4d8", 5, 240); }
  else if (r === "g") { T.hurt = t; T.kv = -11; burst(x, y, "#7a2f86", 12, 330); word(d < 0 ? "بدري!" : "متأخر!", o.p, t); }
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
    T.hurt = heard(); T.kv = -7; snd.empty(now); const [x, y] = olivePos(clamp((b - 4) * 4, 0, 10)); burst(x, y, "#84946a", 6, 220, true); word("فاضي!", (b - 4) * 4, heard());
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
  T.hurt = heard(); T.kv = -7; if (!silent) snd.empty(now); burst(x, y, "#84946a", 6, 220, true); word("فاضي!", p, heard());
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
   4. DRAWING.  1280 x 720 stage, scaled to fit.
   ===================================================================== */
const INK = "#2b2a22", TAU = Math.PI * 2, CX = 640;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k;
const inOut = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, outBack = k => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const blend = (a, b, k) => { a = hex(a); b = hex(b); return `rgb(${a.map((v, i) => Math.round(mix(v, b[i], k)))})`; };
/* The long bough: it leaves the trunk at (395,300) and reaches right. Olives hang under it. */
const JX = 395, JY = 300, boughY = x => { const t = clamp((x - JX) / 615, -.1, 1.04); return 300 * (1 - t) * (1 - t) + 270 * t * (1 - t) + 262 * t * t; };
const olivePos = p => { const x = 945 - p * 50; return [x, boughY(x) + 116]; };
function shape(fill, w = 6, line = INK){ if (fill) { c.fillStyle = fill; c.fill(); } if (w) { c.lineWidth = w; c.strokeStyle = line; c.lineJoin = c.lineCap = "round"; c.stroke(); } }
const el = (x, y, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); };
const at = (x, y, r, sx, sy, f) => { c.save(); c.translate(x, y); if (r) c.rotate(r); c.scale(sx, sy); f(); c.restore(); };
function text(s, x, y, px, col, line = 0, lc = INK){ c.font = `${px}px Lalezar, Tahoma`; c.textAlign = "center"; c.textBaseline = "middle"; c.direction = "rtl"; if (line) { c.lineWidth = line; c.strokeStyle = lc; c.lineJoin = "round"; c.strokeText(s, x, y); } c.fillStyle = col; c.fillText(s, x, y); }
function burst(x, y, col, n, v, leaf){ for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = v * (.4 + Math.random() * .7); G.parts.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q - 120, col, r: 4 + Math.random() * 6, life: leaf ? 1.1 : .55, leaf, a }); } }
// an olive leaf: long, narrow, pointed at both ends, pale rib
function leafPath(g, L, W){ g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(W, -L * .45, 0, -L); g.quadraticCurveTo(-W, -L * .45, 0, 0); }
function leafAt(x, y, r, s, col, w = 0){ at(x, y, r, s, s, () => { leafPath(c, 44, 9); shape(col, w); c.beginPath(); c.moveTo(0, -4); c.lineTo(0, -36); shape(null, 1.6, "rgba(255,255,240,.45)"); }); }
const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* Foliage is drawn once into small pictures: many slender leaves, dark above, silver below */
const TINTS = [["#5a6a48", "#7a8c60", "#9dae82", "#cbd5b6"], ["#647550", "#899b64", "#adbd88", "#d8e0bf"], ["#6f8148", "#97a95c", "#bac97f", "#dfe7b6"], ["#53655a", "#71867a", "#94a898", "#c8d4c8"]];
const cache = {};
function clump(kind, type){
  const id = kind + "-" + type; if (cache[id]) return cache[id];
  const [rx, ry, n, seed] = [[112, 60, 25, 11], [84, 50, 17, 77], [70, 18, 9, 301]][type], pal = TINTS[kind], R = rnd(seed + 1), q = 2, P = 75;
  const cvs = document.createElement("canvas"); cvs.width = (rx + P) * 2 * q; cvs.height = (ry + P) * 2 * q;
  const g = cvs.getContext("2d"); g.scale(q, q); g.translate(rx + P, ry + P); g.lineJoin = g.lineCap = "round";
  // each twig carries leaves in pairs, like a real olive twig
  const L = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + R(), r = Math.sqrt((i + .3) / n) * .92; let x = Math.cos(a) * rx * r, y = Math.sin(a) * ry * r, d = type === 2 ? Math.PI + (R() - .5) * 1.1 : (x < 0 ? -1 : 1) * (Math.abs(Math.cos(a)) * 1.1 + (y > 0 ? 1.15 * y / ry + .35 : 0)) + (R() - .5) * .7;
    const m = 4 + (R() * 2 | 0), step = 12 + R() * 3, bend = (R() - .5) * .16 + (x > 0 ? .05 : -.05);
    for (let k = 0; k < m; k++) { const len = 39 - k * 2.4 + R() * 8; for (const sd of [-1, 1]) L.push([x, y, d + sd * (.56 - k * .04) + (R() - .5) * .3, len, 6.4, R(), i]); x += Math.sin(d) * step; y -= Math.cos(d) * step; d += bend; }
    L.push([x, y, d, 34, 6, R(), i]);
  }
  if (type < 2) for (let i = 0; i < 26; i++) L.push([(R() - .5) * rx * .9, (R() - .2) * ry * .8, (R() - .5) * 2.6, 34 + R() * 8, 6.4, R(), i]);   // fill the heart of the clump
  const each = f => L.forEach(l => { g.save(); g.translate(l[0], l[1]); g.rotate(l[2]); leafPath(g, l[3], l[4]); f(l); g.restore(); });
  each(() => { g.lineWidth = 7; g.strokeStyle = INK; g.stroke(); });
  if (type < 2) { g.fillStyle = pal[0]; g.beginPath(); g.ellipse(0, -8, rx * .8, ry * .62, 0, 0, TAU); g.fill(); }
  each(l => { const up = -l[1] / ry * .5 + .5, v = up * .9 + ((l[6] * 37) % 10) * .055 + l[5] * .25, k = l[5] > .86 ? 3 : v > .95 ? 2 : v > .5 ? 1 : 0; g.fillStyle = pal[k]; g.fill(); g.lineWidth = 1.5; g.strokeStyle = "rgba(35,38,25,.55)"; g.stroke(); g.beginPath(); g.moveTo(0, -5); g.lineTo(0, -l[3] + 8); g.lineWidth = 1.2; g.strokeStyle = "rgba(250,250,225,.35)"; g.stroke(); });
  return cache[id] = { cvs, w: cvs.width / q, h: cvs.height / q };
}
const leaves = (T, type, x, y, r, s = 1, flip = 1) => { const m = clump(T.kind, type); at(x, y, r, s * flip, s, () => c.drawImage(m.cvs, -m.w / 2, -m.h / 2, m.w, m.h)); };

/* sky, hills with groves, dry-stone wall, red soil: three moods of the day */
const SKY = [["#ffdc85", "#fff3cc", "#c3b777", "#a09a5a", "#b56a3e", "#75845a"], ["#ffb06e", "#ffe5a8", "#bd9560", "#94784a", "#9f5733", "#6c6d49"], ["#ea7c80", "#ffd9a0", "#a0606a", "#774558", "#743a3c", "#573f50"]];
let SK = SKY[0].slice();
function hills(y, amp, seed, col, shift, par, trees, sz = 1){
  const f = x => { const u = (x - shift * par) / 1280; return y - Math.sin(u * 5.1 + seed) * amp - Math.sin(u * 11.3 + seed * 2) * amp * .35; };
  c.beginPath(); c.moveTo(-500, 900); for (let x = -500; x <= 1780; x += 40) c.lineTo(x, f(x)); c.lineTo(1780, 900); c.fillStyle = col; c.fill();
  const gap = 118 * sz, base = Math.floor(shift * par / gap); c.fillStyle = trees;
  for (let i = -6; i < 1800 / gap + 1; i++) { const id = i - base, x = i * gap + ((shift * par) % gap) + ((id * 37) % 23), yy = f(x), q = sz * (.85 + (((id * 7) % 5) + 5) % 5 * .07); c.beginPath(); c.moveTo(x - 5 * q, yy + 5); c.quadraticCurveTo(x - 1 * q, yy - 8 * q, x - 6 * q, yy - 20 * q); c.lineTo(x + 7 * q, yy - 20 * q); c.quadraticCurveTo(x + 2 * q, yy - 8 * q, x + 8 * q, yy + 5); c.fill(); for (const [a, b, r, t] of [[-15, -27, 16, 11], [12, -31, 19, 13], [-2, -38, 17, 12]]) { el(x + a * q, yy + b * q, r * q, t * q); c.fill(); } }
}
function backdrop(t, shift, day, pulse){
  const k = clamp(day) * 2, i = Math.min(1, k | 0), f = k - i; SK = SKY[0].map((_, j) => blend(SKY[i][j], SKY[i + 1][j], f));
  c.fillStyle = SK[0]; c.fillRect(-900, -900, 3080, 2520);
  el(700, mix(330, 385, clamp(day)), 262, 262); c.fillStyle = SK[1]; c.fill();
  hills(505, 34, 1.2, SK[2], shift, .15, SK[5], .8); hills(575, 20, 3.4, SK[3], shift, .38, SK[5], 1.35);
  // wall
  const g = 58, off2 = ((shift * .8) % g + g) % g, n0 = Math.floor(shift * .8 / g);
  for (let r = 0; r < 2; r++) for (let j = -12; j < 34; j++) { const id = j - n0 + r * 5, h = ((id * 13) % 7 + 7) % 7; c.beginPath(); const x = j * g + off2 + (r ? 27 : 0), y = 592 + r * 19 - (r ? 0 : h * .7); if (c.roundRect) c.roundRect(x, y, g - 3, 22 + (r ? 0 : h * .7), 8); else c.rect(x, y, g - 3, 22); c.fillStyle = h % 3 ? SK[2] : SK[0]; c.globalAlpha = 1; c.fill(); c.lineWidth = 3; c.strokeStyle = "rgba(43,42,34,.45)"; c.stroke(); }
  c.fillStyle = SK[4]; c.fillRect(-900, 626, 3080, 1400);
  c.strokeStyle = "rgba(43,20,10,.2)"; c.lineWidth = 6; c.lineCap = "round"; const gg = 170, s0 = ((shift % gg) + gg) % gg;
  for (let x = -500 + s0, n = 0; x < 1780; x += gg, n++) { c.beginPath(); c.moveTo(x, 652 + (n % 2) * 24); c.lineTo(x + 46, 652 + (n % 2) * 24); c.stroke(); }
}

/* an old olive tree: thick twisted trunk with a face in the bark, forked boughs, silvery leaves */
const BARK = [["#8f7c66", "#b09c82", "#5d4e3f"], ["#9c8570", "#bda68e", "#66543f"], ["#a88f6c", "#c9b18c", "#735e42"], ["#857a6e", "#a79b8c", "#554c42"]];
const TRUNK = new Path2D("M104 640C158 626 200 590 203 540C207 492 176 455 184 402C189 366 212 350 220 312L402 306C394 350 424 384 414 432C405 486 424 544 446 584C462 612 496 626 520 640C478 644 446 624 414 635C384 646 354 620 322 634C292 646 262 624 226 637C190 650 146 632 104 640Z");
function limb(p, w0, w1){ // tapered bough along a cubic
  const pt = t => { const u = 1 - t; return [0, 1].map(i => u*u*u*p[i] + 3*u*u*t*p[2+i] + 3*u*t*t*p[4+i] + t*t*t*p[6+i]); }, A = [], B = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14, [x, y] = pt(t), [x2, y2] = pt(Math.min(1, t + .01)), [x1, y1] = pt(Math.max(0, t - .01)), a = Math.atan2(y2 - y1, x2 - x1), w = mix(w0, w1, Math.pow(t, .7)) / 2 * (1 + Math.sin(i * 2.1) * .07); A.push([x - Math.sin(a) * w, y + Math.cos(a) * w]); B.unshift([x + Math.sin(a) * w, y - Math.cos(a) * w]); }
  const P = new Path2D(); A.concat(B).forEach(([x, y], i) => i ? P.lineTo(x, y) : P.moveTo(x, y)); P.closePath(); return P;
}
const L_LEFT = limb([255, 350, 232, 262, 160, 244, 92, 186], 74, 18), L_MID = limb([312, 345, 300, 250, 350, 200, 392, 118], 70, 16), L_BOUGH = limb([352, 348, 420, 262, 600, 186, 1012, 262], 78, 11), L_TWIG = limb([640, 226, 690, 190, 720, 172, 752, 128], 24, 8), L_TWIG2 = limb([180, 246, 190, 200, 214, 170, 210, 110], 28, 8);
const ps = (P, fill, w) => { c.lineJoin = c.lineCap = "round"; if (w) { c.lineWidth = w; c.strokeStyle = INK; c.stroke(P); } if (fill) { c.fillStyle = fill; c.fill(P); } };
const GRAIN = new Path2D("M150 628C222 596 236 560 228 512M196 632C262 606 262 566 256 536M262 630C300 606 292 580 282 560M206 470C196 440 204 408 214 372M388 326C380 356 398 386 396 420M396 470C388 512 402 552 424 592M372 540C370 580 392 612 430 628M340 624C356 600 350 580 344 562M240 330C232 346 226 352 222 366M330 320C334 340 346 350 344 362");
const GRAINL = new Path2D("M168 622C230 598 246 556 240 524M214 452C208 424 214 396 226 372M404 440C398 486 408 540 432 582M356 318C364 338 372 344 372 356");
function tree(T, t, x, bounce){
  const b = BARK[T.kind], w1 = Math.sin(t * 1.3 + T.kind) * .008, dip = T.kick * .0045 + bounce * .006, hop = T.mood === "happy" ? Math.sin(clamp((t - T.moodAt) / .5) * Math.PI * 3) * .03 : 0, sag = T.mood === "sad" && t > T.moodAt ? .025 * clamp((t - T.moodAt) * 4) : 0;
  T.br = dip + w1 * .6 + hop * .6 + sag;
  at(x, 0, 0, 1, 1, () => {
    el(305, 640, 236, 13); c.fillStyle = "rgba(43,20,10,.25)"; c.fill();
    const swayL = -w1 - hop + sag * -1.2;
    // back leaves
    at(290, 330, w1, 1, 1, () => { leaves(T, 0, 20, -214, .1, .95); leaves(T, 1, -84, -190, -.2, 1.05, -1); });
    const limbs = w => { at(250, 340, swayL, 1, 1, () => { c.translate(-250, -340); ps(L_LEFT, b[0], w); ps(L_TWIG2, b[0], w); }); at(312, 340, w1, 1, 1, () => { c.translate(-312, -340); ps(L_MID, b[0], w); }); at(JX, JY, T.br, 1, 1, () => { c.translate(-JX, -JY); if (w) { leaves(T, 1, 760, 138, .1, 1); leaves(T, 1, 560, 158, -.1, .95, -1); } ps(L_BOUGH, b[0], w); ps(L_TWIG, b[0], w); }); };
    limbs(13); ps(TRUNK, b[0], 13); limbs(0); ps(TRUNK, b[0]);
    at(JX, JY, T.br, 1, 1, () => { c.translate(-JX, -JY); c.lineWidth = 4; c.strokeStyle = b[1]; c.beginPath(); c.moveTo(430, 280); c.quadraticCurveTo(600, 212, 900, 240); c.stroke(); });
    c.beginPath(); c.moveTo(286, 286); c.quadraticCurveTo(283, 318, 272, 336); c.moveTo(352, 262); c.quadraticCurveTo(350, 300, 366, 322); shape(null, 6);
    c.save(); c.clip(TRUNK); c.strokeStyle = b[2]; c.lineWidth = 5; c.stroke(GRAIN); c.strokeStyle = b[1]; c.lineWidth = 5; c.stroke(GRAINL);
    el(418, 520, 20, 27, .2); c.fillStyle = b[2]; c.fill(); el(414, 523, 11, 17, .2); c.fillStyle = INK; c.fill(); c.restore();
    at(300, 440, 0, .9, .9, () => face(T, t));
    // front leaves
    at(250, 340, swayL, 1, 1, () => { leaves(T, 0, -148, -158, -.25, .95); leaves(T, 1, -52, -232, .1, .95); leaves(T, 1, -196, -92, -.5, .72, -1); leaves(T, 2, -96, -92, .1, .9); });
    at(312, 340, w1, 1, 1, () => { leaves(T, 0, 66, -196, .1, .98, -1); leaves(T, 1, -30, -150, 0, .8); });
    at(JX, JY, T.br, 1, 1, () => { c.translate(-JX, -JY); leaves(T, 1, 520, 206, -.12, .84); leaves(T, 1, 655, 158, 0, .92, -1); leaves(T, 0, 830, 176, .08, .82); leaves(T, 1, 965, 226, .3, .84); for (const [q, r, s] of [[470, .1, .8], [590, 0, .9], [720, .06, .85], [850, 0, .9], [975, .12, .8]]) leaves(T, 2, q, boughY(q) + 28, r + w1 * 3, s, q % 3 ? 1 : -1); });
  });
}
function face(T, t){
  const ph = (t - T.t0) / BEAT, hurt = t - T.hurt < .3, joy = t - T.joy < .2, b = BARK[T.kind];
  const mood = T.mood && t >= T.moodAt + .06 ? T.mood : null, listen = ph < 3.5;
  const blink = ((t * .37 + T.kind * .3) % 1) < .035;
  const eye = hurt ? "ouch" : mood === "happy" ? "smile" : mood === "sad" ? "sad" : joy ? "smile" : blink ? "shut" : "open";
  const gx = mood ? 0 : 10, gy = mood === "sad" ? 8 : listen ? -9 : -4, S = T.kind === 2 ? 1.14 : 1, ex = 46;
  c.fillStyle = "rgba(214,90,64,.42)"; el(-76, 30, 18, 12); c.fill(); el(78, 30, 18, 12); c.fill();
  for (const s of [-1, 1]) at(s * ex, -14, 0, S, S, () => {
    if (eye === "open" || eye === "sad") {
      el(0, 0, 27, 29); shape(b[2], 0); el(0, 0, 23, 26); shape("#fffaf0", 5); el(gx * (listen ? 1 : 1 + (T.look || 0) * .2), gy, 10, 12); c.fillStyle = INK; c.fill(); el(gx + 4, gy - 5, 3.5, 3.5); c.fillStyle = "#fff"; c.fill();
      c.save(); el(0, 0, 25, 28); c.clip(); c.beginPath(); const d = eye === "sad" ? 12 : 0; c.moveTo(-30, -14 + (s > 0 ? -d : d)); c.quadraticCurveTo(0, -24 + d * .8, 30, -14 + (s > 0 ? d : -d)); c.lineTo(30, -40); c.lineTo(-30, -40); shape(b[1], 5); c.restore();
      if (T.kind === 1) for (const q of [-.5, 0, .5]) { c.beginPath(); c.moveTo(s * 16 + q * 14, -22 + Math.abs(q) * 6); c.lineTo(s * 23 + q * 22, -35 + Math.abs(q) * 8); shape(null, 5); }
    } else { c.beginPath(); if (eye === "smile") { c.moveTo(-21, 8); c.quadraticCurveTo(0, -25, 21, 8); } else if (eye === "shut") { c.moveTo(-20, 0); c.quadraticCurveTo(0, 12, 20, 0); } else { c.moveTo(s * 18, -16); c.lineTo(-s * 14, 0); c.lineTo(s * 18, 16); } shape(null, 8); }
  });
  // leafy brows
  const br = hurt ? -8 : mood === "sad" ? -2 : mood === "happy" || joy ? 12 : listen ? 6 : 0, tilt = hurt || mood === "sad" ? .55 : .2;
  if (T.kind !== 1) for (const s of [-1, 1]) for (const [q, r] of T.kind === 2 ? [[0, 0]] : [[-6, .1], [6, -.12]]) leafAt(s * (ex - 26) + q * .5, -60 - br + Math.abs(q) * .6, s * (1.57 + r + tilt), T.kind === 2 ? .8 : 1.15, TINTS[T.kind][q > 0 ? 3 : 2], 4);
  if (T.kind === 3) { for (const s of [-1, 1]) { el(s * ex, -14, 34, 35); shape(null, 5, "#c8912c"); } c.beginPath(); c.moveTo(-12, -16); c.quadraticCurveTo(0, -24, 12, -16); shape(null, 5, "#c8912c"); }
  // nose: the stub of an old branch
  c.beginPath(); c.moveTo(-15, 4); c.quadraticCurveTo(-20, 32, 0, 35); c.quadraticCurveTo(22, 32, 14, 4); shape(b[0], 5); el(1, 23, 9, 7); shape(b[1], 3, b[2]);
  const my = T.kind === 0 ? 76 : 68; c.beginPath();
  if (hurt) { el(0, my + 4, 17, 19); shape("#5a1f1c", 6); }
  else if (mood === "happy" || joy) { c.moveTo(-40, my - 10); c.quadraticCurveTo(0, my - 3, 40, my - 10); c.quadraticCurveTo(33, my + 30, 0, my + 31); c.quadraticCurveTo(-33, my + 30, -40, my - 10); c.closePath(); shape("#5a1f1c", 6); c.save(); c.clip(); el(0, my + 32, 22, 14); c.fillStyle = "#e0705f"; c.fill(); c.restore(); }
  else if (mood === "sad") { c.moveTo(-24, my + 12); c.quadraticCurveTo(0, my - 12, 24, my + 12); shape(null, 7); }
  else if (listen) { el(0, my + 2, 11, 9 + Math.sin(t * 9) * 2); shape("#5a1f1c", 6); }
  else { c.moveTo(-22, my + 2); c.quadraticCurveTo(0, my + (mood === "ok" ? 14 : 8), 22, my + 2); shape(null, 7); }
  if (T.kind === 0) { c.beginPath(); c.moveTo(0, 42); c.quadraticCurveTo(-42, 36, -72, 66); c.quadraticCurveTo(-36, 72, 0, 57); c.quadraticCurveTo(36, 72, 72, 66); c.quadraticCurveTo(42, 36, 0, 42); shape("#efe9da", 5); }
  if (T.kind === 1) at(86, -66, .3, 1, 1, () => { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; el(Math.sin(a) * 13, -Math.cos(a) * 13, 10, 10); shape("#fdf8ec", 4); } el(0, 0, 7, 7); shape("#f2b32c", 4); });
  if (mood === "sad") { const q = ((t - T.moodAt) * 1.6) % 1; el(-ex - 6, 18 + q * 44, 7, 10); shape("#8fd4ea", 4); }
}
function oliveBody(x, y, r, s, sx = 1, sy = 1, col = "#43204c"){ at(x, y, r, s * sx, s * sy, () => { el(0, 0, 18, 24); shape(col, 5); c.save(); el(0, 0, 15, 21); c.clip(); el(7, 11, 17, 18); c.fillStyle = "rgba(150,70,130,.35)"; c.fill(); c.restore(); el(-6, -9, 4, 7, .35); c.fillStyle = "rgba(255,255,255,.75)"; c.fill(); }); }
function olives(T, t, dx, bounce){
  at(dx + JX, JY, T.br || 0, 1, 1, () => { c.translate(-JX, -JY);
  for (const o of T.ol) {
    const g = (t - o.at) / .17; if (g < 0) continue;
    const s = g < 1 ? outBack(clamp(g)) : 1, [x, y] = olivePos(o.p), top = boughY(x) + 14, age = t - o.at, since = o.r ? t - o.rt : 9;
    const sw = Math.sin(age * 9) * .28 * Math.exp(-age * 2.6) + Math.sin(t * 2.2 + o.k) * .03 + (o.r ? Math.sin(since * 20) * (o.r === "p" ? .5 : .4) * Math.exp(-since * 5) : 0), up = o.r === "p" ? Math.sin(Math.min(1, since * 4) * Math.PI) * 16 : 0;
    at(x, top, sw, 1, 1, () => {
      const len = (y - top - 22) * s - up;
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(5, len * .5, 0, len); shape(null, 10); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(5, len * .5, 0, len); shape(null, 4, "#93805f");
      leafAt(2, len * .55, 2.0, .95 * s, TINTS[T.kind][2], 4); leafAt(2, len * .72, -2.25, .85 * s, TINTS[T.kind][3], 4);
      if (o.r === "p") return;
      const oy = len + 22;
      if (o.r === "g") { const q = clamp(since / .12); c.beginPath(); c.moveTo(-15 - 8 * q, oy - 8); c.quadraticCurveTo(0, oy - 26, 15 + 8 * q, oy - 8); c.lineTo(11, oy + 7); c.lineTo(5, oy - 1); c.lineTo(-2, oy + 10); c.lineTo(-8, oy); c.closePath(); shape("#7a2f86", 5); const d = clamp(since / .7); if (d < 1) { el(4, oy + 16 + d * 70, 5, 8 * (1 - d * .5)); shape("#7a2f86", 4); } }
      else oliveBody(0, oy, 0, s, g < 1 ? 2 - s : 1, 1);
    });
    if (g < 2.4) { const k = clamp(g / 2.4); c.globalAlpha = 1 - k; el(x, y, 26 + k * 34, 26 + k * 34); shape(null, 7 * (1 - k) + 1, "#fff8e2"); c.globalAlpha = 1; }
  } });
}
/* the picker's hand reaches up from below and travels under the bough at a steady speed */
function hand(T, t){
  const b = (t - T.t0) / BEAT; if (b < 3 || b > 7.75) return;
  const p = Math.min(10.7, (b - 4) * 4), [hx, oy] = olivePos(p), inn = outBack(clamp((b - 3) / .5)), out = clamp((b - 6.72) / .45), sn = t - G.hand.snap;
  const pinch = sn < .16 ? 1 : sn < .3 ? 1 - (sn - .16) / .14 : 0, pull = sn < .24 ? Math.sin(sn / .24 * Math.PI) * 40 : 0;
  const y = clamp(oy, 300, 380) + 16 + (1 - inn) * 460 + out * out * 520 + pull, sx = CX + (hx - CX) * .5, rot = Math.atan2(sx - hx, -430);
  at(hx, y, rot, 1, 1, () => {
    c.beginPath(); c.moveTo(-46, -1900); c.quadraticCurveTo(-48, -300, -33, -112); c.lineTo(33, -112); c.quadraticCurveTo(50, -300, 46, -1900); shape("#f3ead6", 7);
    c.beginPath(); c.moveTo(-20, -190); c.quadraticCurveTo(-28, -240, -22, -300); c.moveTo(16, -200); c.quadraticCurveTo(24, -260, 14, -330); shape(null, 4, "#cdbf9f");
    c.beginPath(); c.rect(-39, -148, 78, 42); shape("#a8231f", 7);
    c.fillStyle = "#fff4d8"; for (let i = -2; i <= 2; i++) { c.save(); c.translate(i * 14, -127); c.rotate(Math.PI / 4); c.fillRect(-4.5, -4.5, 9, 9); c.restore(); }
    const o = 1 - pinch, skin = "#d99a66";
    for (const [x, yy] of [[-22, -52], [-30, -68]]) { el(x, yy, 15, 19, .3); shape(skin, 6); }
    const finger = (s, L) => { const path = () => { c.beginPath(); c.moveTo(s * 18, -72); c.quadraticCurveTo(s * (30 + o * 14), -34, s * (8 + o * 22), L); }; path(); shape(null, 30); path(); shape(null, 19, skin); };
    finger(1, -2); c.beginPath(); c.moveTo(-27, -108); c.quadraticCurveTo(-40, -78, -26, -58); c.quadraticCurveTo(-4, -44, 22, -56); c.quadraticCurveTo(42, -74, 27, -108); c.closePath(); shape(skin, 6);
    finger(-1, 2); el(0, -80, 23, 22); c.fillStyle = skin; c.fill();
  });
}
function donkey(x, y, t, walk, pile, pulse){
  at(x, y - Math.abs(Math.sin(t * 11)) * 7 * walk + pulse * 3, 0, 1, 1, () => {
    el(0, 54 + Math.abs(Math.sin(t * 11)) * 7 * walk - pulse * 3, 100, 11); c.fillStyle = "rgba(38,20,10,.25)"; c.fill();
    const g = "#9a94a6", g2 = "#7f7990";
    [[-46, 0, g2], [44, 1.6, g2], [-28, 3.1, g], [62, 4.7, g]].forEach(([lx, ph, col]) => { const s = Math.sin(t * 11 + ph) * 15 * walk; c.beginPath(); c.moveTo(lx, 0); c.lineTo(lx + s, 46); shape(null, 25); c.beginPath(); c.moveTo(lx, 0); c.lineTo(lx + s, 44); shape(null, 14, col); });
    c.beginPath(); c.moveTo(84, -34); c.quadraticCurveTo(110, -20, 104 + Math.sin(t * 4) * 6, 16); shape(null, 8); el(104 + Math.sin(t * 4) * 6, 20, 7, 11); c.fillStyle = INK; c.fill();
    el(10, -18, 82, 42); shape(g, 6);
    const nod = Math.sin(t * TAU / BEAT / 2) * .04;
    at(-58, -34, nod, 1, 1, () => {
      for (const s of [16, -2]) { at(-14 + s, -62, s > 0 ? .3 : -.1, 1, 1, () => { el(0, -30, 11, 34); shape(g, 6); el(0, -26, 4, 21); c.fillStyle = "#e6b0a8"; c.fill(); }); }
      c.beginPath(); c.moveTo(22, 10); c.lineTo(2, -62); c.quadraticCurveTo(-24, -82, -42, -56); c.lineTo(-74, -20); c.quadraticCurveTo(-82, 4, -56, 6); c.lineTo(-30, -12); c.lineTo(-22, 26); c.closePath(); shape(g, 6);
      el(-62, -10, 19, 16, -.6); shape("#e9e3dc", 5); el(-69, -14, 3, 4); c.fillStyle = INK; c.fill(); c.beginPath(); c.moveTo(-68, 1); c.quadraticCurveTo(-58, 3, -52, -4); shape(null, 4);
      el(-30, -46, 6, 8); c.fillStyle = INK; c.fill(); el(-32, -49, 2, 2.5); c.fillStyle = "#fff"; c.fill();
      c.beginPath(); c.moveTo(4, -66); c.lineTo(24, -20); shape(null, 9);
    });
    c.beginPath(); c.moveTo(-26, -58); c.lineTo(52, -58); c.lineTo(58, 2); c.lineTo(-30, 2); c.closePath(); shape("#d6402b", 6);
    c.fillStyle = "#fff4d8"; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-22 + i * 17, -4); c.lineTo(-14 + i * 17, -18); c.lineTo(-6 + i * 17, -4); c.fill(); }
    for (let i = 0; i < Math.min(pile, 24); i++) { const row = i < 9 ? 0 : i < 16 ? 1 : i < 21 ? 2 : 3, k = [i, i - 9, i - 16, i - 21][row], n = [9, 7, 5, 3][row]; oliveBody(13 + (k - (n - 1) / 2) * 13, -100 - row * 11, .7 + i, .5); }
    c.beginPath(); c.moveTo(-52, -100); c.lineTo(78, -100); c.lineTo(62, -48); c.lineTo(-36, -48); c.closePath(); shape("#d9a04a", 6);
    c.beginPath(); for (let i = 0; i < 6; i++) { c.moveTo(-34 + i * 20, -97); c.lineTo(-26 + i * 16, -51); } c.moveTo(-46, -76); c.lineTo(72, -76); shape(null, 4, "#a8732b"); c.beginPath(); c.moveTo(-56, -100); c.lineTo(82, -100); shape(null, 11);  c.beginPath(); c.moveTo(-54, -100); c.lineTo(80, -100); shape(null, 5, "#e9bb68");
  });
}
const DX = 1130, DY = 620;
function progress(now){
  const n = G.song.length, g = Math.min(48, 1100 / n), x0 = CX + (n - 1) / 2 * g;
  for (let i = 0; i < n; i++) { const x = x0 - i * g, y = 684, m = G.count[i], on = i === now;
    el(x, y, on ? 21 : 17, on ? 21 : 17); shape(m === "happy" ? "#a2c94a" : m === "ok" ? "#f2c14a" : m === "sad" ? "#d87a5c" : on ? "#fff4d8" : "rgba(255,244,216,.3)", 4);
    if (m) { c.beginPath(); if (m === "happy") { c.moveTo(x - 8, y - 1); c.quadraticCurveTo(x, y + 12, x + 8, y - 1); } else if (m === "ok") { c.moveTo(x - 7, y + 5); c.lineTo(x + 7, y + 5); } else { c.moveTo(x - 7, y + 8); c.quadraticCurveTo(x, y - 2, x + 7, y + 8); } shape(null, 3.5); for (const s of [-1, 1]) { el(x + s * 6, y - 5, 2.4, 3); c.fillStyle = INK; c.fill(); } }
  }
}
function banner(s, col){ c.font = `40px Lalezar, Tahoma`; const w = c.measureText(s).width + 70; c.beginPath(); if (c.roundRect) c.roundRect(1130 - w / 2, 372, w, 70, 35); else c.rect(1130 - w / 2, 372, w, 70); shape(col, 5); text(s, 1130, 409, 40, col === "#d6402b" ? "#fff" : INK); }

const idle = { kind: 0, ol: [], t0: 0, hurt: -9, joy: -9, mood: null, kick: 0, look: 0 };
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
  scene(mode === "title" ? (beats ? heard() - beats.t0 + 100 * BEAT : ts / 1000) : heard(), dt, need < 1280);
}
function scene(t, dt, narrow){
  const dkx = narrow ? 962 : DX;
  if (!G || mode === "title") {
    const pulse = Math.pow(1 - (t / BEAT % 1), 3); backdrop(t, t * 14, 0, pulse);
    idle.t0 = t - 5 * BEAT; idle.look = Math.sin(t * .9); idle.ol = [0, 3, 6, 10].map((p, k) => ({ p, k, at: -9, r: null }));
    tree(idle, t, 0, pulse); olives(idle, t, 0, pulse); donkey(dkx, DY, t, 0, 12, pulse);
    return; // the name is in the page's header, as in every game
  }
  const T = cur(), P = G.trees.length > 1 ? G.trees[0] : null, b = (t - T.t0) / BEAT, bt = (((t - G.t0) / BEAT) % 1 + 1) % 1, pulse = Math.pow(1 - bt, 3);
  // the walk from one tree to the next: last 0.65 beat of each phrase
  const list = P ? [P, T] : [T], act = P && b < 0 ? P : T, ab = (t - act.t0) / BEAT, W = 1300;
  let pan = act === T && G.over ? inOut(clamp((ab - 7.3) / 1.3)) : inOut(clamp((ab - 7.2) / .8));
  const idx = act.seq ?? (act.seq = G.seq = (G.seq ?? -1) + 1), shift = (idx + pan) * W, lead = b < 0 && !P ? inOut(clamp((b + 4) / 2.6)) : 1;
  const walk = pan > 0 && pan < 1 || lead < 1 ? 1 : 0;
  backdrop(t, shift + lead * 300, clamp(act.i / (G.song.length - 1)), pulse);
  for (const q of list) {
    q.kv += (-q.kick * 420 - q.kv * 13) * dt; q.kick = clamp(q.kick + q.kv * dt * 14, -9, 9);
    const hb = (t - q.t0) / BEAT, hp = (hb - 4) * 4; q.look = hb > 3.4 && hb < 7.1 ? clamp((5 - hp) / 7, -1, 1) : 0;
    const x = q === act ? pan * W - (1 - lead) * W : (pan - 1) * W;
    if (Math.abs(x) < 1290) { tree(q, t, x, pulse); olives(q, t, x, pulse); }
  }
  // next tree waiting offscreen while the last frames of this one play (created just before its first beat)
  if (list.length === 1 && pan > 0 && !G.over) { const nx = { ...idle, kind: (nextIndex(act) + 1) % 4, ol: [], t0: t, look: 0 }; tree(nx, t, (pan - 1) * W, pulse); }
  if (!G.over || b < 7.5) hand(act, t);
  for (const f of G.fly) { const k = (t - f.t) / .5; if (k < 0) continue; if (k >= 1) { if (!f.d) { f.d = 1; G.basket += f.n; } continue; } const tx = dkx + 13, ty = DY - 112; oliveBody(mix(f.x, tx, k), mix(f.y, ty, k) - Math.sin(k * Math.PI) * 130, k * 9, 1 - k * .4); }
  G.fly = G.fly.filter(f => !f.d);
  donkey(dkx, DY, t, walk, G.basket, pulse);
  for (const q of G.parts) { q.life -= dt; q.vy += 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.life > 0) { c.globalAlpha = clamp(q.life * 3); if (q.leaf) leafAt(q.x, q.y, q.a + q.life * 8, .6, q.col, 4); else { el(q.x, q.y, q.r, q.r); shape(q.col, 3); } c.globalAlpha = 1; } }
  G.parts = G.parts.filter(q => q.life > 0);
  for (const q of G.words) { const k = (t - q.t) / .7; if (k < 1) { c.globalAlpha = clamp((1 - k) * 3); text(q.s, clamp(q.x, 330, 965), q.y - k * 26, 46 * outBack(clamp(k * 6)), "#fff4d8", 11); c.globalAlpha = 1; } }
  G.words = G.words.filter(q => t - q.t < .7);
  progress(act.i);
  if (!narrow) { if (b < 0 && !P) banner(act.i < 0 ? "تجربة أولًا" : "استعد", "#fff4d8"); else if (!G.over && (act.who || act.i < 3) && ab < 7) banner(ab < 3.6 ? "اسمع" : "اقطف!", ab < 3.6 ? "#fff4d8" : "#d6402b"); }
  else if (act.i < 3 && !G.over && ab > 0 && ab < 7) text(ab < 3.6 ? "اسمع" : "اقطف!", 612, 780, 64, "#fff4d8", 10);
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
