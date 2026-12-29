// حكي الجيران - points, and which answer on the board someone meant. No screen here.
import { cleanText } from "../letters/content.js";
import { key, same } from "../tayar/rules.js";

export const MAX_ANSWER = 30;
export const clean = (text) => cleanText(text, MAX_ANSWER);

/** The last answer on the board is worth 5, the one above it 10, and so on. */
export const points = (question, row) => (question.a.length - row) * 5;

/** Without a و, ب, ل or ف stuck to the front: بالهاتف. */
const bare = (k) => k.split(" ").map((w) => (w.length > 4 ? key(w.replace(/^[وفبل](?=ال)|^[وفبل](?=.{4})/, "")) : w)).join(" ");

/** The same verb for me, you, him and us: بصلّي، أصلّي، يصلّي. */
const verb = (k) => k.split(" ").map((w) => w.replace(/^(ب[يتن]?|[ايتن])(?=.{3})/, "")).join(" ");

/** The row of the board that this text means, or -1. */
export function match(text, question) {
  const said = key(text);
  if (!said) return -1;
  const rows = question.a.map((words) => words.map(key));
  const find = (test) => rows.findIndex((words) => words.some(test));
  let at = find((w) => w === said);
  if (at < 0) at = find((w) => same(w, said));
  if (at < 0) at = find((w) => w === bare(said) || same(w, bare(said)));
  if (at < 0) at = find((w) => verb(w) === verb(said));
  if (at >= 0) return at;
  // A whole sentence with the word in it. The longest one counts; for a list of guesses, the one worth least.
  const inside = (w) => [said, bare(said), verb(said)].some((s) => ` ${s} `.includes(` ${w} `));
  let best = 0;
  rows.forEach((words, i) => words.forEach((w) => {
    if (w.length > 2 && inside(w) && w.split(" ").length >= best) { best = w.split(" ").length; at = i; }
  }));
  return at;
}
