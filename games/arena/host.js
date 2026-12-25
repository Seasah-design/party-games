// الساحة - the rules, the clock, and the big screen.
//
//   choose (everyone picks 3 categories) > how (the rules in three lines) > try (a practice question)
//   then for every turn:  pick (a tile next to your land) > ready > ask > show > ask > show … > recap
//   and at last end.
//
// One question at a time, the same for everybody, with four choices on the phones. In a duel only the
// answers of the two duelists decide: 3 questions, then up to 3 more while they are equal. If the attacker wins, the
// attacked tile is theirs; otherwise it stays with its owner. Only that one tile is ever at stake. Someone without land
// can't attack any more but keeps answering, for the title of most right answers. The biggest land after everyone's
// turns wins, or at once whoever owns the whole board.
//
// Nobody ever has to touch the big screen: every phase but the end has a time (st.ends). After an answer or a duel
// people may want to talk, so there the game waits until everyone pressed "next" on their phone. A phase that waits for the players ends early when they are done. The clock runs here only; phones just show it.
import strings from "../../strings.js";
import { el, pick, shuffle, store } from "../../engine/ui.js";
import { imageUrl, loadBank } from "./questions.js";
import { readLayout, touching } from "./layouts.js";
import { sounds, wake } from "./sound.js";

const S = strings.arena;
const VERSION = 5; // of the saved state
const MAX = 10, PICKS = 3, QUESTIONS = 3, EXTRA = 3, CHOICES = 4;
const SETTINGS = "arena-set", SEEN = "arena-seen";
const COLORS = ["#ffb703", "#2ec4b6", "#ff5d8f", "#5aa9ff", "#a77dff", "#ff8c42", "#8ed34f", "#ff4d4d", "#4de1ff", "#f2e85c"];
const PACES = { calm: 45, slow: 90, quick: 25 }; // seconds for a question
const LEVELS = { mix: [1, 2, 3, 3], easy: [1, 1, 2, 2], hard: [2, 3, 3, 3] }; // of the 1st, 2nd, 3rd and deciding question
const TURNS = ["auto", "1", "2", "3", "all"]; // turns to attack for everyone; auto: by the number of players; all: until one player owns the whole board
/** Two or three people get three turns each, a big group one: about 15 to 20 minutes. */
const turnsFor = (n) => (n <= 3 ? 3 : n <= 6 ? 2 : 1);
const PRACTICE = "why.csv"; // the category of the practice question
const GRACE = 700;       // an answer tapped in the last moment may still be on its way
const GONE = 10000;      // a challenger who left gets this long to come back

// The questions load once, when this file is first used: the game is ready when they are, also after a refresh.
const bank = await loadBank();

// st = {v, id, phase, step, at, order, names, colors, set: {pace, level, tour, duels: how many, 0 for no end}, picks: {id: [keys]}, rows, cols,
//   tiles: [{r, c, o, cat}], used: {key: [item indexes]}, turn, duels, challenger, defender, tile,
//   q: null | {s, cat, i, n, c: [choices], ok, ans: {id: index}, trial}, score: {id: [was it right]}, right: {id: n},
//   out: [who lost all their land, first to last], result: null | {winner, got: did the tile change hands}, ends, total, paused,
//   ready: [who pressed "next"]}
let st = null;
let api = { players: () => [] };

// ---------- helpers ----------

const now = () => Date.now();
const online = () => api.players().filter((p) => p.online && st.order.includes(p.id)).map((p) => p.id);
const isOn = (id) => online().includes(id);
const nameOf = (id) => (api.players().find((p) => p.id === id) || { name: st.names[id] || "؟" }).name;
const duelists = () => [st.challenger, st.defender];
const landOf = (id) => st.tiles.filter((t) => t.o === id);
const pointsOf = (id) => (st.score[id] || []).filter(Boolean).length;
const itemOf = (q) => bank.cats[q.cat].items[q.i];
const left = () => st.paused || Math.max(0, st.ends - now());
const dueling = () => ["ready", "ask", "show", "recap"].includes(st.phase) && !(st.q && st.q.trial);

