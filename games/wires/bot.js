// مولّد الحارة - what a player made by the computer does: see engine/bots.js.
// It plays fairly well: wires lie from low to high, so the wires that everyone knows tell about those between them.
import { pick } from "../../engine/ui.js";

/** How far this value probably is from the hidden wire at `at`, or null if it can't be that one. */
function off(hand, at, v) {
  const near = (from, by) => {
    for (let i = from + by, n = 1; hand[i] && hand[i].b === hand[at].b; i += by, n++) if (typeof hand[i].v === "number") return { v: hand[i].v, n };
    return { v: by < 0 ? 1 : 11, n: 3 };
  };
  const low = near(at, -1), high = near(at, 1);
  return v < low.v || v > high.v ? null : Math.abs(low.v + ((high.v - low.v) * low.n) / (low.n + high.n) - v);
}

export default function step(v) {
  const say = (ms, m) => [ms, { ...m, id: v.id, step: v.step }];
  if (v.hint) return say(2500, { t: "hint", at: pick(v.hand.flatMap((w, i) => (typeof w.v === "number" ? [i] : []))) });
  if (v.phase !== "play" || !v.mine) return null;
  if (v.alone.length) return say(2500, { t: "alone", v: v.alone[0] });
  const values = [...new Set(v.hand.filter((w) => !w.cut && w.v !== "r").map((w) => w.v))];
  const tries = values.flatMap((value) => v.mates.flatMap((m) => m.hand.flatMap((w, at) => {
    if (w.cut || (w.seen && w.v !== value)) return [];
    const far = w.seen ? -10 : typeof value === "number" ? off(m.hand, at, value) : 4;
    return far === null ? [] : [{ v: value, to: m.id, at, far: far - (m.says.includes(value) ? 3 : 0) }];
  })));
  if (!tries.length) return null;
  const { far, ...best } = tries.reduce((a, b) => (b.far < a.far ? b : a));
  return say(3500, { t: "point", ...best });
}
