// حكي الجيران - the big screen, and the course of the game. It runs by itself:
//
//   teams > face (one from each team answers, the better answer gets the board) > faceShow
//     > turn (the team answers one after another) > check (is it on the board?) > turn ...
//     > steal (after three broken pots the other team has one try) > check > show (everything opens) > face ... > end
import strings from "../../strings.js";
import { el, shuffle, store } from "../../engine/ui.js";
import { sounds, wake } from "../letters/sound.js";
import QUESTIONS from "./questions.js";
import { clean, match, points } from "./rules.js";

const S = strings.jiran;
const SORTING = 60000, FACE = 30000, FACE_SHOW = 5000, SUSPENSE = 1500, TOLD = 3500, STEAL = 45000, SHOW = 120000;
const GRACE = 800;   // for the last letters to arrive when the time is up
const BACK = 15000;  // after a refresh of the big screen: at least this much time to answer
const POTS = 3;
const TRIES = 2;     // pairs that may miss the whole board before a team gets it for nothing
const ROUNDS = [3, 5, 7], TIMES = [20, 30, 45];
const SETTINGS = "jiran-settings-v1", USED = "jiran-used-v1";

// st = {id, phase, move (goes up with every step, so that late messages are refused), ends, total, paused: ms left or 0,
//   rounds, time, n (question number), q: {q, source, a}, teams: [[ids], [ids]], ready: {id: true}, score: [,], last: [id of who answered last, per team],
//   open: {row: true}, broken (pots), pot (points to win), side: the team that has the board, who: whose turn, steal: true while the other team tries,
//   face: {ids: [,], ans: [,], order: [sides], tries, rows: [,], won: side}, draft, again: {n, a} (an answer that is open already),
//   guess: {side, id, a, row, told}, missed: [{side, a}], gain: {side, points, stolen}}
let st = null;
let api = { players: () => [] };

const player = (id) => api.players().find((p) => p.id === id);
const nameOf = (id) => (player(id) || {}).name || "";
const members = (side) => st.teams[side].map(player).filter((p) => p && !p.left);
const online = () => [0, 1].flatMap(members).filter((p) => p.online);
const sideOf = (id) => st.teams.findIndex((t) => t.includes(id));
const double = () => (st.n >= st.rounds ? 2 : 1);
const winner = () => (st.score[0] === st.score[1] ? -1 : st.score[0] > st.score[1] ? 0 : 1);

// ---------- rules ----------

function enter(phase, ms) { Object.assign(st, { phase, move: st.move + 1, total: ms, ends: Date.now() + ms, draft: "", again: null }); }

/** Who answers next in a team. Phones that are gone are passed over while others are there. */
function nextUp(side) { return st.last[side] = peekUp(side); }
function peekUp(side) {
  const all = st.teams[side], from = all.indexOf(st.last[side]) + 1;
  const order = [...all.slice(from), ...all.slice(0, from)].map(player).filter((p) => p && !p.left);
  const next = order.find((p) => p.online) || order[0];
  return next ? next.id : null;
}

function nextQuestion() {
  let used = store.get(USED);
  if (!Array.isArray(used)) used = [];
  let fresh = QUESTIONS.filter((x) => !used.includes(x.q));
  if (!fresh.length) { used = st.q ? [st.q.q] : []; fresh = QUESTIONS.filter((x) => !used.includes(x.q)); }
  const [q] = shuffle(fresh);
  store.set(USED, [...used, q.q]);
  Object.assign(st, { q, open: {}, broken: 0, pot: 0, side: null, who: null, steal: false, guess: null, missed: [], gain: null, ready: {} });
  startFace(0);
}

function startFace(tries) {
  st.face = { ids: [nextUp(0), nextUp(1)], ans: ["", ""], order: [], tries, rows: [-1, -1], won: null };
  enter("face", FACE);
}

function open(row) {
  if (st.open[row]) return;
  st.open[row] = true;
  st.pot += points(st.q, row);
}
const allOpen = () => st.q.a.every((_, row) => st.open[row]);

