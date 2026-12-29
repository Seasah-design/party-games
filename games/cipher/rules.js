// فك الشيفرة - the rules. Runs on the big screen only and draws nothing.
//
// st = {
//   id, n (goes up with every change, so that a late tap can't hit the next turn),
//   mode: "normal", "solo" (against the board) or "duet" (two people together),
//   phase: seats > clue > guessing > clue > ... > over,
//   seats: [player id or null], one for each leader (in a duet: one for each player),
//   teams: {player id: 0 or 1}, everyone who votes (empty in a duet: the other player votes),
//   knows: [ids of players who have seen the key], they can't vote any more in this game,
//   votes: {player id: a card's index or STOP}, for the next card only,
//   agreed: {choice, at: when it opens} or null, while the whole team wants the same,
//   words: 25 words,
//   keys: 25 colours, the secret! In a duet 25 pairs: [for player 0, for player 1],
//   revealed: 25 colours or null,
//   marks: for a duet, [cards that were neutral for player 0, the same for player 1],
//   turn: 0 or 1 (red or blue; in a duet: who gives the clue), turns (left in a duet),
//   clue: {word, number}, guesses (in this turn), left (guesses left, null: no limit),
//   last: what just happened, for telling everyone why: {why, side, word, colour, number, guesses, at, ended, board},
//     why: "right", or why the turn ended: "neutral", "wrong" (the other team's), "used" (no guesses left), "stop", "black",
//   winner: 0 (red, or the players) or 1 (blue, the board, or lost), why, shown (the key is open),
//   log: [what happened], past: [earlier states, for undo] }
import { shuffle } from "../../engine/ui.js";
import { checkClue, drawWords, SIZE } from "./deck.js";

export const TEAMS = ["red", "blue"];
export const SEATS = { normal: 2, solo: 1, duet: 2 };
export const ALL = "all"; // the number in a clue without a limit
export const STOP = "stop"; // a vote to end the guessing
const DUET_TURNS = 9;
const DUET_GREENS = 15;
const MAX_UNDO = 100;

const repeat = (value, times) => Array(times).fill(value);
const DUET_KEY = [
  ...repeat(["green", "green"], 3), ...repeat(["green", "neutral"], 5), ...repeat(["green", "black"], 1),
  ...repeat(["neutral", "green"], 5), ...repeat(["black", "green"], 1), ...repeat(["black", "black"], 1),
  ...repeat(["black", "neutral"], 1), ...repeat(["neutral", "black"], 1), ...repeat(["neutral", "neutral"], 7),
];

export function newGame(mode, seats, teams = {}) {
  const turn = mode === "normal" && Math.random() < 0.5 ? 1 : 0;
  return {
    id: Date.now().toString(36), n: 0, mode, phase: "seats",
    seats: Array.from({ length: SEATS[mode] }, (_, i) => seats[i] || null),
    teams: Object.fromEntries(Object.entries(teams).filter(([, side]) => mode === "normal" || (mode === "solo" && side === 0))),
    knows: [], votes: {}, agreed: null,
    words: drawWords(),
    keys: shuffle(mode === "duet" ? DUET_KEY
      : [...repeat(TEAMS[turn], 9), ...repeat(TEAMS[1 - turn], 8), ...repeat("neutral", 7), "black"]),
    revealed: repeat(null, SIZE), marks: [[], []],
    turn, turns: DUET_TURNS, clue: null, guesses: 0, left: null, last: null,
    winner: null, why: null, shown: false, log: [], past: [],
  };
}

/** Words a team still has to find. */
export const remaining = (st, team) => st.keys.filter((k, i) => k === TEAMS[team] && !st.revealed[i]).length;
export const greensLeft = (st) => DUET_GREENS - st.revealed.filter((c) => c === "green").length;
const greensOf = (st, side) => st.keys.filter((k, i) => k[side] === "green" && !st.revealed[i]).length;

/** The key as this leader sees it. Never give this to anyone else. */
export const keyFor = (st, side) => st.keys.map((k) => (st.mode === "duet" ? k[side] : k));

// ---------- every action can be undone ----------

const KEPT = ["phase", "revealed", "marks", "turn", "turns", "clue", "guesses", "left", "last", "winner", "why", "log"];
function remember(st, entry) {
  st.past.push(JSON.stringify(Object.fromEntries(KEPT.map((k) => [k, st[k]]))));
  if (st.past.length > MAX_UNDO) st.past.shift();
  st.log.push(entry);
  clearVotes(st);
  st.n++;
}
const clearVotes = (st) => Object.assign(st, { votes: {}, agreed: null });
export const canUndo = (st) => st.past.length > 0 && !st.shown; // not after everyone saw the key
export function undo(st) {
  if (!canUndo(st)) return false;
  Object.assign(st, JSON.parse(st.past.pop()));
  clearVotes(st);
  st.n++;
  return true;
}

