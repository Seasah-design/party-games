// ارسم وخمّن - the rules. Runs on the big screen only and draws nothing: host.js
// does that. The whole state is plain JSON, so it can be saved and restored.
import strings from "../../strings.js";
import { pick, store } from "../../engine/ui.js";
import { squareColor, squareKind } from "./board.js";
import { takeWord } from "./deck.js";
import { AWARDS, GUESSED, NOBODY, TWISTS } from "./fun.js";
import { play } from "./sound.js";
import { key, same } from "../tayar/rules.js"; // comparing words without ال, hamza, ة and small typing mistakes

const S = strings.draw;
const EASIER_CHANCE = 0.15;
const ROLL_TIME = 1000;   // ms the die spins
const GRACE = 20000;      // after the time is up, before it counts as "nobody"
const AWARD_TIME = 8000;  // each award stays this long
const MIN_DRAWINGS = 2;   // to get a drawing award
const MIN_FOR_TEAMS = 4;  // two teams of two; fewer people play alone
const BEST = "party-draw-best"; // {board length: fewest turns}, for two people playing together

export const TEAM_COLORS = [
  "#ef3b84", "#2e8bff", "#1fbf66", "#ff7a1a", "#8a4bff", "#00b3b3", "#ffc629", "#a0522d", "#ff66c4", "#5ad1ff",
  "#9acd32", "#c0c0c0", "#e0262b", "#1b3fa8", "#0b6b45", "#ffd9a0", "#c9a7ff", "#7a1f3d", "#6b7280", "#f5f5f5",
];

// st = {
//   id, phase, no (turn counter), solo, few (too few for teams), length, seconds,
//   players: [{id, name, team, color, turns, drawn, ok, guessed, best, skips, hints}],
//   teams: [{name, color, pos}], turn (index in teams), drawer (player id),
//   roll, prev, slip (stepping back), cat, level, word, note, twist, asked (the hint was opened),
//   pad (drawing on the phone), end, time, over (time is up), left, secs,
//   ok, text, extra, lost (the guesser stepped back too), winner (index in teams), awards, shown,
//   together (two people against the board: everyone must arrive), best (fewest turns before), record }
// phase: pick > roll > rolling > moving > card > draw > who > result > ... > award > won
let st = null;
let before = null; // the previous game: people keep their team or colour
let api = null;

export const current = () => st;
export function stop() { before = st; st = null; }
export const player = (id) => st.players.find((p) => p.id === id);
export const members = (team) => st.players.filter((p) => p.team === team);

// Connection state comes from the engine each time, it is not part of the game.
const people = () => new Map(api.players().map((p) => [p.id, p]));
export const isOnline = (id) => { const p = people().get(id); return !!p && p.online; };
/** In another place, without a view of the big screen. */
export const isFar = (id) => { const p = people().get(id); return !!p && !!p.far && p.online; };
const hasLeft = (id) => { const p = people().get(id); return !p || p.left; };
export const here = () => st.players.filter((p) => !hasLeft(p.id));

/** Runs `step` after a pause, unless the game has moved on in the meantime. */
function later(ms, step) {
  const { no, phase, shown } = st, game = st;
  setTimeout(() => {
    if (st !== game || st.no !== no || st.phase !== phase || st.shown !== shown) return;
    step();
    api.refresh();
  }, ms);
}

// ---------- choosing teams or colours ----------

export function newGame(players, settings, hostApi) {
  api = hostApi;
  before = st || before;
  const few = !settings.solo && players.length < MIN_FOR_TEAMS;
  const solo = settings.solo || few;
  st = {
    id: Date.now().toString(36), phase: "pick", no: 0, shown: 0, winner: null,
    solo, few, together: settings.together, length: settings.length, seconds: settings.seconds,
    players: [],
    teams: solo ? [] : settings.teams.map((t) => ({ name: t.name, color: t.color, pos: 0 })),
  };
  for (const p of players) {
    addPlayer(p);
    const old = before && before.solo === st.solo && before.players.find((o) => o.id === p.id);
    if (old && !st.solo && st.teams[old.team]) player(p.id).team = old.team;
    if (old && st.solo && !colorTaken(old.color, p.id)) player(p.id).color = old.color;
  }
  return st;
}

export function restore(saved, hostApi) {
  api = hostApi;
  st = saved;
  if (st.phase === "rolling") st.phase = "roll";
  else if (st.phase === "moving") {
    const team = st.teams[st.turn];
    if (squareKind(team.pos, st.length) === "back") team.pos--;
    land();
  }
  else if (["draw", "who"].includes(st.phase)) { st.phase = "card"; player(st.drawer).turns--; }
  else if (st.phase === "award") later(AWARD_TIME, nextAward);
  return st;
}

