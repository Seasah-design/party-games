// إيقاع الزيتون - the pictures: a grove painted like a warm storybook. Soft shapes, no outlines,
// evening light from the right. The song, the sound and the judging are in grove.js.
//
// The stage is 1280 x 720. Everything detailed (foliage, paper grain) is painted once into small
// pictures and then only moved, so an old television computer can keep up with the beat.

const TAU = Math.PI * 2, CX = 640;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, k) => a + (b - a) * k;
const inOut = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, outBack = k => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
const rgb = h => h[0] === "#" ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : h.match(/\d+/g).map(Number);
const blend = (a, b, k) => { a = rgb(a); b = rgb(b); return `rgb(${a.map((v, i) => Math.round(mix(v, b[i], k)))})`; };
const ramp = (list, k) => { const x = clamp(k) * (list.length - 1), i = Math.min(list.length - 2, x | 0); return blend(list[i], list[i + 1], x - i); };
const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const wrap = (n, m) => ((n % m) + m) % m;

/* The long bough leaves the trunk at (395,300) and reaches right. Olives hang under it. */
const JX = 395, JY = 300, STEP = 56;
const boughY = x => { const t = clamp((x - JX) / 655, -.1, 1.04); return 300 * (1 - t) * (1 - t) + 270 * t * (1 - t) + 262 * t * t; };
/** Where the olive at this sixteenth (0 to 10) of a phrase hangs. */
export const olivePos = p => { const x = 985 - p * STEP; return [x, boughY(x) + 122]; };

/* afternoon, golden hour, dusk */
const DAY = [
  { top: "#a5cdc6", mid: "#f6e4b4", low: "#ffd68c", sun: "#fff6d6", far: "#c9cfa4", hill: "#aebb7c", near: "#93a35c", dark: "#6d8350", light: "#9db06a", grass: "#a3a552", soil: "#a8703f", stone: "#e6d2a6", gap: "#a58c62", tone: "rgb(255,214,140)", veil: .04 },
  { top: "#efa563", mid: "#ffcb84", low: "#ffe7ae", sun: "#fffadf", far: "#dcb787", hill: "#c29c5f", near: "#a28547", dark: "#7a7442", light: "#b39a55", grass: "#ac8d43", soil: "#9b5c36", stone: "#ecc68f", gap: "#9c7049", tone: "rgb(255,170,80)", veil: .1 },
  { top: "#5f5a8e", mid: "#eba08a", low: "#ffd09a", sun: "#ffe3b5", far: "#b0798a", hill: "#8b5f77", near: "#6c4d63", dark: "#50425a", light: "#836177", grass: "#75584f", soil: "#653c3b", stone: "#c1908a", gap: "#6d4a52", tone: "rgb(92,46,96)", veil: .17 },
];
const KEYS = Object.keys(DAY[0]).filter(k => k !== "veil");

/* four trees: from shade to sunlit leaf. An olive leaf is dull green above and silver below. */
const LEAF = [["#47593b", "#6b804f", "#94a66c", "#c9d19c"], ["#4f633a", "#779050", "#a4b56b", "#d8dc9f"], ["#5c6834", "#8b9447", "#b9ba62", "#e6de9a"], ["#3f594e", "#607c6b", "#8aa389", "#c4d2b2"]];

const TRUNK = new Path2D("M104 640C158 626 200 590 203 540C207 492 176 455 184 402C189 366 212 350 214 300C240 316 262 326 280 330C290 322 298 318 306 316C322 318 336 322 346 328C366 318 388 306 410 292C396 344 424 384 414 432C405 486 424 544 446 584C462 612 496 626 520 640C478 644 446 632 414 638C384 646 354 630 322 638C292 646 262 632 226 640C190 648 146 634 104 640Z");
const FOLDS = new Path2D("M150 630C222 598 238 560 230 512C222 462 214 420 226 372M196 634C262 606 268 560 260 510C250 450 250 410 262 340M262 632C300 600 300 540 290 480C284 430 300 390 296 330M388 326C380 356 398 386 396 420C392 470 372 520 372 556C372 592 396 616 430 630M340 628C356 600 346 560 336 520C326 470 346 430 340 330");
const LIT = new Path2D("M168 626C234 598 250 556 243 516C236 470 232 424 244 366M214 636C276 606 284 560 276 510C268 456 270 410 280 344M404 440C398 486 408 540 432 582M356 318C366 350 366 400 358 440C346 490 352 540 366 590M312 470C306 520 320 560 316 610");

function limb(p, w0, w1){ // a tapered bough along a cubic
  const pt = t => { const u = 1 - t; return [0, 1].map(i => u*u*u*p[i] + 3*u*u*t*p[2+i] + 3*u*t*t*p[4+i] + t*t*t*p[6+i]); }, A = [], B = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18, [x, y] = pt(t), [x2, y2] = pt(Math.min(1, t + .01)), [x1, y1] = pt(Math.max(0, t - .01)), a = Math.atan2(y2 - y1, x2 - x1), w = mix(w0, w1, Math.pow(t, .7)) / 2 * (1 + Math.sin(i * 1.7) * .06); A.push([x - Math.sin(a) * w, y + Math.cos(a) * w]); B.unshift([x + Math.sin(a) * w, y - Math.cos(a) * w]); }
  const P = new Path2D(); A.concat(B).forEach(([x, y], i) => i ? P.lineTo(x, y) : P.moveTo(x, y)); P.closePath(); return P;
}
const LEFT = limb([255, 350, 232, 262, 160, 244, 92, 186], 74, 18), MIDDLE = limb([312, 345, 300, 250, 350, 200, 392, 118], 70, 16), BOUGH = limb([345, 352, 420, 262, 620, 186, 1050, 262], 84, 11);
const TWIGS = [limb([640, 226, 690, 190, 720, 172, 752, 128], 24, 8), limb([820, 226, 860, 200, 890, 190, 930, 180], 16, 6)], LEFT_TWIG = limb([180, 246, 190, 200, 214, 170, 210, 110], 28, 8);

