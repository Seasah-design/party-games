// مع التيّار - the big screen, and the course of the game. It runs by itself:
//
//   write (a question; ends when everyone has answered) > show (who wrote the same; ends when everyone pressed next) > write > ... > end
import strings from "../../strings.js";
import { el, pick, store } from "../../engine/ui.js";
import { sounds, wake } from "../letters/sound.js";
import QUESTIONS from "./questions.js";
import { check, clean, group, judge, key } from "./rules.js";

const S = strings.tayar;
const SHOW = 120000;  // the longest wait for "next"
const GRACE = 800;    // for the last letters to arrive when the time is up
const BACK = 15000;   // after a refresh of the big screen: at least this much time to write
const TARGETS = [5, 8, 10];
const TIMES = [30, 45, 60, 90];
const SETTINGS = "tayar-settings-v1", USED = "tayar-used-v1";

// st = {id, phase, n (question number), q, ends, total, time (ms), target, goal (the target it began with), slipper: id or null, winner: id or null,
//   scores: {id: fish}, ans: {id: text}, done: {id: true}, groups: [[ids]], blank: [ids], ready: {id: true}}
let st = null;
let api = { players: () => [] };

const live = () => api.players().filter((p) => !p.left && p.id in st.scores);
const online = () => live().filter((p) => p.online);
const nameOf = (id) => (api.players().find((p) => p.id === id) || {}).name || "";
const ranked = () => live().sort((a, b) => (b.id === st.winner) - (a.id === st.winner) || st.scores[b.id] - st.scores[a.id]);

// ---------- rules ----------

function nextQuestion() {
  let used = store.get(USED);
  if (!Array.isArray(used)) used = [];
  let fresh = QUESTIONS.filter((q) => !used.includes(q));
  if (!fresh.length) { used = st.q ? [st.q] : []; fresh = QUESTIONS.filter((q) => !used.includes(q)); }
  const q = pick(fresh);
  store.set(USED, [...used, q]);
  Object.assign(st, { phase: "write", n: st.n + 1, q, total: st.time, ends: Date.now() + st.time, ans: {}, done: {}, groups: [], blank: [], ready: {} });
}

function show() {
  const wrote = live().filter((p) => (st.ans[p.id] || "").trim());
  Object.assign(st, {
    phase: "show", total: SHOW, ends: Date.now() + SHOW, ready: {},
    groups: group(wrote.map((p) => ({ id: p.id, a: st.ans[p.id] }))),
    blank: online().filter((p) => !wrote.some((w) => w.id === p.id)).map((p) => p.id),
  });
  sounds.ok();
}

/** Without those who have left in the meantime. */
function present() {
  const here = new Set(live().map((p) => p.id));
  return [st.groups.map((g) => g.filter((id) => here.has(id))).filter((g) => g.length), st.blank.filter((id) => here.has(id))];
}
const verdict = () => judge(...present());

function goOn() {
  const { fish, alone } = verdict();
  for (const id of fish) st.scores[id]++;
  if (alone) st.slipper = alone;
  Object.assign(st, check(live().map((p) => ({ id: p.id, n: st.scores[p.id] })), st.slipper, st.target));
  if (st.winner) finish(); else { sounds.land(); nextQuestion(); }
}

function finish() {
  st.phase = "end";
  sounds.end();
}

/** The leader says that two answers mean the same, or that one group does not belong together. */
function regroup(msg) {
  const at = (id) => st.groups.findIndex((g) => g.includes(id));
  const a = at(msg.a);
  if (a < 0) return false;
  if (msg.t === "split") {
    const parts = new Map();
    for (const id of st.groups[a]) { const k = key(st.ans[id]); parts.set(k, [...(parts.get(k) || []), id]); }
    if (parts.size < 2) return false;
    st.groups.splice(a, 1, ...parts.values());
  } else {
    const b = at(msg.b);
    if (b < 0 || b === a) return false;
    st.groups[a].push(...st.groups[b]);
    st.groups.splice(b, 1);
  }
  st.ready = {}; // everyone sees the change before it counts
  st.ends = Date.now() + SHOW;
  return true;
}

// ---------- the clock ----------

let timer = null, lastSec = 0;

function tick() {
  if (!st || !api.root || !api.root.isConnected || st.phase === "end") { clearInterval(timer); timer = null; return; }
  const here = online(), left = st.ends - Date.now();
  if (here.length) {
    const all = here.every((p) => (st.phase === "write" ? st.done : st.ready)[p.id]);
    if (st.phase === "write" && (all || left < -GRACE)) { show(); api.refresh(); return; }
    if (st.phase === "show" && (all || left < 0)) { goOn(); api.refresh(); return; }
  }
  if (st.phase !== "write" || !ui || !ui.secs) return;
  const sec = Math.max(0, Math.ceil(left / 1000));
  if (sec <= 5 && sec > 0 && sec !== lastSec) sounds.beep();
  lastSec = sec;
  ui.secs.textContent = sec;
  ui.secs.classList.toggle("hot", sec <= 10);
}

