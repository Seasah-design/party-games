// إيقاع الزيتون - the pictures: an olive grove on the evening of the party. Flat, bold shapes in two or
// three tones, like the other games' pictures; the plum sky and the lights are those of the main menu.
// The song, the sound and the judging are in grove.js.
//
// The stage is 1280 x 720. Everything detailed (foliage, far trees) is painted once into small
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

/* sunset, evening, night */
const DAY = [
  { top: "#6b3a68", mid: "#b4586a", low: "#f2a065", sun: "#ffbe5c", far: "#8a4668", hill: "#6c3a62", near: "#4d3157", dark: "#2c5a4b", light: "#417a55", grass: "#3d5a3a", soil: "#33472f", stone: "#a8748a", gap: "#5b3a5e" },
  { top: "#43254f", mid: "#7c4166", low: "#cf6f6c", sun: "#ffce85", far: "#6b3a63", hill: "#54305a", near: "#3f294f", dark: "#25504a", light: "#376c53", grass: "#324d38", soil: "#2a3d2d", stone: "#8a6085", gap: "#4a3156" },
  { top: "#241a42", mid: "#43254f", low: "#7a4471", sun: "#ffe6c4", far: "#4b2e5c", hill: "#3b2650", near: "#2e2145", dark: "#1f443f", light: "#2f5d4b", grass: "#28402f", soil: "#213226", stone: "#6d4f78", gap: "#382650" },
];
const KEYS = Object.keys(DAY[0]);

/* four trees: shade, leaf, sunlit leaf, and a few bright ones */
const LEAF = [["#23594a", "#35805a", "#5fa758", "#b5cf4c"], ["#2a5e42", "#46874c", "#79ab4c", "#cfda58"], ["#1f5a55", "#2f8069", "#58a878", "#a9d86c"], ["#355a3a", "#558147", "#8ba648", "#dcd85a"]];
const OLIVE = "#c3d94e", OLIVE_DARK = "#8fae35", OLIVE_LIGHT = "#f3f7c4", WOOD = "#96634a", WOOD_DARK = "#754a3e", NIGHT = "#1c1020";

