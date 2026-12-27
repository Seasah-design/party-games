// ارسم وخمّن - what a player made by the computer does: see engine/bots.js. It can't really draw the word:
// it draws a face, and then says that somebody guessed it.
import { pick } from "../../engine/ui.js";

const round = (n) => Math.round(n * 1000) / 1000;
/** Part of a circle, as the changes that a phone sends: see ink.js. */
function arc(color, x, y, r, from, to) {
  const points = Array.from({ length: 25 }, (_, i) => from + ((to - from) * i) / 24).map((a) => [round(x + r * Math.cos(a) * 0.7), round(y + r * Math.sin(a))]);
  return [["n", color, ...points[0]], ["p", ...points.slice(1).flat()]];
}
const FULL = Math.PI * 2;
const FACE = [arc("#14123a", 0.5, 0.5, 0.35, 0, FULL), arc("#1e6be0", 0.4, 0.4, 0.04, 0, FULL), arc("#1e6be0", 0.6, 0.4, 0.04, 0, FULL), arc("#e0262b", 0.5, 0.55, 0.18, 0.3, Math.PI - 0.3)];

export default function step(v) {
  if (!v.isDrawer) return null;
  const say = (ms, m) => [ms, { ...m, key: v.key }];
  if (v.phase === "roll") return say(1500, { t: "roll" });
  if (v.phase === "card") return say(3000, { t: "start", pad: true });
  if (v.phase === "draw") return [...FACE.map((ops, i) => say(1000 + i * 1500, { t: "ink", ratio: 1.6, ops })), say(12000, { t: "yes" })];
  if (v.phase === "who") return say(1500, v.guessers.length ? { t: "guess", id: pick(v.guessers).id } : { t: "no" });
  return v.phase === "result" ? say(4000, { t: "next" }) : null;
}
