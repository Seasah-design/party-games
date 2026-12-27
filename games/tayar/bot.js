// مع التيّار - what a player made by the computer does: see engine/bots.js. It doesn't read the question:
// it writes one of a few words, so that some answers are the same.
import { pick } from "../../engine/ui.js";

export default function step(v) {
  const say = (ms, m) => [ms, { ...m, id: v.id, n: v.n }];
  if (v.phase === "write" && !v.done) return say(3000 + Math.random() * 4000, { t: "ans", a: pick(["قهوة", "بيت", "سيارة"]), done: true });
  return v.phase === "show" && !v.ready ? say(5000, { t: "ready" }) : null;
}
