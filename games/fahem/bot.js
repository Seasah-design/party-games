// عامل حالو فاهم - what a player made by the computer does: see engine/bots.js. It answers and votes at random.
import { pick } from "../../engine/ui.js";

const any = (from, to) => from + Math.floor(Math.random() * (to - from + 1));
const ANSWERS = {
  number: () => any(0, 10),
  range: () => any(1, 200),
  write: () => pick(["ما بعرف", "القمر", "البحر", "القاهرة"]),
  hands: () => pick(["up", "down"]),
  point: (v) => pick(v.opts).p,
};

export default function step(v) {
  if (v.paused) return null;
  const say = (ms, m) => [ms, { ...m, id: v.id, r: v.r, k: v.k }];
  if (v.phase === "answer" && !v.done) return say(any(2000, 7000), { t: "ans", v: ANSWERS[v.type](v) });
  if (v.phase === "talk" && !v.skip) return say(20000, { t: "skip" }); // time for the people to talk
  return v.phase === "vote" && !v.voted ? say(any(2000, 5000), { t: "vote", v: pick(v.opts).p }) : null;
}