const game = {
  id: "tayar",
  minPlayers: 4,
  settings: loadSettings(),
  get state() { return st; },

  onStart(players, settings) {
    st = {
      id: Date.now().toString(36), n: 0, time: settings.time * 1000, target: settings.target, goal: settings.target, slipper: null, winner: null,
      scores: Object.fromEntries(players.map((p) => [p.id, 0])),
    };
    nextQuestion();
    return undefined;
  },

  onJoin({ id }) { st.scores[id] = 0; },

  /** For the ranking of the evening. The winner is first, also when someone with the slipper has more fish. */
  result(stopped) {
    if (st.phase !== "end" && !(stopped && live().some((p) => st.scores[p.id]))) return null;
    return { id: st.id, sides: live().map((p) => ({ ids: [p.id], score: st.scores[p.id] + (p.id === st.winner ? 1000 : 0) })) };
  },

  /** A message from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    if (msg.id !== st.id || msg.n !== st.n) return false; // too late: another question
    if (st.phase === "write") {
      if (msg.t === "edit") { if (!st.done[id]) return false; delete st.done[id]; return true; }
      if (msg.t !== "ans" || typeof msg.a !== "string") return false;
      st.ans[id] = clean(msg.a);
      if (msg.done !== true || !st.ans[id].trim() || st.done[id]) return false; // half an answer: kept for when the time is up
      st.done[id] = true;
      return true;
    }
    if (st.phase !== "show") return false;
    if (msg.t === "ready") { if (st.ready[id]) return false; st.ready[id] = true; return true; }
    if (msg.t !== "join" && msg.t !== "split") return false;
    return api.players().some((p) => p.id === id && p.leader) && regroup(msg);
  },

  /** What this phone may know: nobody's answer before all are shown. The question and the scores too, for who can't see the big screen. */
  viewFor(id) {
    const view = { id: st.id, n: st.n, phase: st.phase, q: st.q, target: st.target, fish: st.scores[id], slip: st.slipper === id };
    if (st.phase === "write") return { ...view, ends: st.ends, mine: st.ans[id] && st.done[id] ? st.ans[id] : "", done: !!st.done[id], count: [online().filter((p) => st.done[p.id]).length, online().length] };
    const board = ranked().map((p) => [p.name, st.scores[p.id], p.id === st.slipper, p.id === id]);
    if (st.phase === "end") return { ...view, board, won: st.winner === id, winner: st.winner && nameOf(st.winner) };
    const { fish, alone, why } = verdict();
    return {
      ...view, board, why, got: fish.includes(id), alone: alone === id, ready: !!st.ready[id],
      leads: api.players().some((p) => p.id === id && p.leader),
      rows: rows().map((r) => ({ id: r.ids[0], a: r.a, who: r.names, me: r.ids.includes(id), won: r.won, slip: r.slip, mixed: r.mixed })),
      blank: present()[1].map(nameOf),
    };
  },

  save: () => st,
  restore(data, hostSide) {
    if (!data || !data.scores || !data.q) return false;
    st = data;
    api = hostSide;
    if (st.phase === "write") st.ends = Math.max(st.ends, Date.now() + BACK);
    return true;
  },

  settingsView(settings) {
    const choice = (label, name, values, text) => el("label.field", label,
      el("select", { value: String(settings[name]), onchange: (e) => { settings[name] = Number(e.target.value); store.set(SETTINGS, settings); } },
        values.map((v) => el("option", { value: String(v) }, text(v)))));
    return el("div.tyChoices", choice(S.goal, "target", TARGETS, S.fish), choice(S.time, "time", TIMES, S.seconds));
  },

  hostView(state, hostSide) {
    api = hostSide;
    if (st.slipper && !live().some((p) => p.id === st.slipper)) st.slipper = null; // left, and took it along
    draw();
    if (!timer && st.phase !== "end") timer = setInterval(tick, 100);
  },
};

function loadSettings() {
  const saved = store.get(SETTINGS) || {};
  return { target: TARGETS.includes(saved.target) ? saved.target : 8, time: TIMES.includes(saved.time) ? saved.time : 60 };
}

/** The groups for a screen, the biggest first: {ids, a (how most wrote it), names, won, slip, mixed: they wrote different things}. */
function rows() {
  const { fish, alone } = verdict();
  return present()[0].map((ids) => {
    const texts = ids.map((id) => st.ans[id].trim());
    const times = (t) => texts.filter((x) => key(x) === key(t)).length;
    return {
      ids, names: ids.map(nameOf), a: texts.reduce((best, t) => (times(t) > times(best) ? t : best)),
      won: fish.includes(ids[0]), slip: ids.length === 1 && ids[0] === alone, mixed: new Set(ids.map((id) => key(st.ans[id]))).size > 1,
    };
  }).sort((x, y) => y.ids.length - x.ids.length);
}

// ---------- big screen ----------

let ui = null;
const icon = (name, alt = "") => el("img.tyIcon", { src: `games/tayar/${name}.svg`, alt });

