// مكتوب عالجبين - the rules, and the big screen.
//
//   (teams >) ready > play > review > ready ... > end
//
// The word is only on the phone on the forehead: whoever guesses can see the big screen, so it must not be there.
import strings from "../../strings.js";
import { ask, el, store } from "../../engine/ui.js";
import { about, deal, isCategory, offer, remember } from "./deck.js";
import { catName, wordList } from "./parts.js";
import * as sound from "./sound.js";

const S = strings.forehead;
const SETTINGS = "forehead-set";
const TIMES = [30, 60, 90], TURNS = [1, 2, 3];
const TEAMS_FROM = 4; // players
const PUT = 5000;     // ms to put the phone on the forehead
const LATE = 1200;    // ms for the last word to arrive
const REVIEW = 20000, SORTING = 30000, GONE = 15000;

// st = {id, phase, time, rounds, order: [ids], names, teams: [[ids], [ids]] or null, ready: [ids], turns: [ids], turn,
//   offer: [categories], recent, cat, words, marks: [right or not], starts, ends, away (since when the guesser is gone),
//   scores: {id: words}}
let st = null;
let api = { players: () => [] };
let timer = null, ui = null, lastSec = null;

const live = () => api.players().filter((p) => !p.left && st.order.includes(p.id));
const online = (id) => live().some((p) => p.id === id && p.online);
const nameOf = (id) => (api.players().find((p) => p.id === id) || { name: st.names[id] || "؟" }).name;
const guesser = () => st.turns[st.turn];
const sideOf = (id) => (st.teams ? st.teams.findIndex((t) => t.includes(id)) : -1);
const rightNow = () => st.marks.filter(Boolean).length;
const total = (ids) => ids.reduce((n, id) => n + st.scores[id], 0);

/** Teams, or everyone alone, the best first: [{ids, score, team}]. */
function sides() {
  const list = st.teams ? st.teams.map((ids, team) => ({ ids, team, score: total(ids) })) : st.order.map((id) => ({ ids: [id], score: st.scores[id] }));
  return list.sort((a, b) => b.score - a.score);
}

// ---------- rules ----------

/** Everyone guesses equally often. In teams the smaller one goes round again, so both have the same number of turns. */
function begin() {
  if (st.teams) {
    const each = Math.max(...st.teams.map((t) => t.length)) * st.rounds;
    st.turns = Array.from({ length: each * 2 }, (_, i) => { const t = st.teams[i % 2]; return t[Math.floor(i / 2) % t.length]; });
  } else st.turns = Array.from({ length: st.rounds }, () => st.order).flat();
  st.turn = -1;
  nextTurn();
}

function nextTurn() {
  // The first game starts before there is a big screen to ask who is here: api.root.
  do st.turn++; while (st.turn < st.turns.length && api.root && !live().some((p) => p.id === guesser()));
  if (st.turn >= st.turns.length) { finish(); return; }
  Object.assign(st, { phase: "ready", offer: offer(st.recent), cat: null, words: [], marks: [], ends: 0, away: 0 });
}

/** Who guesses after this turn, or undefined after the last one. */
const nextGuesser = () => st.turns.slice(st.turn + 1).find((id) => live().some((p) => p.id === id));
/** Who gets the points of this turn. */
const earner = () => (st.teams ? S.teams[sideOf(guesser())].name : nameOf(guesser()));

function play(cat) {
  const starts = Date.now() + PUT;
  st.recent.push(cat);
  Object.assign(st, { phase: "play", cat, words: deal(cat), marks: [], starts, ends: starts + st.time * 1000 });
}

function review() {
  if (st.marks.length < st.words.length) st.marks.push(false); // the word that was still on the phone
  remember(st.cat, st.words.slice(0, st.marks.length));
  Object.assign(st, { phase: "review", ends: Date.now() + REVIEW });
  sound.over();
}

function count() {
  st.scores[guesser()] += rightNow();
  nextTurn();
}

function finish() {
  Object.assign(st, { phase: "end", ends: 0 });
  sound.win();
}

function tick() {
  if (!st || !api.root || !api.root.isConnected) { clearInterval(timer); timer = null; return; }
  const now = Date.now();
  if (st.phase === "teams" && now >= st.ends) { begin(); api.refresh(); return; }
  if (st.phase === "play" && now >= st.ends + LATE) { review(); api.refresh(); return; }
  if (st.phase === "review" && now >= st.ends) { count(); api.refresh(); return; }
  if (st.phase === "ready") { // a phone that is gone doesn't hold up the others
    if (online(guesser())) st.away = 0;
    else if (!st.away) st.away = now;
    else if (now - st.away > GONE) { nextTurn(); api.refresh(); return; }
  }
  showTime();
}