const TRUNK = new Path2D("M104 640C158 626 200 590 203 540C207 492 176 455 184 402C189 366 212 350 214 300C240 316 262 326 280 330C290 322 298 318 306 316C322 318 336 322 346 328C366 318 388 306 410 292C396 344 424 384 414 432C405 486 424 544 446 584C462 612 496 626 520 640C478 644 446 632 414 638C384 646 354 630 322 638C292 646 262 632 226 640C190 648 146 634 104 640Z");
const FOLDS = new Path2D("M330 330C322 360 338 384 332 408M388 340C380 380 398 410 392 450M300 536C306 580 292 610 268 634M376 530C372 580 392 610 424 632M336 566C344 596 338 616 330 636");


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
/** A rounded mass of leaves: three flat tones, and a few single leaves along the edge. */
function foliage(kind, big, back){
  const id = `${kind} ${big} ${back}`; if (shelf[id]) return shelf[id];
  const [rx, ry, seed] = big ? [150, 84, 11] : [106, 62, 77], R = rnd(seed + kind * 31 + 1), P = 46;
  const pal = back ? [blend(LEAF[kind][0], "#241a42", .35), blend(LEAF[kind][0], "#241a42", .15)] : LEAF[kind];
  return shelf[id] = picture((rx + P) * 2, (ry + P) * 2, 1.6, g => {
    g.translate(rx + P, ry + P);
    const lobes = [[0, 0, ry * .86]], n = big ? 11 : 9;
    for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * .3; lobes.push([Math.cos(a) * rx * .7, Math.sin(a) * ry * .56, ry * (.42 + R() * .12)]); }
    const cloud = (dx, dy, k, col) => { g.fillStyle = col; g.beginPath(); for (const [x, y, r] of lobes) { g.moveTo(x + dx + r * k, y + dy); g.arc(x + dx, y + dy, r * k, 0, TAU); } g.fill(); };
    const leafAt = (x, y, r, len, col) => { g.save(); g.translate(x, y); g.rotate(r); leafPath(g, len, len * .24); g.fillStyle = col; g.fill(); g.restore(); };
    for (let i = 0; i < n * 2; i++) { const a = (i + R() * .5) / (n * 2) * TAU; leafAt(Math.cos(a) * rx * .98, Math.sin(a) * ry * .84, a + Math.PI / 2 + (R() - .5) * .7, 30, pal[Math.sin(a) < -.1 && !back ? 1 : 0]); }
    cloud(0, 0, 1, pal[0]);
    g.globalCompositeOperation = "source-atop"; cloud(7, -15, .93, pal[1]);
    if (!back) {
      g.fillStyle = pal[2]; g.beginPath(); for (const [x, y, r] of lobes) if (y < ry * .2) { const q = r * .62; g.moveTo(x + 14 + q, y - 24); g.arc(x + 14, y - 24, q, 0, TAU); } g.fill();
      const spots = big ? [[-.62, .1], [-.3, -.38], [-.12, .3], [.14, -.12], [.36, .36], [.52, -.3], [.74, .12]] : [[-.5, .05], [-.1, -.35], [.06, .3], [.5, -.05]];
      spots.forEach(([x, y], i) => { const r = (R() - .5) * 1.2; for (const s of [-1, 1]) leafAt(x * rx, y * ry, r + s * .75, 23, i % 2 ? pal[3] : pal[0]); });
    }
  });
}
/** A twig that hangs from the bough, with its leaves in pairs. */
function sprig(kind, n){
  const id = `sprig ${kind} ${n}`; if (shelf[id]) return shelf[id];
  const R = rnd(400 + kind * 17 + n * 5);
  return shelf[id] = picture(120, 120, 2, g => {
    g.translate(60, 14); g.lineCap = "round"; g.strokeStyle = WOOD_DARK; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(5, 22, 1, 44); g.stroke();
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { g.save(); g.translate(2, 8 + k * 15); g.rotate(s * (2 + k * .16 + R() * .15)); leafPath(g, 38 - k * 3, 9); g.fillStyle = LEAF[kind][s > 0 ? 2 : 1]; g.fill(); g.restore(); }
    g.save(); g.translate(1, 42); g.rotate(Math.PI); leafPath(g, 34, 9); g.fillStyle = LEAF[kind][2]; g.fill(); g.restore();
  });
}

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
function leaf(x, y, r, s, col){ at(x, y, r, s, s, () => { leafPath(c, 40, 7.5); fill(col); c.beginPath(); c.moveTo(0, -5); c.lineTo(0, -33); line("rgba(28,16,32,.22)", 1.6); }); }
const stamp = (m, x, y, r, s = 1) => at(x, y, r, s, s, () => c.drawImage(m.cvs, -m.w / 2, -m.h / 2, m.w, m.h));

