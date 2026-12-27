// التقط المايك - what a player made by the computer does: see engine/bots.js.
// It can't sing: it takes the mic now and then, late enough for people to be faster, and mostly votes yes.
export default function step(v) {
  const say = (ms, m) => [ms, { ...m, id: v.id, r: v.r, n: v.n }];
  if (v.phase === "open") return v.out ? null : say(5000 + Math.random() * 12000, { t: "buzz" });
  if (v.phase === "singing" && v.me) return say(v.min * 1000 + 4000, { t: "done" });
  if (["buzzed", "singing", "voting"].includes(v.phase) && !v.me && !v.mate && v.vote === undefined) return say(3000, { t: "vote", v: Math.random() < 0.8 });
  return null;
}