const game = {
  id: "forehead",
  minPlayers: 2,
  settings: loadSettings(),
  get state() { return st; },
  spot: () => [guesser()],

  onStart(players, settings) {
    const ids = players.map((p) => p.id), inTeams = settings.teams && ids.length >= TEAMS_FROM;
    st = {
      id: Date.now().toString(36), time: settings.time, rounds: settings.rounds, order: ids,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])), scores: Object.fromEntries(ids.map((id) => [id, 0])),
      teams: inTeams ? [ids.filter((_, i) => i % 2 === 0), ids.filter((_, i) => i % 2)] : null,
      ready: [], turns: [], turn: 0, recent: [], offer: [], cat: null, words: [], marks: [], starts: 0, ends: 0, away: 0,
    };
    if (inTeams) Object.assign(st, { phase: "teams", ends: Date.now() + SORTING });
    else begin();
    return undefined;
  },

  fit(n) { game.settings.rounds = n <= 5 ? 2 : 1; },

  result: (early) => (st && (st.phase === "end" || (early && total(st.order))) ? { id: st.id, sides: sides().map(({ ids, score }) => ({ ids, score })) } : null),

  onMessage(id, m) {
    if (!st || !m || m.id !== st.id) return false;
    if (st.phase === "teams") {
      if (m.t === "side" && (m.i === 0 || m.i === 1) && sideOf(id) !== m.i && st.teams[1 - m.i].length > 1) {
        st.teams = st.teams.map((t, i) => (i === m.i ? [...t, id] : t.filter((x) => x !== id)));
        return true;
      }
      if (m.t !== "ready" || st.ready.includes(id)) return false;
      st.ready.push(id);
      if (live().filter((p) => p.online).every((p) => st.ready.includes(p.id))) begin();
      return true;
    }
    if (m.turn !== st.turn || id !== guesser()) return false;
    if (st.phase === "ready" && m.t === "go" && isCategory(m.cat) && st.offer.includes(m.cat)) { play(m.cat); return true; }
    if (st.phase === "play" && m.t === "mark" && typeof m.ok === "boolean") {
      if (m.n !== st.marks.length || m.n >= st.words.length || Date.now() < st.starts - 300) return false;
      st.marks.push(m.ok);
      (m.ok ? sound.right : sound.pass)();
      return true;
    }
    if (st.phase === "play" && m.t === "stop") { st.ends = Math.min(st.ends, Date.now()); return true; } // a bot, see bot.js
    if (st.phase === "review" && m.t === "fix" && Number.isInteger(m.n) && m.n >= 0 && m.n < st.marks.length) {
      st.marks[m.n] = !st.marks[m.n];
      st.ends = Date.now() + REVIEW;
      return true;
    }
    if (st.phase === "review" && m.t === "next") { count(); return true; }
    return false;
  },

  viewFor(id) {
    const side = sideOf(id), v = { id: st.id, phase: st.phase, turn: st.turn, team: st.teams && S.teams[side] };
    if (st.phase === "teams") return { ...v, team: null, side, ready: st.ready.includes(id), teams: st.teams.map((t, i) => ({ ...S.teams[i], who: t.map(nameOf) })) };
    if (st.phase === "end") {
      const list = sides(), mine = list.find((s) => s.ids.includes(id));
      return { ...v, score: mine.score, place: list.filter((s) => s.score > mine.score).length + 1 };
    }
    const who = guesser(), me = id === who;
    Object.assign(v, { me, name: nameOf(who), help: !st.teams || sideOf(who) === side, right: rightNow() });
    if (st.phase === "ready") return { ...v, offer: me ? st.offer.map(about) : null, next: st.turns[st.turn + 1] === id };
    v.cat = about(st.cat);
    // While it runs, the words go to the phone on the forehead only.
    if (st.phase === "play") return me ? { ...v, words: st.words, marks: st.marks, starts: st.starts, ends: st.ends } : v;
    return { ...v, words: st.words.slice(0, st.marks.length), marks: st.marks, next: nextGuesser() && nameOf(nextGuesser()), nextMe: nextGuesser() === id };
  },

  save: () => st,
  restore(data, hostSide) {
    if (!data || !Array.isArray(data.order) || !data.scores) return false;
    st = data;
    api = hostSide;
    return true;
  },

  settingsView(settings) {
    const save = () => store.set(SETTINGS, settings);
    const choice = (label, key, values, text) => el("label.field", label,
      el("select", { value: String(settings[key]), onchange: (e) => { settings[key] = Number(e.target.value); save(); } },
        values.map((n) => el("option", { value: String(n) }, text(n)))));
    return el("div.hbSettings",
      choice(S.play, "teams", [1, 0], (n) => (n ? S.inTeams : S.alone)),
      choice(S.time, "time", TIMES, S.seconds), choice(S.each, "rounds", TURNS, S.times));
  },

  hostView(state, hostSide) {
    api = hostSide;
    draw();
    if (!timer) timer = setInterval(tick, 200);
  },
};

