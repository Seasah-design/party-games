// نشر الغسيل - the rules, and the big screen.
//
//   intro > write > show (one answer at a time) > vote > result > intro ... > final
//
// Everybody answers the same short question; now and then it is about somebody in the room ("named"). Who wrote what
// stays on the big screen's computer until the result: only viewFor() decides what a phone gets.
// One vote is one point, nothing else counts, so that everybody can see why somebody won.
import strings from "../../strings.js";
import { el, pick, shuffle, store } from "../../engine/ui.js";
import { ASK, NAMED } from "./questions.js";
import { sounds, wake } from "./sound.js";

const S = strings.laundry;
const MAX = 12, MAX_TEXT = 45;
const INTRO = 5000, VOTE = 30000, RESULT = 60000, SHOW = 5500;
const ROUNDS = [3, 6, 9], TIMES = [45, 60, 90];
const ORDER = ["ask", "ask", "named"];
const READY = 3; // how many ready answers a phone offers
const SETTINGS = "laundry-set", USED = "laundry-used";
const DECKS = { ask: ASK, named: NAMED };
const COLORS = ["#ff7eb0", "#6db8ff", "#6fd08a", "#ff9d5c", "#a994ff", "#4fd0dd", "#ffd166", "#b5d96b", "#e58cf0", "#8fa8ff", "#d9b38c", "#b8c2d0"];
const LAUGH_GAP = 120; // ms between two laughs of one phone
// Control characters, invisible characters and direction overrides: never in an answer.
const JUNK = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

// st = {id, phase, round, rounds, time (s), kind, ends, total, paused (ms left while paused, else 0),
//   order: [player ids], names, colors, scores, about: [players who had a "named" round],
//   q (the question), name (who it is about, or ""),
//   cards: [{by: player id, text, idea: true if the game wrote it, laughs}],
//   ready: [players who are done with the result],
//   at (the card being shown), votes: {id: card}, res: null | {who: [[ids of the voters] per card], best: [cards], pts: {id: points}},
//   hall: [{q, name, text, by, votes, laughs}]}
let st = null;
let api = { players: () => [] };

// ---------- players ----------

const live = () => api.players().filter((p) => !p.left && st.order.includes(p.id));
const online = () => live().filter((p) => p.online);
const isOn = (id) => online().some((p) => p.id === id);
const nameOf = (id) => (api.players().find((p) => p.id === id) || { name: st.names[id] || "؟" }).name;
const left = () => (st.paused ? st.paused : Math.max(0, st.ends - Date.now()));

// ---------- rules ----------

function enter(phase, ms) {
  Object.assign(st, { phase, total: ms, ends: ms ? Date.now() + ms : 0, paused: 0 });
}

/** A new question. This browser remembers the old ones until all of them have been used. */
function draw(kind) {
  const all = DECKS[kind].map(([q]) => q), saved = store.get(USED) || {};
  let used = Array.isArray(saved[kind]) ? saved[kind] : [];
  let fresh = all.filter((q) => !used.includes(q));
  if (!fresh.length) { used = []; fresh = all; }
  const q = pick(fresh);
  store.set(USED, { ...saved, [kind]: [...used, q] });
  return q;
}

/** The answers that come with this question and that nobody has used yet; every player starts at another one. */
function readyFor(id) {
  const [, ...all] = DECKS[st.kind].find(([q]) => q === st.q) || [""];
  const from = st.order.indexOf(id) * 2 % (all.length || 1);
  return [...all.slice(from), ...all.slice(0, from)].filter((a) => !st.cards.some((c) => c.text === a)).slice(0, READY);
}

const card = (by) => ({ by, text: "", idea: false, laughs: 0 });

function nextRound() {
  st.round++;
  if (st.round > st.rounds) { final(); return; }
  const kind = ORDER[(st.round - 1) % ORDER.length];
  const writers = shuffle(online().length >= 3 ? online().map((p) => p.id) : st.order);
  let name = "";
  if (kind === "named") {
    let pool = writers.filter((id) => !st.about.includes(id));
    if (!pool.length) { st.about = []; pool = writers; }
    st.about.push(pool[0]);
    name = nameOf(pool[0]);
  }
  Object.assign(st, { kind, q: draw(kind), name, cards: writers.map(card), at: 0, votes: {}, res: null, ready: [] });
  enter("intro", INTRO);
  sounds.round();
}