/** Also for people who join while the game is running. */
export function addPlayer({ id, name }) {
  const p = { id, name, team: 0, color: null, turns: 0, drawn: 0, ok: 0, guessed: 0, best: null, skips: 0, hints: 0 };
  if (st.solo) {
    p.color = freeColor();
    p.team = st.teams.length;
    if (st.phase !== "pick") st.teams.push({ name, color: p.color, pos: Math.min(...st.teams.map((t) => t.pos)) });
  } else {
    const sizes = st.teams.map((_, i) => members(i).filter((m) => !hasLeft(m.id)).length);
    p.team = sizes.indexOf(Math.min(...sizes));
    p.turns = Math.min(...members(p.team).map((m) => m.turns), Infinity);
    if (p.turns === Infinity) p.turns = 0;
  }
  st.players.push(p);
}

const freeColor = () => TEAM_COLORS.find((c) => !st.players.some((p) => p.color === c && !hasLeft(p.id)));

/** The host taps a name: next team, or next free colour. */
export function moveOn(id) {
  const p = player(id);
  if (st.solo) {
    const from = TEAM_COLORS.indexOf(p.color);
    const next = TEAM_COLORS.map((_, i) => TEAM_COLORS[(from + 1 + i) % TEAM_COLORS.length]);
    p.color = next.find((c) => c === p.color || !colorTaken(c, id));
  } else p.team = (p.team + 1) % st.teams.length;
}

export const colorTaken = (color, id) => st.players.some((p) => p.id !== id && p.color === color && !hasLeft(p.id));

/** A text if the game can't begin yet. */
export function notReady() {
  if (st.solo) return here().length < 2 ? S.soloNeeds : "";
  return st.teams.some((_, i) => members(i).filter((p) => !hasLeft(p.id)).length < 2) ? S.teamNeeds : "";
}

/** Two people alone can play together or against each other. */
export const isPair = () => st.solo && here().length === 2;

function begin() {
  if (notReady()) return;
  st.together = isPair() && st.together;
  st.best = st.together ? (store.get(BEST) || {})[st.length] || null : null;
  st.players = here();
  if (st.solo) {
    st.teams = st.players.map((p) => ({ name: p.name, color: p.color, pos: 0 }));
    st.players.forEach((p, i) => { p.team = i; });
  }
  startTurn(0);
}

// ---------- a turn ----------

/** Who has drawn least, so that everyone in the team takes turns. */
function chooseDrawer(except) {
  const all = st.together ? st.players : members(st.turn);
  const able = all.filter((p) => isOnline(p.id) && p.id !== except);
  const from = able.length ? able : all;
  return from.reduce((a, b) => (b.turns < a.turns ? b : a)).id;
}

function startTurn(team, drawer) {
  st.turn = team;
  st.no++;
  Object.assign(st, {
    phase: "roll", drawer: drawer || chooseDrawer(), roll: st.roll || 6, word: "", note: "", twist: null, asked: false, slip: false,
    pad: "", over: false, ok: null, text: "", extra: false, lost: false, up: false,
  });
}

// Playing together: people take turns drawing until every piece is at the finish.
// Someone whose piece is already there draws for a piece that is still on its way.
const isHome = (team) => st.teams[team].pos === st.length - 1;
const onTheWay = () => st.players.filter((p) => !isHome(p.team) && !hasLeft(p.id));

function drawsNext() {
  const last = st.players.findIndex((p) => p.id === st.drawer);
  const order = st.players.map((_, i) => st.players[(last + 1 + i) % st.players.length]);
  return order.find((p) => isOnline(p.id)) || order[0];
}

function nextTogether() {
  const drawer = drawsNext();
  const open = onTheWay();
  startTurn(open.includes(drawer) ? drawer.team : open[0].team, drawer.id);
}

/** The next team. Without the ones where nobody is connected, unless that goes for all of them. */
function nextTeam() {
  const count = st.teams.length;
  for (let i = 1; i <= count; i++) {
    const team = (st.turn + i) % count;
    if (members(team).some((p) => isOnline(p.id))) return team;
  }
  return (st.turn + 1) % count;
}

function nextTurn() {
  if (st.together) nextTogether(); else startTurn(nextTeam());
}

/** For the result: who plays next, or "" when the game is over. */
export function nextName() {
  if (st.winner != null || (st.together && !onTheWay().length)) return "";
  return st.together ? drawsNext().name : st.teams[nextTeam()].name;
}

