// Draws a random category and word, without repeating a word until its
// category has run out. Remembers used words on this device between visits.
import { pick, store } from "../../engine/ui.js";
import WORDS from "./words.js";

const KEY = "party-imposter-used";
export const CATEGORIES = Object.keys(WORDS);

export function draw(categories = CATEGORIES) {
  const category = pick(categories);
  const all = WORDS[category];
  const saved = store.get(KEY);
  const used = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  let seen = Array.isArray(used[category]) ? used[category] : [];
  let fresh = all.filter(([word]) => !seen.includes(word));
  if (!fresh.length) { // start over, but not with the word they just had
    const previous = seen[seen.length - 1];
    seen = [];
    fresh = all.filter(([word]) => word !== previous);
    if (!fresh.length) fresh = all;
  }
  const [word, hint] = pick(fresh);
  store.set(KEY, { ...used, [category]: [...seen, word] });
  return { category, word, hint };
}