function endFace() {
  const f = st.face;
  f.rows = f.ans.map((a) => match(a, st.q));
  const [a, b] = f.rows.map((row) => (row < 0 ? Infinity : row));
  if (a !== b) f.won = a < b ? 0 : 1;
  else if (a < Infinity) f.won = f.order.length ? f.order[0] : Math.round(Math.random()); // the same answer: the faster one
  else if (f.tries + 1 >= TRIES) f.won = winner() < 0 ? Math.round(Math.random()) : 1 - winner();
  f.rows.forEach((row, side) => { if (row >= 0) open(row); else if (f.ans[side].trim()) st.missed.push({ side, a: f.ans[side] }); });
  enter("faceShow", FACE_SHOW);
  if (a < Infinity || b < Infinity) sounds.ok(); else sounds.up();
}

function startTurn() {
  st.who = nextUp(st.side);
  st.guess = null;
  enter("turn", st.time);
}

function startSteal() {
  st.steal = true;
  st.who = nextUp(1 - st.side);
  st.guess = null;
  enter("steal", STEAL);
}

function guess(text) {
  st.guess = { side: st.steal ? 1 - st.side : st.side, id: st.who, a: text, row: match(text, st.q), told: false };
  enter("check", text ? SUSPENSE : 0);
}

function tell() {
  const g = st.guess;
  if (st.open[g.row]) g.row = -1; // the time ran out on an answer that is open already
  g.told = true;
  if (g.row >= 0) { open(g.row); sounds.ok(); } else {
    if (g.a) st.missed.push({ side: g.side, a: g.a });
    if (!st.steal) st.broken++;
    sounds.up();
  }
  enter("check", TOLD);
}

function afterCheck() {
  const right = st.guess.row >= 0;
  if (st.steal) win(right ? 1 - st.side : st.side, right);
  else if (allOpen()) win(st.side, false);
  else if (st.broken >= POTS) startSteal();
  else startTurn();
}

/** Once the answer is judged: what it did, and who goes on. */
function outcome() {
  const g = st.guess, right = g.row >= 0, bad = (n) => (g.a ? S.notThere(n) : S.late(n));
  if (st.steal) return right ? S.adds(points(st.q, g.row) * double()) : `${bad(0)} ${S.stealFailed} ${S.keep(S.teams[st.side].name)}`;
  if (right) return `${S.adds(points(st.q, g.row) * double())} ${allOpen() ? S.allOpen : S.nextIs(nameOf(peekUp(st.side)))}`;
  return `${bad(st.broken)} ${st.broken >= POTS ? `${S.stealBy} ${S.teams[1 - st.side].name}!` : S.nextIs(nameOf(peekUp(st.side)))}`;
}

function win(side, stolen) {
  st.gain = { why: stolen ? "" : st.steal ? S.stealFailed : allOpen() ? S.allOpen : "", side, points: st.pot * double(), stolen };
  st.score[side] += st.gain.points;
  st.ready = {};
  enter("show", SHOW);
  sounds.land();
}

function goOn() {
  if (st.n >= st.rounds && winner() >= 0) { finish(); return; } // after a tie comes one more question
  st.n++;
  nextQuestion();
}

function finish() {
  enter("end", 0);
  st.paused = 0;
  sounds.end();
}

/** The leader says that an answer that was refused meant one of the board after all. */
function forgive(msg) {
  const miss = st.missed[msg.i];
  if (!miss || !Number.isInteger(msg.row) || !st.q.a[msg.row] || st.open[msg.row]) return false;
  st.open[msg.row] = true;
  st.score[miss.side] += points(st.q, msg.row) * double();
  st.missed.splice(msg.i, 1);
  st.ready = {}; // everyone sees the change before the game goes on
  enter("show", SHOW);
  sounds.ok();
  return true;
}

// ---------- the clock ----------

let timer = null, lastSec = 0;