// ---------- a turn ----------

export function begin(st) {
  if (st.phase !== "seats") return false;
  st.phase = "clue";
  st.n++;
  return true;
}

export function giveClue(st, side, text, number) {
  if (st.phase !== "clue" || side !== st.turn) return false;
  if (number !== ALL && !(Number.isInteger(number) && number >= 0 && number <= 9)) return false;
  const { word, error } = checkClue(text, st.words);
  if (error) return false;
  remember(st, { t: "clue", side, word, number });
  st.clue = { word, number };
  st.last = null;
  st.phase = "guessing";
  st.guesses = 0;
  st.left = st.mode === "duet" || number === ALL || number === 0 ? null : number + 1;
  return true;
}

export const canGuess = (st, i) => st.phase === "guessing" && Number.isInteger(i) && i >= 0 && i < SIZE
  && !st.revealed[i] && !(st.mode === "duet" && st.marks[st.turn].includes(i));

export function guess(st, i) {
  if (!canGuess(st, i)) return false;
  const colour = st.mode === "duet" ? st.keys[i][st.turn] : st.keys[i];
  remember(st, { t: "guess", side: st.turn, word: st.words[i], colour });
  st.guesses++;
  const own = colour === (st.mode === "duet" ? "green" : TEAMS[st.turn]);
  tell(st, own ? "right" : colour === "neutral" || colour === "black" ? colour : "wrong", { word: st.words[i], colour });
  if (st.mode === "duet") {
    if (colour === "neutral") { st.marks[st.turn].push(i); endTurn(st); return true; }
    st.revealed[i] = colour;
    if (colour === "black") over(st, 1, "black");
    else if (!greensLeft(st)) over(st, 0, "words");
    return true;
  }
  st.revealed[i] = colour;
  if (colour === "black") over(st, 1 - st.turn, "black");
  else if (!remaining(st, 0)) over(st, 0, "words");
  else if (!remaining(st, 1)) over(st, 1, "words");
  else if (!own) endTurn(st);
  else if (st.left !== null && --st.left === 0) { st.last.why = "used"; endTurn(st); }
  return true;
}

export const canStop = (st) => st.phase === "guessing" && st.guesses > 0;
export function stop(st) {
  if (!canStop(st)) return false;
  remember(st, { t: "stop", side: st.turn });
  tell(st, "stop");
  endTurn(st);
  return true;
}

// ---------- the team votes for the next card ----------

export const canChoose = (st, choice) => (choice === STOP ? canStop(st) : canGuess(st, choice));

/** One player's vote; null takes it back. The caller checks that this player may vote. */
export function vote(st, id, choice) {
  if (choice === null ? !(id in st.votes) : !canChoose(st, choice) || st.votes[id] === choice) return false;
  if (choice === null) delete st.votes[id]; else st.votes[id] = choice;
  return true;
}

/** Counts the votes of these players: what most of them want (more than half), and whether all do. */
export function tally(st, ids) {
  const counts = new Map();
  for (const id of ids) if (id in st.votes) counts.set(st.votes[id], (counts.get(st.votes[id]) || 0) + 1);
  const [choice, count] = [...counts].find(([, n]) => n * 2 > ids.length) || [null, 0];
  return { choice, all: choice !== null && count === ids.length };
}

export const play = (st, choice) => (choice === STOP ? stop(st) : guess(st, choice));

function tell(st, why, more) {
  st.last = { why, side: st.turn, number: st.clue.number, guesses: st.guesses, at: Date.now(), ended: false, ...more };
}

function endTurn(st) {
  st.last.ended = true;
  Object.assign(st, { phase: "clue", clue: null, guesses: 0, left: null });
  if (st.mode === "normal") st.turn = 1 - st.turn;
  else if (st.mode === "solo") {
    const blue = st.keys.map((_, i) => i).filter((i) => st.keys[i] === "blue" && !st.revealed[i]);
    const i = blue[Math.floor(Math.random() * blue.length)];
    st.revealed[i] = "blue";
    st.log.push({ t: "board", word: st.words[i] });
    st.last.board = st.words[i];
    if (blue.length === 1) over(st, 1, "words");
  } else {
    if (--st.turns === 0) { over(st, 1, "turns"); return; }
    if (greensOf(st, 1 - st.turn)) st.turn = 1 - st.turn; // someone without words left has no clue to give
  }
}

function over(st, winner, why) {
  Object.assign(st, { phase: "over", winner, why });
}