/** Tiles the challenger may attack: side by side with their land. */
function targets() {
  const mine = landOf(st.challenger);
  return st.tiles.map((t, i) => i).filter((i) => {
    const t = st.tiles[i];
    return t.o !== st.challenger && mine.some((m) => touching(m, t));
  });
}

// ---------- the questions ----------

/** The next question of a category: never one from this game, the wanted level if there is one, and rather one not seen on earlier evenings. */
function drawItem(cat, level) {
  const { items } = bank.cats[cat];
  let used = (st.used[cat] = st.used[cat] || []);
  if (used.length >= items.length) used = st.used[cat] = [];
  const seen = new Set((store.get(SEEN) || {})[cat] || []);
  const cost = (it) => Math.abs(it.level - level) * 2 + (seen.has(it.id) ? 3 : 0);
  const free = items.map((it, i) => i).filter((i) => !used.includes(i));
  const best = Math.min(...free.map((i) => cost(items[i])));
  const i = pick(free.filter((x) => cost(items[x]) === best));
  used.push(i);
  const all = store.get(SEEN) || {};
  const list = (all[cat] || []).filter((x) => x !== items[i].id).concat(items[i].id);
  all[cat] = list.slice(-Math.floor(items.length * 0.8));
  store.set(SEEN, all);
  return i;
}

const plain = (text) => text.replace(/[\u064b-\u0652\u0640]/g, "").trim().toLowerCase();

/** Four choices: the question's own wrong answers, or answers of other questions in its category. */
function choicesFor(cat, it) {
  const taken = new Set([it.answer, ...it.alts].map(plain));
  const wrong = [];
  const add = (text, all) => {
    if (wrong.length >= CHOICES - 1 || all.some((a) => taken.has(plain(a)))) return;
    all.forEach((a) => taken.add(plain(a)));
    wrong.push(text);
  };
  shuffle(it.wrong).forEach((w) => add(w, [w]));
  shuffle(bank.cats[cat].items).forEach((o) => add(o.answer, [o.answer, ...o.alts]));
  const c = shuffle([it.answer, ...wrong]);
  return { c, ok: c.indexOf(it.answer) };
}

function newQuestion(cat, n, level, trial = false) {
  const i = drawItem(cat, level), it = bank.cats[cat].items[i];
  st.q = { s: st.step + 1, cat, i, n, trial, ...choicesFor(cat, it), ans: {} };
  enter(trial ? "try" : "ask");
  sounds.up();
}

// ---------- rules ----------

/**
 * Seconds for the other phases. In those of TALK everybody has something to read or to talk about: the game goes on
 * when every phone has pressed "next", and the long time is only there for a phone that somebody forgot.
 */
const SECONDS = { choose: 90, how: 180, pick: 45, ready: 6, show: 180, recap: 180, end: 0 };
const TALK = ["how", "show", "recap"];
const WARN = 15000; // the clock of those phases appears this long before the end

function enter(phase) {
  const ms = 1000 * (phase === "ask" || phase === "try" ? PACES[st.set.pace] : SECONDS[phase]);
  Object.assign(st, { phase, step: st.step + 1, at: now(), total: ms, ends: ms ? now() + ms : 0, paused: 0, ready: [] });
}

/** Everyone has their categories: deal out the land. */
function makeBoard() {
  const keys = Object.keys(bank.cats);
  for (const id of st.order) if (!st.picks[id]) st.picks[id] = shuffle(keys).slice(0, PICKS);
  const board = readLayout(st.order.length), owners = {}, bags = {};
  shuffle([...new Set(board.tiles.map((t) => t.letter))]).forEach((letter, i) => { owners[letter] = st.order[i]; });
  for (const id of st.order) bags[id] = shuffle(st.picks[id]);
  Object.assign(st, { rows: board.rows, cols: board.cols,
    tiles: board.tiles.map((t) => ({ r: t.r, c: t.c, o: owners[t.letter], cat: bags[owners[t.letter]].pop() })) });
  sounds.start();
  if (st.set.tour) enter("how"); else nextTurn();
}