function loadSettings() {
  const saved = store.get(SETTINGS) || {};
  const one = (key, values, other) => (values.includes(saved[key]) ? saved[key] : other);
  return { teams: one("teams", [0, 1], 1), time: one("time", TIMES, 60), rounds: one("rounds", TURNS, 2) };
}

// ---------- big screen ----------

const big = () => el("h1.hbName", el("bdi", nameOf(guesser())));

const STAGES = {
  teams: () => [el("h2", S.pickTeams), el("div.hbSides", st.teams.map((t, i) => el("section", { class: "hbSide", style: `--team:${S.teams[i].colour}` },
    el("h2", S.teams[i].name), t.map((id) => el("p", el("bdi", nameOf(id)), st.ready.includes(id) ? " ✓" : ""))))),
  ui.clock],
  ready: () => [el("h2", S.turnOf), big(), el("p.hbLine", S.picking),
    el("div.hbSteps", S.steps.map(([icon, text]) => el("div", el("b", icon), text)))],
  play: () => [el("h2", S.lookAt, " ", el("bdi", nameOf(guesser()))), ui.clock,
    el("p.hbLine", el("b", catName(about(st.cat)))), el("p.hbLine", about(st.cat).act ? S.actRule : S.talkRule),
    el("p.hbCount", `✓ ${rightNow()}`)],
  review: () => [el("h2", S.timeUp, " ", el("bdi", nameOf(guesser())), ":"), el("h1.hbName", S.got(rightNow())),
    el("p.hbLine", [rightNow() > 0 && el("bdi", S.pointsTo(rightNow(), earner())), nextGuesser() && el("span", S.nextIs, " ", el("bdi", nameOf(nextGuesser())))].filter(Boolean).flatMap((x, i) => (i ? [" · ", x] : [x]))),
    wordList(st.words, st.marks)],
  end: () => {
    const [first, second] = sides();
    return [el("h1.hbName", first.score === second.score ? S.tie : S.winner(first.ids.length > 1 || st.teams ? S.teams[first.team].name : nameOf(first.ids[0]))),
      el("div.row.center", el("button.go.huge", { onclick: api.start }, S.again), el("button.huge", { onclick: api.toLobby }, strings.common.toLobby))];
  },
};

function board() {
  return el("aside.hbScores", el("h3", S.score), sides().map(({ ids, score, team }) => el("div", { style: `--team:${team == null ? "var(--line)" : S.teams[team].colour}` },
    el("span", team == null ? el("bdi", nameOf(ids[0])) : S.teams[team].name), el("b", String(score)))),
  st.phase !== "end" && el("p", S.turnNo(st.turn + 1, st.turns.length)));
}

function draw() {
  if (!ui || ui.root !== api.root || !api.root.contains(ui.stage)) {
    ui = { root: api.root, stage: el("div.hbStage"), side: el("div.hbSideBar"), clock: el("div.hbClock"), key: "" };
    api.root.replaceChildren(el("div.hbGame", ui.stage, ui.side));
  }
  const key = JSON.stringify([st, api.players().map((p) => [p.name, p.online, p.left])]);
  if (key !== ui.key) {
    ui.key = key;
    ui.stage.className = `hbStage ${st.phase}`;
    ui.stage.replaceChildren(...STAGES[st.phase]());
    ui.side.replaceChildren(...[st.phase !== "teams" && board(),
      st.phase === "ready" && el("button", { onclick: () => { if (st.phase === "ready") { nextTurn(); api.refresh(); } } }, S.skipTurn),
      st.phase !== "end" && el("button", { onclick: async () => {
        if (!await ask(S.confirmEnd) || st.phase === "end") return;
        if (["play", "review"].includes(st.phase)) st.scores[guesser()] += rightNow(); // the points so far count
        finish();
        api.refresh();
      } }, S.end)].filter(Boolean));
  }
  showTime();
}

function showTime() {
  if (!ui || !st.ends) return;
  const wait = st.phase === "play" && Date.now() < st.starts;
  const sec = Math.max(0, Math.ceil(((wait ? st.starts : st.ends) - Date.now()) / 1000));
  if (sec === lastSec) return;
  lastSec = sec;
  ui.clock.textContent = sec;
  ui.clock.classList.toggle("low", !wait && sec <= 10);
  if (st.phase === "play" && (wait || sec <= 5) && sec > 0) sound.tick();
}

document.addEventListener("click", sound.wake);
document.addEventListener("keydown", sound.wake);

export default game;
