// نشر الغسيل - what a player made by the computer does: see engine/bots.js. It takes the answers that come with the question.
import { pick } from "../../engine/ui.js";

const soon = (from, to) => from + Math.random() * (to - from);

export default (v) => {
  if (v.left) return null; // paused
  const base = { id: v.id, r: v.r };
  if (v.phase === "write" && v.mine === "") return [soon(3000, 9000), { ...base, t: "idea" }];
  if (v.phase === "show") return [soon(1000, 4000), { ...base, t: "laugh" }];
  if (v.phase === "vote" && !v.voted && v.opts.length) return [soon(2000, 6000), { ...base, t: "vote", v: pick(v.opts).i }];
  return null;
};