const startWrite = () => enter("write", st.time * 1000);
const mine = (id) => st.cards.find((c) => c.by === id);
const written = (id) => !mine(id) || !!mine(id).text;

/** The time is up: who wrote nothing has no sheet on the rope. */
function endWrite() {
  st.cards = shuffle(st.cards.filter((c) => c.text));
  if (!st.cards.length) { showResult(); return; }
  st.at = 0;
  showCard();
}

function showCard() {
  enter("show", SHOW);
  sounds.peg();
}

function afterCard() {
  if (st.at + 1 < st.cards.length) { st.at++; showCard(); return; }
  if (st.cards.length < 2) { showResult(); return; } // nothing to choose from
  enter("vote", VOTE);
  sounds.vote();
}

/** The cards this player may vote for: not their own. */
const choices = (id) => st.cards.map((_, i) => i).filter((i) => st.cards[i].by !== id);

function showResult() {
  const who = st.cards.map((_, i) => st.order.filter((id) => st.votes[id] === i));
  const most = Math.max(0, ...who.map((v) => v.length));
  const best = most ? who.flatMap((v, i) => (v.length === most ? [i] : [])) : [];
  const pts = {};
  st.cards.forEach((c, i) => { pts[c.by] = who[i].length; st.scores[c.by] += who[i].length; });
  for (const i of best) {
    const c = st.cards[i];
    st.hall.push({ q: st.q, name: st.name, text: c.text, by: nameOf(c.by), votes: most, laughs: c.laughs });
  }
  st.res = { who, best, pts };
  enter("result", RESULT);
  if (most) sounds.win();
}

function final() {
  st.hall.sort((a, b) => b.votes - a.votes || b.laughs - a.laughs);
  st.hall.splice(3);
  enter("final", 0);
  sounds.end();
}

const NEXT = { intro: startWrite, write: endWrite, show: afterCard, vote: showResult, result: nextRound };

function next() {
  st.ends = st.paused = 0;
  NEXT[st.phase]();
  api.refresh();
}

function togglePause() {
  if (!NEXT[st.phase]) return;
  if (st.paused) { const ms = st.paused; st.paused = 0; st.ends = Date.now() + ms; }
  else st.paused = Math.max(1000, st.ends - Date.now());
  api.refresh();
}

function clean(text) {
  if (typeof text !== "string") return "";
  return Array.from(text.slice(0, 300).replace(JUNK, "").replace(/\s+/g, " ").trim()).slice(0, MAX_TEXT).join("").trim();
}

// ---------- the clock ----------

let timer = null, lastSec = -1;

function tick() {
  if (!st || !api.root || !api.root.isConnected) { clearInterval(timer); timer = null; return; }
  if (!st.paused && NEXT[st.phase]) {
    // Everyone still here is done: no need to wait for the ones who left.
    const here = online().map((p) => p.id);
    const done = here.length && ((st.phase === "write" && here.every(written))
      || (st.phase === "vote" && here.every((id) => id in st.votes || !choices(id).length))
      || (st.phase === "result" && here.every((id) => st.ready.includes(id))));
    if (done || Date.now() >= st.ends) { next(); return; }
  }
  showTime();
}

const lastLaugh = {}; // player id -> time

