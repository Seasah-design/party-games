// مولّد الحارة - what both the big screen and the phones draw: wires in bundles, the numbers cut so far.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { COPIES } from "./rules.js";

const S = strings.wires;

/** What a wire's plate says. `v` is missing while nobody may know it. */
export const label = (v) => (v == null ? "" : S.colours[v] || String(v));
const kind = (v) => (v == null ? ".hid" : v === "y" ? ".yel" : v === "r" ? ".red" : ".num");

const svg = (tag, attributes, ...kids) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
};

/** A piece of cable: a dark edge, the coloured rubber and a line of light. */
const cable = (d) => ["wrEdge", "wrRubber", "wrShine"].map((c) => svg("path", { class: c, d }));
/** The bare copper at a cut end, pointing down (1) or up (-1). */
const copper = (x, y, way) => svg("path", { class: "wrCopper", d: `M${x - 3} ${y}l-2 ${7 * way}M${x} ${y}l0 ${9 * way}M${x + 3} ${y}l3 ${6 * way}` });

// Cables hang a little differently, so that a bundle looks like one.
const WHOLE = [
  "M20 5C20 22 11 30 13 48S27 72 20 95",
  "M20 5C20 24 29 32 27 50S13 74 20 95",
  "M20 5C20 20 14 34 20 50S26 78 20 95",
];

/** The drawing of a cable between its two screws, whole or cut in two. */
function drawing(isCut, place) {
  const screws = [4, 96].map((y) => svg("rect", { class: "wrScrew", x: 11, y: y - 4, width: 18, height: 8, rx: 2 }));
  const parts = isCut
    ? [svg("g", { class: "wrUpper" }, copper(13, 26, 1), ...cable("M20 5C20 14 15 17 13 27")),
      svg("g", { class: "wrLower" }, copper(27, 74, -1), ...cable("M20 95C20 86 25 83 27 73"))]
    : cable(WHOLE[place % WHOLE.length]);
  return svg("svg", { class: "wrCable", viewBox: "0 0 40 100", preserveAspectRatio: "none", "aria-hidden": "true" }, ...parts, ...screws);
}

/** One wire: {v, cut, seen}. `place` is its place in the hand. With onclick it is a button. */
export function wire(w, { marks = "", onclick, pressed, place = 0 } = {}) {
  const state = `${kind(w.v)}${w.cut ? ".cut" : ""}${w.seen && !w.cut ? ".seen" : ""}${marks}`;
  const inside = [drawing(w.cut, place), el("b.wrPlate", label(w.v))];
  if (!onclick) return el(`span.wrWire${state}`, inside);
  return el(`button.wrWire${state}`, { onclick, "aria-pressed": String(!!pressed), "aria-label": label(w.v) || "؟" }, inside);
}

/** A player's wires, in their bundles. draw(w, i) makes one wire; i is its place in the hand. */
export function bundles(hand, draw) {
  const count = 1 + Math.max(...hand.map((w) => w.b));
  return el("div.wrBundles", Array.from({ length: count }, (_, b) => el("div.wrBundle", {
    style: `--n:${hand.filter((w) => w.b === b).length}`,
  }, hand.map((w, i) => (w.b === b ? draw(w, i) : null)))));
}

/** Every number with a light for each wire of it that is cut, and the places where yellow and red may be. */
export function numberLine(top, done, gaps) {
  const spot = (c, n) => gaps[c].includes(n) && el(`i.wrSpot.${c === "y" ? "yel" : "red"}`, { title: S.colours[c] });
  return el("div.wrLine", Array.from({ length: top }, (_, i) => i + 1).map((n) => [
    el(done[n] === COPIES ? "div.wrNumber.all" : "div.wrNumber", el("b", String(n)),
      el("span", Array.from({ length: COPIES }, (_, k) => el(k < (done[n] || 0) ? "i.on" : "i")))),
    n < top && el("div.wrGap", spot("y", n), spot("r", n)),
  ]));
}