/* ---------- painted once ---------- */
function picture(w, h, q, paint){
  const cvs = document.createElement("canvas"); cvs.width = Math.ceil(w * q); cvs.height = Math.ceil(h * q);
  const g = cvs.getContext("2d"); g.scale(q, q); paint(g); return { cvs, w, h };
}
function leafPath(g, L, W){ g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(W, -L * .25, W * .8, -L * .75, 0, -L); g.bezierCurveTo(-W * .8, -L * .75, -W, -L * .25, 0, 0); }

const shelf = {};
/** A rounded mass of leaves. Neighbouring leaves have nearly the same colour, so that it reads as one soft shape. */
function foliage(kind, big, back){
  const id = `${kind} ${big} ${back}`; if (shelf[id]) return shelf[id];
  const [rx, ry, n, seed] = big ? [150, 84, 640, 11] : [106, 62, 380, 77], R = rnd(seed + kind * 31 + 1), P = 46;
  const pal = back ? LEAF[kind].map(h => blend(h, LEAF[kind][0], .62)) : LEAF[kind];
  return shelf[id] = picture((rx + P) * 2, (ry + P) * 2, 1.6, g => {
    g.translate(rx + P, ry + P);
    const lobes = [[0, 0, ry * .8]];
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R() * .4; lobes.push([Math.cos(a) * rx * .66, Math.sin(a) * ry * .5, ry * (.46 + R() * .16)]); }
    g.fillStyle = pal[0]; for (const [x, y, r] of lobes) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    const L = [];
    for (let i = 0; i < n; i++) {
      const [lx, ly, r] = lobes[i % lobes.length], a = R() * TAU, d = Math.sqrt(R()) * r, x = lx + Math.cos(a) * d, y = ly + Math.sin(a) * d;
      L.push([x, y, a + Math.PI / 2 + (R() - .5) * .9, 19 + R() * 9, 4.6 + R() * 1.6, .36 - y / ry * .36 + x / rx * .16 - (y - ly) / r * .2 + (R() - .5) * .16]);
    }
    L.sort((a, b) => a[5] - b[5]);
    for (const [x, y, r, len, w, k] of L) { g.save(); g.translate(x, y); g.rotate(r); leafPath(g, len, w); g.fillStyle = ramp(pal, k); g.fill(); g.restore(); }
  });
}
/** A twig that hangs from the bough, with its leaves in pairs. */
function sprig(kind, n){
  const id = `sprig ${kind} ${n}`; if (shelf[id]) return shelf[id];
  const R = rnd(400 + kind * 17 + n * 5);
  return shelf[id] = picture(120, 120, 2, g => {
    g.translate(60, 14); g.lineCap = "round"; g.strokeStyle = "#7c6248"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(7, 28, 1, 56); g.stroke();
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) { g.save(); g.translate(3 + Math.sin(k) * 1.5, 6 + k * 11); g.rotate(s * (1.95 + k * .13 + R() * .2)); leafPath(g, 36 - k * 2 + R() * 5, 6); g.fillStyle = ramp(LEAF[kind], .32 + (s > 0 ? .3 : 0) + R() * .22); g.fill(); g.restore(); }
    g.save(); g.translate(1, 54); g.rotate(Math.PI); leafPath(g, 32, 6); g.fillStyle = ramp(LEAF[kind], .6); g.fill(); g.restore();
  });
}
/** The tooth of the paper. */
const paper = () => shelf.paper || (shelf.paper = picture(220, 220, 1, g => {
  const d = g.createImageData(220, 220), R = rnd(9);
  for (let i = 0; i < d.data.length; i += 4) { const v = R(); d.data[i] = d.data[i + 1] = d.data[i + 2] = v > .5 ? 255 : 70; d.data[i + 3] = Math.abs(v - .5) * 15; }
  g.putImageData(d, 0, 0);
}));