function nextTurn() {
  const n = st.order.length, alive = st.order.filter((id) => landOf(id).length);
  st.q = null;
  if (alive.length === 1 || (st.set.duels && st.duels >= st.set.duels)) { finish(); return; } // one player owns the whole board, or all turns are over
  const can = alive.some(isOn) ? alive.filter(isOn) : alive; // away: the turn passes
  do st.turn++; while (!can.includes(st.order[st.turn % n]));
  st.duels++;
  Object.assign(st, { challenger: st.order[st.turn % n], defender: null, tile: null, score: {}, result: null });
  enter("pick");
  sounds.up();
}

function attack(tile) {
  Object.assign(st, { tile, defender: st.tiles[tile].o });
  st.score = Object.fromEntries(duelists().map((id) => [id, []]));
  enter("ready");
  sounds.go();
}

const ask = (n) => newQuestion(st.tiles[st.tile].cat, n, LEVELS[st.set.level][Math.min(n, QUESTIONS + 1) - 1]);

/** The question is over: everyone sees the answer. */
function reveal() {
  const { q } = st;
  if (!q.trial) {
    for (const id of st.order) if (q.ans[id] === q.ok) st.right[id] = (st.right[id] || 0) + 1;
    for (const id of duelists()) st.score[id].push(q.ans[id] === q.ok);
  }
  enter("show");
  sounds.ok();
}

function afterShow() {
  const { q } = st;
  if (q.trial) { nextTurn(); return; }
  const [a, b] = duelists().map(pointsOf);
  if (q.n < QUESTIONS || (a === b && q.n < QUESTIONS + EXTRA)) { ask(q.n + 1); return; }
  st.result = { winner: a > b ? st.challenger : a < b ? st.defender : null, got: a > b };
  if (a > b) {
    st.tiles[st.tile].o = st.challenger;
    if (!landOf(st.defender).length) st.out.push(st.defender);
  }
  enter("recap");
  if (a > b) sounds.win();
}

function finish() {
  enter("end");
  sounds.end();
}

/** What comes after each phase, when its time is up or everyone is done. */
const NEXT = {
  choose: makeBoard,
  how: () => newQuestion(bank.cats[PRACTICE] ? PRACTICE : Object.keys(bank.cats)[0], 0, 1, true),
  try: reveal,
  pick: () => attack(pick(targets())),
  ready: () => ask(1),
  ask: reveal,
  show: afterShow,
  recap: nextTurn,
};

function togglePause() {
  if (!st.ends && !st.paused) return;
  if (st.paused) { st.ends = now() + st.paused; st.paused = 0; }
  else { st.paused = Math.max(1000, st.ends - now()); st.ends = 0; }
  api.refresh();
}

/** Has everyone who is here done what this phase waits for? */
function allDone() {
  const list = online();
  if (!list.length) return false;
  if (TALK.includes(st.phase)) return list.every((id) => st.ready.includes(id));
  if (st.phase === "choose") return list.every((id) => st.picks[id]);
  if (st.phase === "ask" || st.phase === "try") return list.every((id) => id in st.q.ans);
  return false;
}

// ---------- the clock ----------

const TICK = 100; // ms
let timer = null, lastSec = -1, goneAt = 0;

function tick() {
  if (!st || !api.root || !api.root.isConnected) { clearInterval(timer); timer = null; return; }
  if (!st.paused) {
    if (st.ends && !online().length) st.ends += TICK; // every phone lost its connection: wait for them
    const asking = st.phase === "ask" || st.phase === "try";
    // The last one we waited for may have left instead of answering.
    if (allDone() || (st.ends && now() >= st.ends + (asking ? GRACE : 0))) { NEXT[st.phase](); api.refresh(); return; }
    if (st.phase === "pick" && !isOn(st.challenger) && online().length) {
      goneAt = goneAt || now();
      if (now() - goneAt > GONE) { goneAt = 0; NEXT.pick(); api.refresh(); return; }
    } else goneAt = 0;
  }
  showTime();
}

// ---------- the game, for the engine ----------

