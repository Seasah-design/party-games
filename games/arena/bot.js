// الساحة - what a player made by the computer does: see engine/bots.js. It chooses and answers at random.
import { pick } from "../../engine/ui.js";

export default function step(v) {
  if (v.paused) return null;
  const say = (ms, m) => [ms, { ...m, id: v.id }];
  if (v.next === "ask") return say(3000, { t: "next", step: v.step });
  if (["choose", "champ"].includes(v.phase) && v.go && v.cats && !v.full) {
    return say(1500, { t: "cat", p: v.phase, k: pick(v.cats.filter((c) => c.open && !v.marks.includes(c.k))).k, on: true });
  }
  if (["try", "ask"].includes(v.phase) && v.q.mine < 0) return say(2000 + Math.random() * 5000, { t: "ans", s: v.q.s, i: pick([...v.q.c.keys()]) });
  if (v.phase === "speed" && v.go && v.q.ok === undefined) return say(2500, { t: "ans", s: v.q.s, i: pick([...v.q.c.keys()]) });
  if (v.phase === "pick" && v.go) return say(3000, { t: "pick", tile: pick(v.board.t.flatMap((t, i) => (t.can ? [i] : []))) });
  return null;
}