export function createPainter(screen){
let c = screen;
/** Paints something once, with the helpers below, and keeps it. */
const once = (store, id, w, h, q, paint) => store[id] || (store[id] = picture(w, h, q, g => { const was = c; c = g; paint(); c = was; }));
const el = (x, y, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); };
const fill = col => { c.fillStyle = col; c.fill(); };
const line = (col, w) => { c.lineCap = c.lineJoin = "round"; c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
const at = (x, y, r, sx, sy, f) => { c.save(); c.translate(x, y); if (r) c.rotate(r); if (sx !== 1 || sy !== 1) c.scale(sx, sy); f(); c.restore(); };
const grad = (x0, y0, x1, y1, ...stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };
const glow = (x, y, r, col, a) => { const m = once(col[0] === "#" ? shelf : today, "glow " + col, 128, 128, 1, () => { const [R, G, B] = rgb(col), g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, `rgb(${R},${G},${B})`); g.addColorStop(1, `rgba(${R},${G},${B},0)`); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }), was = c.globalAlpha; c.globalAlpha = was * clamp(a); c.drawImage(m.cvs, x - r, y - r, r * 2, r * 2); c.globalAlpha = was; };
const pill = (x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
const all = col => { c.fillStyle = col; c.fillRect(-900, -900, 3080, 2520); };
function text(s, x, y, px, col, edge){ c.font = `${px}px Lalezar, Tahoma`; c.textAlign = "center"; c.textBaseline = "middle"; c.direction = "rtl"; if (edge) { c.lineJoin = "round"; c.lineWidth = px * .2; c.strokeStyle = edge; c.strokeText(s, x, y); } c.fillStyle = col; c.fillText(s, x, y); }
function leaf(x, y, r, s, col){ at(x, y, r, s, s, () => { leafPath(c, 40, 7.5); fill(col); c.beginPath(); c.moveTo(0, -5); c.lineTo(0, -33); line("rgba(255,255,235,.35)", 1.4); }); }
const stamp = (m, x, y, r, s = 1) => at(x, y, r, s, s, () => c.drawImage(m.cvs, -m.w / 2, -m.h / 2, m.w, m.h));

/* ---------- the land ---------- */
let D = DAY[0], today = {}, hour = -1;
function ridge(y, amp, seed, shift, par){ return x => { const u = (x - shift * par) / 1280; return y - Math.sin(u * 5.1 + seed) * amp - Math.sin(u * 11.3 + seed * 2) * amp * .35; }; }
function hill(f, y, col, haze){ c.beginPath(); c.moveTo(-900, 900); for (let x = -900; x <= 2180; x += 40) c.lineTo(x, f(x)); c.lineTo(2180, 900); fill(grad(0, y - 50, 0, y + 130, col, blend(col, haze, .45))); }
function groves(f, shift, par, gap, size, dark, light){
  const move = shift * par, base = Math.floor(move / gap), m = once(today, "tree " + size, 80, 70, size * 2.2, () => {
    c.translate(40, 66);
    c.beginPath(); c.moveTo(-4, 0); c.quadraticCurveTo(0, -12, -4, -24); c.lineTo(5, -24); c.quadraticCurveTo(2, -12, 6, 0); fill(blend(dark, "#5b4433", .5));
    c.beginPath(); for (const [a, b, r] of [[-15, -28, 14], [13, -30, 16], [-1, -40, 16], [0, -27, 13]]) { c.moveTo(a + r, b); c.arc(a, b, r, 0, TAU); } fill(dark);
    c.beginPath(); for (const [a, b, r] of [[-9, -36, 9], [7, -44, 10], [18, -35, 9]]) { c.moveTo(a + r, b); c.arc(a, b, r, 0, TAU); } fill(light);
  });
  for (let i = Math.floor(-900 / gap); i < 2180 / gap; i++) {
    const id = i - base, x = i * gap + wrap(move, gap) + wrap(id * 37, 41), y = f(x) + 4, q = size * (.8 + wrap(id * 7, 5) * .09);
    if (wrap(id, 5) === 3) continue; // a clearing
    c.drawImage(m.cvs, x - 40 * q, y - 66 * q, 80 * q, 70 * q);
  }
}
/** A few stone houses, far away on a ridge. */
function village(f, shift, par){
  const gap = 1500, move = shift * par, wall = blend(D.far, "#fff3da", .62), shade = blend(D.far, "#a8805f", .4), lit = blend("#8b6a4e", "#ffd676", clamp(D.k));
  for (let i = -1; i < 2; i++) { const x0 = i * gap + wrap(move, gap) + 420;
    for (const [dx, w, h, dome] of [[0, 30, 22, 0], [26, 24, 34, 1], [52, 34, 20, 0], [-24, 22, 16, 0], [84, 24, 26, 1]]) { const x = x0 + dx, y = f(x + w / 2) + 6; if (dome) { c.beginPath(); c.arc(x + w / 2, y - h, w * .36, Math.PI, 0); fill(wall); } c.fillStyle = wall; c.fillRect(x, y - h, w, h + 6); c.fillStyle = shade; c.fillRect(x, y - h, w * .28, h + 6); c.fillStyle = lit; c.fillRect(x + w * .56, y - h * .66, 4, 6); }
  }
}
function land(t, shift, day){
  if (day !== hour) { hour = day; today = {}; const k = clamp(day) * 2, i = Math.min(1, k | 0), f = k - i; D = { k: clamp(day * 1.6 - .5), veil: mix(DAY[i].veil, DAY[i + 1].veil, f) }; for (const n of KEYS) D[n] = blend(DAY[i][n], DAY[i + 1][n], f); }
  all(grad(0, -60, 0, 560, D.top, D.mid, D.low));
  const sy = mix(300, 372, clamp(day)); glow(760, sy, 620, D.sun, .8); el(760, sy, 92, 92); fill(D.sun);
  for (let n = 0; n < 5; n++) { const x = wrap(n * 460 + t * 5 + shift * .05, 2300) - 520, y = 70 + (n * 67) % 170; c.globalAlpha = .34; c.beginPath(); for (const [a, b, rx, ry] of [[0, 0, 120, 13], [46, -11, 70, 13], [-50, 9, 84, 9]]) { c.moveTo(x + a + rx, y + b); c.ellipse(x + a, y + b, rx, ry, 0, 0, TAU); } fill(D.sun); c.globalAlpha = 1; }
  const a = ridge(470, 36, .4, shift, .08), b = ridge(522, 30, 1.9, shift, .18), d = ridge(580, 17, 3.4, shift, .38);
  hill(a, 470, D.far, D.low); village(a, shift, .08);
  hill(b, 522, D.hill, D.low); groves(b, shift, .18, 88, .72, blend(D.dark, D.hill, .35), blend(D.light, D.hill, .25));
  hill(d, 580, D.near, D.hill); groves(d, shift, .38, 150, 1.25, D.dark, D.light);
  // a dry-stone wall
  const g = 62, long = g * 7, m = once(today, "wall", long, 60, 1.6, () => {
    c.translate(0, -580); c.fillStyle = D.gap; c.fillRect(-9, 596, long + 18, 40);
    for (let r = 0; r < 2; r++) for (let j = -1; j < 8; j++) { const h = wrap((j + r * 5) * 13, 7); pill(j * g + (r ? 29 : 0), 590 + r * 21 - (r ? 0 : h * .8), g - 3 - h % 3, 20 + (r ? 0 : h * .8), 9); fill(blend(D.stone, D.gap, .1 + (h % 4) * .13)); }
  });
  for (let x = wrap(shift * .8, long) - long * 3; x < 2180; x += long) c.drawImage(m.cvs, x, 580, long + .7, 60);
  // the ground
  c.fillStyle = grad(0, 622, 0, 760, D.grass, D.soil); c.fillRect(-900, 624, 3080, 1400);
  c.fillStyle = D.soil; c.fillRect(-900, 758, 3080, 1300);
}
function meadow(t, shift){
  const gap = 74, base = Math.floor(shift / gap), green = blend(D.grass, D.dark, .45), pale = blend(D.grass, "#fff0b0", .3), tuft = [new Path2D(), new Path2D()];
  for (let i = -13; i < 30; i++) { const id = i - base, h = wrap(id * 29, 11), x = i * gap + wrap(shift, gap) + h * 4, y = 636 + wrap(id * 17, 5) * 13, s = Math.sin(t * 1.4 + id) * 2.5;
    const G = tuft[h % 2]; for (const q of [-9, -3, 4, 10]) { G.moveTo(x + q * .5, y); G.quadraticCurveTo(x + q * .7, y - 9, x + q * 1.4 + s, y - 15 - (h + q + 9) % 7); }
    if (h % 4 === 1) { const px = x + 15 + s, py = y - 21; c.beginPath(); c.moveTo(x + 13, y); c.quadraticCurveTo(x + 13, y - 10, px, py); line(green, 2.2); el(px - 4, py, 5.5, 5, .3); fill("#cf4a33"); el(px + 4, py, 5.5, 5, -.3); fill("#e2624a"); el(px, py + 1, 2, 2); fill("#4a2a22"); }
  }
  c.lineCap = "round"; c.lineWidth = 3; c.strokeStyle = pale; c.stroke(tuft[0]); c.strokeStyle = green; c.stroke(tuft[1]);
}

/* ---------- the tree ---------- */
function tree(T, t, x, bounce){
  const K = T.kind, w1 = Math.sin(t * 1.3 + K) * .008, dip = T.kick * .0045 + bounce * .005, after = t - T.moodAt;
  const hop = T.mood === "happy" && after > 0 ? Math.sin(clamp(after / .5) * Math.PI * 3) * .022 : 0, sag = T.mood === "sad" && after > 0 ? .025 * clamp(after * 4) : 0;
  T.br = dip + w1 * .6 + hop * .6 + sag;
  const swayL = -w1 - hop - sag * 1.2;
  at(x, 0, 0, 1, 1, () => {
    const bark = c.createLinearGradient(100, 0, 1050, 0); [[0, "#6a5443"], [.16, "#816953"], [.34, "#ab8c6a"], [.6, "#94775a"], [1, "#8a6c50"]].forEach(([k, col]) => bark.addColorStop(k, col));
    const wood = P => { c.fillStyle = bark; c.fill(P); };
    el(320, 642, 270, 17); fill("rgba(60,35,20,.28)");
    at(290, 330, w1, 1, 1, () => { stamp(foliage(K, 1, 1), -6, -196, 0, 1.12); stamp(foliage(K, 1, 1), -150, -130, -.08, .9); });
    at(JX, JY, T.br, 1, 1, () => { c.translate(-JX, -JY); stamp(foliage(K, 1, 1), 560, 168, 0, .95); stamp(foliage(K, 1, 1), 745, 160, 0, 1); stamp(foliage(K, 0, 1), 930, 196, 0, 1); });
    at(250, 340, swayL, 1, 1, () => { c.translate(-250, -340); wood(LEFT); wood(LEFT_TWIG); });
    at(312, 340, w1, 1, 1, () => { c.translate(-312, -340); wood(MIDDLE); });
    at(JX, JY, T.br, 1, 1, () => { c.translate(-JX, -JY); wood(BOUGH); TWIGS.forEach(wood); c.beginPath(); c.moveTo(450, 268); c.quadraticCurveTo(620, 204, 960, 243); line("rgba(255,226,170,.34)", 5); });
    wood(TRUNK);
    c.save(); c.clip(TRUNK);
    c.lineCap = "round"; c.strokeStyle = "rgba(74,52,38,.34)"; c.lineWidth = 9; c.stroke(FOLDS); c.strokeStyle = "rgba(255,226,175,.2)"; c.lineWidth = 6; c.stroke(LIT);
    el(330, 470, 17, 31, .16); fill("rgba(74,52,38,.55)"); el(327, 474, 10, 22, .16); fill("#46322a"); // an old hollow
    c.fillStyle = grad(0, 296, 0, 440, "rgba(46,48,30,0)", "rgba(46,48,30,.3)", "rgba(46,48,30,0)"); c.fillRect(90, 290, 440, 150);
    c.fillStyle = grad(0, 560, 0, 645, "rgba(70,42,24,0)", "rgba(70,42,24,.38)"); c.fillRect(90, 560, 440, 90);
    c.restore();
    at(250, 340, swayL, 1, 1, () => { stamp(foliage(K, 0), -212, -92, 0, .8); stamp(foliage(K, 1), -138, -152, -.06, .92); stamp(foliage(K, 0), -40, -222, 0, 1); });
    at(312, 340, w1, 1, 1, () => { stamp(foliage(K, 1), 66, -206, .04, .96); stamp(foliage(K, 0), -44, -128, 0, .86); });
    at(JX, JY, T.br, 1, 1, () => { c.translate(-JX, -JY);
      for (const [q, r, n] of [[455, .16, 0], [545, -.06, 1], [628, .1, 2], [716, -.08, 0], [800, .08, 1], [884, -.05, 2], [955, .1, 0], [1034, -.2, 1]]) stamp(sprig(K, n), q, boughY(q) + 48, r + w1 * 3, .86);
      stamp(foliage(K, 0), 508, 200, 0, .84); stamp(foliage(K, 1), 660, 156, 0, .84); stamp(foliage(K, 1), 838, 172, .03, .8); stamp(foliage(K, 0), 985, 218, .1, .82); });
  });
}

/* ---------- the olives ---------- */
function olive(x, y, r, s, sx = 1, sy = 1){
  const m = once(shelf, "olive", 50, 64, 3, () => {
    c.translate(25, 32); const g = c.createRadialGradient(-8, -11, 2, 0, 2, 33); g.addColorStop(0, "#b07fc4"); g.addColorStop(.3, "#74418a"); g.addColorStop(.72, "#43204f"); g.addColorStop(1, "#2b1336");
    el(0, 0, 23, 30); fill(g);
    c.beginPath(); c.ellipse(1, 1, 18.5, 25, 0, -.35, 1.15); line("rgba(255,190,130,.5)", 3);
    el(-8, -12, 4.5, 8, .4); fill("rgba(255,255,255,.82)"); el(-10.5, 2, 1.8, 3, .2); fill("rgba(255,255,255,.45)");
  });
  at(x, y, r, s * sx, s * sy, () => c.drawImage(m.cvs, -25, -32, 50, 64));
}
function olives(T, t, dx){
  at(dx + JX, JY, T.br || 0, 1, 1, () => { c.translate(-JX, -JY);
    for (const o of T.ol) {
      const g = (t - o.at) / .17; if (g < 0) continue;
      const s = g < 1 ? outBack(clamp(g)) : 1, [x, y] = olivePos(o.p), top = boughY(x) + 14, age = t - o.at, since = o.r ? t - o.rt : 9;
      const sw = Math.sin(age * 9) * .24 * Math.exp(-age * 2.6) + Math.sin(t * 2.2 + o.k) * .03 + (o.r ? Math.sin(since * 20) * (o.r === "p" ? .45 : .35) * Math.exp(-since * 5) : 0), up = o.r === "p" ? Math.sin(Math.min(1, since * 4) * Math.PI) * 16 : 0;
      if (g < 5) glow(x, y, 96, "#fff3c0", .95 * (1 - clamp(g / 5))); // it lights up as its note sounds
      at(x, top, sw, 1, 1, () => {
        const len = (y - top - 28) * s - up;
        c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(6, len * .5, 0, len); line("#7d6547", 4.5);
        leaf(2, len * .62, 1.95, s, LEAF[T.kind][2]); leaf(2, len * .74, -2.15, .92 * s, LEAF[T.kind][1]);
        if (o.r === "p") return;
        const oy = len + 28;
        if (o.r === "g") { // squashed
          const q = clamp(since / .12), d = clamp(since / .8); olive(0, oy + 5 * q, .15 * q, 1, 1 + .22 * q, 1 - .34 * q);
          for (const [a, n] of [[-13, 0], [3, .12], [15, .05]]) { const f = clamp(d * 1.2 - n); if (f > 0 && f < 1) { c.globalAlpha = 1 - f; el(a, oy + 24 + f * f * 90, 4.5, 7); fill("#74418a"); c.globalAlpha = 1; } }
        } else { if (o.r === "m") c.globalAlpha = mix(1, .55, clamp(since * 3)); olive(0, oy, 0, s, g < 1 ? 2 - s : 1, 1); c.globalAlpha = 1; }
      });
    }
  });
}

/* the picker's hand comes up from below and travels under the bough at a steady speed */
function hand(G, T, t, BEAT){
  const b = (t - T.t0) / BEAT; if (b < 3 || b > 7.75) return;
  const p = Math.min(10.6, (b - 4) * 4), [hx, oy] = olivePos(p), inn = outBack(clamp((b - 3) / .5)), out = clamp((b - 6.72) / .45), sn = t - G.hand.snap;
  const pinch = sn < .16 ? 1 : sn < .32 ? 1 - (sn - .16) / .16 : 0, pull = sn < .26 ? Math.sin(sn / .26 * Math.PI) * 34 : 0;
  const y = clamp(oy, 300, 390) + 24 + (1 - inn) * 460 + out * out * 560 + pull, rot = clamp((hx - CX) / 340, -1, 1) * .2;
  const o = 1 - pinch, skin = grad(-46, 0, 62, 0, "#c98a5b", "#daa074", "#e9b88c"), shade = "rgba(128,70,34,.32)";
  // a finger: thick at the root, narrow at the tip, bent along a curve
  const finger = (p, w0, w1, nail) => {
    const pt = u => { const v = 1 - u; return [0, 1].map(i => v*v*v*p[i] + 3*v*v*u*p[2+i] + 3*v*u*u*p[4+i] + u*u*u*p[6+i]); }, L = [], R = [];
    for (let i = 0; i <= 14; i++) { const u = i / 14, [x, y] = pt(u), [x2, y2] = pt(Math.min(1, u + .02)), [x1, y1] = pt(Math.max(0, u - .02)), n = Math.atan2(y2 - y1, x2 - x1), w = mix(w0, w1, u) / 2 + Math.exp(-Math.pow((u - .52) / .12, 2)) * .9; L.push([x + Math.sin(n) * w, y - Math.cos(n) * w]); R.unshift([x - Math.sin(n) * w, y + Math.cos(n) * w]); }
    const end = Math.atan2(p[7] - p[5], p[6] - p[4]), path = () => { c.beginPath(); L.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.arc(p[6], p[7], w1 / 2, end - Math.PI / 2, end + Math.PI / 2); R.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); };
    c.save(); c.translate(3, 3); path(); fill(shade); c.restore(); path(); fill(skin);
    if (nail) at(p[6], p[7], end, 1, 1, () => { el(-w1 * .02, -w1 * .1 * nail, w1 * .4, w1 * .3); fill("#f6d9bf"); });
  };
  at(hx, y, rot, 1, 1, () => {
    // sleeve
    c.beginPath(); c.moveTo(-34, 176); c.bezierCurveTo(-46, 260, -66, 420, -78, 1500); c.lineTo(92, 1500); c.bezierCurveTo(78, 420, 60, 260, 46, 176); c.closePath(); fill(grad(-70, 0, 80, 0, "#d9c6a0", "#f7ebd0", "#fff8e6"));
    c.beginPath(); c.moveTo(-14, 226); c.quadraticCurveTo(-26, 330, -20, 520); c.moveTo(24, 232); c.quadraticCurveTo(36, 330, 30, 500); line("rgba(160,126,80,.28)", 7);
    // little, ring and middle finger, relaxed, one behind the other
    finger([38, 100, 58, 82, 72, 66, 70, 46], 20, 13); finger([32, 88, 54, 62, 68, 42, 62, 20], 22, 14); finger([24, 78, 46, 48, 58, 22, 50, 0 - o * 5], 23, 14.5);
    // the first finger lies behind the palm, the thumb grows out of it
    finger([12, 80, 32 + o * 4, 46, 32 + o * 8, 16, 11 + o * 14, -4 - o * 6], 24, 14.5, -1);
    c.beginPath(); c.moveTo(-21, 190); c.bezierCurveTo(-20, 156, -34, 138, -36, 114); c.bezierCurveTo(-38, 92, -34, 74, -29, 62); c.bezierCurveTo(-14, 72, -4, 70, 6, 66); c.bezierCurveTo(28, 62, 50, 78, 49, 102); c.bezierCurveTo(47, 132, 31, 152, 31, 190); c.closePath(); fill(skin);
    finger([-22, 100, -37 - o * 2, 66, -31 - o * 5, 34, -9 - o * 13, 9 - o * 3], 27, 15, 1);
    // folds of the palm
    c.beginPath(); c.moveTo(-6, 82); c.quadraticCurveTo(6, 104, -8, 134); c.moveTo(12, 86); c.quadraticCurveTo(24, 98, 42, 96); line("rgba(128,70,34,.26)", 2.6);
    // cuff, embroidered
    pill(-39, 168, 90, 36, 8); fill(grad(-39, 0, 51, 0, "#8e2a20", "#b8392a", "#cd4f3b"));
    for (let i = 0; i < 6; i++) at(-29 + i * 14, 186, Math.PI / 4, 1, 1, () => { c.fillStyle = "#ffe7b8"; c.fillRect(-4.6, -4.6, 9.2, 9.2); c.fillStyle = "#4c7046"; c.fillRect(-1.8, -1.8, 3.6, 3.6); });
    c.beginPath(); c.moveTo(-37, 173); c.lineTo(49, 173); c.moveTo(-37, 199); c.lineTo(49, 199); line("rgba(255,231,184,.7)", 2);
  });
}