/* ---------- the land ---------- */
let D = DAY[0], today = {}, hour = -1;
function ridge(y, amp, seed, shift, par){ return x => { const u = (x - shift * par) / 1280; return y - Math.sin(u * 5.1 + seed) * amp - Math.sin(u * 11.3 + seed * 2) * amp * .35; }; }
function hill(f, col){ c.beginPath(); c.moveTo(-900, 900); for (let x = -900; x <= 2180; x += 40) c.lineTo(x, f(x)); c.lineTo(2180, 900); fill(col); }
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
  const gap = 1500, move = shift * par, wall = blend(D.far, D.sun, .3), shade = blend(D.far, D.sun, .12), lit = "#ffd36b";
  for (let i = -1; i < 2; i++) { const x0 = i * gap + wrap(move, gap) + 420;
    for (const [dx, w, h, dome] of [[0, 30, 22, 0], [26, 24, 34, 1], [52, 34, 20, 0], [-24, 22, 16, 0], [84, 24, 26, 1]]) { const x = x0 + dx, y = f(x + w / 2) + 6; if (dome) { c.beginPath(); c.arc(x + w / 2, y - h, w * .36, Math.PI, 0); fill(wall); } c.fillStyle = wall; c.fillRect(x, y - h, w, h + 6); c.fillStyle = shade; c.fillRect(x, y - h, w * .28, h + 6); c.fillStyle = lit; c.fillRect(x + w * .56, y - h * .66, 4, 6); }
  }
}
function land(t, shift, day){
  if (day !== hour) { hour = day; today = {}; const k = clamp(day) * 2, i = Math.min(1, k | 0), f = k - i; D = {}; for (const n of KEYS) D[n] = blend(DAY[i][n], DAY[i + 1][n], f); }
  all(grad(0, -60, 0, 560, D.top, D.mid, D.low));
  const sy = mix(300, 372, clamp(day)); el(760, sy, 190, 190); c.globalAlpha = .1; fill(D.sun); el(760, sy, 140, 140); fill(D.sun); c.globalAlpha = 1; el(760, sy, 92, 92); fill(D.sun);
  if (day > .3) { c.fillStyle = "#fff3dc"; for (let n = 0; n < 34; n++) { c.globalAlpha = clamp(day * 1.4 - .4) * (.5 + Math.sin(t * 1.3 + n * 2.4) * .35); const q = 2 + n % 3; c.beginPath(); c.arc(wrap(n * 211 + shift * .03, 2100) - 420, -40 + (n * 83) % 330, q * .8, 0, TAU); c.fill(); } c.globalAlpha = 1; }
  for (let n = 0; n < 5; n++) { const x = wrap(n * 460 + t * 5 + shift * .05, 2300) - 520, y = 70 + (n * 67) % 170; c.globalAlpha = .13; c.beginPath(); for (const [a, b, rx, ry] of [[0, 0, 120, 13], [46, -11, 70, 13], [-50, 9, 84, 9]]) { c.moveTo(x + a + rx, y + b); c.ellipse(x + a, y + b, rx, ry, 0, 0, TAU); } fill(D.sun); c.globalAlpha = 1; }
  const a = ridge(470, 36, .4, shift, .08), b = ridge(522, 30, 1.9, shift, .18), d = ridge(580, 17, 3.4, shift, .38);
  hill(a, D.far); village(a, shift, .08);
  hill(b, D.hill); groves(b, shift, .18, 88, .72, blend(D.dark, D.hill, .35), blend(D.light, D.hill, .25));
  hill(d, D.near); groves(d, shift, .38, 150, 1.25, D.dark, D.light);
  // a dry-stone wall
  const g = 62, long = g * 7, m = once(today, "wall", long, 60, 1.6, () => {
    c.translate(0, -580); c.fillStyle = D.gap; c.fillRect(-9, 596, long + 18, 40);
    for (let r = 0; r < 2; r++) for (let j = -1; j < 8; j++) { const h = wrap((j + r * 5) * 13, 7); pill(j * g + (r ? 29 : 0), 590 + r * 21 - (r ? 0 : h * .8), g - 3 - h % 3, 20 + (r ? 0 : h * .8), 9); fill(blend(D.stone, D.gap, .1 + (h % 4) * .13)); }
  });
  for (let x = wrap(shift * .8, long) - long * 3; x < 2180; x += long) c.drawImage(m.cvs, x, 580, long + .7, 60);
  // the ground
  c.fillStyle = D.grass; c.fillRect(-900, 624, 3080, 60); c.fillStyle = D.soil; c.fillRect(-900, 668, 3080, 1390);
  lights(t, shift * .8);
}
/** The menu's string of lights, hung along the wall. */
const BULBS = ["#ffd23f", "#ff6b7d", "#4fd1a1", "#ffb52e"];
function lights(t, move){
  const gap = 434, off = wrap(move, gap), base = Math.floor(move / gap);
  for (let i = -3; i < 5; i++) { const x = i * gap + off; pill(x - 4, 478, 8, 122, 4); fill(D.gap); c.beginPath(); c.moveTo(x, 484); c.quadraticCurveTo(x + gap / 2, 560, x + gap, 484); line(D.gap, 3); }
  for (let i = -3; i < 5; i++) for (let k = 0; k < 6; k++) { const u = (k + .5) / 6, x = i * gap + off + u * gap, y = 484 + 2 * u * (1 - u) * 76 + 11, col = BULBS[k % 4]; glow(x, y, 26, col, .5 + Math.sin(t * 2 + (i - base) * 6 + k) * .15); el(x, y, 5.5, 7.5); fill(col); }
}
function meadow(t, shift){
  const gap = 74, base = Math.floor(shift / gap), green = blend(D.grass, D.dark, .45), pale = blend(D.grass, D.light, .8), tuft = [new Path2D(), new Path2D()];
  for (let i = -13; i < 30; i++) { const id = i - base, h = wrap(id * 29, 11), x = i * gap + wrap(shift, gap) + h * 4, y = 636 + wrap(id * 17, 5) * 13, s = Math.sin(t * 1.4 + id) * 2.5;
    const G = tuft[h % 2]; for (const q of [-9, -3, 4, 10]) { G.moveTo(x + q * .5, y); G.quadraticCurveTo(x + q * .7, y - 9, x + q * 1.4 + s, y - 15 - (h + q + 9) % 7); }
    if (h % 4 === 1) { const px = x + 15 + s, py = y - 21; c.beginPath(); c.moveTo(x + 13, y); c.quadraticCurveTo(x + 13, y - 10, px, py); line(green, 2.2); el(px - 4, py, 5.5, 5, .3); fill("#e8344e"); el(px + 4, py, 5.5, 5, -.3); fill("#ff6b7d"); el(px, py + 1, 2, 2); fill("#4a2a22"); }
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
    const wood = P => { c.fillStyle = WOOD; c.fill(P); };
    el(320, 642, 270, 17); fill("rgba(28,16,32,.3)");
    at(290, 330, w1, 1, 1, () => { stamp(foliage(K, 1, 1), -6, -196, 0, 1.12); stamp(foliage(K, 1, 1), -150, -130, -.08, .9); });
    at(JX, JY, T.br, 1, 1, () => { c.translate(-JX, -JY); stamp(foliage(K, 1, 1), 560, 168, 0, .95); stamp(foliage(K, 1, 1), 745, 160, 0, 1); stamp(foliage(K, 0, 1), 930, 196, 0, 1); });
    at(250, 340, swayL, 1, 1, () => { c.translate(-250, -340); wood(LEFT); wood(LEFT_TWIG); });
    at(312, 340, w1, 1, 1, () => { c.translate(-312, -340); wood(MIDDLE); });
    at(JX, JY, T.br, 1, 1, () => { c.translate(-JX, -JY); wood(BOUGH); TWIGS.forEach(wood); c.beginPath(); c.moveTo(450, 268); c.quadraticCurveTo(620, 204, 960, 243); line("#b5805c", 5); });
    wood(TRUNK);
    c.save(); c.clip(TRUNK);
    c.fillStyle = WOOD_DARK; c.beginPath(); c.moveTo(90, 660); c.lineTo(90, 335); c.lineTo(203, 335); c.bezierCurveTo(206, 400, 232, 450, 262, 520); c.bezierCurveTo(272, 580, 240, 620, 200, 660); c.fill(); // the side away from the light
    c.lineCap = "round"; c.strokeStyle = WOOD_DARK; c.lineWidth = 8; c.stroke(FOLDS);
    el(332, 470, 17, 30, .16); fill("#4a2c30"); // an old hollow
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
    c.translate(25, 32); el(0, 0, 23, 30); fill(OLIVE_DARK); c.save(); c.clip(); el(-5, -5, 21, 28); fill(OLIVE); c.restore();
    el(-9, -12, 4.5, 8, .4); fill(OLIVE_LIGHT); el(0, -28, 6, 3); fill(OLIVE_DARK);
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
        c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(6, len * .5, 0, len); line(WOOD_DARK, 5);
        leaf(2, len * .62, 1.95, s, LEAF[T.kind][2]); leaf(2, len * .74, -2.15, .92 * s, LEAF[T.kind][1]);
        if (o.r === "p") return;
        const oy = len + 28;
        if (o.r === "g") { // squashed
          const q = clamp(since / .12), d = clamp(since / .8); olive(0, oy + 5 * q, .15 * q, 1, 1 + .22 * q, 1 - .34 * q);
          for (const [a, n] of [[-13, 0], [3, .12], [15, .05]]) { const f = clamp(d * 1.2 - n); if (f > 0 && f < 1) { c.globalAlpha = 1 - f; el(a, oy + 24 + f * f * 90, 4.5, 7); fill(OLIVE); c.globalAlpha = 1; } }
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
  const o = 1 - pinch, skin = "#e3a677", shade = "#b9754f";
  // a finger: thick at the root, narrow at the tip, bent along a curve
  const finger = (p, w0, w1, nail) => {
    const pt = u => { const v = 1 - u; return [0, 1].map(i => v*v*v*p[i] + 3*v*v*u*p[2+i] + 3*v*u*u*p[4+i] + u*u*u*p[6+i]); }, L = [], R = [];
    for (let i = 0; i <= 14; i++) { const u = i / 14, [x, y] = pt(u), [x2, y2] = pt(Math.min(1, u + .02)), [x1, y1] = pt(Math.max(0, u - .02)), n = Math.atan2(y2 - y1, x2 - x1), w = mix(w0, w1, u) / 2 + Math.exp(-Math.pow((u - .52) / .12, 2)) * .9; L.push([x + Math.sin(n) * w, y - Math.cos(n) * w]); R.unshift([x - Math.sin(n) * w, y + Math.cos(n) * w]); }
    const end = Math.atan2(p[7] - p[5], p[6] - p[4]), path = () => { c.beginPath(); L.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.arc(p[6], p[7], w1 / 2, end - Math.PI / 2, end + Math.PI / 2); R.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); };
    c.save(); c.translate(3, 3); path(); fill(shade); c.restore(); path(); fill(skin);
    if (nail) at(p[6], p[7], end, 1, 1, () => { el(-w1 * .02, -w1 * .1 * nail, w1 * .4, w1 * .3); fill("#f8d8b8"); });
  };
  at(hx, y, rot, 1, 1, () => {
    // sleeve
    c.beginPath(); c.moveTo(-34, 176); c.bezierCurveTo(-46, 260, -66, 420, -78, 1500); c.lineTo(92, 1500); c.bezierCurveTo(78, 420, 60, 260, 46, 176); c.closePath(); fill("#fff3dc"); c.save(); c.clip(); c.beginPath(); c.moveTo(-90, 170); c.lineTo(-12, 170); c.bezierCurveTo(-20, 300, -26, 500, -26, 1500); c.lineTo(-90, 1500); fill("#dcc6b4"); c.restore();
    // little, ring and middle finger, relaxed, one behind the other
    finger([38, 100, 58, 82, 72, 66, 70, 46], 20, 13); finger([32, 88, 54, 62, 68, 42, 62, 20], 22, 14); finger([24, 78, 46, 48, 58, 22, 50, 0 - o * 5], 23, 14.5);
    // the first finger lies behind the palm, the thumb grows out of it
    finger([12, 80, 32 + o * 4, 46, 32 + o * 8, 16, 11 + o * 14, -4 - o * 6], 24, 14.5, -1);
    c.beginPath(); c.moveTo(-21, 190); c.bezierCurveTo(-20, 156, -34, 138, -36, 114); c.bezierCurveTo(-38, 92, -34, 74, -29, 62); c.bezierCurveTo(-14, 72, -4, 70, 6, 66); c.bezierCurveTo(28, 62, 50, 78, 49, 102); c.bezierCurveTo(47, 132, 31, 152, 31, 190); c.closePath(); fill(skin);
    finger([-22, 100, -37 - o * 2, 66, -31 - o * 5, 34, -9 - o * 13, 9 - o * 3], 27, 15, 1);
    // folds of the palm
    c.beginPath(); c.moveTo(-6, 82); c.quadraticCurveTo(6, 104, -8, 134); c.moveTo(12, 86); c.quadraticCurveTo(24, 98, 42, 96); line(shade, 3);
    // cuff, embroidered
    pill(-39, 168, 90, 36, 8); fill("#e8344e");
    for (let i = 0; i < 6; i++) at(-29 + i * 14, 186, Math.PI / 4, 1, 1, () => { c.fillStyle = "#ffd23f"; c.fillRect(-4.6, -4.6, 9.2, 9.2); });
  });
}

/* a small wooden cart with a basket, which rolls along from tree to tree */
function cart(x, y, roll, walk, pile, pulse, t){
  const wheel = (wx, r) => at(wx, 14, -roll / r, 1, 1, () => { el(0, 0, r, r); line(NIGHT, 7); c.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.moveTo(0, 0); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } line("#b5805c", 4); el(0, 0, 7, 7); fill("#ffc53d"); });
  el(x, y + 44, 104, 11); fill("rgba(28,16,32,.35)");
  at(x, y - Math.abs(Math.sin(t * 13)) * 3 * walk, 0, 1, 1, () => {
    c.beginPath(); c.moveTo(-60, -2); c.quadraticCurveTo(-96, -8, -118, -38); line("#8a5d38", 8); c.beginPath(); c.moveTo(-126, -34); c.lineTo(-110, -44); line("#6f4a2e", 9);
    const n = Math.min(pile, 26);
    at(0, 0, 0, 1 + pulse * .012, 1 - pulse * .018, () => {
      el(0, -70, 70, 15); fill("#5f3f27");
      for (let i = 0; i < n; i++) { const row = i < 10 ? 0 : i < 18 ? 1 : i < 23 ? 2 : 3, k = i - [0, 10, 18, 23][row], m = [10, 8, 5, 3][row]; olive((k - (m - 1) / 2) * 12.6, -74 - row * 11, .6 + i * 1.3, .43); }
      const m = once(shelf, "basket", 170, 100, 2, () => {
      c.translate(85, 86); c.beginPath(); c.moveTo(-74, -70); c.quadraticCurveTo(0, -46, 74, -70); c.quadraticCurveTo(70, -30, 56, -4); c.quadraticCurveTo(0, 8, -56, -4); c.quadraticCurveTo(-70, -30, -74, -70); c.closePath();
      c.save(); fill("#e0a04e"); c.clip();
      for (let r = 0; r < 6; r++) for (let i = -6; i < 7; i++) { const bx = i * 13 + (r % 2 ? 6.5 : 0), by = -56 + r * 11 - bx * bx * .0022; c.beginPath(); c.moveTo(bx - 5, by); c.quadraticCurveTo(bx, by + 4, bx + 5, by); if ((i + r) % 2) line("#b87a36", 5); }
      c.restore();
      c.beginPath(); c.moveTo(-75, -70); c.quadraticCurveTo(0, -45, 75, -70); line("#b87a36", 10); c.beginPath(); c.moveTo(-73, -72); c.quadraticCurveTo(0, -47, 73, -72); line("#ffc97a", 4);
      }); c.drawImage(m.cvs, -85, -86, 170, 100);
    });
    pill(-72, -6, 144, 13, 6); fill(WOOD);
    wheel(-42, 27); wheel(42, 27);
  });
}
const DX = 1130, DY = 632;

