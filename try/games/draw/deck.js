// ارسم وخمّن - the categories, and drawing words from them without repeating.
import WORDS from "./words.js";
import { pick, store } from "../../engine/ui.js";

export const ORDER = ["y", "b", "o", "g", "m"]; // the order of the colours on the board
export const COLORS = { y: "#ffc629", b: "#2e8bff", o: "#ff7a1a", g: "#1fbf66", m: "#ef3b84" };
const LEVELS = ["سهل", "متوسط", "صعب"]; // the headings in the word editor

const MINE = "party-draw-words"; // words changed in the editor: {category: text}
const USED = "party-draw-used";  // so that the next game has other words

// "word | hint" on each line, under the headings [سهل] [متوسط] [صعب]
function parse(text) {
  const levels = { 1: [], 2: [], 3: [] };
  let level = 2;
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const heading = LEVELS.findIndex((name) => line === `[${name}]`);
    if (heading >= 0) { level = heading + 1; continue; }
    const [word, ...note] = line.split("|");
    if (word.trim()) levels[level].push({ word: word.trim(), note: note.join("|").trim() });
  }
  return levels;
}

const original = (cat) => LEVELS.map((name, i) => `[${name}]\n${WORDS[cat][i + 1].replace(/\|/g, " | ")}`).join("\n\n");
const readMine = () => store.get(MINE) || {};

let deck = null; // {category: {1: [{word, note}], 2, 3}}
function load() {
  const mine = readMine();
  deck = Object.fromEntries(ORDER.map((cat) => [cat, parse(typeof mine[cat] === "string" ? mine[cat] : original(cat))]));
  return deck;
}

export const wordsText = (cat) => { const mine = readMine()[cat]; return typeof mine === "string" ? mine : original(cat); };
export function saveWords(cat, text) { store.set(MINE, { ...readMine(), [cat]: text }); deck = null; }
export function resetWords() { store.set(MINE, null); deck = null; }

/** Every word in the game, once. */
export const allWords = () => [...new Set(Object.values(deck || load()).flatMap((levels) => Object.values(levels).flat().map((w) => w.word)))];

/** Takes a word. If a level is empty it uses the nearest one, so it also returns the real level. */
export function takeWord(cat, level) {
  const from = (deck || load())[cat === "m" && Math.random() < 0.5 ? pick(["y", "b", "o", "g"]) : cat];
  let used = store.get(USED);
  if (!Array.isArray(used)) used = [];
  for (const lv of { 1: [1, 2, 3], 2: [2, 1, 3], 3: [3, 2, 1] }[level]) {
    if (!from[lv].length) continue;
    let left = from[lv].filter((w) => !used.includes(w.word));
    if (!left.length) { // all used: start this list again
      used = used.filter((u) => !from[lv].some((w) => w.word === u));
      left = from[lv];
    }
    const chosen = pick(left);
    store.set(USED, [...used, chosen.word]);
    return { ...chosen, level: lv };
  }
  return { word: "قطة", note: "kat", level: 1 }; // the editor left nothing in this category
}
