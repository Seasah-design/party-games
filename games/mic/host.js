// التقط المايك - the rules, and the big screen. The game runs by itself on timers:
//
//   countdown > open > buzzed > result > countdown > ... > end
//                 \       \__ wrong: open again, without this singer
//                  \__ nobody > countdown
//
// Without a singing time, "buzzed" is two phases: singing (until the singer presses
// the mic again) > voting. Votes count from the start, but only decide after the song.
//
// With teams, a phase comes first: "teams", where everyone picks one. The points belong
// to the team, a wrong song puts the whole team out of the word, and only the other teams vote.
import strings from "../../strings.js";
import { el, shuffle, store } from "../../engine/ui.js";
import { LISTS, openEditor, words } from "./lists.js";
import { sounds, wake } from "./sound.js";

const S = strings.mic;
const COUNTDOWN = 3000;
const OPEN = 12000;
const FREEZE = 700;   // a press during the countdown: frozen until this long after the mic opens, so tapping early never wins
const VOTE = 15000;   // after a song without a time limit
const RESULT = 3500;
const NOBODY = 3000;
const BACK = 8000;    // after a refresh of the big screen: time for the phones to return
const WAITING = ["result", "nobody", "back"]; // a new word follows by itself
const JUDGED = ["buzzed", "singing", "voting"]; // someone has the mic, the others may vote
const TARGETS = [5, 10, 15, 20, 0]; // 0: no limit
const TIMES = [10, 15, 20, 30, 0]; // 0: no limit, the singer says when it is done
const MINIMUMS = [0, 5, 10, 15, 20, 30];
const TEAMS = [0, 2, 3, 4]; // 0: everyone alone
const COLOURS = ["#ff3d7f", "#7ac7ff", "#3ddc97", "#ffc94d"];
const SETTINGS = "catchmic-settings-v1";

// st = {id, phase, round (number of the word), turn (number of the press), word,
//   ends and total (time of this phase, ms), paused, target, sing (seconds, or 0),
//   scores: {player id: points}, names: {player id: name}, out: {side: true}, frozen: {id: time},
//   singer: id or null, votes: {id: true or false},
//   teams (how many, or 0), team: {player id: number of the team}, points: [of each team],
//   cheat: {id: true} (who says the song was stolen), note: why the last singer lost the mic, or null,
//   time: {side: ms sung in songs that counted}, sang: ms of this song, min (seconds a song must last)}
// The points are for words; the time is a score of its own and never decides who wins. It only
// counts without a singing time, because otherwise the votes end the song.
// A side is what plays for points: a player, or with teams the number of a team.
let st = null;
let api = { players: () => [] };
let used = new Set(); // words of this evening, so that a new game brings new ones
let had = [];         // the word lists that had their turn

// ---------- players ----------

const live = () => api.players().filter((p) => !p.left && p.id in st.scores);
const online = () => live().filter((p) => p.online);
const sideOf = (id) => (st.teams ? st.team[id] : id);
const isOut = (id) => !!st.out[sideOf(id)];
const voters = () => online().filter((p) => sideOf(p.id) !== sideOf(st.singer));
const members = (i) => live().filter((p) => st.team[p.id] === i);
const filled = () => S.teamNames.map((_, i) => i).slice(0, st.teams).filter((i) => members(i).length);
const scoreOf = (side) => (st.teams ? st.points : st.scores)[side];
const sideName = (side) => (st.teams ? S.teamNames[side] : nameOf(side));
function addPoint(side, by = 1) {
  const all = st.teams ? st.points : st.scores;
  all[side] = Math.max(0, all[side] + by);
}

/** Everyone who plays for points, the best first: [{id (the side), name, score, time, online, colour and who (teams)}]. */
function ranked() {
  const list = st.teams
    ? S.teamNames.slice(0, st.teams).map((name, id) => ({ id, name, colour: COLOURS[id], who: members(id).map((p) => p.name), online: members(id).some((p) => p.online) }))
      .filter((t) => t.who.length || st.points[t.id])
    : live();
  return list.map((x) => ({ ...x, score: scoreOf(x.id), time: st.time[x.id] || 0 })).sort((a, b) => b.score - a.score);
}

/** Who sang the longest, or undefined. */
const longest = () => ranked().filter((x) => x.time).sort((a, b) => b.time - a.time)[0];

/** The team with the fewest players, for someone new. */
function smallest(among) {
  const size = (i) => Object.values(st.team).filter((t) => t === i).length;
  return among.reduce((best, i) => (size(i) < size(best) ? i : best));
}

