// ارسم وخمّن - the drawing. The drawer's screen owns it (Pad) and streams small
// changes; the big screen checks them and draws the same thing (Ink).
//
// A change is one of:  ["n", color, x, y]  new line      ["p", x, y, x, y, ...]  more points
//                      ["u"]  undo                        ["c"]  clear
// Positions go from 0 to 1. The colour "e" is the eraser.
import strings from "../../strings.js";
import { el, store } from "../../engine/ui.js";

const S = strings.draw;
export const PENS = ["#14123a", "#e0262b", "#1e6be0", "#14a44d", "#ff8c1a", "#8a4bff"];
/** Dark mode: the same pens, light enough for dark paper. A drawing is always sent in the colours above. */
const NIGHT_PENS = ["#ffffff", "#ff5c61", "#5ba4ff", "#35c572", "#ff9a3c", "#b48cff"];
const PAPER = "#fff", NIGHT_PAPER = "#2b2e42";
const isNight = () => document.documentElement.classList.contains("night");
const paper = () => (isNight() ? NIGHT_PAPER : PAPER);
const shade = (c) => (isNight() && NIGHT_PENS[PENS.indexOf(c)]) || c;
if (typeof window !== "undefined") {
  let was = isNight(); // light or dark was switched: draw everything again
  new MutationObserver(() => {
    if (was === isNight()) return;
    was = isNight();
    document.querySelectorAll("canvas").forEach((c) => c.ink?.redraw());
  }).observe(document.documentElement, { attributeFilter: ["class"] });
}

const LONG_SIDE = 1600; // pixels inside the canvas
const PEN = 14, ERASER = 70;
const MAX_POINTS = 60000;
const SEND_EVERY = 45;   // ms
const MAX_BATCH = 1500;  // characters in one message (net.js allows 2000)
const SAVED = "party-draw-ink"; // the running drawing, in case the phone reloads

const clampRatio = (r) => Math.min(3, Math.max(0.5, r));
const inside = (n) => typeof n === "number" && n >= -0.1 && n <= 1.1;

/** A drawing on a canvas. */
export class Ink {
  constructor(ratio = 1.6) {
    this.canvas = el("canvas", { "aria-label": S.drawing, role: "img" });
    this.canvas.ink = this;
    this.lines = []; // [{c, p: [x, y, x, y, ...]}]
    this.points = 0;
    this.setRatio(ratio);
  }

  setRatio(ratio) {
    this.ratio = clampRatio(ratio);
    this.canvas.width = Math.round(this.ratio >= 1 ? LONG_SIDE : LONG_SIDE * this.ratio);
    this.canvas.height = Math.round(this.canvas.width / this.ratio);
    this.canvas.style.aspectRatio = String(this.ratio);
    this.canvas.style.setProperty("--ratio", this.ratio);
    this.redraw();
  }

  redraw() {
    const g = this.canvas.getContext("2d");
    g.fillStyle = paper();
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    for (const line of this.lines) this.stroke(line, 0);
  }

  /** Draws a line from the given point on. */
  stroke({ c, p }, from) {
    const g = this.canvas.getContext("2d"), { width: w, height: h } = this.canvas;
    g.strokeStyle = c === "e" ? paper() : shade(c);
    g.lineWidth = c === "e" ? ERASER : PEN;
    g.lineCap = g.lineJoin = "round";
    g.beginPath();
    g.moveTo(p[from] * w, p[from + 1] * h);
    if (p.length === from + 2) g.lineTo(p[from] * w, p[from + 1] * h); // a dot
    for (let i = from + 2; i < p.length; i += 2) g.lineTo(p[i] * w, p[i + 1] * h);
    g.stroke();
  }

  /** Applies one change. Returns false if it makes no sense: it may come from anyone. */
  apply(op) {
    if (!Array.isArray(op)) return false;
    const [kind, ...rest] = op;
    if (kind === "c") { this.lines = []; this.points = 0; this.redraw(); return true; }
    if (kind === "u") {
      const line = this.lines.pop();
      if (line) this.points -= line.p.length / 2;
      this.redraw();
      return true;
    }
    if (this.points > MAX_POINTS) return false;
    if (kind === "n") {
      const [c, x, y] = rest;
      if ((c !== "e" && !PENS.includes(c)) || !inside(x) || !inside(y)) return false;
      this.lines.push({ c, p: [x, y] });
      this.points++;
      this.stroke(this.lines[this.lines.length - 1], 0);
      return true;
    }
    const line = this.lines[this.lines.length - 1];
    if (kind !== "p" || !line || !rest.length || rest.length % 2 || !rest.every(inside)) return false;
    const from = line.p.length - 2;
    line.p.push(...rest);
    this.points += rest.length / 2;
    this.stroke(line, from);
    return true;
  }
}

