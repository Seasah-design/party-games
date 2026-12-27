// نشر الغسيل - the rules, and the big screen.
//
//   intro > write > show (one sentence at a time) > vote > result > intro ... > final
//
// Three kinds of rounds: "one" (everybody completes the same sentence), "named" (the same, about somebody in the
// room) and "mix" (two people each fill one gap of a sentence they can't see). Who wrote what stays on the big
// screen's computer until the result: only viewFor() decides what a phone gets.
import strings from "../../strings.js";
import { el, pick, shuffle, store } from "../../engine/ui.js";
import { KINDS, MIX, NAMED, ONE } from "./lines.js";
import { MAX_TEXT, sentence } from "./parts.js";
import { sounds, wake } from "./sound.js";

const S = strings.laundry;
const MAX = 12;
const INTRO = 5000, VOTE = 30000, RESULT = 12000, SHOW = { one: 5500, named: 5500, mix: 8000 };
const ROUNDS = [3, 6, 9], TIMES = [45, 60, 90];
const ORDER = ["one", "named", "mix"];
const VOTE_PTS = 100, BEST_PTS = 100;
const SETTINGS = "laundry-set", USED = "laundry-used";
const DECKS = { one: ONE, named: NAMED, mix: MIX };
const COLORS = ["#d6336c", "#1971c2", "#2b8a3e", "#e8590c", "#7048e8", "#0b7285", "#c2255c", "#5c940d", "#a61e4d", "#364fc7", "#995c00", "#495057"];
const LAUGH_GAP = 120; // ms between two laughs of one phone
// Control characters, invisible characters and direction overrides: never in an answer.
const JUNK = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

// st = {id, phase, round, rounds, time (s), kind, ends, total, paused (ms left while paused, else 0),
//   order: [player ids], names, colors, scores, about: [players who had a "named" round],
//   cards: [{s, name, gaps: [{kind, by: player id or null, text, idea: true if the game wrote it}], laughs}],
//   at (the card being shown), votes: {id: card}, res: null | {n: [votes per card], best: [cards], pts: {id: points}},
//   hall: [{s, name, texts, by, share}]}
let st = null;
let api = { players: () => [] };

// ---------- players ----------

const live = () => api.players().filter((p) => !p.left && st.order.includes(p.id));
const online = () => live().filter((p) => p.online);
const isOn = (id) => online().some((p) => p.id === id);
const nameOf = (id) => (api.players().find((p) => p.id === id) || { name: st.names[id] || "؟" }).name;
const left = () => (st.paused ? st.paused : Math.max(0, st.ends - Date.now()));
const lastRound = () => st.round === st.rounds;

// ---------- rules ----------

function enter(phase, ms) {
  Object.assign(st, { phase, total: ms, ends: ms ? Date.now() + ms : 0, paused: 0 });
}

/** New sentences. This browser remembers the old ones until all of them have been used. */
function draw(kind, count) {
  const all = DECKS[kind], saved = store.get(USED) || {};
  let used = Array.isArray(saved[kind]) ? saved[kind] : [];
  let fresh = all.filter(([s]) => !used.includes(s));
  if (fresh.length < count) { used = []; fresh = all; }
  const lines = shuffle(fresh).slice(0, count);
  store.set(USED, { ...saved, [kind]: [...used, ...lines.map(([s]) => s)] });
  return lines;
}

const card = ([s, ...kinds], writers, name) => ({ s, name, laughs: 0, gaps: kinds.map((kind, g) => ({ kind, by: writers[g], text: "", idea: false })) });