/** Puts everyone in a team at random; the teams they had last time stay, if they were kept. */
function deal(players, before = {}) {
  st.team = {};
  const all = COLOURS.map((_, i) => i).slice(0, st.teams);
  for (const { id } of players) if (all.includes(before[id])) st.team[id] = before[id];
  for (const { id } of shuffle(players)) if (!(id in st.team)) st.team[id] = smallest(all);
}
const nameOf = (id) => (api.players().find((p) => p.id === id) || { name: st.names[id] || "" }).name;

function tally() {
  const votes = voters().map((p) => st.votes[p.id]);
  return [votes.filter((v) => v === true).length, votes.filter((v) => v === false).length];
}

// ---------- rules ----------

function enter(phase, ms) {
  Object.assign(st, { phase, total: ms, ends: Date.now() + ms });
}

const pool = (lists) => [...new Set(lists.flatMap((k) => words[k] || []))];

function nextWord() {
  const { lists } = game.settings, all = pool(lists);
  const isFresh = (w) => !used.has(w);
  if (!all.some(isFresh)) used = new Set([st.word]);
  // The chosen lists take turns, in a random order: a long list must not crowd out a short one.
  const able = lists.filter((k) => words[k].some(isFresh));
  let next = able.filter((k) => !had.includes(k));
  if (!next.length) { had = []; next = able; }
  const [list] = shuffle(next);
  if (list) had.push(list);
  const [word] = shuffle(list ? words[list].filter(isFresh) : all.length ? all : [st.word]);
  used.add(word);
  Object.assign(st, { word, round: st.round + 1, singer: null, votes: {}, cheat: {}, note: null, out: {}, frozen: {} });
  enter("countdown", COUNTDOWN);
}

function finish() {
  st.out = {};
  enter("end", 0);
  sounds.end();
  confetti();
}

function correct() {
  const side = sideOf(st.singer);
  if (st.phase === "singing") st.sang = Date.now() - st.ends; // the Enter key
  if (st.sang < st.min * 1000) st.sang = 0;
  st.time[side] = (st.time[side] || 0) + st.sang;
  addPoint(side);
  if (st.target && scoreOf(side) >= st.target) { finish(); return; }
  sounds.right();
  enter("result", RESULT);
}

function wrong() {
  st.out[sideOf(st.singer)] = true;
  st.singer = null;
  sounds.wrong();
  if (online().some((p) => !isOut(p.id))) enter("open", OPEN);
  else enter("nobody", NOBODY);
}

const accusers = () => voters().filter((p) => st.cheat[p.id]).length;

/** The song was someone else's: when half of the voters say so, the mic is free again at once. */
function caught() {
  if (!accusers() || accusers() * 2 < voters().length) return false;
  const note = S.thief(nameOf(st.singer));
  wrong();
  st.note = note;
  return true;
}

/** More than half decides at once. When the time is up, a tie (or no votes at all) is right. */
function decide(timeUp) {
  const total = voters().length, [yes, no] = tally();
  if (no * 2 > total) wrong();
  else if (yes * 2 > total || (timeUp && yes >= no)) correct();
  else if (timeUp) wrong();
  else return false;
  return true;
}

function buzz(id) {
  if (st.phase === "countdown") {
    if (st.frozen[id]) return false;
    st.frozen[id] = st.ends + FREEZE;
    return true;
  }
  if (st.phase !== "open" || isOut(id) || Date.now() < (st.frozen[id] || 0)) return false;
  Object.assign(st, { singer: id, turn: st.turn + 1, votes: {}, cheat: {}, note: null, sang: 0 });
  if (st.sing) enter("buzzed", st.sing * 1000);
  else enter("singing", 0);
  sounds.buzz();
  return true;
}

/** The end of a song without a time limit: now the votes decide, unless it was too short to count. */
function sung() {
  st.sang = Date.now() - st.ends;
  if (st.sang < st.min * 1000) {
    const note = S.tooShort(nameOf(st.singer), S.minSeconds(st.min));
    wrong();
    st.note = note;
    return;
  }
  if (decide(!voters().length)) return;
  sounds.timeUp();
  enter("voting", VOTE);
}

// ---------- the clock ----------

let timer = null, lastCount = 0;