/** Does what is due. Returns true when something changed. */
function step() {
  const left = st.ends - Date.now(), late = left < -GRACE;
  if (st.phase === "end" || st.paused || !online().length) return false;
  if (st.phase === "teams") {
    if (left > 0 && !online().every((p) => st.ready[p.id])) return false;
    if ([0, 1].some((side) => !members(side).length)) return false;
    st.n = 1;
    nextQuestion();
    return true;
  }
  if ([0, 1].some((side) => !members(side).length)) { finish(); return true; } // a whole team has left
  if (st.phase === "face") {
    const waiting = [0, 1].filter((side) => !st.face.order.includes(side) && (player(st.face.ids[side]) || { left: true }).left);
    if (waiting.length) { waiting.forEach((side) => { st.face.ids[side] = nextUp(side); }); return true; }
    if (st.face.order.length < 2 && !late) return false;
    endFace();
  } else if (st.phase === "faceShow") {
    if (left > 0) return false;
    if (st.face.won === null) startFace(st.face.tries + 1);
    else { st.side = st.face.won; if (allOpen()) win(st.side, false); else startTurn(); }
  } else if (st.phase === "turn" || st.phase === "steal") {
    if ((player(st.who) || { left: true }).left) { if (st.steal) startSteal(); else startTurn(); return true; }
    if (!late) return false;
    guess(st.draft.trim());
  } else if (st.phase === "check") {
    if (left > 0) return false;
    if (st.guess.told) afterCheck(); else tell();
  } else if (st.phase === "show") {
    if (left > 0 && !online().every((p) => st.ready[p.id])) return false;
    goOn();
  }
  return true;
}

function tick() {
  if (!st || !api.root || !api.root.isConnected || st.phase === "end") { clearInterval(timer); timer = null; return; }
  if (step()) { api.refresh(); return; }
  if (!ui || !ui.secs) return;
  const sec = secondsLeft();
  if (sec <= 5 && sec > 0 && sec !== lastSec && !st.paused && st.phase !== "teams") sounds.beep();
  lastSec = sec;
  ui.secs.textContent = sec;
  ui.secs.classList.toggle("hot", sec <= 5);
}
const secondsLeft = () => Math.max(0, Math.ceil((st.paused || st.ends - Date.now()) / 1000));

function togglePause() {
  if (st.paused) { st.ends = Date.now() + st.paused; st.paused = 0; } else st.paused = Math.max(1, st.ends - Date.now());
  api.refresh();
}

