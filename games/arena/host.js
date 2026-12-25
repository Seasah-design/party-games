// الساحة - the rules, the clock, and the big screen.
//
//   choose (everyone picks 3 categories) > how (the rules in three lines) > try (a practice question)
//   then for every turn:  pick (a tile next to your land) > ready > ask > show > ask > show … > recap
//   and at last end.
//
// One question at a time, the same for everybody, with four choices on the phones. In a duel only the
// answers of the two duelists decide: 3 questions, then up to 3 more while they are equal; still equal, and nothing changes.
// The winner, attacker or defender, takes land from the loser: all of it, or (with 2 or 3 players) one tile
// for every right answer more. Someone without land is out of the fight but keeps answering, for the
// title of most right answers. The game ends when one player owns the whole board.
//
// There is one clock at most: st.ends. The clock runs here only; phones just show it.
// Where the game waits for people instead, there is one button ("next"), on the big screen and on one phone.
import strings from "../../strings.js";
import { el, pick, shuffle, store } from "../../engine/ui.js";
import { imageUrl, loadBank } from "./questions.js";
import { readLayout, touching } from "./layouts.js";
import { sounds, wake } from "./sound.js";

const S = strings.arena;
const VERSION = 3; // of the saved state
const MAX = 10, PICKS = 3, QUESTIONS = 3, EXTRA = 3, CHOICES = 4;
const SETTINGS = "arena-set", SEEN = "arena-seen";
const COLORS = ["#ffb703", "#2ec4b6", "#ff5d8f", "#5aa9ff", "#a77dff", "#ff8c42", "#8ed34f", "#ff4d4d", "#4de1ff", "#f2e85c"];
/** Milliseconds for each phase; 0 waits for the players. */
const PACES = {
  calm: { ask: 45000 },
  free: {},
  quick: { ask: 25000, how: 25000, pick: 40000, ready: 8000, show: 12000, recap: 10000 },
};
const LEVELS = { mix: [1, 2, 3, 3], easy: [1, 1, 2, 2], hard: [2, 3, 3, 3] }; // of the 1st, 2nd, 3rd and deciding question
const GRABS = ["auto", "all", "some"]; // what the winner takes: all the land, or a tile per right answer more
/** Milliseconds between two captured tiles changing colour: a big land goes faster. */
const flip = (count) => Math.min(450, 3600 / count);
const PRACTICE = "why.csv"; // the category of the practice question
const GRACE = 700;       // an answer tapped in the last moment may still be on its way
const GONE = 10000;      // a challenger who left gets this long to come back
const DOUBLE = 700;      // a second press on "next" so soon was meant for the screen before

// The questions load once, when this file is first used: the game is ready when they are, also after a refresh.
const bank = await loadBank();

// st = {v, id, phase, step, at, order, names, colors, set: {pace, level, tour, all}, picks: {id: [keys]}, rows, cols,
//   tiles: [{r, c, o, cat}], used: {key: [item indexes]}, turn, duels, challenger, defender, tile,
//   q: null | {s, cat, i, n, c: [choices], ok, ans: {id: index}, trial}, score: {id: [was it right]}, right: {id: n},
//   out: [who lost all their land, first to last], result: null | {winner, loser, got: [tile indexes]}, ends, total, paused}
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

/** The one player whose phone has the "next" button. */
function leader() {
  const list = online();
  return (dueling() && duelists().find((id) => list.includes(id))) || st.order.find((id) => list.includes(id)) || null;
}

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
  enter(trial ? "try" : "ask", PACES[st.set.pace].ask);
  sounds.up();
}

// ---------- rules ----------

function enter(phase, ms = PACES[st.set.pace][phase]) {
  Object.assign(st, { phase, step: st.step + 1, at: now(), total: ms || 0, ends: ms ? now() + ms : 0, paused: 0 });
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
  if (alive.length === 1) { finish(); return; } // one player owns the whole board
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
  st.result = { winner: null, loser: null, got: [] };
  if (a !== b) {
    const [winner, loser] = a > b ? duelists() : duelists().reverse();
    st.result = { winner, loser, got: capture(winner, loser, st.set.all ? Infinity : Math.abs(a - b)) };
    if (!landOf(loser).length) st.out.push(loser);
  }
  enter("recap");
  if (a !== b) sounds.win();
}