function tick() {
  if (!st || !api.root || !api.root.isConnected) { clearInterval(timer); timer = null; return; }
  const left = st.ends - Date.now();
  if (st.phase === "countdown") {
    const n = Math.ceil(left / 1000);
    if (n > 0 && n !== lastCount) { lastCount = n; sounds.tick(); showCount(n); }
    if (left <= 0) { enter("open", OPEN); sounds.open(); api.refresh(); return; }
  } else if (st.phase === "open" && left <= 0) {
    enter("nobody", NOBODY);
    api.refresh();
    return;
  } else if (JUDGED.includes(st.phase)) {
    const gone = !live().some((p) => p.id === st.singer); // left the room with the mic
    if (gone) { wrong(); api.refresh(); return; }
    if (caught()) { api.refresh(); return; } // a voter lost the connection
    if (st.phase === "singing") { if (ui.secs) ui.secs.textContent = clock(-left); return; }
    if (left <= 0) sounds.timeUp();
    if (decide(left <= 0)) { api.refresh(); return; } // also when a voter lost the connection
  } else if (WAITING.includes(st.phase) && !st.paused && left <= 0 && online().length) {
    nextWord();
    api.refresh();
    return;
  }
  showTime(Math.max(0, left));
}

function togglePause() {
  st.paused = !st.paused;
  if (!st.paused && WAITING.includes(st.phase)) enter(st.phase, 800);
  api.refresh();
}

