// عامل حالو فاهم - the rules, and the big screen.
//
//   intro > answer > talk > vote > suspense > verdict > answer ... (3 investigations) > roundEnd > intro ... > final
//
// The secret: the question never goes to the faker's phone before the verdict.
// The big screen, which everyone sees, shows neither the question nor the
// answers before the verdict: while talking it shows only the scores, and the
// players say their answers out loud. Only viewFor() decides what a phone gets.
import strings from "../../strings.js";
import { ask, el, shuffle, store } from "../../engine/ui.js";
import { COLORS, ESCAPED, HANDS, MISSED, PROMPTS, SURVIVED, TASK_PTS, TYPES } from "./prompts.js";
import { beep, jingle, wake } from "./sound.js";

const S = strings.fahem;
const MAX = 8;
const INTRO = 8000, VOTE = 25000, SUSPENSE = 10000, VERDICT = 15000, ROUND_END = 10000;
const ROUNDS = [3, 4, 5, 6, 7, 8], ANSWER = [20, 30, 45], TALK = [30, 45, 60, 90, 120];
const SETTINGS = "fahem-set";
const MAX_WORDS = 24;
const TIMED = ["intro", "answer", "talk", "vote", "suspense", "verdict", "roundEnd"];
// Control characters, invisible characters and direction overrides: never in an answer.
const JUNK = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

// st = {id, phase, round, rounds, ansTime, talkTime, seq (type of each round), type, faker, prompts (3), task,
//   ends, total, paused (ms left while paused, else 0), used: {type: [questions]}, fk: {id: times faker},
//   order: [player ids], names, colors, scores, answers: {id: value}, votes: {id: id}, skips: {id: true},
//   res (last verdict), delta: {id: points this round}, stats: {id: {hits, fkPts, wrong, caught}}}
let st = null;
let api = { players: () => [] };

// ---------- players ----------

const live = () => api.players().filter((p) => !p.left && st.order.includes(p.id));
const online = () => live().filter((p) => p.online);
const inGame = () => st.order.map((id) => ({ id, name: nameOf(id), online: online().some((p) => p.id === id) }));
const nameOf = (id) => (api.players().find((p) => p.id === id) || { name: st.names[id] || "؟" }).name;
const stat = (id) => (st.stats[id] = st.stats[id] || { hits: 0, fkPts: 0, wrong: 0, caught: 0 });
const question = () => st.prompts[st.task];
const left = () => (st.paused ? st.paused : Math.max(0, st.ends - Date.now()));

// ---------- rules ----------

function enter(phase, ms) {
  Object.assign(st, { phase, total: ms, ends: ms ? Date.now() + ms : 0, paused: 0 });
}

function nextRound() {
  st.round++;
  if (st.round > st.rounds) { final(); return; }
  const pool = online().length >= 3 ? online().map((p) => p.id) : st.order;
  const least = Math.min(...pool.map((id) => st.fk[id] || 0));
  const faker = shuffle(pool.filter((id) => (st.fk[id] || 0) === least))[0];
  st.fk[faker] = (st.fk[faker] || 0) + 1;
  const type = st.seq[st.round - 1];
  let fresh = PROMPTS[type].filter((q) => !st.used[type].includes(q));
  if (fresh.length < 3) { st.used[type] = []; fresh = PROMPTS[type]; }
  const prompts = shuffle(fresh).slice(0, 3);
  st.used[type].push(...prompts);
  Object.assign(st, { faker, type, prompts, task: 0, delta: {}, res: null });
  enter("intro", INTRO);
}

function startTask() {
  Object.assign(st, { answers: {}, votes: {}, skips: {} });
  enter("answer", st.ansTime * 1000);
}

// Talking: everyone says their answer out loud. The big screen shows only the scores.
function endAnswer() {
  st.skips = {};
  enter("talk", st.talkTime * 1000);
  jingle([392, 523, 659]);
}

function startVote() {
  st.votes = {};
  enter("vote", VOTE);
  beep(440, 0.2, "square", 0.08);
}

/** Counts the votes, but shows nothing yet: the result waits for the reveal. */
function endVote() {
  const tally = {};
  for (const id of Object.values(st.votes)) tally[id] = (tally[id] || 0) + 1;
  const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  const top = sorted.length && (sorted.length === 1 || sorted[0][1] > sorted[1][1]) ? sorted[0][0] : null;
  const caught = top === st.faker, k = st.task, pts = {};
  const add = (id, n) => { pts[id] = (pts[id] || 0) + n; };
  for (const [voter, target] of Object.entries(st.votes)) {
    if (voter !== st.faker && target === st.faker) add(voter, caught ? TASK_PTS[k] : MISSED);
  }
  if (!caught) add(st.faker, SURVIVED + (k === 2 ? ESCAPED : 0));
  st.res = { tally: sorted, top, caught, k, pts, last: caught || k === 2, shown: false };
  enter("suspense", SUSPENSE);
  beep(220, 0.5, "triangle", 0.12);
}