function nextRound() {
  st.round++;
  if (st.round > st.rounds) { final(); return; }
  const kind = ORDER[(st.round - 1) % ORDER.length];
  const writers = shuffle(online().length >= 3 ? online().map((p) => p.id) : st.order);
  const n = writers.length;
  let name = "";
  if (kind === "named") {
    let pool = writers.filter((id) => !st.about.includes(id));
    if (!pool.length) { st.about = []; pool = writers; }
    st.about.push(pool[0]);
    name = nameOf(pool[0]);
  }
  let cards;
  if (kind === "mix") {
    // Small groups: a sentence per player, and two gaps to fill for each. Bigger ones: a gap each, or the round drags on.
    const small = n <= 6;
    cards = draw(kind, small ? n : Math.ceil(n / 2)).map((line, i) => (
      card(line, small ? [writers[i], writers[(i + 1) % n]] : [writers[2 * i], writers[(2 * i + 1) % n]], "")));
  } else {
    const [line] = draw(kind, 1);
    cards = writers.map((id) => card(line, [id], name));
  }
  Object.assign(st, { kind, cards, at: 0, votes: {}, res: null });
  enter("intro", INTRO);
  sounds.round();
}

const startWrite = () => enter("write", st.time * 1000);
const tasks = (id) => st.cards.flatMap((c, i) => c.gaps.map((gap, g) => ({ i, g, gap }))).filter((t) => t.gap.by === id);
const written = (id) => tasks(id).every((t) => t.gap.text);

/** The time is up: empty sentences go, and the game fills a gap that is still open next to a written one. */
function endWrite() {
  st.cards = shuffle(st.cards.filter((c) => c.gaps.some((g) => g.text)));
  for (const c of st.cards) for (const g of c.gaps) if (!g.text) Object.assign(g, { text: pick(KINDS[g.kind].ideas), by: null, idea: true });
  if (!st.cards.length) { showResult(); return; }
  st.at = 0;
  showCard();
}

function showCard() {
  enter("show", SHOW[st.kind]);
  sounds.peg();
}

function afterCard() {
  if (st.at + 1 < st.cards.length) { st.at++; showCard(); return; }
  if (st.cards.length < 2) { showResult(); return; } // nothing to choose from
  enter("vote", VOTE);
  sounds.vote();
}

/** The cards this player may vote for: not their own, unless that leaves no choice (three players in a mix). */
function choices(id) {
  const all = st.cards.map((_, i) => i);
  const others = all.filter((i) => !st.cards[i].gaps.some((g) => g.by === id));
  return others.length > 1 || st.kind !== "mix" ? others : all;
}

function showResult() {
  const n = st.cards.map((_, i) => Object.values(st.votes).filter((v) => v === i).length);
  const most = Math.max(0, ...n), total = n.reduce((a, b) => a + b, 0);
  const best = most ? n.flatMap((x, i) => (x === most ? [i] : [])) : [];
  const pts = {};
  st.cards.forEach((c, i) => {
    for (const g of c.gaps) {
      if (!g.by || !n[i]) continue;
      const full = n[i] * VOTE_PTS + (best.includes(i) ? BEST_PTS : 0);
      pts[g.by] = (pts[g.by] || 0) + full * (g.idea ? 0.5 : 1) * (lastRound() ? 2 : 1);
    }
  });
  for (const [id, p] of Object.entries(pts)) st.scores[id] += p;
  for (const i of best) {
    const c = st.cards[i];
    st.hall.push({ s: c.s, name: c.name, texts: c.gaps.map((g) => g.text), by: authors(c), share: most / total + Math.min(c.laughs, 50) / 1000 });
  }
  st.res = { n, best, pts };
  enter("result", RESULT);
  if (most) sounds.win();
}