const game = {
  id: "mic",
  minPlayers: 2,
  settings: loadSettings(),
  get state() { return st; },

  onStart(players, settings) {
    if (!pool(settings.lists).length) return S.noWords;
    const before = st && st.teams === settings.teams ? st.team : {};
    st = {
      id: Date.now().toString(36), round: 0, turn: 0, word: null, paused: false,
      target: settings.target, sing: settings.sing,
      scores: Object.fromEntries(players.map((p) => [p.id, 0])),
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      time: {}, sang: 0, min: settings.sing ? 0 : settings.min,
      teams: settings.teams, points: Array(settings.teams).fill(0), votes: {}, out: {}, frozen: {}, singer: null,
    };
    if (!st.teams) { nextWord(); return undefined; }
    deal(players, before);
    enter("teams", 0);
    return undefined;
  },

  onJoin({ id, name }) {
    st.scores[id] = 0;
    st.names[id] = name;
    if (st.teams) st.team[id] = smallest(st.phase === "teams" || !filled().length ? COLOURS.map((_, i) => i).slice(0, st.teams) : filled());
  },

  /** For the ranking of the evening. */
  result: () => (st.phase === "end" ? { id: st.id, sides: ranked().map((x) => ({ ids: st.teams ? members(x.id).map((p) => p.id) : [x.id], score: x.score })) } : null),

  /** A message from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    if (msg.id !== st.id || msg.r !== st.round || !(id in st.scores)) return false; // too late: another word
    if (msg.t === "buzz") return buzz(id);
    if (msg.t === "team") {
      if (st.phase !== "teams" || !Number.isInteger(msg.i) || msg.i < 0 || msg.i >= st.teams || st.team[id] === msg.i) return false;
      st.team[id] = msg.i;
      return true;
    }
    if (msg.t === "done") {
      if (st.phase !== "singing" || msg.n !== st.turn || id !== st.singer) return false;
      sung();
      return true;
    }
    if (!JUDGED.includes(st.phase) || msg.n !== st.turn || sideOf(id) === sideOf(st.singer) || typeof msg.v !== "boolean") return false;
    if (msg.t === "cheat") {
      if (!!st.cheat[id] === msg.v) return false;
      st.cheat[id] = msg.v;
      caught();
      return true;
    }
    if (msg.t !== "vote" || st.votes[id] === msg.v) return false;
    st.votes[id] = msg.v;
    if (st.phase !== "singing") decide(false);
    return true;
  },

  /** Everything this phone may know right now: never how the others voted. */
  viewFor(id) {
    const { phase, round, turn, word, singer } = st;
    const view = {
      id: st.id, r: round, n: turn, phase, word: ["end", "back", "teams"].includes(phase) ? null : word,
      score: scoreOf(sideOf(id)), out: isOut(id), frozen: st.frozen[id] || 0,
    };
    if (singer) Object.assign(view, { singer: nameOf(singer), me: singer === id });
    if (st.teams) {
      view.team = { name: sideName(st.team[id]), colour: COLOURS[st.team[id]] };
      if (singer) Object.assign(view, { by: sideName(sideOf(singer)), mate: singer !== id && sideOf(singer) === sideOf(id) });
      if (phase === "teams") {
        view.mine = st.team[id];
        view.teams = S.teamNames.slice(0, st.teams).map((name, i) => ({ name, colour: COLOURS[i], who: members(i).map((p) => p.name) }));
      }
    }
    if (phase === "countdown") view.ends = st.ends;
    if (phase === "singing") Object.assign(view, { since: st.ends, min: st.min });
    if (!st.sing) view.time = clock(st.time[sideOf(id)] || 0);
    if (JUDGED.includes(phase)) {
      if (id in st.votes) view.vote = st.votes[id];
      view.cheat = !!st.cheat[id];
    }
    if (phase === "end") {
      const list = ranked();
      view.rank = list.filter((p) => p.score > view.score).length + 1;
      view.total = list.length;
      const best = longest();
      if (best) view.longest = [best.name, clock(best.time)];
      view.top = list.slice(0, 3).map((p) => [p.name, p.score]);
    }
    return view;
  },

  // After a refresh of the big screen: the scores stay, and a new word comes.
  save: () => ({ st, used: [...used] }),
  restore(data, hostSide) {
    if (!data || !data.st || !data.st.scores) return false;
    st = { time: {}, sang: 0, min: 0, ...data.st };
    used = new Set(data.used);
    api = hostSide;
    if (st.phase === "teams") enter("teams", 0);
    else if (st.phase !== "end") {
      Object.assign(st, { singer: null, out: {}, frozen: {}, votes: {}, cheat: {}, note: null });
      enter("back", BACK);
    }
    return true;
  },

  settingsView(settings) {
    const root = el("div");
    const saveSettings = () => store.set(SETTINGS, settings);
    const freeNote = el("p.micFree", S.freeNote);
    const teamNote = el("p.micFree", S.teamNote);
    const showNote = () => { freeNote.hidden = minimum.hidden = settings.sing !== 0; teamNote.hidden = !settings.teams; };
    const choice = (label, key, values, text) => el("label.field", label,
      el("select", { value: String(settings[key]), onchange: (e) => { settings[key] = Number(e.target.value); saveSettings(); showNote(); } },
        values.map((v) => el("option", { value: String(v) }, text(v)))));
    const minimum = choice(S.minSing, "min", MINIMUMS, (n) => (n ? S.minSeconds(n) : S.noLimit));
    showNote();
    const draw = () => root.replaceChildren(
      el("fieldset", el("legend", S.lists), el("div.micLists", LISTS.map((k) => el("label",
        el("input", { type: "checkbox", checked: settings.lists.includes(k), onchange: (e) => {
          settings.lists = LISTS.filter((x) => (x === k ? e.target.checked : settings.lists.includes(x)));
          saveSettings();
        } }), el("span", S.words.names[k], " ", el("small", String(words[k].length))))))),
      el("button.micEdit", { "data-tv": true, onclick: () => openEditor(draw) }, S.editWords),
      el("div.micChoices", choice(S.play, "teams", TEAMS, S.teamCount), choice(S.target, "target", TARGETS, (n) => (n ? String(n) : S.noLimit)), choice(S.singTime, "sing", TIMES, (n) => (n ? S.seconds(n) : S.free)), minimum),
      teamNote, freeNote);
    draw();
    return root;
  },

  hostView(state, hostSide) {
    api = hostSide;
    drawStage();
    drawBoard();
    if (!timer) timer = setInterval(tick, 100);
  },
};

function loadSettings() {
  const saved = store.get(SETTINGS) || {};
  return {
    lists: Array.isArray(saved.lists) ? LISTS.filter((k) => saved.lists.includes(k)) : ["ar"],
    target: TARGETS.includes(saved.target) ? saved.target : 10,
    min: MINIMUMS.includes(saved.min) ? saved.min : 10,
    teams: TEAMS.includes(saved.teams) ? saved.teams : 0,
    sing: TIMES.includes(saved.sing) ? saved.sing : 15,
  };
}

// ---------- big screen ----------

let ui = null; // the parts that change within a phase: {root, stage, board, key, boardKey, fill, count, secs, yes, no, hint, early, cheat}

