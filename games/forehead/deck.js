// مكتوب عالجبين - deals words. A word doesn't come back until its category has run out; remembered on this device.
import { shuffle, store } from "../../engine/ui.js";
import WORDS from "./words.js";

export const MIX = "mix"; // a bit of everything
export const PER_TURN = 40;
const KEY = "party-forehead-used";
const CATEGORIES = Object.keys(WORDS);

const used = () => { const saved = store.get(KEY); return Array.isArray(saved) ? saved : []; };
// Without the ones to act out: in the mix the others must know at once what is allowed.
const pool = (id) => (id === MIX ? CATEGORIES.filter((c) => !WORDS[c].act).flatMap((c) => WORDS[c].words) : WORDS[id].words);

export const isCategory = (id) => id === MIX || CATEGORIES.includes(id);

/** Three categories to choose from, not the ones that were just played, and the mix. */
export function offer(recent = []) {
  const fresh = CATEGORIES.filter((id) => !recent.slice(-3).includes(id));
  return [...shuffle(fresh).slice(0, 3), MIX];
}

export function deal(id) {
  const seen = new Set(used()), all = shuffle(pool(id));
  return [...all.filter((w) => !seen.has(w)), ...all.filter((w) => seen.has(w))].slice(0, PER_TURN);
}

/** Only what was on the phone counts as used. */
export function remember(id, words) {
  let seen = [...used().filter((w) => !words.includes(w)), ...words];
  const all = pool(id);
  if (all.every((w) => seen.includes(w))) seen = seen.filter((w) => !all.includes(w) || words.includes(w));
  store.set(KEY, seen);
}

/** What a phone needs to show a category. */
export const about = (id) => (id === MIX ? { id, icon: "🎲", name: null } : { id, icon: WORDS[id].icon, name: WORDS[id].name, act: !!WORDS[id].act });