/* a small wooden cart with a basket, which rolls along from tree to tree */
function cart(x, y, roll, walk, pile, pulse, t){
  const wheel = (wx, r) => at(wx, 14, -roll / r, 1, 1, () => { el(0, 0, r, r); line("#6f4a2e", 7); el(0, 0, r - 5, r - 5); line("#a87647", 2.5); c.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.moveTo(0, 0); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } line("#8a5d38", 4); el(0, 0, 7, 7); fill("#5c3b26"); });
  el(x, y + 44, 104, 11); fill("rgba(60,35,20,.3)");
  at(x, y - Math.abs(Math.sin(t * 13)) * 3 * walk, 0, 1, 1, () => {
    c.beginPath(); c.moveTo(-60, -2); c.quadraticCurveTo(-96, -8, -118, -38); line("#8a5d38", 8); c.beginPath(); c.moveTo(-126, -34); c.lineTo(-110, -44); line("#6f4a2e", 9);
    const n = Math.min(pile, 26);
    at(0, 0, 0, 1 + pulse * .012, 1 - pulse * .018, () => {
      el(0, -70, 70, 15); fill("#5f3f27");
      for (let i = 0; i < n; i++) { const row = i < 10 ? 0 : i < 18 ? 1 : i < 23 ? 2 : 3, k = i - [0, 10, 18, 23][row], m = [10, 8, 5, 3][row]; olive((k - (m - 1) / 2) * 12.6, -74 - row * 11, .6 + i * 1.3, .43); }
      const m = once(shelf, "basket", 170, 100, 2, () => {
      c.translate(85, 86); c.beginPath(); c.moveTo(-74, -70); c.quadraticCurveTo(0, -46, 74, -70); c.quadraticCurveTo(70, -30, 56, -4); c.quadraticCurveTo(0, 8, -56, -4); c.quadraticCurveTo(-70, -30, -74, -70); c.closePath();
      c.save(); fill(grad(-74, 0, 74, 0, "#a06a34", "#cf9650", "#ecbd74")); c.clip();
      for (let r = 0; r < 6; r++) for (let i = -6; i < 7; i++) { const bx = i * 13 + (r % 2 ? 6.5 : 0), by = -56 + r * 11 - bx * bx * .0022; c.beginPath(); c.moveTo(bx - 5, by); c.quadraticCurveTo(bx, by + 4, bx + 5, by); line((i + r) % 2 ? "rgba(110,66,28,.34)" : "rgba(255,232,180,.4)", 4.5); }
      c.restore();
      c.beginPath(); c.moveTo(-75, -70); c.quadraticCurveTo(0, -45, 75, -70); line("#9a6632", 10); c.beginPath(); c.moveTo(-73, -72); c.quadraticCurveTo(0, -47, 73, -72); line("#e8b86f", 4);
      }); c.drawImage(m.cvs, -85, -86, 170, 100);
    });
    pill(-72, -6, 144, 13, 6); fill(grad(0, -6, 0, 8, "#b58453", "#7f5432"));
    wheel(-42, 27); wheel(42, 27);
  });
}
const DX = 1130, DY = 632;