function roll() {
  if (!isOnline(st.drawer)) st.drawer = chooseDrawer();
  st.roll = 1 + Math.floor(Math.random() * 6);
  st.phase = "rolling";
  play.roll();
  later(ROLL_TIME, () => {
    const team = st.teams[st.turn];
    st.prev = team.pos;
    st.phase = "moving";
    const target = Math.min(st.length - 1, team.pos + st.roll);
    const step = () => {
      if (team.pos >= target) {
        if (squareKind(target, st.length) !== "back") { land(); return; }
        st.slip = true;
        play.slip();
        later(1100, () => { team.pos--; play.step(); later(600, land); });
        return;
      }
      team.pos++;
      play.step();
      later(230, step);
    };
    later(400, step);
  });
}

function land() {
  const { pos } = st.teams[st.turn];
  const kind = squareKind(pos, st.length);
  const easier = Math.random() < EASIER_CHANCE ? 1 : 0;
  st.cat = squareColor(pos, st.length);
  st.wanted = kind === "finish" ? 2 : kind === "hard" ? 3 : Math.max(1, Math.ceil(st.roll / 2) - easier);
  st.twist = kind === "challenge" ? Math.floor(Math.random() * TWISTS.length) : null;
  newWord();
  st.phase = "card";
  play.card();
}

function newWord() {
  const { word, note, level } = takeWord(st.cat, st.wanted);
  Object.assign(st, { word, note, level, asked: false });
}

function start(wanted, isHost) { // pad: "phone", "here" (on the big screen) or "" (a real board)
  const pad = wanted || (!st.players.some((p) => isFar(p.id)) ? "" : isHost ? "here" : "phone"); // nobody far away can see a real board
  const p = player(st.drawer);
  p.turns++;
  const half = st.twist != null && TWISTS[st.twist].half;
  Object.assign(st, { phase: "draw", pad, time: half ? Math.round(st.seconds / 2) : st.seconds, over: false });
  st.end = Date.now() + st.time * 1000;
  play.start();
}

/** host.js calls this a few times each second. */
export function tick() {
  if (!st || st.phase !== "draw") return;
  const left = st.end - Date.now();
  if (left <= 0 && !st.over) { st.over = true; play.buzz(); api.refresh(); }
  if (left <= -GRACE) { finish(null); api.refresh(); }
}

/** Who can have guessed it: the rest of the team, or everyone when playing alone. */
export const guessers = () => here().filter((p) => p.id !== st.drawer && (st.solo || p.team === st.turn));

function guessed() {
  st.left = st.end - Date.now();
  st.secs = Math.min(st.time, Math.max(1, Math.round(st.time - st.left / 1000)));
  const list = guessers();
  if (list.length === 1) finish(list[0].id);
  else st.phase = "who";
}

/** Whether this player, who is far away, may type a guess now. */
export const mayType = (id) => st.phase === "draw" && !st.over && isFar(id) && guessers().some((p) => p.id === id);

/** A typed or spoken guess. It may be a short sentence with the word in it, but not a list of words. */
export function isRight(text) {
  const word = key(st.word), size = word.split(" ").length, said = key(text).split(" ");
  if (said.length > size + 2) return false;
  return said.some((_, i) => i + size <= said.length && same(said.slice(i, i + size).join(" "), word));
}

/** The far-away player got it: nobody has to say who it was. */
export function typedRight(id) {
  st.left = st.end - Date.now();
  st.secs = Math.min(st.time, Math.max(1, Math.round(st.time - st.left / 1000)));
  finish(id);
}

function finish(guesserId) {
  const team = st.teams[st.turn];
  const drawer = player(st.drawer);
  const guesser = guesserId && player(guesserId);
  drawer.drawn++;
  st.ok = !!guesser;
  st.phase = "result";
  st.text = pick(guesser ? GUESSED : NOBODY);
  st.guesser = guesser ? guesser.name : null;
  if (guesser) {
    drawer.ok++;
    guesser.guessed++;
    guesser.best = guesser.best == null ? st.secs : Math.min(guesser.best, st.secs);
    play.win();
    if (st.solo && guesser.team !== st.turn) {
      const g = st.teams[guesser.team];
      const was = g.pos;
      g.pos = Math.max(g.pos, Math.min(st.length - 2, g.pos + 1));
      st.up = g.pos > was;
    }
    if (team.pos === st.length - 1) { if (!st.together) st.winner = st.turn; }
    else if (st.twist != null && team.pos < st.length - 2) { team.pos++; st.extra = true; }
    return;
  }
  if (!st.over) play.buzz();
  // With only two people the guesser loses a step as well. Otherwise staying silent would pay.
  if (st.together || isPair()) {
    st.teams.forEach((t, i) => {
      if (i !== st.turn && t.pos > 0 && !isHome(i)) { t.pos--; st.lost = true; }
    });
  }
  const back = () => { if (team.pos > st.prev) { team.pos--; later(160, back); } };
  later(700, back);
}