/** Moves up to `count` tiles of the loser to the winner, each touching the winner's land, the attacked one first. */
function capture(winner, loser, count) {
  const got = [];
  while (got.length < count) {
    const theirs = st.tiles.map((t, i) => i).filter((i) => st.tiles[i].o === loser);
    if (!theirs.length) break;
    const mine = landOf(winner);
    const near = theirs.filter((i) => mine.some((m) => touching(m, st.tiles[i])));
    const list = near.length ? near : theirs;
    const i = list.includes(st.tile) ? st.tile : pick(list);
    st.tiles[i].o = winner;
    got.push(i);
  }
  return got;
}

function finish() {
  enter("end", 0);
  sounds.end();
}

/** What "next", or the end of the time, does in each phase. */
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

function next() {
  if (!NEXT[st.phase] || st.paused || now() - st.at < DOUBLE) return false;
  NEXT[st.phase]();
  return true;
}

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
  if (st.phase === "choose") return list.every((id) => st.picks[id]);
  if (st.phase === "ask" || st.phase === "try") return list.every((id) => id in st.q.ans);
  return false;
}

// ---------- the clock ----------

let timer = null, lastSec = -1, goneAt = 0;

function tick() {
  if (!st || !api.root || !api.root.isConnected) { clearInterval(timer); timer = null; return; }
  if (!st.paused) {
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
      set: { pace: settings.pace, level: settings.level, tour: settings.tour, all: settings.grab === "all" || (settings.grab !== "some" && n > 3) },
      picks: {}, rows: 0, cols: 0, tiles: [], used: {}, turn: -1, duels: 0, out: [],
      challenger: null, defender: null, tile: null, q: null, score: {}, right: {}, result: null,
    };
    enter("choose", 0);
    sounds.start();
    return undefined;
  },

  /** A tap from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    if (msg.id !== st.id || !st.order.includes(id) || st.paused) return false;
    if (msg.t === "next") return msg.step === st.step && ["how", "ready", "show", "recap"].includes(st.phase) && id === leader() && next();
    if (msg.t === "cats" && st.phase === "choose" && !st.picks[id] && Array.isArray(msg.c)) {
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
    const v = { id: st.id, me: id, phase, step: st.step, c: st.colors[id], paused: !!st.paused, land: landOf(id).length, of: st.tiles.length, right: st.right[id] || 0, all: st.set.all };
    if (st.ends) v.ends = st.ends;
    if (["how", "ready", "show", "recap"].includes(phase)) v.lead = id === leader();
    if (phase === "choose") {
      v.mine = (st.picks[id] || []).map((k) => face(k));
      if (!st.picks[id]) v.cats = Object.keys(bank.cats).map((k) => ({ k, ...face(k) }));
    }
    if (phase === "pick") {
      v.ch = nameOf(st.challenger);
      v.go = id === st.challenger;
    }
    if (["pick", "ready", "recap", "end"].includes(phase)) {
      const can = v.go ? targets() : [], got = phase === "recap" ? st.result.got : [];
      v.board = { rows: st.rows, cols: st.cols, t: st.tiles.map((t, i) => ({ r: t.r, c: t.c, color: st.colors[t.o], icon: face(t.cat).icon, name: face(t.cat).name,
        owner: nameOf(t.o), mine: t.o === id, can: can.includes(i), hit: phase === "ready" && i === st.tile, got: got.includes(i) })) };
    }
    if (dueling()) {
      v.role = id === st.challenger ? "attack" : id === st.defender ? "defend" : "crowd";
      v.two = duelists().map((p) => ({ name: nameOf(p), c: st.colors[p], n: pointsOf(p) }));
      v.cat = face(st.tiles[st.tile].cat);
    }
    if (q && ["ask", "try", "show"].includes(phase)) {
      const it = itemOf(q);
      v.q = { s: q.s, n: q.n, trial: q.trial, ask: bank.cats[q.cat].ask, clue: it.clue, img: it.image ? imageUrl(it.image) : "", c: q.c, mine: id in q.ans ? q.ans[id] : -1 };
      if (phase === "show") Object.assign(v.q, { ok: q.ok, why: it.why });
    }
    if (phase === "recap") {
      const { winner, loser, got } = st.result;
      v.res = winner ? { me: id === winner ? "won" : id === loser ? "lost" : "", n: got.length, winner: nameOf(winner), loser: nameOf(loser) } : { tie: true };
    }
    if (phase === "end") Object.assign(v, { rank: ranking().indexOf(id) + 1, champ: nameOf(ranking()[0]), mind: id === bestMind() });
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
      el("div.arHow", S.how().map(([icon, text]) => el("div", el("b", icon), text))),
      choice(S.paceLabel, "pace", Object.keys(PACES), S.paces),
      choice(S.levelLabel, "level", Object.keys(LEVELS), S.levels),
      choice(S.grabLabel, "grab", GRABS, S.grabs),
      el("label.arCheck", el("input", { type: "checkbox", checked: settings.tour, onchange: (e) => { settings.tour = e.target.checked; save(); } }), S.tour),
      el("p.note", S.bank(cats.length, cats.reduce((n, c) => n + c.items.length, 0))),
      el("div.arCats", cats.map((c) => el("span", c.icon, " ", c.name))),
      bank.problems.length > 0 && el("p.note", S.badLines, " ", el("bdi", bank.problems.join("، "))));
  },

  hostView(state, hostSide) {
    api = hostSide;
    draw();
    if (!timer) timer = setInterval(tick, 100);
  },
};

function loadSettings() {
  const saved = store.get(SETTINGS) || {};
  return {
    pace: Object.hasOwn(PACES, saved.pace || "") ? saved.pace : "calm",
    level: Object.hasOwn(LEVELS, saved.level || "") ? saved.level : "mix",
    grab: GRABS.includes(saved.grab) ? saved.grab : "auto",
    tour: saved.tour !== false,
  };
}

const face = (k) => ({ name: bank.cats[k].name, icon: bank.cats[k].icon });
/** Best first: the most land, then whoever lost theirs last. */
const worth = (id) => landOf(id).length * 100 || st.out.indexOf(id);
const ranking = () => [...st.order].sort((a, b) => worth(b) - worth(a));
/** Whoever has the most right answers. */
const bestMind = () => [...st.order].sort((a, b) => (st.right[b] || 0) - (st.right[a] || 0))[0];