const game = {
  id: "laundry",
  minPlayers: 3,
  maxPlayers: MAX,
  settings: loadSettings(),
  get state() { return st; },

  onStart(players, settings) {
    if (players.length > MAX) return S.tooMany;
    st = {
      id: Date.now().toString(36), round: 0, rounds: settings.rounds, time: settings.time, about: [], hall: [],
      order: players.map((p) => p.id),
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      colors: Object.fromEntries(players.map((p, i) => [p.id, COLORS[i % COLORS.length]])),
      scores: Object.fromEntries(players.map((p) => [p.id, 0])),
    };
    nextRound();
    return undefined;
  },

  /** Latecomers can vote at once, and write too while the others are still writing. */
  onJoin({ id, name }) {
    st.colors[id] = COLORS[st.order.length % COLORS.length];
    st.order.push(id);
    st.names[id] = name;
    st.scores[id] = 0;
    if (["intro", "write"].includes(st.phase)) st.cards.push(card(id));
  },

  /** For the ranking of the evening; a game stopped early keeps its points. */
  result: (stopped) => (st.phase === "final" || (stopped && Object.values(st.scores).some(Boolean))
    ? { id: st.id, sides: live().map((p) => ({ ids: [p.id], score: st.scores[p.id] })) } : null),

  /** A message from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    if (msg.id !== st.id || msg.r !== st.round || !st.order.includes(id)) return false; // too late
    if (msg.t === "text" || msg.t === "idea") {
      if (st.phase !== "write") return false;
      const c = mine(id);
      if (!c || c.text) return false;
      const text = msg.t === "idea" ? readyFor(id).find((a) => a === msg.v) : clean(msg.v);
      if (!text) return false;
      Object.assign(c, { text, idea: msg.t === "idea" });
      sounds.got();
      return true;
    }
    if (msg.t === "ready") {
      if (st.phase !== "result" || st.paused || st.ready.includes(id)) return false;
      st.ready.push(id);
      return true;
    }
    if (msg.t === "laugh") {
      if (st.phase !== "show" || st.paused || Date.now() - (lastLaugh[id] || 0) < LAUGH_GAP) return false;
      lastLaugh[id] = Date.now();
      st.cards[st.at].laughs++;
      laugh();
      return false; // only a picture that floats by: nothing to draw again or to send
    }
    if (msg.t === "vote") {
      if (st.phase !== "vote" || id in st.votes || !choices(id).includes(msg.v)) return false;
      st.votes[id] = msg.v;
      sounds.got();
      return true;
    }
    return false;
  },

  /** Everything this phone may know right now: who wrote what only with the result. */
  viewFor(id) {
    const { phase } = st;
    const view = { id: st.id, r: st.round, rounds: st.rounds, kind: st.kind, phase, score: st.scores[id], c: st.colors[id] };
    if (phase === "write" || phase === "show" || phase === "vote" || phase === "result") Object.assign(view, { q: st.q, name: st.name });
    if (st.paused) view.left = st.paused; else if (st.ends) view.ends = st.ends;
    if (phase === "write") Object.assign(view, { max: MAX_TEXT, mine: mine(id) ? mine(id).text : null, ideas: readyFor(id) });
    if (phase === "vote") {
      view.voted = id in st.votes;
      if (!view.voted) view.opts = choices(id).map((i) => ({ i, text: st.cards[i].text }));
    }
    if (phase === "result") {
      const i = st.cards.findIndex((c) => c.by === id);
      const show = (k) => ({ text: st.cards[k].text, by: nameOf(st.cards[k].by), votes: st.res.who[k].length });
      Object.assign(view, { ready: st.ready.includes(id), best: st.res.best.map(show), won: st.res.best.includes(i) });
      if (i >= 0) view.own = { text: st.cards[i].text, from: st.res.who[i].map(nameOf) };
    }
    if (phase === "final") Object.assign(view, { rank: place(id), first: winners() });
    return view;
  },

  // After a refresh of the big screen: the game waits, paused, for someone to press ▶.
  save: () => st,
  restore(data, hostSide) {
    if (!data || !Array.isArray(data.order) || !Array.isArray(data.cards) || !data.q || !data.scores || !Array.isArray(data.ready)) return false;
    st = data;
    api = hostSide;
    if (NEXT[st.phase] && !st.paused) st.paused = Math.max(5000, st.ends - Date.now());
    return true;
  },

  settingsView(settings) {
    const choice = (label, key, values, text) => el("label.field", label,
      el("select", { value: String(settings[key]), onchange: (e) => { settings[key] = Number(e.target.value); store.set(SETTINGS, settings); } },
        values.map((v) => el("option", { value: String(v) }, text(v)))));
    return el("div.laChoices", choice(S.rounds, "rounds", ROUNDS, String), choice(S.time, "time", TIMES, S.seconds));
  },

  hostView(state, hostSide) {
    api = hostSide;
    drawScreen();
    if (!timer) timer = setInterval(tick, 250);
  },
};

function loadSettings() {
  const saved = store.get(SETTINGS) || {};
  return { rounds: ROUNDS.includes(saved.rounds) ? saved.rounds : 6, time: TIMES.includes(saved.time) ? saved.time : 60 };
}

// ---------- big screen ----------

