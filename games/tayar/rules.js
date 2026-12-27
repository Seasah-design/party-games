// مع التيّار - which answers are the same, who gets a fish, who gets the slipper, and who has won. No screen here.
import { cleanText, norm } from "../letters/content.js";

export const MAX_ANSWER = 30;
export const clean = (text) => cleanText(text, MAX_ANSWER);

const NUMBERS = ["صفر", "واحد", "اثنين", "ثلاثه", "اربعه", "خمسه", "سته", "سبعه", "ثمانيه", "تسعه", "عشره"];
const FIXED = 5; // shorter words are never guessed to be a typing mistake: مطار and قطار

function word(w) {
  const n = NUMBERS.indexOf(w);
  if (n >= 0) return String(n);
  let r = w;
  if (r.length > 4 && r.startsWith("وال")) r = r.slice(3);
  else if (r.length > 3 && r.startsWith("ال")) r = r.slice(2);
  else if (r.length > 3 && r.startsWith("لل")) r = r.slice(2);
  if (r.length > 3 && r.endsWith("ه")) r = r.slice(0, -1); // تفاحة and تفاح
  return r;
}

/** What is left of an answer to compare: no ال, hamza, ة, tashkeel, punctuation or doubled letters. */
export function key(text) {
  const plain = norm(text)
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/(\p{L})\1{2,}/gu, "$1") // هههه، قهووووة
    .trim();
  // Only signs or emoji: compare them as they are.
  return plain ? plain.split(/\s+/).map(word).join(" ") : norm(text);
}

/** One letter too many, missing or different. */
function oneOff(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = a.length >= b.length ? [a, b] : [b, a];
  return x.slice(i + 1) === (x.length === y.length ? y.slice(i + 1) : y.slice(i));
}

/** The first letter must be right, so that طيارة and سيارة stay apart. */
export const same = (a, b) => a === b
  || (a.length >= FIXED && b.length >= FIXED && a[0] === b[0] && !/\d/.test(a + b) && oneOff(a, b));

/** [{id, a}] -> [[ids that wrote the same]] */
export function group(answers) {
  const groups = [];
  for (const { id, a } of answers) {
    const k = key(a);
    const g = groups.find((x) => x.k === k) || groups.find((x) => same(x.k, k));
    if (g) g.ids.push(id); else groups.push({ k, ids: [id] });
  }
  return groups.map((g) => g.ids);
}

/**
 * What a question gives. `blank`: who wrote nothing; they swim alone too.
 * Returns {fish: [ids], alone: id or null, why: "ok", "tie" or "apart"}
 */
export function judge(groups, blank) {
  const size = Math.max(0, ...groups.map((g) => g.length));
  const most = groups.filter((g) => g.length === size);
  const lone = [...groups.filter((g) => g.length === 1).flat(), ...blank];
  const why = size < 2 ? "apart" : most.length > 1 ? "tie" : "ok";
  return { fish: why === "ok" ? most[0] : [], alone: lone.length === 1 ? lone[0] : null, why };
}

/**
 * players: [{id, n (fish)}], slipper: the id of who has it. Whoever has it can't win.
 * Returns {winner: id or null, target}: when several reach the target together, it goes up by one.
 */
export function check(players, slipper, target) {
  const there = players.filter((p) => p.id !== slipper && p.n >= target);
  if (!there.length) return { winner: null, target };
  const best = Math.max(...there.map((p) => p.n));
  const top = there.filter((p) => p.n === best);
  return top.length === 1 ? { winner: top[0].id, target } : { winner: null, target: best + 1 };
}