/** The reveal: the question, every answer, the votes, and the points. */
function showVerdict() {
  const r = st.res;
  if (!r.shown) { // only once, even after a refresh of the big screen
    r.shown = true;
    for (const [id, n] of Object.entries(r.pts)) { st.scores[id] += n; st.delta[id] = (st.delta[id] || 0) + n; }
    for (const [voter, target] of Object.entries(st.votes)) if (voter !== st.faker && target === st.faker) stat(voter).hits++;
    if (r.caught) stat(st.faker).caught++;
    else {
      stat(st.faker).fkPts += r.pts[st.faker] || 0;
      if (r.top) stat(r.top).wrong++;
    }
  }
  enter("verdict", VERDICT);
  if (r.caught) jingle([523, 659, 784, 1046, 1318], 90); else jingle([392, 330, 262], 160);
}

function afterVerdict() {
  if (st.res.last) { enter("roundEnd", ROUND_END); jingle([784, 659, 784, 1046]); return; }
  st.task++;
  startTask();
}

function final() {
  enter("final", 0);
  jingle([523, 659, 784, 1046, 784, 1046], 140);
}

const NEXT = { intro: startTask, answer: endAnswer, talk: startVote, vote: endVote, suspense: showVerdict, verdict: afterVerdict, roundEnd: nextRound };

function togglePause() {
  if (!TIMED.includes(st.phase)) return;
  if (st.paused) { const ms = st.paused; st.paused = 0; st.ends = Date.now() + ms; }
  else st.paused = Math.max(1000, st.ends - Date.now());
  api.refresh();
}

/** Checks one answer; null if it doesn't fit this investigation. */
function valid(id, v) {
  if (st.type === "hands") return v === "up" || v === "down" ? v : null;
  if (st.type === "number") return Number.isInteger(v) && v >= 0 && v <= 10 ? v : null;
  if (st.type === "point") return typeof v === "string" && v !== id && st.order.includes(v) ? v : null;
  if (st.type === "write" && typeof v === "string") {
    const text = Array.from(v.slice(0, 200).replace(JUNK, "").replace(/\s+/g, " ").trim()).slice(0, MAX_WORDS).join("").trim();
    return text || null;
  }
  return null;
}

// ---------- the clock ----------

let timer = null, lastSec = -1;

function tick() {
  if (!st || !api.root || !api.root.isConnected) { clearInterval(timer); timer = null; return; }
  if (!st.paused && st.ends && Date.now() >= st.ends) { st.ends = 0; NEXT[st.phase](); api.refresh(); return; }
  // Everyone still here has answered or voted: no need to wait for the ones who left.
  const here = online();
  if (st.phase === "answer" && here.length && here.every((p) => p.id in st.answers)) { endAnswer(); api.refresh(); return; }
  if (st.phase === "vote" && here.length && here.every((p) => p.id in st.votes)) { endVote(); api.refresh(); return; }
  showTime();
}