function draw() {
  if (!ui || ui.root !== api.root || !api.root.contains(ui.stage)) {
    ui = { root: api.root, stage: el("div.tyStage"), board: el("aside.tyBoard") };
    api.root.replaceChildren(el("div.tyGame", ui.stage, ui.board));
  }
  const moment = [st.id, st.n, st.phase].join(" ");
  if (moment !== ui.moment) {
    Object.assign(ui, { moment, secs: null, crowd: null, rows: null, note: null, key: "" });
    ui.stage.replaceChildren(...STAGES[st.phase]());
  }
  if (ui.crowd) drawCrowd();
  if (ui.rows) drawRows();
  drawBoard();
}

const STAGES = {
  write: () => [
    el("p.tyTop", S.question(st.n), st.target > st.goal && el("b", S.raised(st.target))),
    el("h2.tyQ", st.q), ui.secs = el("div.tySecs"), ui.crowd = el("div.tyCrowd"),
    el("p.tyHint", S.writeHint), corner(el("button", { onclick: () => { nextQuestion(); api.refresh(); } }, S.skip))],
  show: () => [
    el("h2.tyQ.small", st.q), ui.note = el("p.tyNote", { role: "status" }), ui.rows = el("div.tyRows"),
    ui.ready = el("p.tyHint"), corner(el("button", { onclick: () => { goOn(); api.refresh(); } }, S.dontWait))],
  end: () => [
    icon("fish"), el("h2.tyWinner", st.winner ? [S.winner, " ", el("bdi", nameOf(st.winner))] : S.over),
    st.winner && el("p.tyHint", S.winnerText(S.fish(st.scores[st.winner]))),
    el("div.row", el("button.go.huge", { onclick: api.start }, S.again), el("button.huge", { onclick: api.toLobby }, strings.common.toLobby))].filter(Boolean),
};

function corner(...buttons) {
  const end = el("button", { onclick: () => {
    if (end.dataset.sure) { finish(); api.refresh(); return; }
    end.dataset.sure = "1";
    end.textContent = S.endSure;
    setTimeout(() => { delete end.dataset.sure; end.textContent = S.end; }, 3000);
  } }, S.end);
  return el("div.tyCorner", ...buttons, end);
}

/** A fish for everyone: it lights up once they have answered. */
function drawCrowd() {
  const list = online().map((p) => [p.id, p.name, !!st.done[p.id]]);
  const now = JSON.stringify(list);
  if (now === ui.key) return;
  ui.key = now;
  ui.crowd.classList.toggle("many", list.length > 10);
  ui.crowd.replaceChildren(...list.map(([, name, done]) => el(`div${done ? ".done" : ""}`, icon("fish"), el("bdi", name))));
}

function drawRows() {
  const list = rows(), { why, alone } = verdict(), [, blank] = present();
  const now = JSON.stringify([list, blank]);
  if (now !== ui.key) {
    const first = !ui.key;
    ui.key = now;
    ui.note.textContent = list.length ? [S.why[why], alone && S.slipperTo(nameOf(alone))].filter(Boolean).join(" ") : S.nobody;
    ui.rows.className = `tyRows${list.length > 4 ? ".two" : ""}${list.length > 8 ? ".three" : ""}${list.length > 12 ? ".four" : ""}`.replaceAll(".", " ");
    const cards = list.map((r) => el(`div.tyRow${r.won ? ".won" : ""}`,
      el("div.tyAnswer", el("bdi", r.a), r.won && el("span.tyGet", "+1", icon("fish")), r.slip && icon("slipper", S.slipper)),
      el("div.tyWho", r.names.length > 1 && el("b", String(r.names.length)), r.names.map((name) => el("bdi", name)))));
    ui.rows.replaceChildren(...cards);
    if (blank.length) ui.rows.append(el("p.tyBlank", S.blank, " ", blank.map((id, i) => [i ? "، " : "", el("bdi", nameOf(id))]), verdict().alone === blank[0] && icon("slipper", S.slipper)));
    // From the smallest group to the biggest. Not CSS: "reduce motion" in Windows switches that off.
    if (first) cards.reverse().forEach((c, i) => c.animate([{ opacity: 0, transform: "translateX(-60px)" }, { opacity: 1, transform: "none" }],
      { duration: 350, delay: (i * 900) / cards.length, easing: "ease-out", fill: "backwards" }));
  }
  const here = online();
  ui.ready.textContent = S.ready(here.filter((p) => st.ready[p.id]).length, here.length);
}

function drawBoard() {
  const list = ranked().map((p) => [p.name, st.scores[p.id], p.id === st.slipper, p.online]);
  const now = JSON.stringify([list, st.target]);
  if (now === ui.boardKey) return;
  ui.boardKey = now;
  ui.board.classList.toggle("many", list.length > 9);
  ui.board.replaceChildren(el("h3", S.target(S.fish(st.target))), ...list.map(([name, n, slip, on]) => el(`div.tyScore${on ? "" : ".off"}`,
    el("bdi", name), slip && icon("slipper", S.slipper), el("b", String(n)), icon("fish"))));
}

document.addEventListener("click", wake);
document.addEventListener("keydown", wake);

export default game;