function next() {
  if (!st.ok) st.teams[st.turn].pos = st.prev; // in case it was still walking back
  if (st.together && !onTheWay().length) {
    st.winner = st.turn;
    st.record = !st.best || st.no < st.best;
    if (st.record) store.set(BEST, { ...store.get(BEST), [st.length]: st.no });
  }
  if (st.winner == null) { nextTurn(); return; }
  st.awards = awards();
  st.shown = -1;
  nextAward();
}

// ---------- the end ----------

function nextAward() {
  st.shown++;
  st.phase = st.shown < st.awards.length ? "award" : "won";
  if (st.phase === "award") { play.award(); later(AWARD_TIME, nextAward); } else play.win();
}

const duration = (n) => (n === 1 ? "ثانية" : n === 2 ? "ثانيتين" : n <= 10 ? `${n} ثواني` : `${n} ثانية`);

export function awards() {
  const result = [];
  // Gives the award to whoever has the highest score; a tie is decided at random.
  const give = (id, list, score) => {
    if (!list.length) return null;
    const top = Math.max(...list.map(score));
    const winner = pick(list.filter((p) => score(p) === top));
    result.push({ id, player: winner.id, name: winner.name, title: AWARDS[id].title, line: pick(AWARDS[id].lines).replace("{n}", duration(winner.best)) });
    return winner;
  };
  // The best and the worst of the same thing are never the same person, and
  // there is no worst when everyone did equally well.
  const pair = (best, worst, list, score) => {
    const first = give(best, list.filter((p) => score(p) > 0), score);
    give(worst, list.filter((p) => p !== first && (first ? score(p) < score(first) : true)), (p) => -score(p));
  };
  const all = here();
  pair("bestDrawer", "worstDrawer", all.filter((p) => p.drawn >= MIN_DRAWINGS), (p) => p.ok / p.drawn);
  if (all.some((p) => p.guessed)) pair("bestGuesser", "worstGuesser", all, (p) => p.guessed);
  give("fastest", all.filter((p) => p.best != null), (p) => -p.best);
  give("skips", all.filter((p) => p.skips), (p) => p.skips);
  give("hints", all.filter((p) => p.hints), (p) => p.hints);
  const order = Object.keys(AWARDS);
  return result.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

// ---------- what people may do ----------

/**
 * Someone pressed a button. `by` is a player's id, or null for the big screen,
 * which may do everything. Returns true if it was allowed.
 */
export function act(msg, by) {
  const isHost = by === null;
  const drawer = isHost || by === st.drawer;
  const me = isHost ? null : player(by);
  const inTeam = isHost || (me && me.team === st.turn);
  switch (`${st.phase} ${msg.t}`) {
    case "pick begin": if (!isHost) return false; begin(); return true;
    case "pick together": if (!isHost) return false; st.together = msg.on; return true;
    case "pick team":
      if (isHost || st.solo || !Number.isInteger(msg.team) || !st.teams[msg.team]) return false;
      me.team = msg.team;
      return true;
    case "pick color":
      if (isHost || !st.solo || !TEAM_COLORS.includes(msg.color) || colorTaken(msg.color, by)) return false;
      me.color = msg.color;
      return true;
    case "roll roll": if (!inTeam && !drawer) return false; roll(); return true;
    case "card skip":
      if (!drawer) return false;
      player(st.drawer).skips++;
      newWord();
      return true;
    case "card hint": case "draw hint":
      if (!drawer) return false;
      player(st.drawer).hints++;
      st.asked = true;
      return true;
    case "card other": if (!isHost) return false; st.drawer = chooseDrawer(st.drawer); newWord(); return true;
    case "card start": if (!drawer) return false; start(msg.pad === true ? "phone" : isHost && msg.here ? "here" : "", isHost); return true;
    case "draw yes": if (!drawer) return false; guessed(); return true;
    case "draw no": case "who no": if (!drawer) return false; finish(null); return true;
    case "who back":
      if (!drawer) return false;
      st.phase = "draw";
      st.end = Date.now() + st.left;
      return true;
    case "who guess":
      if (!drawer || !guessers().some((p) => p.id === msg.id)) return false;
      finish(msg.id);
      return true;
    case "result next": if (!drawer) return false; next(); return true;
    case "award next": if (!isHost) return false; nextAward(); return true;
    default: return false;
  }
}