const game = {
  id: "fahem",
  minPlayers: 3,
  maxPlayers: MAX,
  settings: loadSettings(),
  get state() { return st; },

  onStart(players, settings) {
    if (players.length > MAX) return S.tooMany;
    const seq = [];
    while (seq.length < settings.rounds) {
      const batch = shuffle(Object.keys(TYPES));
      if (batch[0] === seq[seq.length - 1]) batch.push(batch.shift());
      seq.push(...batch);
    }
    st = {
      id: Date.now().toString(36), round: 0, rounds: settings.rounds, ansTime: settings.ans, talkTime: settings.disc,
      seq: seq.slice(0, settings.rounds), used: (st && st.used) || { hands: [], number: [], point: [], write: [] },
      fk: {}, stats: {}, answers: {}, votes: {}, skips: {}, delta: {}, res: null, paused: 0,
      order: players.map((p) => p.id),
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      colors: Object.fromEntries(players.map((p, i) => [p.id, COLORS[i % COLORS.length]])),
      scores: Object.fromEntries(players.map((p) => [p.id, 0])),
    };
    jingle([523, 659, 784, 1046]);
    nextRound();
    return undefined;
  },

  /** For the ranking of the evening. */
  result: () => (st.phase === "final" ? { id: st.id, sides: st.order.map((id) => ({ ids: [id], score: st.scores[id] })) } : null),

  /** A message from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    if (msg.id !== st.id || msg.r !== st.round || msg.k !== st.task || !st.order.includes(id)) return false; // too late
    if (msg.t === "ans") {
      if (st.phase !== "answer" || id in st.answers) return false;
      const v = valid(id, msg.v);
      if (v == null) return false;
      st.answers[id] = v;
      beep(880, 0.06);
      return true;
    }
    if (msg.t === "vote") {
      if (st.phase !== "vote" || id in st.votes || typeof msg.v !== "string" || msg.v === id || !st.order.includes(msg.v)) return false;
      st.votes[id] = msg.v;
      beep(520, 0.06);
      return true;
    }
    if (msg.t === "skip" && st.phase === "talk") {
      if (st.skips[id]) delete st.skips[id]; else st.skips[id] = true;
      if (Object.keys(st.skips).filter((x) => online().some((p) => p.id === x)).length > online().length / 2) startVote();
      return true;
    }
    return false;
  },

  /** Everything this phone may know right now. The question only goes to innocents, and to everyone from the verdict on. */
  viewFor(id) {
    const fk = id === st.faker, { phase } = st;
    const view = {
      id: st.id, r: st.round, k: st.task, phase, rounds: st.rounds, type: st.type,
      score: st.scores[id], c: st.colors[id], paused: !!st.paused,
    };
    if (st.paused) view.left = st.paused; else if (st.ends) view.ends = st.ends;
    const others = () => st.order.filter((x) => x !== id).map((x) => ({ p: x, name: nameOf(x), c: st.colors[x] }));
    if (TIMED.includes(phase)) view.fk = fk;
    if (phase === "answer" || phase === "talk") {
      if (!fk) view.q = question();
      if (id in st.answers) view.mine = st.type === "point" ? nameOf(st.answers[id]) : st.answers[id]; // only their own
    }
    if (phase === "answer") {
      view.done = id in st.answers;
      if (st.type === "point" && !view.done) view.opts = others();
    }
    if (phase === "talk") view.skip = !!st.skips[id];
    if (phase === "vote") { if (id in st.votes) view.voted = nameOf(st.votes[id]); else view.opts = others(); }
    if (phase === "verdict") {
      view.q = question();
      view.res = { caught: st.res.caught, top: st.res.top ? nameOf(st.res.top) : null, last: st.res.last, pts: st.res.pts[id] || 0 };
    }
    if (phase === "roundEnd") Object.assign(view, { faker: nameOf(st.faker), delta: st.delta[id] || 0 });
    if (phase === "final") view.rank = st.order.filter((x) => st.scores[x] > st.scores[id]).length + 1;
    return view;
  },

  // After a refresh of the big screen: the game waits, paused, for someone to press ▶.
  save: () => st,
  restore(data, hostSide) {
    if (!data || !Array.isArray(data.order) || !data.scores) return false;
    st = data;
    api = hostSide;
    if (st.phase === "reveal") st.phase = "talk"; // saved by the version before 2026-12-21
    if (TIMED.includes(st.phase) && !st.paused) st.paused = Math.max(5000, st.ends - Date.now());
    return true;
  },

  settingsView(settings) {
    const save = () => store.set(SETTINGS, settings);
    const choice = (label, key, values, text) => el("label.field", label,
      el("select", { value: String(settings[key]), onchange: (e) => { settings[key] = Number(e.target.value); save(); } },
        values.map((v) => el("option", { value: String(v) }, text(v)))));
    return el("div",
      el("div.fhHow", S.how.map(([icon, text]) => el("div", el("b", icon), text))),
      el("div.fhChoices", choice(S.rounds, "rounds", ROUNDS, String), choice(S.answerTime, "ans", ANSWER, S.seconds), choice(S.talkTime, "disc", TALK, S.seconds)));
  },

  hostView(state, hostSide) {
    api = hostSide;
    draw();
    if (!timer) timer = setInterval(tick, 250);
  },
};

function loadSettings() {
  const saved = store.get(SETTINGS) || {};
  return {
    rounds: ROUNDS.includes(saved.rounds) ? saved.rounds : 5,
    ans: ANSWER.includes(saved.ans) ? saved.ans : 30,
    disc: TALK.includes(saved.disc) ? saved.disc : 60,
  };
}