/** The question, with the name of whoever it is about. */
const question = ({ q, name }) => q.split(/(@)/).filter(Boolean).map((part) => (part === "@" ? el("bdi.laWho", name) : part));

let ui = null; // {root, stage, sky, key, clock, info, pauseButton}

const place = (id) => st.order.filter((x) => st.scores[x] > st.scores[id]).length + 1;
const ranked = () => [...st.order].sort((a, b) => st.scores[b] - st.scores[a]);
/** Everybody who shares the first place. */
const winners = () => (st.order.some((id) => st.scores[id]) ? ranked().filter((id) => place(id) === 1).map(nameOf) : []);
const chip = (id, done) => el(`div.laChip${done ? ".done" : ""}${isOn(id) ? "" : ".off"}`, el("i", { style: `background:${st.colors[id]}` }), el("bdi", nameOf(id)));
const chips = (done) => el("div.laChips", st.order.map((id) => chip(id, done(id))));
const said = () => el("div.laAsked", question(st));

const tag = (id, more = "") => el(`span.laTag${more}`, el("i", { style: `background:${st.colors[id]}` }), el("bdi", nameOf(id)));

/** All the answers on their ropes. */
function ropes(order) {
  const n = order.length, columns = n <= 3 ? n : n === 5 || n === 6 ? 3 : 4, rows = Math.ceil(n / columns);
  const lines = Array.from({ length: rows }, (_, r) => order.slice(r * columns, (r + 1) * columns));
  return el("div.laRopes", { style: `--rows:${rows};--columns:${columns}` }, lines.map((line) => el("div.laRope", line.map((i) => (
    el("div.laSheet", { style: `--tilt:${(i % 3) - 1}` },
      el("p", el("bdi", st.cards[i].text))))))));
}

const STAGES = {
  intro: () => {
    const [name, text] = S.kinds[st.kind];
    return [el("h3", S.roundOf(st.round, st.rounds)), el("h1.laTitle", name), el("h2", text), el("h3", S.votePoint)];
  },
  write: () => [said(), el("h2", S.writeNow), chips(written)],
  show: () => [said(), el("h3", S.cardOf(st.at + 1, st.cards.length)),
    el("div.laRopes.single", { style: "--rows:1;--columns:1" }, el("div.laRope",
      el("div.laSheet", { style: `--tilt:${(st.at % 3) - 1}` }, el("p", el("bdi", st.cards[st.at].text)))))],
  vote: () => [el("h2", S.voteNow), said(), ropes(st.cards.map((_, i) => i)), chips((id) => id in st.votes)],
  // Who wrote it, what, who voted for it, how many points that is; and next to it everybody's points so far.
  result: () => {
    if (!st.cards.length) return [el("h1.laTitle", S.emptyRope), chips((id) => st.ready.includes(id))];
    const { who, best } = st.res;
    const order = st.cards.map((_, i) => i).sort((a, b) => who[b].length - who[a].length);
    return [
      el("h1.laWon", best.length ? S.roundWon([...new Set(best.map((i) => nameOf(st.cards[i].by)))]) : S.noVotes), said(),
      el(`div.laResult${order.length > 6 ? ".many" : ""}`, { style: `--rows:${Math.max(order.length, 4)}` },
        el("div.laRows", order.map((i) => el(`div.laRow${best.includes(i) ? ".best" : ""}`,
          el("div.laWrote", tag(st.cards[i].by)),
          el("div.laText", el("p", el("bdi", st.cards[i].text)),
            who[i].length ? el("small", S.votedFor, who[i].map((id) => tag(id))) : el("small", S.nobody)),
          el("b.laPts", who[i].length ? S.plus(who[i].length) : "0")))),
        el("div.laSum", el("h3", S.sum), el("div.laRank", ranked().map((id) => el(place(id) === 1 && st.scores[id] ? "div.first" : "div", el("span", el("bdi", nameOf(id))), el("b", String(st.scores[id]))))))),
      chips((id) => st.ready.includes(id))];
  },
  final: () => {
    const list = ranked();
    return [el("h1.laTitle", winners().length ? S.winner(winners()) : S.noWinner), winners().length && el("h2", S.withVotes(st.scores[list[0]])),
      el("div.laFinal",
        el("div.laRank", list.map((id) => el(place(id) === 1 ? "div.first" : "div", el("b", String(place(id))), el("span", el("bdi", nameOf(id))), el("b", String(st.scores[id]))))),
        st.hall.length ? el("div.laHall", el("h3", S.hall), st.hall.map((h) => el("div.laSheet", el("small", question(h)), el("p", el("bdi", h.text)), el("small", el("bdi", h.by), " · ", S.votes(h.votes))))) : null),
      el("div.row", el("button.go.huge", { onclick: api.start }, S.newGame), el("button.huge", { onclick: api.toLobby }, strings.common.toLobby))];
  },
};