/* ---------- on top ---------- */
function progress(G, now, t){ // an olive for every tree, on one twig
  const n = G.song.length, g = Math.min(46, 1000 / n), x0 = CX + (n - 1) / 2 * g, y = 688, s = Math.min(1, g / 30);
  pill(CX - n * g / 2 - 18, y - 24, n * g + 36, 46, 23); fill("rgba(70,42,24,.36)");
  for (let i = 0; i < n; i++) {
    const x = x0 - i * g, m = G.count[i], on = i === now;
    if (on) glow(x, y, 34 * s, "#ffe9a6", .8 + Math.sin(t * 6) * .12);
    el(x, y, (on ? 11 : 9) * s, (on ? 14.5 : 12) * s, .25); fill(m === "happy" ? "#a9cb52" : m === "ok" ? "#f3bd4c" : m === "sad" ? "#cf6f52" : on ? "#fff6dc" : "rgba(255,240,205,.3)");
    if (m) { el(x - 3 * s, y - 4 * s, 2 * s, 3.4 * s, .4); fill("rgba(255,255,255,.75)"); }
    if (m === "happy") leaf(x + 1, y - 10 * s, .9, .34 * s, "#cfe08a");
  }
}
function banner(s, hot, pulse){
  c.font = `42px Lalezar, Tahoma`; const w = c.measureText(s).width + 74;
  at(1136, 424, 0, 1 + pulse * .03, 1 + pulse * .03, () => { pill(-w / 2, -33, w, 72, 36); fill("rgba(70,38,18,.25)"); pill(-w / 2, -38, w, 72, 36); fill(hot ? "#c8432f" : "#fff6e0"); text(s, 0, 1, 42, hot ? "#fff6e0" : "#5a3a24"); });
}
function motes(t){ // pollen in the light
  for (let i = 0; i < 16; i++) { const x = wrap(i * 173 + t * (8 + i % 5 * 3), 1500) - 100, y = 150 + wrap(i * 97 - t * (5 + i % 3 * 3), 460), a = .35 + Math.sin(t * 1.5 + i * 2) * .3; c.globalAlpha = a; el(x, y, 2 + i % 3, 2 + i % 3); fill("#fff3c4"); } c.globalAlpha = 1;
}
/** The colour of the hour lies over everything except what the player has to watch. */
function light(){ c.globalAlpha = D.veil; all(D.tone); c.globalAlpha = 1; }
function finishPaper(){
  const m = once(shelf, "paper", 1280, 1280, 1, () => {
    const v = c.createRadialGradient(640, 620, 430, 640, 620, 900); v.addColorStop(0, "rgba(96,48,16,0)"); v.addColorStop(1, "rgba(96,48,16,.34)"); c.fillStyle = v; c.fillRect(0, 0, 1280, 1280);
    c.fillStyle = c.createPattern(paper().cvs, "repeat"); c.fillRect(0, 0, 1280, 1280);
  });
  c.drawImage(m.cvs, -640, -900, 2560, 2560);
}
/** Foliage takes a moment to paint, so it is made while the start screen shows, not during the song. */
const todo = LEAF.flatMap((_, k) => [[k, 1, 1], [k, 0, 1], [k, 1], [k, 0]]);
function feelings(G, T, t){ // once per tree: gold rises from a happy one, a sad one drops leaves
  if (!T.mood || T.felt || t < T.moodAt) return; T.felt = 1;
  if (T.mood === "happy") for (let i = 0; i < 34; i++) G.parts.push({ x: 120 + Math.random() * 900, y: 130 + Math.random() * 190, vx: (Math.random() - .5) * 60, vy: -30 - Math.random() * 60, g: -30, r: 3 + Math.random() * 5, life: .7 + Math.random() * .7, spark: 1, col: "#ffe28a" });
  if (T.mood === "sad") for (let i = 0; i < 16; i++) G.parts.push({ x: 120 + Math.random() * 880, y: 200 + Math.random() * 90, vx: -30 - Math.random() * 60, vy: 20, g: 130, r: 5, life: 1.2 + Math.random() * .5, leaf: 1, a: Math.random() * 6, col: LEAF[T.kind][i % 3] });
}