const game = {
  id: "jiran",
  minPlayers: 2,
  settings: loadSettings(),
  get state() { return st; },
  spot: () => (st.phase === "turn" || st.phase === "steal" ? [st.who] : []),

  onStart(players, settings) {
    const ids = shuffle(players.map((p) => p.id));
    // The same teams again, if they were in the last game.
    const before = (id) => (st ? sideOf(id) : -1);
    const teams = [0, 1].map((side) => ids.filter((id) => before(id) === side));
    for (const id of ids.filter((x) => before(x) < 0)) teams[teams[0].length <= teams[1].length ? 0 : 1].push(id);
    for (const side of [0, 1]) if (!teams[side].length) teams[side].push(teams[1 - side].pop());
    st = {
      id: Date.now().toString(36), phase: "", move: 0, paused: 0, rounds: settings.rounds, time: settings.time * 1000, n: 0, q: null, teams, ready: {},
      score: [0, 0], last: [null, null], open: {}, broken: 0, pot: 0, side: null, who: null, steal: false, face: null, guess: null, missed: [], gain: null,
    };
    enter("teams", SORTING);
    return undefined;
  },

  onJoin({ id }) { if (sideOf(id) < 0) st.teams[members(0).length <= members(1).length ? 0 : 1].push(id); },

  fit(n) { game.settings.rounds = n <= 3 ? 3 : 5; },

  result(stopped) {
    if (st.phase !== "end" && !(stopped && st.score.some(Boolean))) return null;
    return { id: st.id, sides: [0, 1].map((side) => ({ ids: members(side).map((p) => p.id), score: st.score[side] })) };
  },

  /** A message from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    if (msg.id !== st.id) return false;
    const side = sideOf(id);
    if (st.phase === "teams") {
      if (msg.t === "side" && (msg.i === 0 || msg.i === 1) && msg.i !== side && members(side).length > 1) {
        st.teams[side] = st.teams[side].filter((x) => x !== id);
        st.teams[msg.i].push(id);
        delete st.ready[id];
        return true;
      }
      if (msg.t !== "ready" || st.ready[id]) return false;
      st.ready[id] = true;
      return true;
    }
    if (msg.m !== st.move || st.paused) return false; // too late
    if (st.phase === "show") {
      if (msg.t === "ready") { if (st.ready[id]) return false; st.ready[id] = true; return true; }
      return msg.t === "fix" && leads(id) && forgive(msg);
    }
    if (msg.t !== "ans" || typeof msg.a !== "string") return false;
    const a = clean(msg.a), done = msg.done === true && !!a.trim();
    if (st.phase === "face") {
      if (st.face.ids[side] !== id || st.face.order.includes(side)) return false;
      st.face.ans[side] = a;
      if (done) st.face.order.push(side);
      return done;
    }
    if ((st.phase !== "turn" && st.phase !== "steal") || st.who !== id) return false;
    st.draft = a; // half an answer: kept for when the time is up
    if (!done) return false;
    if (st.open[match(a, st.q)]) { st.again = { n: ((st.again || {}).n || 0) + 1, a: a.trim() }; st.draft = ""; return true; }
    guess(a.trim());
    return true;
  },

  /** What this phone may know: never a closed answer. The question and the board too, for who can't see the big screen. */
  viewFor(id) {
    const side = sideOf(id), { phase } = st;
    const view = { id: st.id, m: st.move, phase, side, score: st.score, paused: !!st.paused, ends: st.ends };
    if (phase === "teams") return { ...view, ready: !!st.ready[id], teams: [0, 1].map((i) => members(i).map((p) => p.name)) };
    if (phase === "end") return { ...view, won: winner() };
    const show = phase === "show";
    Object.assign(view, { q: st.q.q, n: st.n, double: double() === 2, broken: st.broken, rows: st.q.a.map(([text], row) => (show || st.open[row] ? [text, points(st.q, row), !!st.open[row]] : null)) });
    if (phase === "face") return { ...view, me: st.face.ids[side] === id, names: st.face.ids.map(nameOf), sent: st.face.order.includes(side) };
    if (phase === "faceShow") return { ...view, names: st.face.ids.map(nameOf), ans: st.face.ans, hit: st.face.rows.map((row) => row >= 0), won: st.face.won };
    if (show) return { ...view, source: st.q.source, gain: st.gain, ready: !!st.ready[id], leads: leads(id), missed: st.missed };
    const active = st.steal ? 1 - st.side : st.side;
    Object.assign(view, { me: st.who === id, name: nameOf(st.who), active, steal: st.steal, pot: st.pot * double() });
    if (phase === "check") return { ...view, me: false, guess: { a: st.guess.a, ok: st.guess.told ? st.guess.row >= 0 : null, out: st.guess.told ? outcome() : "" } };
    return { ...view, again: st.again };
  },

  save: () => st,
  restore(data, hostSide) {
    if (!data || !data.teams || !data.move) return false;
    st = data;
    api = hostSide;
    if (["face", "turn", "steal"].includes(st.phase)) st.ends = Math.max(st.ends, Date.now() + BACK);
    return true;
  },

  settingsView(settings) {
    const choice = (label, name, values, text) => el("label.field", label,
      el("select", { value: String(settings[name]), onchange: (e) => { settings[name] = Number(e.target.value); store.set(SETTINGS, settings); } },
        values.map((v) => el("option", { value: String(v) }, text(v)))));
    return el("div.jiChoices", choice(S.rounds, "rounds", ROUNDS, S.questions), choice(S.time, "time", TIMES, S.seconds));
  },

  hostView(state, hostSide) {
    api = hostSide;
    draw();
    if (!timer && st.phase !== "end") timer = setInterval(tick, 100);
  },
};

const leads = (id) => api.players().some((p) => p.id === id && p.leader);

function loadSettings() {
  const saved = store.get(SETTINGS) || {};
  return { rounds: ROUNDS.includes(saved.rounds) ? saved.rounds : 5, time: TIMES.includes(saved.time) ? saved.time : 30 };
}

// ---------- big screen ----------

