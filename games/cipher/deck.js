// Choosing the 25 words, the group's own words, and comparing words.
import { shuffle, store } from "../../engine/ui.js";
import WORDS from "./words.js";

export const SIZE = 25;
const MAX_LENGTH = 20;
const MAX_WORDS = 500;
const SAVED = "party-cipher-words"; // {words: [], only: bool}
const USED = "party-cipher-used";   // so that the next games bring other words

const tidy = (text) => text.normalize("NFC").replace(/\s+/g, " ").replace(/\p{C}/gu, "").trim();

/** Spelling differences that don't make another word: vowel marks, أ/ا, ة/ه, ى/ي. */
export const plain = (word) => word.toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");

/** Text from the host: one word per line, or with commas. */
export function parseWords(text) {
  const seen = new Set();
  let tooLong = 0;
  const words = text.split(/[,،\n]+/).map(tidy).filter((w) => {
    if (!w || seen.has(plain(w))) return false;
    if (Array.from(w).length > MAX_LENGTH) { tooLong++; return false; }
    seen.add(plain(w));
    return true;
  }).slice(0, MAX_WORDS);
  return { words, tooLong };
}

export function ownWords() {
  const saved = store.get(SAVED);
  const words = saved && Array.isArray(saved.words) ? parseWords(saved.words.filter((w) => typeof w === "string").join("\n")).words : [];
  return { words, only: !!(saved && saved.only) && words.length >= SIZE };
}
export const saveOwnWords = (words, only) => store.set(SAVED, words.length ? { words, only } : null);

/** 25 words; ones from the last games only when nothing else is left. */
export function drawWords() {
  const { words, only } = ownWords();
  const pool = only ? words : parseWords([...WORDS, ...words].join("\n")).words;
  const saved = store.get(USED);
  const used = new Set(Array.isArray(saved) ? saved : []);
  const fresh = shuffle(pool.filter((w) => !used.has(w)));
  const old = shuffle(pool.filter((w) => used.has(w)));
  const chosen = [...fresh, ...old].slice(0, SIZE);
  store.set(USED, fresh.length < SIZE ? chosen : [...used, ...chosen]);
  return shuffle(chosen);
}

/** Looks at a clue: {word} with perhaps {like: a similar word on the board}, or {error}. */
export function checkClue(text, board) {
  if (typeof text !== "string" || text.length > 200) return { error: "word" };
  const word = tidy(text);
  if (!word) return { error: "empty" };
  if (Array.from(word).length > MAX_LENGTH || !/^[\p{L}\p{M}\p{N}'’-]+$/u.test(word) || !/\p{L}/u.test(word)) return { error: "word" };
  const p = plain(word);
  if (board.some((w) => plain(w) === p)) return { error: "onBoard" };
  return { word, like: board.find((w) => p.includes(plain(w)) || plain(w).includes(p)) };
}