const game = {
  id: "arena",
  minPlayers: 2,
  maxPlayers: MAX,
  settings: loadSettings(),
  get state() { return st; },

  onStart(players, settings) {
    if (players.length > MAX) return S.tooMany;
    if (Object.keys(bank.cats).length < PICKS) return S.noQuestions;
    const n = players.length, order = shuffle(players.map((p) => p.id));
    st = {
      v: VERSION, id: now().toString(36), step: 0, order,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      colors: Object.fromEntries(order.map((id, i) => [id, COLORS[i % COLORS.length]])),
      set: { pace: settings.pace, level: settings.level, tour: settings.tour, duels: settings.turns === "all" ? 0 : n * (Number(settings.turns) || turnsFor(n)) },
      picks: {}, rows: 0, cols: 0, tiles: [], used: {}, turn: -1, duels: 0, out: [],
      challenger: null, defender: null, tile: null, q: null, score: {}, right: {}, result: null,
    };
    enter("choose");
    sounds.start();
    return undefined;
  },

  /** A tap from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    if (msg.id !== st.id || !st.order.includes(id) || st.paused) return false;
    if (msg.t === "next" && TALK.includes(st.phase) && msg.step === st.step) {
      if (st.ready.includes(id)) return false;
      st.ready.push(id);
    } else if (msg.t === "cats" && st.phase === "choose" && !st.picks[id] && Array.isArray(msg.c)) {
      const list = msg.c.filter((k) => typeof k === "string" && Object.hasOwn(bank.cats, k));
      if (list.length !== PICKS || msg.c.length !== PICKS || new Set(list).size !== PICKS) return false;
      st.picks[id] = list;
    } else if (msg.t === "pick" && st.phase === "pick" && id === st.challenger) {
      if (!Number.isInteger(msg.tile) || !targets().includes(msg.tile)) return false;
      attack(msg.tile);
    } else if (msg.t === "ans" && (st.phase === "ask" || st.phase === "try") && msg.s === st.q.s) {
      if (id in st.q.ans || !Number.isInteger(msg.i) || msg.i < 0 || msg.i >= st.q.c.length) return false;
      st.q.ans[id] = msg.i;
    } else return false;
    if (allDone()) NEXT[st.phase]();
    return true;
  },

  /** Everything this phone may know now. The right answer comes only after the question. */
  viewFor(id) {
    const { phase, q } = st;
    const v = { id: st.id, me: id, phase, step: st.step, c: st.colors[id], paused: !!st.paused, land: landOf(id).length, of: st.tiles.length, right: st.right[id] || 0 };
    if (st.ends) v.ends = st.ends;
    if (TALK.includes(phase)) Object.assign(v, { next: st.ready.includes(id) ? "sent" : "ask", warn: WARN });
    if (phase === "choose") {
      v.mine = (st.picks[id] || []).map((k) => face(k));
      if (!st.picks[id]) v.cats = Object.keys(bank.cats).map((k) => ({ k, ...face(k) }));
    }
    if (phase === "pick") {
      v.ch = nameOf(st.challenger);
      v.go = id === st.challenger;
    }
    if (["pick", "ready", "recap", "end"].includes(phase)) {
      const can = v.go ? targets() : [], got = phase === "recap" && st.result.got ? st.tile : -1;
      v.board = { rows: st.rows, cols: st.cols, t: st.tiles.map((t, i) => ({ r: t.r, c: t.c, color: st.colors[t.o], icon: face(t.cat).icon, name: face(t.cat).name,
        owner: nameOf(t.o), mine: t.o === id, can: can.includes(i), hit: phase === "ready" && i === st.tile, got: i === got })) };
    }
    if (dueling()) {
      v.role = id === st.challenger ? "attack" : id === st.defender ? "defend" : "crowd";
      v.two = duelists().map((p) => ({ name: nameOf(p), c: st.colors[p], res: phase === "show" ? resultOf(p) : "" }));
      v.cat = face(st.tiles[st.tile].cat);
    }
    if (q && ["ask", "try", "show"].includes(phase)) {
      const it = itemOf(q);
      v.q = { s: q.s, n: q.n, trial: q.trial, ask: bank.cats[q.cat].ask, clue: it.clue, img: it.image ? imageUrl(it.image) : "", c: q.c, mine: id in q.ans ? q.ans[id] : -1 };
      if (phase === "show") Object.assign(v.q, { ok: q.ok, why: it.why });
    }
    if (phase === "recap") {
      const { got } = st.result;
      v.res = { got, me: id === st.challenger ? "attack" : id === st.defender ? "defend" : "", a: nameOf(st.challenger), d: nameOf(st.defender), cat: face(st.tiles[st.tile].cat).name };
    }
    if (phase === "end") Object.assign(v, { rank: ranking().indexOf(id) + 1, champ: nameOf(ranking()[0]), whole: landOf(ranking()[0]).length === st.tiles.length, mind: id === bestMind() });
    return v;
  },

  // After a refresh of the big screen a running clock waits, paused, for someone to press ▶.
  save: () => (st ? { ...st, savedAt: now() } : st),
  restore(data, hostSide) {
    if (!data || data.v !== VERSION || !Array.isArray(data.order)) return false;
    st = data;
    api = hostSide;
    if (st.ends) { st.paused = Math.max(3000, st.ends - (st.savedAt || now())); st.ends = 0; }
    delete st.savedAt;
    return true;
  },

  settingsView(settings, hostSide) {
    api = hostSide;
    const save = () => store.set(SETTINGS, settings);
    const choice = (label, field, list, names) => el("label.field", label,
      el("select", { value: String(settings[field]), onchange: (e) => { settings[field] = e.target.value; save(); } },
        list.map((x) => el("option", { value: String(x) }, names[x]))));
    const cats = Object.values(bank.cats);
    return el("div",
      el("div.arHow", S.how.map(([icon, text]) => el("div", el("b", icon), text))),
      choice(S.paceLabel, "pace", Object.keys(PACES), S.paces),
      choice(S.levelLabel, "level", Object.keys(LEVELS), S.levels),
      choice(S.turnsLabel, "turns", TURNS, S.turns),
      el("label.arCheck", el("input", { type: "checkbox", checked: settings.tour, onchange: (e) => { settings.tour = e.target.checked; save(); } }), S.tour),
      el("p.note", S.bank(cats.length, cats.reduce((n, c) => n + c.items.length, 0))),
      el("div.arCats", cats.map((c) => el("span", c.icon, " ", c.name))),
      bank.problems.length > 0 && el("p.note", S.badLines, " ", el("bdi", bank.problems.join("، "))));
  },

  hostView(state, hostSide) {
    api = hostSide;
    draw();
    if (!timer) timer = setInterval(tick, TICK);
  },
};

