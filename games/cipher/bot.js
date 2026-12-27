// فك الشيفرة - what a player made by the computer does: see engine/bots.js.
// It takes a place that is still needed, votes with its team, and as a leader gives a clue that says nothing.
import { pick } from "../../engine/ui.js";
import { checkClue } from "./deck.js";
import { STOP } from "./rules.js";

const CLUES = ["ممتع", "غريب", "قديم", "سريع", "كبير", "جميل", "صعب", "هادئ"];
const isBot = (name) => !!name && name.startsWith("روبوت");

export default function step(v) {
  const say = (ms, m) => [ms, { ...m, id: v.id, n: v.n }];
  if (v.phase === "seats") {
    if (v.side !== null) return null;
    const free = v.seats.map((s, i) => i).filter((i) => !v.seats[i].name);
    if (v.team !== null) return free.length && v.teams[v.team].names.length > 1 ? say(9000, { t: "seat", side: free[0] }) : null; // nobody wants to lead
    if (!v.teams) return free.length && !v.seats.some((s) => isBot(s.name)) ? say(2500, { t: "seat", side: free[0] }) : null; // a duet: one place is for a person
    const empty = v.teams.map((t, i) => i).filter((i) => !v.teams[i].names.length);
    if (empty.length) return say(2500, { t: "team", side: empty[0] });
    // One leader's place is for a person: a bot takes it only if the other is taken.
    if (free.length && !v.seats.some((s) => isBot(s.name)) && v.seats.length > 1) return say(2500, { t: "seat", side: free[0] });
    return say(6000, { t: "team", side: v.teams.length > 1 && v.teams[1].names.length < v.teams[0].names.length ? 1 : 0 });
  }
  if (v.phase === "clue" && v.side === v.turn) {
    const word = pick(CLUES.filter((w) => { const c = checkClue(w, v.board.map((x) => x.word)); return c.word && !c.like; }));
    return say(5000, { t: "clue", word, number: 1 });
  }
  if (v.phase !== "guessing" || !v.vote || v.agreed) return null;
  const wanted = v.votes.filter((x) => x.choice !== null), person = wanted.find((x) => !isBot(x.name)) || wanted[0];
  if (person && person.choice === v.vote.mine) return null;
  if (person && (v.vote.mine === null || !isBot(person.name))) return say(1200, { t: "vote", choice: person.choice });
  if (v.vote.mine !== null) return null;
  if (v.vote.canStop && Math.random() < 0.5) return say(5000, { t: "vote", choice: STOP });
  const open = v.vote.open.flatMap((can, i) => (can ? [i] : []));
  return say(v.votes.length > 1 ? 7000 : 3500, { t: "vote", choice: pick(open) }); // people first
}
