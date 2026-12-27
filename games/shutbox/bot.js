// أغلق الصندوق - what a player made by the computer does: see engine/bots.js. It shuts the highest flaps it can.
import { sum } from "./rules.js";

/** Flaps that add up to exactly this total, the highest first, or null. */
function flaps(open, total) {
  if (!total) return [];
  for (const n of [...open].sort((a, b) => b - a)) {
    const rest = n <= total && flaps(open.filter((x) => x < n), total - n);
    if (rest) return [n, ...rest];
  }
  return null;
}

export default function step(v) {
  if (!v.mine) return null;
  const say = (ms, m) => [ms, { ...m, id: v.id, step: v.step }];
  if (v.phase === "roll") return say(1300, { t: "roll" });
  return v.phase === "choose" ? say(1800, { t: "shut", tiles: flaps(v.open, sum(v.dice)) }) : null;
}