function loadSettings() {
  const saved = store.get(SETTINGS) || {};
  return {
    pace: Object.hasOwn(PACES, saved.pace || "") ? saved.pace : "calm",
    level: Object.hasOwn(LEVELS, saved.level || "") ? saved.level : "mix",
    turns: TURNS.includes(saved.turns) ? saved.turns : "auto",
    tour: saved.tour !== false,
  };
}

const face = (k) => ({ name: bank.cats[k].name, icon: bank.cats[k].icon });
/** Best first: the most land, then the most right answers; without land, whoever lost it last. */
const worth = (id) => (landOf(id).length ? landOf(id).length * 1000 + (st.right[id] || 0) : st.out.indexOf(id));
const ranking = () => [...st.order].sort((a, b) => worth(b) - worth(a));
/** Whoever has the most right answers. */
const bestMind = () => [...st.order].sort((a, b) => (st.right[b] || 0) - (st.right[a] || 0))[0];

// ---------- big screen ----------

let ui = null; // {root, stage, clock, pauseButton, say, key}

const tag = (id) => el("span.arTag", { style: `--c:${st.colors[id]}` }, el("bdi", nameOf(id)));
const catBadge = (k) => el("span.arCat", face(k).icon, " ", face(k).name);

/**
 * The board: every land is one field in its owner's colour, with the owner's name on each tile.
 * A captured tile turns over, from the loser's colour to the winner's.
 */