// ---------- big screen ----------

let ui = null; // {root, top, stage, key, clock, info, pauseButton}

const dot = (id) => el("i", { style: `background:${st.colors[id]}` });
const chip = (id, cls = "") => el(`div.fhChip${cls}`, dot(id), el("bdi", nameOf(id)));
const typeLine = () => el("span.fhType", TYPES[st.type], " ", S.types[st.type].name);
const asked = () => (st.type === "hands" ? HANDS : "") + question();

/** Only for the verdict: every answer, the votes each player got, and the faker once caught or escaped. */
function answers() {
  const ids = st.order, r = st.res;
  const votes = Object.fromEntries(r.tally);
  const fake = (id) => id === st.faker && r.last;
  const extra = (id) => [votes[id] ? el("em.fhVotes", `🗳️ ${votes[id]}`) : null, fake(id) ? el("em.fhFake", "🤫") : null];
  if (st.type === "hands") {
    const up = ids.filter((id) => st.answers[id] === "up"), down = ids.filter((id) => st.answers[id] !== "up");
    const hand = (id) => el(`div.fhChip${fake(id) ? ".fake" : ""}${id in st.answers ? "" : ".off"}`, dot(id), el("bdi", nameOf(id)), ...extra(id));
    return el("div.fhCols",
      el("div", el("h4", S.up), el("div.fhChips", up.length ? up.map(hand) : "—")),
      el("div", el("h4", S.down), el("div.fhChips", down.length ? down.map(hand) : "—")));
  }
  const card = (id, i, value) => el(`div.fhCard${fake(id) ? ".fake" : ""}`, { style: `--c:${st.colors[id]};animation-delay:${i * 0.12}s` },
    el("small", el("bdi", nameOf(id)), ...extra(id)), el("b", value));
  const shown = (id) => {
    if (!(id in st.answers)) return "⏳";
    if (st.type === "point") return ["👉 ", el("bdi", nameOf(st.answers[id]))];
    return el("bdi", String(st.answers[id]));
  };
  const list = st.type === "number" ? [...ids].sort((a, b) => (st.answers[a] ?? -1) - (st.answers[b] ?? -1)) : ids;
  return el("div.fhAnswers", list.map((id, i) => card(id, i, shown(id))));
}

function awards() {
  const best = (f) => {
    let who = null, most = 0;
    for (const id of st.order) { const v = f(st.stats[id] || {}); if (v > most) { most = v; who = id; } }
    return who;
  };
  const winners = [best((s) => s.fkPts), best((s) => s.hits), best((s) => s.wrong), best((s) => s.caught)];
  return S.awards.map((a, i) => [winners[i], ...a]).filter(([id]) => id);
}

const STAGES = {
  intro: () => [el("h3", S.roundOf(st.round, st.rounds)), el("div.fhBig", TYPES[st.type]), el("h2", S.types[st.type].name), el("h3", S.lookAtPhones)],
  answer: () => [typeLine(), el("h2", S.answerNow), el("h3", S.secret),
    el("div.fhChips", st.order.map((id) => chip(id, (id in st.answers ? ".done" : "") + (online().some((p) => p.id === id) ? "" : ".off"))))],
  // No question and no answers here: everyone is looking at this screen, the faker too.
  talk: () => [typeLine(), el("h2", S.sayIt), el("h3", S.secretTalk),
    el("div.fhScores", [...st.order].sort((a, b) => st.scores[b] - st.scores[a]).map((id) =>
      el(`div.fhChip${online().some((p) => p.id === id) ? "" : ".off"}`, dot(id), el("bdi", nameOf(id)), el("b.fhGold", String(st.scores[id]))))),
    el("h3.fhGold", Object.keys(st.skips).length ? S.readyToVote(Object.keys(st.skips).length) : "")],
  vote: () => [el("div.fhBig", "🗳️"), el("h2", S.voteNow),
    el("div.fhChips", st.order.map((id) => chip(id, (id in st.votes ? ".done" : "") + (online().some((p) => p.id === id) ? "" : ".off"))))],
  suspense: () => [el("div.fhBig.fhDrum", "🥁"), el("h2", S.allVoted), el("h3", S.readyTruth),
    el("button.go.huge", { onclick: () => { if (st.phase === "suspense") { showVerdict(); api.refresh(); } } }, S.revealNow)],
  verdict: () => {
    const r = st.res;
    const text = r.caught ? S.caught(nameOf(st.faker))
      : (r.top ? S.innocent(nameOf(r.top)) : S.noAgreement) + (r.last ? S.escaped : r.top ? S.stillHere : "");
    return [el("h2", text), typeLine(), el("div.fhPrompt", asked()), answers(),
      !r.tally.length && el("h3", S.noVotes), !r.last && el("h3", S.nextTask(r.k + 2))];
  },
  roundEnd: () => {
    const r = st.res;
    const gained = st.order.filter((id) => st.delta[id]).sort((a, b) => st.delta[b] - st.delta[a]);
    return [el("h3", S.fakerWas), el("div.fhName", { style: `--c:${st.colors[st.faker]}` }, el("bdi", nameOf(st.faker))),
      el("h2", r.caught ? S.caughtAt(r.k + 1) : S.survived),
      el("div.fhChips", gained.map((id) => el("div.fhChip", dot(id), el("bdi", nameOf(id)), " ", el("b.fhPlus", `+${st.delta[id]}`))))];
  },
  final: () => {
    const ranked = [...st.order].sort((a, b) => st.scores[b] - st.scores[a]);
    return [el("h2", S.first(nameOf(ranked[0]))),
      el("div.fhFinal",
        el("div.fhRank", ranked.map((id, i) => el(i ? "div" : "div.first", el("b", String(i + 1)), el("span", el("bdi", nameOf(id))), el("b", String(st.scores[id]))))),
        el("div.fhAwards", awards().map(([id, icon, title, joke], i) => el("div", { style: `animation-delay:${0.3 + i * 0.25}s` },
          el("b", icon), el("strong", title), el("span", el("bdi", nameOf(id))), el("p", joke))))),
      el("div.row", el("button.go.huge", { onclick: api.start }, S.newGame), el("button.huge", { onclick: api.toLobby }, strings.common.toLobby))];
  },
};

