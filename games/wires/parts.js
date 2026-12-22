// مولّد الحارة - what both the big screen and the phones draw: wires in bundles, the numbers cut so far.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { COPIES } from "./rules.js";

const S = strings.wires;

/** What a wire's plate says. `v` is missing while nobody may know it. */
export const label = (v) => (v == null ? "" : S.colours[v] || String(v));
const kind = (v) => (v == null ? ".hid" : v === "y" ? ".yel" : v === "r" ? ".red" : ".num");

/** One wire: {v, cut, seen}. With onclick it is a button. */
export function wire(w, { marks = "", onclick, pressed } = {}) {
  const state = `${kind(w.v)}${w.cut ? ".cut" : ""}${w.seen && !w.cut ? ".seen" : ""}${marks}`;
  const inside = [el("i.wrCable"), el("b.wrPlate", label(w.v))];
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
