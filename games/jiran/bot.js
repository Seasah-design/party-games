// حكي الجيران - what a player made by the computer does: see engine/bots.js. It knows the questions, and is right two times out of three.
import { pick } from "../../engine/ui.js";
import QUESTIONS from "./questions.js";

function answer(v) {
  const question = QUESTIONS.find((x) => x.q === v.q);
  const closed = question ? question.a.filter((_, row) => !v.rows[row]) : [];
  return closed.length && Math.random() < 0.67 ? pick(closed)[0] : pick(["خيمة", "دبدوب", "صاروخ", "طبلة"]);
}

export default function step(v) {
  const say = (ms, m) => [ms, { ...m, id: v.id, m: v.m }];
  if (v.paused) return null;
  if (v.phase === "teams") return v.ready ? null : say(800, { t: "ready" });
  if (v.phase === "show") return v.ready ? null : say(6000, { t: "ready" });
  return v.me && !v.sent && ["face", "turn", "steal"].includes(v.phase) ? say(4000 + Math.random() * 4000, { t: "ans", a: answer(v), done: true }) : null;
}