function boardView() {
  const { phase, result } = st;
  const at = (r, c) => st.tiles.find((t) => t.r === r && t.c === c);
  const can = phase === "pick" ? targets() : [], got = phase === "recap" && result.got ? st.tile : -1;
  return el("div.arBoard", { style: `--cols:${st.cols};--rows:${st.rows}` }, st.tiles.map((t, i) => {
    const edge = (r, c) => { const n = at(r, c); return !n || n.o !== t.o; };
    const cls = [
      edge(t.r - 1, t.c) ? "et" : "", edge(t.r + 1, t.c) ? "eb" : "", edge(t.r, t.c + 1) ? "ee" : "", edge(t.r, t.c - 1) ? "es" : "",
      can.includes(i) ? "can" : "", (phase === "ready" || phase === "recap") && i === st.tile && i !== got ? "hit" : "",
      phase === "ready" && !duelists().includes(t.o) ? "far" : "", i === got ? "got" : "", phase === "end" ? "all" : "",
    ].filter(Boolean).map((c) => "." + c).join("");
    const inside = (id) => [el("b", face(t.cat).icon), el("small", face(t.cat).name), el("em", el("bdi", nameOf(id)))];
    return el(`div.arTile${cls}`, { style: `--c:${st.colors[t.o]};--d:${i === got ? 900 : (t.r + t.c) * 120}ms;grid-row:${t.r + 1};grid-column:${t.c + 1}` },
      inside(t.o), i === got && el("div.arWas", { style: `--c:${st.colors[st.defender]}` }, inside(st.defender)));
  }));
}

/** The board, and beside it what is going on. */
const mapView = (...side) => el("div.arMap", boardView(), el("div.arPanel", side));
const bigName = (id) => el("h1.arBigName", { style: `--c:${st.colors[id]}` }, el("bdi", nameOf(id)));

/** How much of the board everyone owns: one bar, always in sight. */
function showShares() {
  ui.shares.hidden = !st.tiles.length || st.phase === "end";
  if (ui.shares.hidden) return;
  if (ui.shares.childElementCount !== st.order.length || ui.sharesOf !== st.id) {
    ui.sharesOf = st.id;
    ui.shares.replaceChildren(...st.order.map((id) => el("div", { style: `--c:${st.colors[id]}` }, el("bdi"), el("b"))));
  }
  st.order.forEach((id, i) => {
    const part = ui.shares.children[i], n = landOf(id).length;
    part.style.flexGrow = n;
    part.classList.toggle("none", !n);
    part.firstChild.textContent = nameOf(id);
    part.lastChild.textContent = n;
  });
}

/** How someone did in the question that is just over: ok, no, or none for no answer. */
const resultOf = (id) => (st.q.ans[id] === st.q.ok ? "ok" : id in st.q.ans ? "no" : "none");

/** Over the question for three seconds: which of the two duelists was right. A redraw doesn't start it again. */
const verdict = () => el("div.arVerdict", { style: `--at:${st.at - now()}ms` }, duelists().map((id) => {
  const res = resultOf(id);
  return el(`div.${res}`, el("bdi", nameOf(id)), el("b", res === "ok" ? "✓" : "✗"), el("span", S.results[res]));
}));

/** The two duelists, each with a mark for every question. */
const versus = () => el("div.arVs", duelists().map((id, i) => [i ? el("b", "⚔️") : null,
  el(`div.arFighter${st.phase === "show" ? "." + resultOf(id) : ""}`, { style: `--c:${st.colors[id]}` }, el("bdi", nameOf(id)),
    el("span.arPips", Array.from({ length: Math.max(QUESTIONS, st.score[id].length) }, (_, n) => {
      const was = st.score[id][n];
      return el(`i${was === undefined ? "" : was ? ".ok" : ".no"}`, was === undefined ? "" : was ? "✓" : "✗");
    })))]));

