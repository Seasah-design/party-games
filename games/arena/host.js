// الساحة - the rules, the clock, and the big screen.
//
//   choose (3 categories each, one at a time in turns, none twice) > how (the rules in three lines) > try (a practice question)
//   then for every turn:  pick (a tile next to your land) > ready > ask > show > ask > show … > recap
//   after everyone's turns, if the host wants it, the final:  champ (everyone picks their strongest category, again in turns), then the same turns again
//   and at last end.
//
// One question at a time, the same for everybody, with four choices on the phones. In a duel only the
// answers of the two duelists decide: 3 questions, then up to 3 more while they are equal. If the attacker wins, the
// attacked tile is theirs; otherwise it stays with its owner. Someone without land can't attack any more but keeps
// answering, for the title of most right answers. After everyone's turns the biggest land wins (then the most right
// answers), or at once whoever owns the whole board.
//
// In the final, a setting that is off at first, the smallest land attacks, any opponent they like, in that opponent's strongest category. The winner,
// attacker or defender, takes all the land of the other, so every duel puts one player out and the last one owns the
// whole board. These duels are a speed round (phase "speed"): each of the two has their own 30 seconds, which run only
// while it is their turn. A right answer passes the turn; after a wrong one or a pass the same player gets another
// question, and their time runs on. Most right answers win. A tie gets up to three extra times; then the defender wins.
//
// Nobody ever has to touch the big screen: every phase but the end has a time (st.ends). After an answer or a duel
// people may want to talk, so there the game waits until everyone pressed "next" on their phone. A phase that waits for the players ends early when they are done. The clock runs here only; phones just show it.
import strings from "../../strings.js";
import { ask as confirmBox, el, pick, shuffle, store } from "../../engine/ui.js";
import { imageUrl, loadBank } from "./questions.js";
import { readLayout, touching } from "./layouts.js";
import { sounds, wake } from "./sound.js";

const S = strings.arena;
const VERSION = 10; // of the saved state
const MAX = 10, PICKS = 3, QUESTIONS = 3, EXTRA = 3, CHOICES = 4;
const SETTINGS = "arena-set", SEEN = "arena-seen";
const COLORS = ["#ffb703", "#2ec4b6", "#ff5d8f", "#5aa9ff", "#a77dff", "#ff8c42", "#8ed34f", "#ff4d4d", "#4de1ff", "#f2e85c"];
const PACES = { calm: 25, slow: 45, quick: 15 }; // seconds for a question
const SPEED = { each: 30000, extra: 10000, extras: 3, look: 1500 }; // ms: time of each player, extra time after a tie, how often, and how long a missed answer is shown
const LEVELS = { mix: [2, 2, 3, 3], easy: [1, 1, 2, 2], hard: [2, 3, 3, 3] }; // of the 1st, 2nd, 3rd and deciding question
const TURNS = ["all", "1", "2", "3"]; // turns to attack for everyone; all: no limit, until one player owns everything
/** With a final and no limit chosen, this many turns come before it. */
const turnsFor = (n) => (n <= 4 ? 3 : n <= 6 ? 2 : 1);
const PRACTICE = "why.csv"; // the category of the practice question
const GRACE = 700;       // an answer tapped in the last moment may still be on its way
const GONE = 10000;      // a challenger who left gets this long to come back

// The questions load once, when this file is first used: the game is ready when they are, also after a refresh.
const bank = await loadBank();

// st = {v, id, phase, step, at, order, names, colors, set: {pace, level, tour, final, duels: how many turns, before the final if there is one; 0: until one player owns everything}, picks: {id: [keys]}, draft: [who still has to choose a category, in order], wish: {id: [keys marked before their turn]}, rows, cols,
//   tiles: [{r, c, o, cat}], used: {key: [item indexes]}, turn, duels, challenger, defender, tile,
//   q: null | {s, cat, i, n, c: [choices], ok, ans: {id: index}, trial}, score: {id: [was it right]}, right: {id: n},
//   out: [who lost all their land, first to last], champ: null | {id: key}, in the final: everyone's strongest category,
//   speed: null | {on: whose turn, ms: {id: time left}, extras, until: the missed answer shows until the clock is here, null while asking},
//   result: null | {winner, loser, tiles: [indexes of those that changed hands]}, ends, total, paused,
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
const dueling = () => ["ready", "ask", "show", "speed", "recap"].includes(st.phase) && !(st.q && st.q.trial);