const bigWord = () => el("div.micWordBig", { style: `--n:${Math.max(6, Array.from(st.word).length)}` }, el("bdi", st.word));
const smallWord = () => el("div.micWordSmall", el("bdi", st.word));
const bar = () => el("div.micBar", ui.fill = el("i"));
const singer = () => el("bdi", nameOf(st.singer));
const teamStyle = (i) => ({ style: `--team:${COLOURS[i]}` });
const singerTeam = () => st.teams > 0 && el("div.micTeamName", teamStyle(sideOf(st.singer)), sideName(sideOf(st.singer)));
const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
const votes = () => [el("div.micVotes", el("div", "👍 ", ui.yes = el("b.micYes")), el("div", "👎 ", ui.no = el("b.micNo"))), ui.cheat = el("p.micEarly", { hidden: true }), ui.hint = el("p.micHint")];
const soon = () => [bar(), el("p.micHint", st.paused ? S.isPaused : S.soon)];

const STAGES = {
  teams: () => [el("p.micSing", S.pickTeams),
    el("div.micTeams", S.teamNames.slice(0, st.teams).map((name, i) => el("section", teamStyle(i), el("h3", name),
      members(i).map((p) => el(p.online ? "button.chip" : "button.chip.off", { onclick: () => { st.team[p.id] = (i + 1) % st.teams; api.refresh(); } }, el("bdi", p.name)))))),
    el("p.micHint", filled().length < 2 ? S.twoTeams : S.tapNames),
    el("div.row", el("button.go.huge", { disabled: filled().length < 2, onclick: () => { nextWord(); api.refresh(); } }, strings.host.start),
      el("button.huge", { onclick: () => { deal(live()); api.refresh(); } }, S.mixTeams),
      el("button.huge", { onclick: api.toLobby }, strings.common.toLobby))],
  countdown: () => [el("p.micRound", S.round(st.round)), bigWord(), ui.count = el("div.micCount", "3"), el("p.micHint", S.locked), ui.early = el("p.micEarly")],
  open: () => [el("p.micRound", S.round(st.round)), bigWord(), el("div.micOpen", el("i.micIcon"), S.isOpen), bar(), st.note && el("p.micEarly", st.note), el("p.micHint", S.onlyNamed), ui.early = el("p.micEarly"),
    el("button", { onclick: () => { enter("nobody", NOBODY); api.refresh(); } }, S.skip)],
  buzzed: () => [smallWord(), el("i.micIcon.micWinner"), el("div.micName", singer()), singerTeam(), el("p.micSing", S.hostSing),
    ui.secs = el("div.micSecs"), bar(), votes()],
  singing: () => [smallWord(), el("i.micIcon.micWinner"), el("div.micName", singer()), singerTeam(), el("p.micSing", S.hostFree),
    ui.secs = el("div.micSecs", "0:00"), votes(),
    el("button", { onclick: () => { sung(); api.refresh(); } }, S.sungHost)],
  voting: () => [smallWord(), el("div.micName", singer()), singerTeam(), el("p.micSing", S.voteNow), ui.secs = el("div.micSecs"), bar(), votes()],
  result: () => [smallWord(), el("div.micPlus", "+1 ", el("bdi", sideName(sideOf(st.singer)))),
    st.sang > 0 && el("p.micSing", S.sangFor(clock(st.sang))), soon()],
  nobody: () => [smallWord(), st.note && el("p.micEarly", st.note), el("p.micSing", S.nobody), soon()],
  back: () => [el("div.micWordSmall", S.back), el("p.micHint", S.backText), bar()],
  end: () => {
    const [first, second, third] = ranked(), best = longest();
    return [el("h2.micStar", st.teams ? S.starTeam : S.star),
      el("div.micPodium", [[second, 2], [first, 1], [third, 3]].map(([p, n]) => p && el(`div.p${n}`,
        el("b", el("bdi", p.name)), el("span", String(p.score))))),
      best && el("p.micLongest", S.longest, " ", el("bdi", best.name), ` · ${clock(best.time)}`),
      el("div.row", el("button.go.huge", { onclick: api.start }, S.newGame), el("button.huge", { onclick: api.toLobby }, strings.common.toLobby))];
  },
};

