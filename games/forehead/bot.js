// مكتوب عالجبين - what a player made by the computer does: see engine/bots.js. Its own turns are short.
const WORDS = 3;

/** From what the phone would show to [wait in ms, message], or null. */
export default function step(v) {
  const say = (ms, m) => [ms, { ...m, id: v.id, turn: v.turn }];
  if (v.phase === "teams") return v.ready ? null : say(800, { t: "ready" });
  if (!v.me) return null;
  if (v.phase === "ready") return say(2500, { t: "go", cat: v.offer[Math.floor(Math.random() * v.offer.length)].id });
  if (v.phase === "play") {
    const wait = Math.max(0, v.starts - Date.now()) + 1500;
    return v.marks.length < WORDS ? say(wait, { t: "mark", n: v.marks.length, ok: Math.random() < 0.7 }) : say(500, { t: "stop" });
  }
  return v.phase === "review" ? say(3000, { t: "next" }) : null;
}