const alive = () => st.order.filter((id) => landOf(id).length);
/** In the final the whole land of a player stands for their strongest category. */
const catOf = (tile, owner = tile.o) => (st.champ && st.champ[owner]) || tile.cat;
const duelCat = () => (st.champ ? st.champ[st.defender] : st.tiles[st.tile].cat);

/** Tiles the challenger may attack: side by side with their land, or in the final everyone's. */
function targets() {
  const mine = landOf(st.challenger);
  return st.tiles.map((t, i) => i).filter((i) => {
    const t = st.tiles[i];
    return t.o !== st.challenger && (st.champ || mine.some((m) => touching(m, t)));
  });
}

// ---------- the questions ----------

/** The next question of a category: never one from this game, the wanted level if there is one, and rather one not seen on earlier evenings. With `short`, rather one that is quick to read. */
function drawItem(cat, level, short) {
  const { items } = bank.cats[cat];
  let used = (st.used[cat] = st.used[cat] || []);
  if (used.length >= items.length) used = st.used[cat] = [];
  const seen = new Set((store.get(SEEN) || {})[cat] || []);
  const cost = (it) => Math.abs(it.level - level) * 2 + (seen.has(it.id) ? 3 : 0) + (short ? Math.floor([it.clue, it.answer, ...it.wrong].join("").length / 40) : 0);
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
const SECONDS = { choose: 25, champ: 25, how: 180, pick: 45, ready: 6, speed: 0, show: 180, recap: 180, end: 0 };
const LATER = 15; // choosing, after the first category: by then everyone has read them
const TALK = ["how", "show", "recap"];
const WARN = 15000; // the clock of those phases appears this long before the end

function enter(phase) {
  const ms = 1000 * (phase === "choose" && st.order.some((id) => st.picks[id].length) ? LATER : phase === "ask" || phase === "try" ? PACES[st.set.pace] : phase === "ready" && st.champ ? 10 : SECONDS[phase]);
  Object.assign(st, { phase, step: st.step + 1, at: now(), total: ms, ends: ms ? now() + ms : 0, paused: 0, ready: [] });
}

// ---------- choosing categories, in turns ----------

const DRAFT = ["choose", "champ"];
const holders = (k) => st.order.filter((id) => (st.champ ? st.champ[id] === k : st.picks[id].includes(k)));

/** What this player may choose now: only what nobody has. When everything is taken (8 players or more), a second time. */
function openCats(id) {
  const keys = Object.keys(bank.cats), free = keys.filter((k) => !holders(k).length);
  return free.length ? free : keys.filter((k) => holders(k).length < 2 && !holders(k).includes(id));
}

function take(id, k) {
  if (st.champ) st.champ[id] = k; else st.picks[id].push(k);
  st.draft.shift();
  if (st.draft.length) { enter(st.phase); sounds.up(); takeMarked(); return; }
  if (st.champ) nextTurn(); else makeBoard();
}

/** What this player marked and may still have. */
const marks = (id) => { const open = openCats(id); return (st.wish[id] || []).filter((k) => open.includes(k)); };

/** Nobody waits for a player who already marked something: they take it the moment it is their turn. */
function takeMarked() {
  const [k] = marks(st.draft[0]);
  if (k) take(st.draft[0], k);
}

/** A tap on a category: marks it, or takes the mark away. More marks than they may still choose: the oldest goes. */
function mark(id, k, on) {
  const left = st.draft.filter((x) => x === id).length, list = marks(id);
  if (!left || on === list.includes(k) || !openCats(id).includes(k)) return false;
  st.wish[id] = on ? [...list, k].slice(-left) : list.filter((x) => x !== k);
  takeMarked();
  return true;
}

/** Too slow, or gone: a random category, in the final rather one of their own. */
function takeAny() {
  const [id] = st.draft, open = openCats(id), own = st.champ ? open.filter((k) => st.picks[id].includes(k)) : [];
  take(id, pick(own.length ? own : open));
}

/** In the final the most land chooses first. */
function startFinal() {
  st.champ = {};
  st.wish = {};
  st.draft = shuffle(alive()).sort((a, b) => landOf(b).length - landOf(a).length);
  enter("champ");
  sounds.start();
}

/** Everyone has their categories: deal out the land. */
function makeBoard() {
  const board = readLayout(st.order.length), owners = {}, bags = {};
  shuffle([...new Set(board.tiles.map((t) => t.letter))]).forEach((letter, i) => { owners[letter] = st.order[i]; });
  for (const id of st.order) bags[id] = shuffle(st.picks[id]);
  Object.assign(st, { rows: board.rows, cols: board.cols,
    tiles: board.tiles.map((t) => ({ r: t.r, c: t.c, o: owners[t.letter], cat: bags[owners[t.letter]].pop() })) });
  sounds.start();
  if (st.set.tour) enter("how"); else nextTurn();
}

/** Who attacks after this duel, or null when the turns are over or the final decides. */
function nextChallenger() {
  const n = st.order.length, list = alive();
  if (st.champ || list.length === 1 || (st.set.duels && st.duels >= st.set.duels)) return null;
  const can = list.some(isOn) ? list.filter(isOn) : list;
  return [...st.order, ...st.order].slice(st.turn % n + 1).find((id) => can.includes(id));
}

function nextTurn() {
  const n = st.order.length, list = alive();
  st.q = null;
  if (list.length === 1) { finish(); return; } // one player owns the whole board
  if (!st.champ && st.set.duels && st.duels >= st.set.duels) { if (st.set.final) startFinal(); else finish(); return; }
  const can = list.some(isOn) ? list.filter(isOn) : list; // away: the turn passes
  if (st.champ) st.turn = st.order.indexOf(can.reduce((a, b) => (landOf(b).length < landOf(a).length ? b : a)));
  else do st.turn++; while (!can.includes(st.order[st.turn % n]));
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

const ask = (n) => newQuestion(duelCat(), n, LEVELS[st.set.level][Math.min(n, QUESTIONS + 1) - 1]);

// ---------- the speed round of the final ----------

function startSpeed() {
  const [a, b] = duelists();
  st.speed = { on: a, ms: { [a]: SPEED.each, [b]: SPEED.each }, extras: 0, until: null };
  speedQuestion(a);
}

/** A question for one of the two; their clock starts. */
function speedQuestion(id) {
  const cat = duelCat(), i = drawItem(cat, 2, true);
  Object.assign(st.speed, { on: id, until: null });
  st.q = { s: st.step + 1, cat, i, n: 0, trial: false, ...choicesFor(cat, bank.cats[cat].items[i]), ans: {} };
  enter("speed");
  st.ends = now() + st.speed.ms[id];
}

/** `i` is -1 for a pass. */
function speedAnswer(id, i) {
  const { speed, q } = st, right = i === q.ok;
  speed.ms[id] = Math.max(0, st.ends - now());
  q.ans[id] = i;
  st.score[id].push(right);
  if (right) {
    sounds.ok();
    const other = duelists().find((x) => x !== id);
    if (speed.ms[other]) speedQuestion(other); else if (!speedOver()) speedQuestion(id);
    return;
  }
  sounds.miss();
  speed.until = speed.ms[id] - SPEED.look; // their time runs on while they see the right answer
  st.step++;
}

/** Ends the duel when nobody can catch up any more. */
function speedOver() {
  const { ms } = st.speed, [a, b] = duelists(), [x, y] = [a, b].map(pointsOf);
  if (!((!ms[a] && !ms[b] && x !== y) || (!ms[a] && y > x) || (!ms[b] && x > y))) return false;
  duelOver();
  return true;
}

/** The clock of the one whose turn it is ran out. */
function speedTimeUp() {
  const { speed } = st, other = duelists().find((x) => x !== speed.on);
  speed.ms[speed.on] = 0;
  if (speedOver()) return;
  if (speed.ms[other]) { speedQuestion(other); return; }
  if (speed.extras >= SPEED.extras) { duelOver(); return; }
  speed.extras++;
  for (const id of duelists()) speed.ms[id] = SPEED.extra;
  sounds.go();
  speedQuestion(st.challenger);
}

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
  duelOver();
}

/** Who won, and what changes hands. */
function duelOver() {
  const [a, b] = duelists().map(pointsOf);
  const winner = a > b ? st.challenger : a < b || st.champ ? st.defender : null;
  const loser = winner === st.challenger ? st.defender : st.challenger;
  const tiles = st.champ ? st.tiles.map((t, i) => i).filter((i) => st.tiles[i].o === loser) : a > b ? [st.tile] : [];
  st.result = { winner, loser, tiles };
  for (const i of tiles) st.tiles[i].o = winner;
  if (!landOf(loser).length) st.out.push(loser);
  enter("recap");
  if (tiles.length) sounds.win();
}

function finish() {
  enter("end");
  sounds.end();
}

/** What comes after each phase, when its time is up or everyone is done. */
const NEXT = {
  choose: takeAny,
  champ: takeAny,
  how: () => newQuestion(bank.cats[PRACTICE] ? PRACTICE : Object.keys(bank.cats)[0], 0, 1, true),
  try: reveal,
  pick: () => attack(pick(targets())),
  ready: () => (st.champ ? startSpeed() : ask(1)),
  speed: speedTimeUp,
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
    if (st.phase === "speed" && st.speed.until !== null && st.speed.until > 0 && left() <= st.speed.until) { st.speed.ms[st.speed.on] = left(); speedQuestion(st.speed.on); api.refresh(); return; }
    // The last one we waited for may have left instead of answering.
    if (allDone() || (st.ends && now() >= st.ends + (asking ? GRACE : 0))) { NEXT[st.phase](); api.refresh(); return; }
    const awaited = st.phase === "pick" ? st.challenger : DRAFT.includes(st.phase) ? st.draft[0] : null;
    if (awaited && !isOn(awaited) && online().length) {
      goneAt = goneAt || now();
      if (now() - goneAt > GONE) { goneAt = 0; NEXT[st.phase](); api.refresh(); return; }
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
  spot: () => [st.challenger, st.defender],

  onStart(players, settings) {
    if (players.length > MAX) return S.tooMany;
    if (Object.keys(bank.cats).length < PICKS) return S.noQuestions;
    const n = players.length, order = shuffle(players.map((p) => p.id));
    st = {
      v: VERSION, id: now().toString(36), step: 0, order,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      colors: Object.fromEntries(order.map((id, i) => [id, COLORS[i % COLORS.length]])),
      set: { pace: settings.pace, level: settings.level, tour: settings.tour, final: settings.final, duels: !settings.final && !Number(settings.turns) ? 0 : n * (Number(settings.turns) || turnsFor(n)) },
      picks: Object.fromEntries(order.map((id) => [id, []])), wish: {}, draft: Array.from({ length: PICKS }, (_, i) => (i % 2 ? [...order].reverse() : order)).flat(), rows: 0, cols: 0, tiles: [], used: {}, turn: -1, duels: 0, out: [], champ: null, speed: null,
      challenger: null, defender: null, tile: null, q: null, score: {}, right: {}, result: null,
    };
    enter("choose");
    sounds.start();
    return undefined;
  },

  /** For the ranking of the evening. */
  result: () => (st.phase === "end" ? { id: st.id, sides: st.order.map((id) => ({ ids: [id], score: worth(id) })) } : null),

  /** A tap from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    if (msg.id !== st.id || !st.order.includes(id) || st.paused) return false;
    if (msg.t === "next" && TALK.includes(st.phase) && msg.step === st.step) {
      if (st.ready.includes(id)) return false;
      st.ready.push(id);
    } else if (msg.t === "cat" && DRAFT.includes(st.phase) && msg.p === st.phase) {
      if (!mark(id, msg.k, msg.on === true)) return false;
    } else if (msg.t === "pick" && st.phase === "pick" && id === st.challenger) {
      if (!Number.isInteger(msg.tile) || !targets().includes(msg.tile)) return false;
      attack(msg.tile);
    } else if (msg.t === "ans" && st.phase === "speed" && msg.s === st.q.s) {
      if (id !== st.speed.on || id in st.q.ans || now() >= st.ends || !Number.isInteger(msg.i) || msg.i < -1 || msg.i >= st.q.c.length) return false;
      speedAnswer(id, msg.i);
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
    if (TALK.includes(phase)) Object.assign(v, { next: st.ready.includes(id) ? "sent" : "ask", warn: WARN, ...(st.ready.includes(id) && { wait: online().filter((x) => !st.ready.includes(x)).map(nameOf).join("، ") }) });
    if (DRAFT.includes(phase)) {
      const open = openCats(id), mine = st.champ ? [st.champ[id]].filter(Boolean) : st.picks[id], keys = Object.keys(bank.cats);
      v.mine = mine.map(face);
      v.ch = nameOf(st.draft[0]);
      v.go = id === st.draft[0];
      if (st.draft.includes(id)) { // in the final their own three come first
        v.marks = marks(id);
        v.full = v.marks.length >= st.draft.filter((x) => x === id).length;
        v.cats = (st.champ ? [...new Set([...st.picks[id], ...keys])] : keys).map((k) => ({ k, ...face(k), open: open.includes(k), by: holders(k).map((x) => st.colors[x]) }));
      }
    }
    if (st.champ) v.final = true;
    if (phase === "pick") {
      v.ch = nameOf(st.challenger);
      v.go = id === st.challenger;
    }
    if (["pick", "ready", "recap", "end"].includes(phase)) {
      const can = v.go ? targets() : [], got = phase === "recap" ? st.result.tiles : [];
      v.board = { rows: st.rows, cols: st.cols, t: st.tiles.map((t, i) => ({ r: t.r, c: t.c, color: st.colors[t.o], ...face(catOf(t)),
        owner: nameOf(t.o), mine: t.o === id, can: can.includes(i), hit: phase === "ready" && underAttack(i), got: got.includes(i) })) };
    }
    if (dueling()) {
      v.role = id === st.challenger ? "attack" : id === st.defender ? "defend" : "crowd";
      v.two = duelists().map((p) => ({ name: nameOf(p), c: st.colors[p] }));
      v.cat = face(duelCat());
    }
    if (phase === "speed") {
      v.go = id === st.speed.on;
      v.on = nameOf(st.speed.on);
      v.two.forEach((p, i) => { p.n = pointsOf(duelists()[i]); p.on = duelists()[i] === st.speed.on; });
    }
    if (q && (["ask", "try", "show"].includes(phase) || v.go && phase === "speed")) {
      const it = itemOf(q);
      v.q = { s: q.s, n: q.n, trial: q.trial, ask: it.image && it.clue ? "" : bank.cats[q.cat].ask, clue: it.clue, img: it.image ? imageUrl(it.image) : "", c: q.c, mine: id in q.ans ? q.ans[id] : -1 };
      if (phase === "speed" && id in q.ans) v.q.ok = q.ok;
      if (phase === "show") Object.assign(v.q, { ok: q.ok, why: it.why, votes: q.c.map((_, i) => voters(i)) });
    }
    if (phase === "recap") {
      const { winner, loser, tiles } = st.result;
      v.res = { got: tiles.length > 0, won: id === winner, lost: id === loser, w: nameOf(winner || st.defender), l: nameOf(loser), me: id === st.challenger ? "attack" : id === st.defender ? "defend" : "", a: nameOf(st.challenger), d: nameOf(st.defender), cat: face(duelCat()).name,
        score: S.scoreLine(...duelists().flatMap((x) => [nameOf(x), pointsOf(x)])), tie: !winner, next: nextChallenger() && nameOf(nextChallenger()), nextMe: nextChallenger() === id };
    }
    if (phase === "end") Object.assign(v, { rank: ranking().indexOf(id) + 1, champ: champions().map(nameOf).join("، "), won: champions().includes(id), why: whyWon(), mind: id === bestMind() });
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
    return el("div.arSetup",
      choice(S.paceLabel, "pace", Object.keys(PACES), S.paces),
      choice(S.levelLabel, "level", Object.keys(LEVELS), S.levels),
      choice(S.turnsLabel, "turns", TURNS, S.turns),
      el("label.arCheck", el("input", { type: "checkbox", checked: settings.tour, onchange: (e) => { settings.tour = e.target.checked; save(); } }), S.tour),
      el("label.arCheck", el("input", { type: "checkbox", checked: settings.final, onchange: (e) => { settings.final = e.target.checked; save(); } }), S.finalLabel),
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
    turns: TURNS.includes(saved.turns) ? saved.turns : "all",
    tour: saved.tour !== false,
    final: saved.final === true,
  };
}

const face = (k) => ({ name: bank.cats[k].name, icon: bank.cats[k].icon });
/** Best first: the most land, then the most right answers; without land, whoever lost it last. */
const worth = (id) => (landOf(id).length ? landOf(id).length * 1000 + (st.right[id] || 0) : st.out.indexOf(id));
const ranking = () => [...st.order].sort((a, b) => worth(b) - worth(a));
/** One winner, or more if both land and right answers are equal. */
const champions = () => { const list = ranking(); return list.filter((id) => worth(id) === worth(list[0])); };

/** One line on why they won. */
function whyWon() {
  const [a, b] = ranking(), land = landOf(a).length;
  if (land === st.tiles.length) return st.champ ? S.whyFinal : S.whyAll;
  if (champions().length > 1) return S.whyShared(land);
  if (landOf(b).length === land) return S.whyRight(land, st.right[a] || 0, st.right[b] || 0);
  return S.whyLand(land, st.tiles.length);
}
/** Whoever has the most right answers. */
const bestMind = () => [...st.order].sort((a, b) => (st.right[b] || 0) - (st.right[a] || 0))[0];

// ---------- big screen ----------

let ui = null; // {root, stage, clock, pauseButton, say, key}

const catBadge = (k) => el("span.arCat", face(k).icon, " ", face(k).name);

/** Is this tile at stake now? In the final that is all the land of the one attacked. */
const underAttack = (i) => (st.champ ? st.tiles[i].o === st.defender : i === st.tile);

/**
 * The board: every land is one field in its owner's colour, with the owner's name on each tile.
 * A captured tile turns over, from the loser's colour to the winner's.
 */
function boardView() {
  const { phase, result } = st;
  const at = (r, c) => st.tiles.find((t) => t.r === r && t.c === c);
  const can = phase === "pick" ? targets() : [], got = phase === "recap" ? result.tiles : [];
  return el("div.arBoard", { style: `--cols:${st.cols};--rows:${st.rows}` }, st.tiles.map((t, i) => {
    const edge = (r, c) => { const n = at(r, c); return !n || n.o !== t.o; };
    const cls = [
      edge(t.r - 1, t.c) ? "et" : "", edge(t.r + 1, t.c) ? "eb" : "", edge(t.r, t.c + 1) ? "ee" : "", edge(t.r, t.c - 1) ? "es" : "",
      can.includes(i) ? "can" : "", phase === "ready" && underAttack(i) || phase === "recap" && !got.length && i === st.tile ? "hit" : "",
      phase === "ready" && !duelists().includes(t.o) ? "far" : "", got.includes(i) ? "got" : "", phase === "end" ? "all" : "",
    ].filter(Boolean).map((c) => "." + c).join("");
    const inside = (id) => [el("b", face(catOf(t, id)).icon), el("small", face(catOf(t, id)).name), el("em", el("bdi", nameOf(id)))];
    return el(`div.arTile${cls}`, { style: `--c:${st.colors[t.o]};--d:${got.includes(i) ? 900 + got.indexOf(i) * 180 : (t.r + t.c) * 120}ms;grid-row:${t.r + 1};grid-column:${t.c + 1}` },
      inside(t.o), got.includes(i) && el("div.arWas", { style: `--c:${st.colors[result.loser]}` }, inside(result.loser)));
  }));
}

/** The board, and beside it what is going on. */
const mapView = (...side) => el("div.arMap", boardView(), el("div.arPanel", side));
const stake = () => (st.champ ? S.stakeAll : S.stake);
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

/** Who chose this answer: the two duelists stand out, the others are small. */
const voters = (i) => {
  const all = st.order.filter((id) => st.q.ans[id] === i), fight = st.q.trial ? [] : duelists();
  return [...all.filter((id) => fight.includes(id)), ...all.filter((id) => !fight.includes(id))]
    .map((id) => ({ name: nameOf(id), c: st.colors[id], main: fight.includes(id) }));
};

/** The two duelists, each with a mark for every question. */
const versus = () => el("div.arVs", duelists().map((id, i) => [i ? el("b", "⚔️") : null,
  el("div.arFighter", { style: `--c:${st.colors[id]}` }, el("bdi", nameOf(id)),
    el("span.arPips", Array.from({ length: Math.max(QUESTIONS, st.score[id].length) }, (_, n) => {
      const was = st.score[id][n];
      return el(`i${was === undefined ? "" : was ? ".ok" : ".no"}`, was === undefined ? "" : was ? "✓" : "✗");
    })))]));

/** The speed round: both clocks and scores, and the question of whoever's turn it is. */
function speedView() {
  const { q, speed } = st, over = speed.until !== null;
  ui.clocks = {};
  const side = (id) => el(`div.arRacer${id === speed.on ? ".on" : ""}`, { style: `--c:${st.colors[id]}` },
    el("bdi", nameOf(id)), el("b", String(pointsOf(id))), (ui.clocks[id] = el("span")));
  return el(`div.arQuestion${itemOf(q).image ? ".pic" : ""}`,
    el("div.arRace", side(st.challenger), catBadge(q.cat), side(st.defender)),
    clueView(q),
    el("div.arFourBig", q.c.map((text, i) => el(`div${over ? (i === q.ok ? ".ok" : ".no") : ""}`, el("b", over && i === q.ok ? "✓" : S.letters[i]), el("span", { dir: "auto" }, text)))));
}

function clueView(q) {
  const it = itemOf(q), { ask: line } = bank.cats[q.cat], size = [...it.clue].length;
  const top = it.image && it.clue ? it.clue : line;
  return el("div.arQBody", top && el("p.arLine", top),
    it.image ? el("div.arClue.img", el("img", { src: imageUrl(it.image), alt: "" }))
      : el(`div.arClue${size <= 14 ? ".short" : size > 60 ? ".tiny" : size > 32 ? ".long" : ""}`, { dir: "auto" }, it.clue));
}

function questionView() {
  const { q } = st, it = itemOf(q), shown = st.phase === "show";
  const silent = st.order.filter((id) => !(id in q.ans));
  ui.people = el("div.arPeople");
  return el(`div.arQuestion${shown ? ".shown" : ""}${it.image ? ".pic" : ""}`,
    el("div.arQTop", q.trial ? el("div.arTrial", el("b", S.tryTitle), " ", S.tryText) : versus(),
      el("div.arQInfo", catBadge(q.cat), !q.trial && el("b", S.question(q.n)))),
    clueView(q),
    el("div.arFourBig", q.c.map((text, i) => el(`div${shown ? (i === q.ok ? ".ok" : ".no") : ""}`, el("b", shown && i === q.ok ? "✓" : S.letters[i]), el("span", { dir: "auto" }, text),
      shown && el("div.arVotes", voters(i).map((p) => el(`span${p.main ? ".main" : ""}`, { style: `--c:${p.c}` }, el("bdi", p.name))))))),
    shown ? el("div.arWhy", it.why && el("p", "💡 ", it.why),
      silent.length > 0 && el("div.arPeople", el("span", S.silent), silent.map((id) => el("span", el("bdi", nameOf(id)))))) : ui.people);
}

/** Who has answered (or chosen), brought up to date without drawing the question again. */
function showPeople() {
  if (!ui.people || (st.phase !== "ask" && st.phase !== "try")) return;
  const list = online();
  ui.people.replaceChildren(el("span", S.answered(list.filter((id) => id in st.q.ans).length, list.length)),
    ...list.map((id) => el(`span.arTag${id in st.q.ans ? "" : ".wait"}`, { style: `--c:${st.colors[id]}` }, id in st.q.ans ? "✓ " : "… ", el("bdi", nameOf(id)))));
}

/** Whose turn it is to choose, and all categories: a taken one has the colour and name of its owner. */
function draftView() {
  return el("div.arCentre", el("div.arDraftTop", el("h1", st.champ ? S.finalTitle : S.chooseTitle), bigName(st.draft[0])), el("p", st.champ ? S.finalText : S.chooseText),
    el("div.arDraft", Object.keys(bank.cats).map((k) => {
      const by = holders(k);
      return el(`div${by.length ? ".taken" : ""}`, { style: by.length ? `--c:${st.colors[by[0]]}` : "" }, el("b", face(k).icon), el("span", face(k).name),
        by.length > 0 && el("em", el("bdi", by.map(nameOf).join("، "))));
    })));
}

const STAGES = {
  choose: draftView,
  champ: draftView,
  how: () => el("div.arCentre", el("h1", S.howTitle), el("div.arHow", [...S.how.slice(1, -1), st.set.final ? S.howFinal : st.set.duels ? S.how[S.how.length - 1] : S.howAll].map(([icon, text]) => el("div", el("b", icon), text)))),
  try: questionView,
  pick: () => mapView(bigName(st.challenger), el("h2", S.picksText), el("p", stake())),
  ready: () => mapView(st.champ ? el("div.arVs", bigName(st.challenger), el("b", "⚔️"), bigName(st.defender)) : versus(), el("div.arBigCat", el("b", face(duelCat()).icon), el("h2", face(duelCat()).name)), el("p", stake()), st.champ && el("p", S.speedRule)),
  ask: questionView,
  show: questionView,
  speed: speedView,
  recap: () => {
    const { winner, loser, tiles } = st.result, cat = duelCat();
    const square = el("div.arBigCat", el("b", face(cat).icon), el("h2", face(cat).name));
    if (!tiles.length) return mapView(winner ? null : el("h2", S.draw), square, el("h2", el("bdi", S.keeps(nameOf(st.defender)))));
    return mapView(bigName(winner), el("div.arPlus", `+${tiles.length}`), st.champ ? null : square,
      el("p", el("bdi", st.champ ? S.takesAll(nameOf(loser)) : landOf(loser).length ? S.takenFrom(nameOf(loser)) : S.lostAll(nameOf(loser)))));
  },
  end: () => {
    const mind = bestMind();
    return mapView(champions().map((id) => el("h1.arBigName", { style: `--c:${st.colors[id]}` }, "👑 ", el("bdi", nameOf(id)))), el("h2", whyWon()),
      el("div.arTable", el("div.arHead", el("span"), el("b", S.landHead), el("b", S.rightHead)), ranking().map((id) => el("div", { style: `--c:${st.colors[id]}` },
        el("span", el("i.arDot"), " ", el("bdi", nameOf(id)), id === mind && st.right[id] ? " 🧠" : ""), el("b", String(landOf(id).length)), el("b", String(st.right[id] || 0))))),
      el("div.arEndButtons", el("button.go", { onclick: api.start }, S.newGame), el("button", { onclick: api.toLobby }, strings.common.toLobby)));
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
    case "choose": case "champ": return [el("b", el("bdi", S.picks(nameOf(st.draft[0])))), S.chooseRest];
    case "how": return waiting();
    case "pick": return [el("b", el("bdi", S.picks(nameOf(st.challenger)))), st.champ ? S.picksText : st.set.final ? S.goalFinal : st.set.duels ? S.goal : S.goalAll];
    case "ready": return [el("b", st.champ ? S.speedTitle : S.allAnswer)];
    case "speed": return [el("b", el("bdi", S.picks(nameOf(st.speed.on)))), st.speed.extras ? S.extraTime : S.speedHint];
    case "recap": return [el("b", el("bdi", S.scoreLine(...duelists().flatMap((x) => [nameOf(x), pointsOf(x)])))), !st.champ && st.duels === st.set.duels && alive().length > 1 ? (st.set.final ? S.lastFinal : S.last) : nextChallenger() ? el("bdi", S.nextTurnOf(nameOf(nextChallenger()))) : "", ...waiting()];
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
    const end = el("button", { title: S.end, "aria-label": S.end, onclick: async () => {
      if (st.phase === "end" || !st.tiles.length) { api.toLobby(); return; }
      if (!await confirmBox(S.confirmEnd)) return;
      st.paused = 0;
      finish(); // the points so far count
      api.refresh();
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
  ui.info.textContent = phase === "end" ? "" : st.champ ? S.finalTitle : st.duels ? S.duelNo(st.duels, st.set.duels) : "";
  ui.pauseButton.hidden = !timed;
  ui.pauseButton.textContent = st.paused ? "▶" : "⏸";
  ui.pauseButton.title = st.paused ? S.resume : S.pause;
  ui.pauseButton.setAttribute("aria-label", ui.pauseButton.title);
  ui.say.replaceChildren(...sayNow());
  ui.say.parentNode.hidden = phase === "end";
  showShares();
  const key = JSON.stringify([st.id, st.step, !!st.paused, api.players().map((p) => p.name)]);
  if (key !== ui.key) {
    ui.key = key;
    if (phase === "recap" && ui.flipped !== st.step) { // a sound when the tile changes hands
      ui.flipped = st.step;
      if (st.result.tiles.length) setTimeout(() => sounds.take(), 900);
    }
    ui.stage.replaceChildren(STAGES[phase](), ...(st.paused ? [el("div.arPaused", S.paused)] : []));
  }
  showPeople();
  showTime();
}

function showTime() {
  if (!ui) return;
  const ms = left();
  if (st.phase === "speed") {
    ui.clock.hidden = true;
    for (const id of duelists()) {
      const t = id === st.speed.on ? ms : st.speed.ms[id], sec = Math.ceil(t / 1000), box = ui.clocks[id];
      box.textContent = String(sec);
      box.classList.toggle("low", sec <= 5);
      if (id === st.speed.on && !st.paused && sec !== lastSec && sec <= 5 && sec > 0) sounds.tick();
      if (id === st.speed.on) lastSec = sec;
    }
    return;
  }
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