let ui = null;
const pot = (broken) => el("img.jiPot", { src: `games/jiran/${broken ? "broken" : "pot"}.svg`, alt: "" });
const teamStyle = (side) => ({ style: `--team:${S.teams[side].colour}` });
const team = (side) => el("b.jiTeamName", teamStyle(side), S.teams[side].name);

function draw() {
  const kind = st.phase === "teams" || st.phase === "end" ? st.phase : "board";
  const page = [st.id, kind, st.n].join(" ");
  if (!ui || ui.root !== api.root || ui.page !== page || !api.root.contains(ui.stage)) {
    ui = { root: api.root, page, stage: el("div.jiStage"), key: "", open: {}, broken: st.broken };
    ui.stage.append(...PAGES[kind]());
    api.root.replaceChildren(ui.stage);
  }
  if (kind === "teams") drawTeams();
  if (kind === "board") drawBoard();
}

const PAGES = {
  teams: () => [el("h2", S.pickTeams), ui.sides = el("div.jiSides"), el("p.jiLine", ui.secs = el("b.jiSecs"))],
  board: () => [
    el("div.jiTop", plate(0), el("div.jiAsk", el("p", S.question(st.n), double() === 2 && el("b", S.double)), el("h2", st.q.q)), plate(1)),
    el("div.jiWall", st.q.a.map(window_)),
    ui.status = el("div.jiStatus"), corner()],
  end: () => {
    const won = winner();
    return [el("h1.jiWinner", won < 0 ? S.tie : [S.winner, " ", team(won)]),
      el("div.jiSides", [0, 1].map((side) => el("section.jiSide", teamStyle(side), el("h2", S.teams[side].name), el("b.jiTotal", String(st.score[side])),
        el("p", members(side).map((p, i) => [i ? "، " : "", el("bdi", p.name)]))))),
      el("div.row", el("button.go.huge", { onclick: api.start }, S.again), el("button.huge", { onclick: api.toLobby }, strings.common.toLobby))];
  },
};

function drawTeams() {
  ui.sides.replaceChildren(...[0, 1].map((side) => el("section.jiSide", teamStyle(side), el("h2", S.teams[side].name),
    el("div.jiNames", members(side).map((p) => el("span", el("bdi", p.name), st.ready[p.id] && " ✓"))))));
}

function plate(side) {
  const node = el("div.jiPlate", teamStyle(side), el("span", S.teams[side].name), el("b"));
  (ui.plates = ui.plates || [])[side] = node;
  return node;
}

/** One window of the building: two shutters, and an answer behind them. The answer is put there only when it opens. */
function window_(_, row) {
  const node = el("div.jiWindow", el("div.jiInside"), el("i.jiShutter.right"), el("i.jiShutter.left"), el("b.jiNumber", String(row + 1)));
  (ui.windows = ui.windows || [])[row] = node;
  return node;
}

function openWindow(row, delay) {
  const node = ui.windows[row], [text] = st.q.a[row], found = !!st.open[row];
  node.firstChild.replaceChildren(el("span", text), el("b", String(points(st.q, row))));
  node.classList.add("open");
  // Not CSS: "reduce motion" in Windows switches that off.
  for (const shutter of node.querySelectorAll(".jiShutter")) shutter.animate([{ transform: "none" }, { transform: "scaleX(.06)" }], { duration: 450, delay, easing: "ease-out", fill: "backwards" });
  node.querySelector(".jiNumber").animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay, fill: "backwards" });
  ui.open[row] = found ? "found" : "shown";
}