function questionView() {
  const { q } = st, it = itemOf(q), shown = st.phase === "show", { ask: line } = bank.cats[q.cat];
  const size = [...it.clue].length;
  const clue = it.image ? el("div.arClue.img", el("img", { src: imageUrl(it.image), alt: "" }))
    : el(`div.arClue${size <= 14 ? ".short" : size > 60 ? ".tiny" : size > 32 ? ".long" : ""}`, { dir: "auto" }, it.clue);
  const got = st.order.filter((id) => q.ans[id] === q.ok), fight = shown && !q.trial;
  ui.people = el("div.arPeople");
  return el(`div.arQuestion${shown ? ".shown" : ""}${it.image ? ".pic" : ""}`,
    el("div.arQTop", q.trial ? el("div.arTrial", el("b", S.tryTitle), " ", S.tryText) : versus(),
      el("div.arQInfo", catBadge(q.cat), !q.trial && el("b", S.question(q.n)))),
    el("div.arQBody", line && el("p.arLine", line), clue),
    el("div.arFourBig", q.c.map((text, i) => el(`div${shown ? (i === q.ok ? ".ok" : ".no") : ""}`, el("b", shown && i === q.ok ? "✓" : S.letters[i]), el("span", { dir: "auto" }, text),
      fight && duelists().filter((id) => q.ans[id] === i).map(tag)))),
    fight && verdict(),
    shown ? el("div.arWhy", it.why && el("p", "💡 ", it.why),
      el("div.arPeople", got.length ? [el("span", S.gotIt), got.map(tag)] : el("span", S.noneRight))) : ui.people);
}

/** Who has answered (or chosen), brought up to date without drawing the question again. */
function showPeople() {
  if (!ui.people || (st.phase !== "ask" && st.phase !== "try")) return;
  const list = online();
  ui.people.replaceChildren(el("span", S.answered(list.filter((id) => id in st.q.ans).length, list.length)),
    ...list.map((id) => el(`span.arTag${id in st.q.ans ? "" : ".wait"}`, { style: `--c:${st.colors[id]}` }, id in st.q.ans ? "✓ " : "… ", el("bdi", nameOf(id)))));
}

const STAGES = {
  choose: () => el("div.arCentre", el("h1", S.chooseTitle), el("p", S.chooseText),
    el("div.arLands", st.order.map((id) => el(`div${st.picks[id] ? ".done" : ""}`, { style: `--c:${st.colors[id]}` }, el("bdi", nameOf(id)),
      st.picks[id] ? el("span", st.picks[id].map((k) => el("small", face(k).icon, " ", face(k).name))) : el("span.wait", S.choosing))))),
  how: () => el("div.arCentre", el("h1", S.howTitle), el("div.arHow", S.how.slice(1).map(([icon, text]) => el("div", el("b", icon), text)))),
  try: questionView,
  pick: () => mapView(bigName(st.challenger), el("h2", S.picksText), el("p", S.stake)),
  ready: () => mapView(versus(), el("div.arBigCat", el("b", face(st.tiles[st.tile].cat).icon), el("h2", face(st.tiles[st.tile].cat).name)), el("p", S.stake)),
  ask: questionView,
  show: questionView,
  recap: () => {
    const { winner, got } = st.result, { cat } = st.tiles[st.tile];
    const square = el("div.arBigCat", el("b", face(cat).icon), el("h2", face(cat).name));
    if (!got) return mapView(winner ? null : el("h2", S.draw), square, el("h2", el("bdi", S.keeps(nameOf(st.defender)))));
    return mapView(bigName(winner), el("div.arPlus", "+1"), square,
      el("p", el("bdi", landOf(st.defender).length ? S.takenFrom(nameOf(st.defender)) : S.lostAll(nameOf(st.defender)))));
  },
  end: () => {
    const [champ] = ranking(), mind = bestMind();
    return mapView(el("div.arCrown", "👑"), bigName(champ), el("h2", landOf(champ).length === st.tiles.length ? S.ownsAll : S.mostLand(landOf(champ).length)),
      st.right[mind] ? el("p.arGold", el("bdi", S.bestMind(nameOf(mind), st.right[mind]))) : null,
      el("button.go.huge", { onclick: api.start }, S.newGame), el("button", { onclick: api.toLobby }, strings.common.toLobby));
  },
};

/** Whose "next" is still missing. */
function waiting() {
  const missing = online().filter((id) => !st.ready.includes(id));
  return [el("span", "📱 ", missing.length === online().length ? S.pressNext : el("bdi", S.waitFor(missing.map(nameOf).join("، "))))];
}