function drawStage() {
  if (!ui || ui.root !== api.root || !api.root.contains(ui.stage)) {
    ui = { root: api.root, stage: el("div.micStage"), board: el("aside.micBoard") };
    api.root.replaceChildren(el("div.micGame", ui.stage, ui.board));
  }
  const moment = [st.id, st.round, st.turn, st.phase].join(" ");
  const key = `${moment} ${st.paused}${st.phase === "teams" ? JSON.stringify([st.team, live()]) : ""}`;
  if (key !== ui.key) { // otherwise a vote could swallow a click
    ui.stage.classList.toggle("still", moment === ui.moment);
    Object.assign(ui, { key, moment, fill: null, count: null, secs: null, yes: null, hint: null, early: null, cheat: null });
    lastCount = 0;
    ui.stage.replaceChildren(...STAGES[st.phase]().flat().filter(Boolean), ...(["end", "teams"].includes(st.phase) ? [] : [corner()]));
  }
  if (ui.early) { // out loud, for everyone: a press that came too early is not the mic
    const names = live().filter((p) => st.frozen[p.id]).map((p) => p.name);
    ui.early.textContent = names.length ? S.early(names.join("، ")) : "";
  }
  if (ui.yes) {
    const [yes, no] = tally();
    ui.yes.textContent = yes;
    ui.no.textContent = no;
    ui.cheat.hidden = !accusers();
    ui.cheat.textContent = S.accused(accusers(), voters().length);
    ui.hint.textContent = st.phase === "singing" ? S.voteAnytime : voters().length ? S.voting : S.alone;
  }
}

function corner() {
  const end = el("button", { onclick: () => {
    if (end.dataset.sure) { finish(); api.refresh(); return; }
    end.dataset.sure = "1";
    end.textContent = S.endSure;
    setTimeout(() => { delete end.dataset.sure; end.textContent = S.end; }, 3000);
  } }, S.end);
  return el("div.micCorner", el("button", { onclick: togglePause }, st.paused ? S.resume : S.pause), end);
}

function showCount(n) {
  if (!ui.count) return;
  const next = el("div.micCount", String(n)); // a new element starts the animation again
  ui.count.replaceWith(next);
  ui.count = next;
}

function showTime(left) {
  if (ui.secs) ui.secs.textContent = Math.ceil(left / 1000);
  if (!ui.fill) return;
  const part = st.total ? left / st.total : 0;
  ui.fill.style.width = `${100 * (WAITING.includes(st.phase) ? (st.paused ? 0 : 1 - part) : part)}%`;
}

function drawBoard() {
  const list = ranked();
  const key = JSON.stringify([st.id, st.target, list, list.map((p) => st.out[p.id])]);
  if (key === ui.boardKey) return;
  ui.boardKey = key;
  const fix = (id, by, label) => el("button", { "aria-label": label, title: label, onclick: () => {
    addPoint(id, by);
    api.refresh();
  } }, by > 0 ? "+" : "−");
  ui.board.replaceChildren(
    el("h3", st.target ? S.scoresTo(st.target) : S.scores),
    ...list.map((p, i) => {
      const row = el("div.micRow", el("span.micPlace", String(i + 1)), el("span.micWho", el("bdi", p.name), p.who && el("small", p.who.join("، "))),
        el("span.micFix", fix(p.id, 1, S.plus(p.name)), fix(p.id, -1, S.minus(p.name))),
        !st.sing && el("span.micTime", { title: S.timeScore }, `🎤 ${clock(p.time)}`), el("b", { title: S.scores }, String(p.score)));
      if (p.colour) { row.classList.add("micTeamRow"); row.style.setProperty("--team", p.colour); }
      row.classList.toggle("micFirst", i === 0 && p.score > 0);
      row.classList.toggle("out", !!st.out[p.id]);
      row.classList.toggle("off", !p.online);
      return row;
    }));
}

function confetti() {
  const colours = ["#ff3d7f", "#ffc94d", "#3ddc97", "#7ac7ff", "#ffffff"];
  const box = el("div.micConfetti", { "aria-hidden": "true" }, Array.from({ length: 90 }, (_, i) => el("i", {
    style: `left:${Math.random() * 100}vw;background:${colours[i % colours.length]};animation-duration:${2 + Math.random() * 2.5}s;animation-delay:${Math.random() * 0.8}s`,
  })));
  document.body.append(box);
  setTimeout(() => box.remove(), 5500);
}

// ---------- keyboard: space pauses; Enter and Backspace decide for a group that can't agree ----------

document.addEventListener("click", wake);
document.addEventListener("keydown", (e) => {
  wake();
  if (!st || !api.root || !api.root.isConnected || document.querySelector("dialog[open]")) return;
  if (e.target.closest && e.target.closest("button, a, input, select, textarea")) return;
  if (e.code === "Space" && !["end", "teams"].includes(st.phase)) { e.preventDefault(); if (!e.repeat) togglePause(); }
  if (!JUDGED.includes(st.phase) || e.repeat) return;
  if (e.key === "Enter") { e.preventDefault(); correct(); api.refresh(); }
  if (e.key === "Backspace") { e.preventDefault(); wrong(); api.refresh(); }
});

export default game;