function final() {
  st.hall.sort((a, b) => b.share - a.share);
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
      || (st.phase === "vote" && here.every((id) => id in st.votes || !choices(id).length)));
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

  /** Latecomers can vote at once, and write too while the others are still writing the same sentence. */
  onJoin({ id, name }) {
    st.colors[id] = COLORS[st.order.length % COLORS.length];
    st.order.push(id);
    st.names[id] = name;
    st.scores[id] = 0;
    if (["intro", "write"].includes(st.phase) && st.kind !== "mix") {
      const [first] = st.cards;
      st.cards.push(card([first.s, first.gaps[0].kind], [id], first.name));
    }
  },

  /** For the ranking of the evening; a game stopped early keeps its points. */
  result: (stopped) => (st.phase === "final" || (stopped && Object.values(st.scores).some(Boolean))
    ? { id: st.id, sides: live().map((p) => ({ ids: [p.id], score: st.scores[p.id] })) } : null),

  /** A message from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    if (msg.id !== st.id || msg.r !== st.round || !st.order.includes(id)) return false; // too late
    if (msg.t === "text" || msg.t === "idea") {
      if (st.phase !== "write") return false;
      const task = Number.isInteger(msg.k) && tasks(id)[msg.k];
      if (!task || task.gap.text) return false;
      const text = msg.t === "idea" ? pick(KINDS[task.gap.kind].ideas) : clean(msg.v);
      if (!text) return false;
      Object.assign(task.gap, { text, idea: msg.t === "idea" });
      sounds.got();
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

  /** Everything this phone may know right now: never who wrote what, and in a mix not even the sentence. */
  viewFor(id) {
    const { phase } = st;
    const view = { id: st.id, r: st.round, rounds: st.rounds, kind: st.kind, phase, score: st.scores[id], c: st.colors[id], double: lastRound() };
    if (st.paused) view.left = st.paused; else if (st.ends) view.ends = st.ends;
    if (phase === "write") {
      const mine = tasks(id), k = mine.findIndex((t) => !t.gap.text);
      view.n = mine.length;
      view.k = k;
      if (k >= 0) {
        const { i, gap } = mine[k];
        if (st.kind === "mix") view.ask = KINDS[gap.kind].ask;
        else Object.assign(view, { s: st.cards[i].s, name: st.cards[i].name });
      } else view.mine = mine.map((t) => t.gap.text);
    }
    if (phase === "vote") {
      view.voted = id in st.votes;
      if (!view.voted) view.opts = choices(id).map((i) => ({ i, ...face(st.cards[i]) }));
    }
    if (phase === "result") {
      view.pts = st.res.pts[id] || 0;
      view.best = st.res.best.some((i) => st.cards[i].gaps.some((g) => g.by === id));
    }
    if (phase === "final") view.rank = place(id);
    return view;
  },

  // After a refresh of the big screen: the game waits, paused, for someone to press ▶.
  save: () => st,
  restore(data, hostSide) {
    if (!data || !Array.isArray(data.order) || !Array.isArray(data.cards) || !data.scores) return false;
    st = data;
    api = hostSide;
    if (NEXT[st.phase] && !st.paused) st.paused = Math.max(5000, st.ends - Date.now());
    return true;
  },

  settingsView(settings) {
    const choice = (label, key, values, text) => el("label.field", label,
      el("select", { value: String(settings[key]), onchange: (e) => { settings[key] = Number(e.target.value); store.set(SETTINGS, settings); } },
        values.map((v) => el("option", { value: String(v) }, text(v)))));
    return el("div",
      el("div.laHow", S.how.map(([icon, text]) => el("div", el("b", icon), text))),
      el("div.laChoices", choice(S.rounds, "rounds", ROUNDS, String), choice(S.time, "time", TIMES, S.seconds)));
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

let ui = null; // {root, stage, sky, key, clock, info, pauseButton}

const face = (c) => ({ s: c.s, name: c.name, texts: c.gaps.map((g) => g.text) });
const authors = (c) => [...new Set(c.gaps.map((g) => (g.by ? nameOf(g.by) : S.machine)))];
const place = (id) => st.order.filter((x) => st.scores[x] > st.scores[id]).length + 1;
const ranked = () => [...st.order].sort((a, b) => st.scores[b] - st.scores[a]);
const chip = (id, done) => el(`div.laChip${done ? ".done" : ""}${isOn(id) ? "" : ".off"}`, el("i", { style: `background:${st.colors[id]}` }), el("bdi", nameOf(id)));
const chips = (done) => el("div.laChips", st.order.map((id) => chip(id, done(id))));
const said = () => st.kind !== "mix" && el("div.laAsked", sentence({ s: st.cards[0].s, name: st.cards[0].name }));

/** All the sheets on their ropes. In a mix a sheet holds the whole sentence, otherwise only what was written. */
function ropes(order, extra = () => null) {
  const n = order.length, mix = st.kind === "mix";
  const columns = mix ? (n <= 2 ? n : n <= 4 ? 2 : 3) : (n <= 3 ? n : n <= 8 && n !== 5 && n !== 6 ? 4 : n <= 6 ? 3 : 4);
  const rows = Math.ceil(n / columns);
  const lines = Array.from({ length: rows }, (_, r) => order.slice(r * columns, (r + 1) * columns));
  return el(`div.laRopes${mix ? ".mix" : ""}`, { style: `--rows:${rows};--columns:${columns}` }, lines.map((line) => el("div.laRope", line.map((i) => {
    const c = st.cards[i];
    return el(`div.laSheet${st.res && st.res.best.includes(i) ? ".best" : ""}`, { style: `--tilt:${(i % 3) - 1}` },
      el("p", mix ? sentence(face(c)) : el("bdi", c.gaps[0].text)), extra(i));
  }))));
}

const STAGES = {
  intro: () => {
    const [name, text] = S.kinds[st.kind];
    return [el("h3", S.roundOf(st.round, st.rounds)), el("h1.laTitle", name), el("h2", text), lastRound() && el("div.laDouble", S.double)];
  },
  write: () => [said() || el("h1.laTitle", S.mixWrite), el("h2", S.writeNow), chips(written)],
  show: () => [el("h3", S.cardOf(st.at + 1, st.cards.length)),
    el("div.laRopes.single", { style: "--rows:1;--columns:1" }, el("div.laRope",
      el("div.laSheet", { style: `--tilt:${(st.at % 3) - 1}` }, el("p", sentence(face(st.cards[st.at]))))))],
  vote: () => [el("h2", S.voteNow), said(), ropes(st.cards.map((_, i) => i)), chips((id) => id in st.votes)],
  result: () => {
    if (!st.cards.length) return [el("h1.laTitle", S.emptyRope)];
    const order = st.cards.map((_, i) => i).sort((a, b) => st.res.n[b] - st.res.n[a]);
    return [el("h2", S.result), said(), ropes(order, (i) => el("small", el("bdi", authors(st.cards[i]).join(" + ")),
      el("b", S.votes(st.res.n[i])), st.cards[i].laughs ? el("b", `😂 ${st.cards[i].laughs}`) : null))];
  },
  final: () => {
    const list = ranked();
    return [el("h1.laTitle", S.first(nameOf(list[0]))),
      el("div.laFinal",
        el("div.laRank", list.map((id) => el(place(id) === 1 ? "div.first" : "div", el("b", String(place(id))), el("span", el("bdi", nameOf(id))), el("b", String(st.scores[id]))))),
        st.hall.length ? el("div.laHall", el("h3", S.hall), st.hall.map((h) => el("div.laSheet", el("p", sentence(h)), el("small", el("bdi", h.by.join(" + ")))))) : null),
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
  ui.info.textContent = timed ? `${S.roundOf(st.round, st.rounds)} · ${S.kinds[st.kind][0]}${lastRound() ? " · ×2" : ""}` : "";
  ui.clock.hidden = ui.pauseButton.hidden = ui.skipButton.hidden = !timed;
  ui.pauseButton.textContent = st.paused ? "▶" : "⏸";
  ui.pauseButton.title = ui.pauseButton.ariaLabel = st.paused ? S.resume : S.pause;
  // A new moment is drawn from scratch; while writing and voting only the names change, or the sheets would drop in again.
  const people = JSON.stringify(st.order.map((id) => [nameOf(id), isOn(id), st.phase === "write" && written(id), id in st.votes]));
  const key = JSON.stringify([st.id, st.round, st.phase, st.at, !!st.paused]);
  if (key !== ui.key) {
    ui.stage.replaceChildren(...STAGES[st.phase]().filter(Boolean), ...(st.paused ? [el("div.laPaused", S.paused)] : []));
  } else if (people !== ui.people) {
    const old = ui.stage.querySelector(".laChips");
    if (old) old.replaceWith(chips(st.phase === "write" ? written : (id) => id in st.votes));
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