function draw() {
  if (!ui || ui.root !== api.root || !api.root.contains(ui.stage)) {
    ui = { root: api.root, stage: el("div.fhStage"), info: el("span.fhInfo"), clock: el("div.fhClock") };
    const end = el("button", { title: S.end, "aria-label": S.end, onclick: async () => {
      if (st.phase === "final") { api.toLobby(); return; }
      if (!await ask(S.confirmEnd)) return;
      st.paused = 0;
      final(); // the points so far count
      api.refresh();
    } }, "✕");
    ui.pauseButton = el("button", { onclick: togglePause });
    const controls = el("div.fhControls", ui.pauseButton,
      el("button", { title: S.skip, "aria-label": S.skip, onclick: () => { if (st.ends || st.paused) { st.paused = 0; st.ends = 0; NEXT[st.phase](); api.refresh(); } } }, "⏭"),
      el("button", { title: S.fullscreen, "aria-label": S.fullscreen, onclick: () => {
        try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } catch (e) { /* not allowed here */ }
      } }, "⛶"), end);
    api.root.replaceChildren(el("div.fhGame", el("div.fhTop", ui.info, ui.clock, controls), ui.stage));
  }
  const timed = TIMED.includes(st.phase);
  ui.info.textContent = st.phase === "final" ? "" : S.roundOf(st.round, st.rounds) + (["answer", "talk", "vote", "suspense", "verdict"].includes(st.phase) ? ` · ${S.taskOf(st.task + 1)}` : "");
  ui.clock.hidden = !timed;
  ui.pauseButton.textContent = st.paused ? "▶" : "⏸";
  ui.pauseButton.title = st.paused ? S.resume : S.pause;
  ui.pauseButton.hidden = !timed;
  // Drawn again when anything shown changes: answers and votes are only names and ticks until the verdict.
  const key = JSON.stringify([st.id, st.round, st.task, st.phase, !!st.paused, st.answers, st.votes, st.skips,
    inGame().map((p) => [p.name, p.online]), st.phase === "answer" ? null : 0]);
  if (key !== ui.key) {
    ui.key = key;
    ui.stage.replaceChildren(...STAGES[st.phase]().flat().filter(Boolean), ...(st.paused ? [el("div.fhPaused", S.paused)] : []));
  }
  showTime();
}

function showTime() {
  if (!ui || ui.clock.hidden) return;
  const sec = Math.ceil(left() / 1000);
  ui.clock.textContent = sec;
  ui.clock.classList.toggle("low", sec <= 5);
  if (sec !== lastSec && sec <= 5 && sec > 0 && !st.paused && ["answer", "vote", "talk"].includes(st.phase)) beep(sec <= 2 ? 990 : 740, 0.07, "square", 0.06);
  lastSec = sec;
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