function drawScreen() {
  if (!ui || ui.root !== api.root || !api.root.contains(ui.stage)) {
    ui = { root: api.root, stage: el("div.laStage"), sky: el("div.laSky", { "aria-hidden": "true" }), info: el("span.laInfo"), clock: el("div.laClock") };
    const end = el("button", { title: S.end, "aria-label": S.end, onclick: () => {
      if (end.dataset.sure) { api.toLobby(); return; }
      end.dataset.sure = "1";
      end.title = S.endSure;
      setTimeout(() => { delete end.dataset.sure; end.title = S.end; }, 2500);
    } }, "✕");
    ui.pauseButton = el("button", { onclick: togglePause });
    ui.skipButton = el("button", { title: S.skip, "aria-label": S.skip, onclick: () => { if (NEXT[st.phase]) next(); } }, "⏭");
    api.root.replaceChildren(el("div.laGame", el("div.laTop", ui.info, ui.clock,
      el("div.laControls", ui.pauseButton, ui.skipButton,
        el("button", { title: S.fullscreen, "aria-label": S.fullscreen, onclick: () => {
          try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } catch (e) { /* not allowed here */ }
        } }, "⛶"), end)), ui.stage, ui.sky));
  }
  const timed = !!NEXT[st.phase];
  ui.info.textContent = st.phase === "result" ? S.pressNext : timed ? `${S.roundOf(st.round, st.rounds)} · ${S.kinds[st.kind][0]}` : "";
  ui.clock.hidden = ui.pauseButton.hidden = ui.skipButton.hidden = !timed;
  ui.pauseButton.textContent = st.paused ? "▶" : "⏸";
  ui.pauseButton.title = ui.pauseButton.ariaLabel = st.paused ? S.resume : S.pause;
  // A new moment is drawn from scratch; while writing and voting only the names change, or the sheets would drop in again.
  const people = JSON.stringify(st.order.map((id) => [nameOf(id), isOn(id), st.phase === "write" && written(id), id in st.votes, st.ready.includes(id)]));
  const key = JSON.stringify([st.id, st.round, st.phase, st.at, !!st.paused]);
  if (key !== ui.key) {
    ui.stage.replaceChildren(...STAGES[st.phase]().filter(Boolean), ...(st.paused ? [el("div.laPaused", S.paused)] : []));
  } else if (people !== ui.people) {
    const old = ui.stage.querySelector(".laChips");
    if (old) old.replaceWith(chips({ write: written, vote: (id) => id in st.votes }[st.phase] || ((id) => st.ready.includes(id))));
  }
  Object.assign(ui, { key, people });
  showTime();
}

function showTime() {
  if (!ui || ui.clock.hidden) return;
  const sec = Math.ceil(left() / 1000);
  ui.clock.textContent = sec;
  const hurry = ["write", "vote"].includes(st.phase) && sec <= 5;
  ui.clock.classList.toggle("low", hurry);
  if (sec !== lastSec && hurry && sec > 0 && !st.paused) sounds.tick();
  lastSec = sec;
}

function laugh() {
  if (!ui || ui.sky.childElementCount > 40) return;
  const face = el("span", { style: `left:${5 + Math.random() * 88}%`, onanimationend: () => face.remove() }, pick(["😂", "🤣", "😆"]));
  ui.sky.append(face);
  setTimeout(() => face.remove(), 3000); // also without animations
  sounds.laugh();
}

// ---------- keyboard: space pauses ----------

document.addEventListener("click", wake);
document.addEventListener("keydown", (e) => {
  wake();
  if (!st || !api.root || !api.root.isConnected) return;
  if (e.target.closest && e.target.closest("button, a, input, select, textarea")) return;
  if (e.code === "Space") { e.preventDefault(); if (!e.repeat) togglePause(); }
});

export default game;