const idle = { kind: 0, ol: [], t0: 0, mood: null, moodAt: 0, kick: 0 };
return function scene({ G, t, dt, narrow, BEAT, nextIndex }){
  const dkx = narrow ? 962 : DX;
  if (!G) {
    if (todo.length) foliage(...todo.shift());
    const pulse = Math.pow(1 - wrap(t / BEAT, 1), 3), shift = 0; land(t, shift, .3); meadow(t, shift);
    idle.ol = [0, 3, 6, 10].map((p, k) => ({ p, k, at: -9, r: null }));
    tree(idle, t, 0, pulse); light(); motes(t); olives(idle, t, 0); cart(dkx, DY, 0, 0, 20, pulse, t); finishPaper();
    return; // the name is in the page's header, as in every game
  }
  const T = G.trees[G.trees.length - 1], P = G.trees.length > 1 ? G.trees[0] : null, b = (t - T.t0) / BEAT, pulse = Math.pow(1 - wrap((t - G.t0) / BEAT, 1), 3);
  // the walk from one tree to the next: last 0.8 beat of each phrase
  const list = P ? [P, T] : [T], act = P && b < 0 ? P : T, ab = (t - act.t0) / BEAT, W = 1360;
  const pan = act === T && G.over ? inOut(clamp((ab - 7.3) / 1.3)) : inOut(clamp((ab - 7.2) / .8));
  const idx = act.seq ?? (act.seq = G.seq = (G.seq ?? -1) + 1), lead = b < 0 && !P ? inOut(clamp((b + 4) / 2.6)) : 1, shift = (idx + pan) * W + lead * 300;
  const walk = pan > 0 && pan < 1 || lead < 1 ? 1 : 0;
  land(t, shift, clamp(act.i / Math.max(1, G.song.length - 1)));
  const shown = [];
  for (const q of list) {
    q.kv += (-q.kick * 420 - q.kv * 13) * dt; q.kick = clamp(q.kick + q.kv * dt * 14, -9, 9);
    const x = q === act ? pan * W - (1 - lead) * W : (pan - 1) * W;
    if (Math.abs(x) < 1350) { tree(q, t, x, pulse); shown.push([q, x]); }
    feelings(G, q, t);
  }
  // next tree waiting offscreen while the last frames of this one play (created just before its first beat)
  if (list.length === 1 && pan > 0 && !G.over) tree({ ...idle, kind: (nextIndex(act) + 1) % 4 }, t, (pan - 1) * W, pulse);
  meadow(t, shift); light(); motes(t);
  for (const [q, x] of shown) olives(q, t, x);
  cart(dkx, DY, shift, walk, G.basket, pulse, t);
  if (!G.over || b < 7.5) hand(G, act, t, BEAT);
  for (const f of G.fly) { const k = (t - f.t) / .5; if (k < 0) continue; if (k >= 1) { if (!f.d) { f.d = 1; G.basket += f.n; } continue; } const fx = mix(f.x, dkx, k), fy = mix(f.y, DY - 78, k) - Math.sin(k * Math.PI) * 130; glow(fx, fy, 46, "#fff0b8", .5 * (1 - k)); olive(fx, fy, k * 9, 1 - k * .57); }
  G.fly = G.fly.filter(f => !f.d);
  for (const q of G.parts) {
    q.life -= dt; q.vy += (q.g ?? 900) * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.life <= 0) continue;
    c.globalAlpha = clamp(q.life * 3);
    if (q.spark) glow(q.x, q.y, q.r * 3, q.col, .95); else if (q.leaf) leaf(q.x, q.y, q.a + q.life * (q.g ? 3 : 8), .6, q.col); else { el(q.x, q.y, q.r * .8, q.r * .8); fill(q.col); }
    c.globalAlpha = 1;
  }
  G.parts = G.parts.filter(q => q.life > 0);
  finishPaper();
  for (const q of G.words) { const k = (t - q.t) / .7; if (k < 1) { c.globalAlpha = clamp((1 - k) * 3); text(q.s, clamp(q.x, 330, 965), q.y - k * 26, 46 * outBack(clamp(k * 6)), "#fff6e0", "#6a3a22"); c.globalAlpha = 1; } }
  G.words = G.words.filter(q => t - q.t < .7);
  progress(G, act.i, t);
  if (!narrow) { if (b < 0 && !P) banner(act.i < 0 ? "تجربة أولًا" : "استعد", false, pulse); else if (!G.over && (act.who || act.i < 3) && ab < 7) banner(ab < 3.6 ? "اسمع" : "اقطف!", ab >= 3.6, pulse); }
  else if (act.i < 3 && !G.over && ab > 0 && ab < 7) text(ab < 3.6 ? "اسمع" : "اقطف!", 612, 780, 64, "#fff6e0", "#6a3a22");
};
}