// ---------- big screen ----------

let ui = null; // {root, stage, clock, pauseButton, nextButton, say, key}

const tag = (id) => el("span.arTag", { style: `--c:${st.colors[id]}` }, el("bdi", nameOf(id)));
const catBadge = (k) => el("span.arCat", face(k).icon, " ", face(k).name);

/**
 * The board: every land is one field in its owner's colour, with the owner's name on each tile.
 * After a duel the captured tiles turn over one by one, from the loser's colour to the winner's.
 */
function boardView() {
  const { phase, result } = st;
  const at = (r, c) => st.tiles.find((t) => t.r === r && t.c === c);
  const can = phase === "pick" ? targets() : [], got = phase === "recap" ? result.got : [];
  return el("div.arBoard", { style: `--cols:${st.cols};--rows:${st.rows}` }, st.tiles.map((t, i) => {
    const edge = (r, c) => { const n = at(r, c); return !n || n.o !== t.o; };
    const turn = got.indexOf(i);
    const cls = [
      edge(t.r - 1, t.c) ? "et" : "", edge(t.r + 1, t.c) ? "eb" : "", edge(t.r, t.c + 1) ? "ee" : "", edge(t.r, t.c - 1) ? "es" : "",
      can.includes(i) ? "can" : "", phase === "ready" && i === st.tile ? "hit" : "",
      phase === "ready" && !duelists().includes(t.o) ? "far" : "", turn >= 0 ? "got" : "", phase === "end" ? "all" : "",
    ].filter(Boolean).map((c) => "." + c).join("");
    const inside = (id) => [el("b", face(t.cat).icon), el("small", face(t.cat).name), el("em", el("bdi", nameOf(id)))];
    return el(`div.arTile${cls}`, { style: `--c:${st.colors[t.o]};--d:${turn >= 0 ? 500 + turn * flip(got.length) : (t.r + t.c) * 120}ms;grid-row:${t.r + 1};grid-column:${t.c + 1}` },
      inside(t.o), turn >= 0 && el("div.arWas", { style: `--c:${st.colors[result.loser]}` }, inside(result.loser)));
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

/** The two duelists, each with a mark for every question. */
const versus = () => el("div.arVs", duelists().map((id, i) => [i ? el("b", "⚔️") : null,
  el("div.arFighter", { style: `--c:${st.colors[id]}` }, el("bdi", nameOf(id)),
    el("span.arPips", Array.from({ length: Math.max(QUESTIONS, st.score[id].length) }, (_, n) => {
      const was = st.score[id][n];
      return el(`i${was === undefined ? "" : was ? ".ok" : ".no"}`, was === undefined ? "" : was ? "✓" : "✗");
    })))]));

function questionView() {
  const { q } = st, it = itemOf(q), shown = st.phase === "show", { ask: line } = bank.cats[q.cat];
  const size = [...it.clue].length;
  const clue = it.image ? el("div.arClue.img", el("img", { src: imageUrl(it.image), alt: "" }))
    : el(`div.arClue${size <= 14 ? ".short" : size > 60 ? ".tiny" : size > 32 ? ".long" : ""}`, { dir: "auto" }, it.clue);
  const got = st.order.filter((id) => q.ans[id] === q.ok);
  ui.people = el("div.arPeople");
  return el(`div.arQuestion${shown ? ".shown" : ""}${it.image ? ".pic" : ""}`,
    el("div.arQTop", q.trial ? el("div.arTrial", el("b", S.tryTitle), " ", S.tryText) : versus(),
      el("div.arQInfo", catBadge(q.cat), !q.trial && el("b", S.question(q.n)))),
    el("div.arQBody", line && el("p.arLine", line), clue),
    el("div.arFourBig", q.c.map((text, i) => el(`div${shown ? (i === q.ok ? ".ok" : ".no") : ""}`, el("b", shown && i === q.ok ? "✓" : S.letters[i]), el("span", { dir: "auto" }, text)))),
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
  how: () => el("div.arCentre", el("h1", S.howTitle), el("div.arHow", S.how(st.set.all).slice(1).map(([icon, text]) => el("div", el("b", icon), text)))),
  try: questionView,
  pick: () => mapView(bigName(st.challenger), el("h2", S.picksText), el("p", S.stake(st.set.all))),
  ready: () => mapView(versus(), el("div.arBigCat", el("b", face(st.tiles[st.tile].cat).icon), el("h2", face(st.tiles[st.tile].cat).name)), el("p", S.stake(st.set.all))),
  ask: questionView,
  show: questionView,
  recap: () => {
    const { winner, loser, got } = st.result;
    if (!winner) return mapView(versus(), el("h2", S.draw));
    return mapView(bigName(winner), el("div.arPlus", `+${got.length}`), el("h2", el("bdi", S.took(got.length, nameOf(loser)))),
      landOf(loser).length === 0 && el("p", el("bdi", S.lostAll(nameOf(loser)))));
  },
  end: () => {
    const [champ] = ranking(), mind = bestMind();
    return mapView(el("div.arCrown", "👑"), bigName(champ), el("h2", S.ownsAll),
      st.right[mind] ? el("p.arGold", el("bdi", S.bestMind(nameOf(mind), st.right[mind]))) : null,
      el("button.go.huge", { onclick: api.start }, S.newGame), el("button", { onclick: api.toLobby }, strings.common.toLobby));
  },
};

/** The line at the bottom: what is happening, and what to do now. */
function sayNow() {
  const r = st.result;
  switch (st.phase) {
    case "pick": return [el("b", el("bdi", S.picks(nameOf(st.challenger)))), S.picksText];
    case "ready": return [el("b", S.allAnswer)];
    case "recap": {
      const alive = st.order.filter((x) => landOf(x).length).length;
      return [el("b", r.winner && alive === 1 ? S.last : r.winner ? el("bdi", S.scoreLine(...duelists().flatMap((x) => [nameOf(x), pointsOf(x)]))) : S.drawText), r.winner && alive > 1 ? S.remain(alive) : ""];
    }
    case "show": if (!st.q.trial && st.q.n >= QUESTIONS && st.q.n < QUESTIONS + EXTRA && pointsOf(st.challenger) === pointsOf(st.defender)) return [el("b", S.tieBreak)]; break;
    case "ask": case "try": return [el("b", S.allAnswer)];
    default:
  }
  const id = leader();
  return ["how", "show"].includes(st.phase) && id && !st.total ? [el("bdi", S.nextFrom(nameOf(id)))] : [];
}
const NEXT_LABEL = { choose: S.chooseRest, pick: S.randomTile, ask: S.reveal, try: S.reveal };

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
    ui.nextButton = el("button.arNext", { onclick: () => { if (next()) api.refresh(); } });
    api.root.replaceChildren(el("div.arGame",
      el("div.arTop", ui.info, ui.clock, el("div.arControls", ui.pauseButton,
        el("button", { title: S.fullscreen, "aria-label": S.fullscreen, onclick: () => {
          try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } catch (e) { /* not allowed here */ }
        } }, "⛶"), end)),
      ui.shares, ui.stage, el("div.arFoot", ui.say, ui.nextButton)));
  }
  const { phase } = st, timed = !!(st.ends || st.paused);
  ui.info.textContent = st.duels && phase !== "end" ? S.duelNo(st.duels) : "";
  ui.clock.hidden = !timed;
  ui.pauseButton.hidden = !timed;
  ui.pauseButton.textContent = st.paused ? "▶" : "⏸";
  ui.pauseButton.title = st.paused ? S.resume : S.pause;
  ui.pauseButton.setAttribute("aria-label", ui.pauseButton.title);
  ui.nextButton.hidden = !NEXT[phase] || !!st.paused;
  ui.nextButton.textContent = NEXT_LABEL[phase] || S.next;
  ui.nextButton.classList.toggle("go", !NEXT_LABEL[phase]); // quiet where the game waits for the phones
  ui.say.replaceChildren(...sayNow());
  ui.say.parentNode.hidden = phase === "end";
  showShares();
  const key = JSON.stringify([st.id, st.step, !!st.paused, phase === "choose" && st.picks, api.players().map((p) => p.name)]);
  if (key !== ui.key) {
    ui.key = key;
    if (phase === "recap" && ui.flipped !== st.step) { // a sound for every tile that changes hands
      ui.flipped = st.step;
      st.result.got.forEach((_, i) => setTimeout(() => sounds.take(i), 500 + i * flip(st.result.got.length)));
    }
    ui.stage.replaceChildren(STAGES[phase](), ...(st.paused ? [el("div.arPaused", S.paused)] : []));
  }
  showPeople();
  showTime();
}

function showTime() {
  if (!ui || ui.clock.hidden) return;
  const ms = left(), sec = Math.ceil(ms / 1000), asking = st.phase === "ask" || st.phase === "try";
  ui.clock.firstChild.textContent = sec;
  ui.clock.style.setProperty("--left", st.total ? ms / st.total : 0);
  ui.clock.classList.toggle("low", asking && sec <= 5);
  if (asking && !st.paused && sec !== lastSec && sec <= 5 && sec > 0) sounds.tick();
  lastSec = sec;
}

// ---------- keyboard: space pauses, Enter is "next" ----------

document.addEventListener("click", wake);
document.addEventListener("keydown", (e) => {
  wake();
  if (!st || !api.root || !api.root.isConnected || e.repeat) return;
  if (e.target.closest && e.target.closest("button, a, input, select, textarea")) return;
  if (e.code === "Space") { e.preventDefault(); togglePause(); }
  if (e.code === "Enter" && ["how", "ready", "show", "recap"].includes(st.phase) && next()) api.refresh();
});

export default game;