function drawBoard() {
  const show = st.phase === "show";
  let late = 0;
  // At the end the ones nobody found open one after another, from the last to the first.
  for (let row = st.q.a.length - 1; row >= 0; row--) {
    if (!ui.open[row] && (show || st.open[row])) openWindow(row, st.open[row] ? 0 : 500 + 450 * late++);
    ui.windows[row].classList.toggle("missed", show && !st.open[row]);
  }
  const active = ["turn", "steal", "check"].includes(st.phase) ? (st.steal ? 1 - st.side : st.side) : st.phase === "faceShow" ? st.face.won : show ? st.gain.side : -1;
  ui.plates.forEach((node, side) => { node.lastChild.textContent = String(st.score[side]); node.classList.toggle("on", side === active); });
  ui.pause.textContent = st.paused ? S.resume : S.pause;
  const here = online();
  const now = JSON.stringify([st.move, st.paused > 0, st.face.order, st.again, show && here.map((p) => !!st.ready[p.id]), nameOf(st.who)]);
  if (now === ui.key) return;
  ui.key = now;
  ui.secs = null;
  ui.status.replaceChildren(...[st.paused ? el("p.jiLine", S.paused) : null, ...STATUS[st.phase](here)].flat(Infinity).filter(Boolean));
  if (st.broken > ui.broken) {
    const last = ui.status.querySelectorAll(".jiPot")[st.broken - 1];
    if (last) last.animate([{ transform: "translateY(-60%) rotate(-25deg)" }, { transform: "none" }], { duration: 350, easing: "ease-in" });
  }
  ui.broken = st.broken;
}

const clock = () => ui.secs = el("b.jiSecs", String(secondsLeft()));
const pots = () => el("div.jiPots", { role: "img", "aria-label": S.pots(st.broken) }, Array.from({ length: POTS }, (_, i) => pot(i < st.broken)));
const potPoints = () => el("div.jiPotPoints", el("b", String(st.pot * double())), el("span", S.inPot));
const line = (...kids) => el("p.jiLine", ...kids);
const who = (id) => el("bdi.jiWho", nameOf(id));

const STATUS = {
  face: () => [el("div.jiFace", [0, 1].map((side) => el("div", teamStyle(side), who(st.face.ids[side]), el("span", st.face.order.includes(side) ? S.sent : S.writing)))),
    line(S.faceHint), clock()],
  faceShow: () => [
    el("div.jiFace", [0, 1].map((side) => el(`div${st.face.won === side ? ".won" : ""}`, teamStyle(side), who(st.face.ids[side]),
      el("span", st.face.rows[side] >= 0 ? "✓ " : "✗ ", el("bdi", st.face.ans[side].trim() || S.nothing))))),
    line(st.face.won === null ? S.bothWrong : [S.boardTo, " ", team(st.face.won)])],
  turn: () => [pots(), el("div.jiNow", line(S.turnOf, " ", who(st.who), " · ", team(st.side)), st.again && el("p.jiSmall", S.already(st.again.a))), clock(), potPoints()],
  steal: () => [pots(), el("div.jiNow", line(S.stealBy, " ", team(1 - st.side)), el("p.jiSmall", S.stealHow, " ", el("bdi", nameOf(st.who)))), clock(), potPoints()],
  check: () => {
    const g = st.guess;
    return [pots(), el(`div.jiNow.jiGuess${g.told ? (g.row >= 0 ? ".ok" : ".no") : ""}`,
      !g.told && el("p.jiSmall", el("bdi", nameOf(g.id))), line(g.a ? el("bdi", g.a) : S.timeUp, g.told && (g.row >= 0 ? " ✓" : " ✗")), g.told && el("p.jiSmall", outcome())), potPoints()];
  },
  show: (here) => [el("div.jiNow", line(st.gain.points ? [team(st.gain.side), " ", S.gain(st.gain.points, st.gain.stolen)] : S.noGain),
    el("p.jiSmall", st.gain.why && `${st.gain.why} `, S.ready(here.filter((p) => st.ready[p.id]).length, here.length), st.q.source && [" · ", el("span.jiSource", S.source(st.q.source))]))],
};

function corner() {
  const end = el("button", { onclick: () => {
    if (end.dataset.sure) { finish(); api.refresh(); return; }
    end.dataset.sure = "1";
    end.textContent = S.endSure;
    setTimeout(() => { delete end.dataset.sure; end.textContent = S.end; }, 3000);
  } }, S.end);
  ui.pause = el("button", { onclick: togglePause }, S.pause);
  return el("div.jiCorner", ui.pause,
    el("button", { onclick: () => { if (st.phase === "show") goOn(); else nextQuestion(); st.paused = 0; api.refresh(); } }, S.skip), end);
}

document.addEventListener("click", wake);
document.addEventListener("keydown", wake);

export default game;