/** The line at the bottom: what is happening, and what to do now. */
function sayNow() {
  const r = st.result;
  switch (st.phase) {
    case "choose": return [S.chooseRest];
    case "how": return waiting();
    case "pick": return [el("b", el("bdi", S.picks(nameOf(st.challenger)))), S.picksText];
    case "ready": return [el("b", S.allAnswer)];
    case "recap": return [el("b", el("bdi", S.scoreLine(...duelists().flatMap((x) => [nameOf(x), pointsOf(x)])))), st.duels === st.set.duels ? S.last : "", ...waiting()];
    case "show": if (!st.q.trial && st.q.n >= QUESTIONS && st.q.n < QUESTIONS + EXTRA && pointsOf(st.challenger) === pointsOf(st.defender)) return [el("b", S.tieBreak), ...waiting()];
      return waiting();
    case "ask": case "try": return [el("b", S.allAnswer)];
    default:
  }
  return [];
}

function draw() {
  if (!ui || ui.root !== api.root || !api.root.contains(ui.stage)) {
    ui = { root: api.root, stage: el("div.arStage"), info: el("span.arInfo"), clock: el("div.arTimer", el("b")), say: el("div.arSay"), shares: el("div.arShares") };
    const end = el("button", { title: S.end, "aria-label": S.end, onclick: () => {
      if (end.dataset.sure) { api.toLobby(); return; }
      end.dataset.sure = "1";
      end.title = S.endSure;
      setTimeout(() => { delete end.dataset.sure; end.title = S.end; }, 2500);
    } }, "✕");
    ui.pauseButton = el("button", { onclick: togglePause });
    api.root.replaceChildren(el("div.arGame",
      el("div.arTop", ui.info, ui.clock, el("div.arControls", ui.pauseButton,
        el("button", { title: S.fullscreen, "aria-label": S.fullscreen, onclick: () => {
          try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } catch (e) { /* not allowed here */ }
        } }, "⛶"), end)),
      ui.shares, ui.stage, el("div.arFoot", ui.say)));
  }
  const { phase } = st, timed = !!(st.ends || st.paused);
  ui.info.textContent = st.duels && phase !== "end" ? S.duelNo(st.duels, st.set.duels) : "";
  ui.pauseButton.hidden = !timed;
  ui.pauseButton.textContent = st.paused ? "▶" : "⏸";
  ui.pauseButton.title = st.paused ? S.resume : S.pause;
  ui.pauseButton.setAttribute("aria-label", ui.pauseButton.title);
  ui.say.replaceChildren(...sayNow());
  ui.say.parentNode.hidden = phase === "end";
  showShares();
  const key = JSON.stringify([st.id, st.step, !!st.paused, phase === "choose" && st.picks, api.players().map((p) => p.name)]);
  if (key !== ui.key) {
    ui.key = key;
    if (phase === "recap" && ui.flipped !== st.step) { // a sound when the tile changes hands
      ui.flipped = st.step;
      if (st.result.got) setTimeout(() => sounds.take(), 900);
    }
    ui.stage.replaceChildren(STAGES[phase](), ...(st.paused ? [el("div.arPaused", S.paused)] : []));
  }
  showPeople();
  showTime();
}

function showTime() {
  if (!ui) return;
  const ms = left();
  ui.clock.hidden = !(st.ends || st.paused) || (TALK.includes(st.phase) && ms > WARN);
  if (ui.clock.hidden) return;
  const sec = Math.ceil(ms / 1000), asking = st.phase === "ask" || st.phase === "try";
  ui.clock.firstChild.textContent = sec;
  ui.clock.style.setProperty("--left", st.total ? ms / st.total : 0);
  ui.clock.classList.toggle("low", asking && sec <= 5);
  if (asking && !st.paused && sec !== lastSec && sec <= 5 && sec > 0) sounds.tick();
  lastSec = sec;
}

// ---------- keyboard: space pauses ----------

document.addEventListener("click", wake);
document.addEventListener("keydown", (e) => {
  wake();
  if (!st || !api.root || !api.root.isConnected || e.repeat) return;
  if (e.target.closest && e.target.closest("button, a, input, select, textarea")) return;
  if (e.code === "Space") { e.preventDefault(); togglePause(); }
});

export default game;