/* ---------- on top ---------- */
function progress(G, now, t){ // an olive for every tree, on one twig
  const n = G.song.length, g = Math.min(46, 1000 / n), x0 = CX + (n - 1) / 2 * g, y = 688, s = Math.min(1, g / 30);
  pill(CX - n * g / 2 - 18, y - 24, n * g + 36, 46, 23); fill("rgba(28,16,32,.5)");
  for (let i = 0; i < n; i++) {
    const x = x0 - i * g, m = G.count[i], on = i === now;
    if (on) glow(x, y, 34 * s, "#ffe9a6", .8 + Math.sin(t * 6) * .12);
    el(x, y, (on ? 11 : 9) * s, (on ? 14.5 : 12) * s, .25); fill(m === "happy" ? OLIVE : m === "ok" ? "#ffb52e" : m === "sad" ? "#ff6b7d" : on ? "#fff6dc" : "rgba(255,240,205,.3)");
    if (m) { el(x - 3 * s, y - 4 * s, 2 * s, 3.4 * s, .4); fill("rgba(255,255,255,.75)"); }
    if (m === "happy") leaf(x + 1, y - 10 * s, .9, .34 * s, "#cfe08a");
  }
}
function banner(s, hot, pulse){
  c.font = `42px Lalezar, Tahoma`; const w = c.measureText(s).width + 74;
  at(1136, 424, 0, 1 + pulse * .03, 1 + pulse * .03, () => { pill(-w / 2, -33, w, 72, 36); fill("rgba(28,16,32,.35)"); pill(-w / 2, -38, w, 72, 36); fill(hot ? "#ffc53d" : "#fff3dc"); text(s, 0, 1, 42, NIGHT); });
}
function motes(t){ // fireflies
  for (let i = 0; i < 16; i++) { const x = wrap(i * 173 + t * (8 + i % 5 * 3), 1500) - 100, y = 150 + wrap(i * 97 - t * (5 + i % 3 * 3), 460), a = .35 + Math.sin(t * 1.5 + i * 2) * .3; c.globalAlpha = a; el(x, y, 2 + i % 3, 2 + i % 3); fill("#ffe28a"); } c.globalAlpha = 1;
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
    tree(idle, t, 0, pulse); motes(t); olives(idle, t, 0); cart(dkx, DY, 0, 0, 20, pulse, t);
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
  meadow(t, shift); motes(t);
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
  for (const q of G.words) { const k = (t - q.t) / .7; if (k < 1) { c.globalAlpha = clamp((1 - k) * 3); text(q.s, clamp(q.x, 330, 965), q.y - k * 26, 46 * outBack(clamp(k * 6)), "#fff6e0", NIGHT); c.globalAlpha = 1; } }
  G.words = G.words.filter(q => t - q.t < .7);
  progress(G, act.i, t);
  if (!narrow) { if (b < 0 && !P) banner(act.i < 0 ? "تجربة أولًا" : "استعد", false, pulse); else if (!G.over && (act.who || act.i < 3) && ab < 7) banner(ab < 3.6 ? "اسمع" : "اقطف!", ab >= 3.6, pulse); }
  else if (act.i < 3 && !G.over && ab > 0 && ab < 7) text(ab < 3.6 ? "اسمع" : "اقطف!", 612, 780, 64, "#fff6e0", NIGHT);
};
}