/** The drawer's side: a canvas to draw on, and its tools. */
export class Pad {
  /** send(message) returns false when there is no connection. `key` names the turn. */
  constructor(key, send, limits = {}) { // limits: from a challenge, see fun.js
    this.key = key;
    this.limits = limits;
    this.send = send;
    this.queue = [];
    this.lost = false;
    const saved = store.get(SAVED);
    this.saved = saved && saved.key === key ? saved : null;
    this.ink = new Ink(this.saved ? this.saved.ratio : 1);
    if (this.saved) { this.ink.lines = this.saved.lines; this.ink.redraw(); }
    this.box = el("div.paper", this.ink.canvas);
    this.tools = this.makeTools();
    this.listen();
    this.timer = setInterval(() => this.flush(), SEND_EVERY);
  }

  /** Call once the pad is on the page: the paper takes the shape of the space it has. */
  fit() {
    if (!this.saved && this.box.clientHeight) this.ink.setRatio(this.box.clientWidth / this.box.clientHeight);
    this.resend();
  }

  close() { clearInterval(this.timer); }

  listen() {
    const { canvas } = this.ink;
    const at = (e) => {
      const r = canvas.getBoundingClientRect();
      const part = (n) => Math.round(Math.min(1, Math.max(0, n)) * 10000) / 10000;
      return [part((e.clientX - r.left) / r.width), part((e.clientY - r.top) / r.height)];
    };
    let finger = null; // one at a time, so a resting hand draws nothing
    canvas.addEventListener("pointerdown", (e) => {
      if (finger !== null || this.locked) return;
      e.preventDefault();
      finger = e.pointerId;
      try { canvas.setPointerCapture(finger); } catch (_) { /* already gone */ }
      this.change(["n", this.pen, ...at(e)]);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (e.pointerId !== finger || this.locked) return;
      const all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      this.change(["p", ...(all.length ? all : [e]).slice(-50).flatMap(at)]);
    });
    for (const name of ["pointerup", "pointercancel"]) {
      canvas.addEventListener(name, (e) => { if (e.pointerId === finger) { finger = null; this.save(); } });
    }
    canvas.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false }); // no scrolling on iPhone
  }

  makeTools() {
    const { oneColor, noEraser } = this.limits;
    const choose = (color) => {
      this.pen = color;
      for (const b of pens) b.setAttribute("aria-pressed", String(b.value === color));
    };
    const pens = [
      ...PENS.slice(0, oneColor ? 1 : PENS.length).map((c, i) => el("button.pen", { value: c, style: `--pen:${c};--night-pen:${NIGHT_PENS[i]}`, "aria-label": S.penColors[i], onclick: () => choose(c) })),
      ...(noEraser ? [] : [el("button.tool", { value: "e", onclick: () => choose("e") }, el("i", "▱"), S.eraser)]),
    ];
    choose(PENS[0]);
    const tool = (icon, label, op) => el("button.tool", { onclick: () => { if (!this.locked) { this.change(op); this.save(); } } }, el("i", icon), label);
    return el("div.tools", pens, !noEraser && [tool("↶", S.undo, ["u"]), tool("✕", S.clear, ["c"])]);
  }

  change(op) {
    if (!this.ink.apply(op)) return;
    const last = this.queue[this.queue.length - 1];
    if (op[0] === "p" && last && last[0] === "p" && last.length < 80) last.push(...op.slice(1));
    else this.queue.push([...op]);
  }

  save() { store.set(SAVED, { key: this.key, ratio: this.ink.ratio, lines: this.ink.lines }); }

  flush() {
    if (!this.queue.length || this.lost) return;
    const ops = [];
    let size = 0;
    while (this.queue.length && size < MAX_BATCH) {
      size += JSON.stringify(this.queue[0]).length;
      if (ops.length && size > MAX_BATCH) break;
      ops.push(this.queue.shift());
    }
    if (this.send({ t: "ink", ratio: this.ink.ratio, ops }) === false) this.lost = true; // resend() repairs it
  }

  /** Sends the whole drawing again: after a reload, or a lost connection. */
  resend() {
    this.lost = false;
    this.queue = [["c"]];
    for (const { c, p } of this.ink.lines) {
      this.queue.push(["n", c, p[0], p[1]]);
      for (let i = 2; i < p.length; i += 80) this.queue.push(["p", ...p.slice(i, i + 80)]);
    }
  }
}
