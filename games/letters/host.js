// اسم، حيوان، نبات، جماد، بلاد - the rules, and the big screen. It runs by itself on timers:
//
//   spin > write > collect > review (one category at a time) > summary > spin > ... > end
import strings from "../../strings.js";
import { el, store } from "../../engine/ui.js";
import { DEFAULT_CATS, HARD, LETTERS, MAX_ANSWER, MAX_CAT, PTS, SUGGEST, cleanText, core, norm, startsOK } from "./content.js";
import { sounds, wake } from "./sound.js";

const S = strings.letters;
const SPIN = 2000;
const COLLECT = 1500;
const REVIEW = 30000;
const SUMMARY = 15000;
const RESUME = 3000;    // after a pause: the next round starts this soon
const LAST = 10000;     // someone finished: this much time is left for the others
const BACK = 15000;     // after a refresh of the big screen, while writing: at least this much time
const ROUNDS = [3, 5, 7, 10];
const TIMES = [60, 90, 120, 180];
const MIN_CATS = 2, MAX_CATS = 8;
const SETTINGS = "ahnjb-settings-v1";
const BADGE = { empty: S.empty, letter: S.wrongLetter, rej: S.rejected, solo: S.solo(PTS.solo), ok: `+${PTS.ok}`, dup: S.dup(PTS.dup) };

// st = {id, phase, round, rounds, time (seconds), hard, cats, letter, used (letters of this game),
//   ends and total (time of this phase, ms), paused, finisher (name),
//   scores, names: {player id: ...}, inRound: {id: true}, ans: {id: [answers]},
//   cat (category under review), votes: {"category|target": {voter: true}}, ready: {id: true},
//   cur: {id: [cells of this round]}, last: {id: {cells, total}}}
// A cell is {a: answer, pts, v: solo, ok, dup, empty, letter or rej}.
let st = null;
let api = { players: () => [] };

// ---------- players ----------

const live = () => api.players().filter((p) => !p.left && p.id in st.scores);
const inRound = () => live().filter((p) => st.inRound[p.id]);
const onlineIn = () => inRound().filter((p) => p.online);
const ranked = () => live().sort((a, b) => st.scores[b.id] - st.scores[a.id]);
const answer = (id, c) => ((st.ans[id] || [])[c] || "").trim();
const filled = (id) => st.cats.every((_, c) => answer(id, c));

// ---------- judging ----------

function verdict(id, c) {
  const a = answer(id, c);
  if (!a) return "empty";
  if (!startsOK(a, st.letter)) return "letter";
  const others = onlineIn().filter((p) => p.id !== id);
  const against = st.votes[`${c}|${id}`] || {};
  const rejections = others.filter((p) => against[p.id]).length;
  return others.length && rejections * 2 > others.length ? "rej" : "ok";
}

/** id -> {a, v, kind, pts}. Duplicates are compared without "ال". */
function results(c) {
  const res = new Map(), groups = {};
  for (const p of inRound()) {
    const r = { a: answer(p.id, c), v: verdict(p.id, c), pts: 0 };
    res.set(p.id, r);
    if (r.v === "ok") (groups[core(r.a)] = groups[core(r.a)] || []).push(p.id);
  }
  const valid = Object.values(groups).reduce((n, g) => n + g.length, 0);
  for (const r of res.values()) {
    if (r.v !== "ok") continue;
    r.kind = valid === 1 ? "solo" : groups[core(r.a)].length > 1 ? "dup" : "ok";
    r.pts = PTS[r.kind];
  }
  return res;
}

// ---------- rules ----------

function enter(phase, ms) {
  Object.assign(st, { phase, total: ms, ends: Date.now() + ms });
}

function nextRound() {
  const allowed = LETTERS.filter((l) => st.hard || !HARD.includes(l));
  let fresh = allowed.filter((l) => !st.used.includes(l));
  if (!fresh.length) { st.used = []; fresh = allowed; }
  const letter = fresh[Math.floor(Math.random() * fresh.length)];
  st.used.push(letter);
  Object.assign(st, {
    letter, round: st.round + 1, finisher: null, cat: 0, ans: {}, votes: {}, ready: {}, cur: {}, last: {},
    inRound: Object.fromEntries(live().filter((p) => p.online).map((p) => [p.id, true])),
  });
  enter("spin", SPIN);
}

function startCat(c) {
  Object.assign(st, { cat: c, ready: {} });
  enter("review", REVIEW);
}

function nextCat() {
  const res = results(st.cat);
  for (const [id, r] of res) (st.cur[id] = st.cur[id] || [])[st.cat] = { a: r.a, pts: r.pts, v: r.kind || r.v };
  if (st.cat + 1 < st.cats.length) { sounds.beep(); startCat(st.cat + 1); return; }
  for (const p of inRound()) {
    const cells = st.cats.map((_, c) => (st.cur[p.id] || [])[c] || { a: "", pts: 0, v: "empty" });
    const total = cells.reduce((n, cell) => n + cell.pts, 0);
    st.last[p.id] = { cells, total };
    st.scores[p.id] += total;
  }
  st.cur = {};
  if (st.round >= st.rounds) { finish(); return; }
  sounds.ok();
  enter("summary", SUMMARY);
}

function finish() {
  enter("end", 0);
  sounds.end();
  confetti();
}

function togglePause() {
  st.paused = !st.paused;
  if (!st.paused && st.phase === "summary") enter("summary", RESUME);
  api.refresh();
}

/** Someone who comes (back) while the round is still being written takes part, with what they had. */
function letIn() {
  if (!["spin", "write", "collect"].includes(st.phase)) return;
  for (const p of live()) if (p.online && !st.inRound[p.id]) st.inRound[p.id] = true;
}

// ---------- the clock ----------

let timer = null, lastSec = 0;

function tick() {
  if (!st || !api.root || !api.root.isConnected) { clearInterval(timer); timer = null; return; }
  const now = Date.now(), left = Math.max(0, st.ends - now);
  if (st.phase === "spin") {
    if (ui.spin) { const pool = LETTERS.filter((l) => st.hard || !HARD.includes(l)); ui.spin.textContent = pool[Math.floor(Math.random() * pool.length)]; sounds.tick(); }
    if (!left) { enter("write", st.time * 1000); lastSec = 0; sounds.land(); api.refresh(); return; }
  } else if (st.phase === "write") {
    const sec = Math.ceil(left / 1000);
    if (sec <= 5 && sec > 0 && sec !== lastSec) { lastSec = sec; sounds.beep(); }
    if (!left) { enter("collect", COLLECT); sounds.up(); api.refresh(); return; }
  } else if (st.phase === "collect") {
    if (!left) { letIn(); startCat(0); api.refresh(); return; }
  } else if (st.phase === "review") {
    const ready = onlineIn();
    if (!left || (ready.length && ready.every((p) => st.ready[p.id]))) { nextCat(); api.refresh(); return; } // also when someone left
  } else if (st.phase === "summary") {
    if (!st.paused && !left && live().some((p) => p.online)) { nextRound(); api.refresh(); return; }
  }
  showTime(left);
}

const game = {
  id: "letters",
  minPlayers: 2,
  settings: loadSettings(),
  get state() { return st; },

  onStart(players, settings) {
    st = {
      id: Date.now().toString(36), round: 0, rounds: settings.rounds, time: settings.time, hard: settings.hard,
      cats: settings.cats.slice(), used: [], paused: false,
      scores: Object.fromEntries(players.map((p) => [p.id, 0])),
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
    };
    nextRound();
    return undefined;
  },

  onJoin({ id, name }) {
    st.scores[id] = 0;
    st.names[id] = name;
    // letIn() adds them to this round if it is still being written.
  },

  /** For the ranking of the evening. */
  result: () => (st.phase === "end" ? { id: st.id, sides: live().map((p) => ({ ids: [p.id], score: st.scores[p.id] })) } : null),

  /** A message from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    if (msg.id !== st.id || msg.r !== st.round || !st.inRound[id]) return false; // too late: another round
    if (msg.t === "ans") {
      if (!["write", "collect"].includes(st.phase) || !Array.isArray(msg.a)) return false;
      const ans = st.cats.map((_, c) => cleanText(msg.a[c], MAX_ANSWER));
      if (JSON.stringify(ans) === JSON.stringify(st.ans[id] || [])) return false;
      st.ans[id] = ans;
      return true;
    }
    if (msg.t === "finish") {
      if (st.phase !== "write" || !filled(id) || st.ends - Date.now() <= LAST) return false;
      st.ends = Date.now() + LAST;
      st.finisher = (live().find((p) => p.id === id) || {}).name || st.names[id];
      sounds.alert();
      return true;
    }
    if (st.phase !== "review" || msg.c !== st.cat) return false;
    if (msg.t === "ready") {
      if (st.ready[id]) return false;
      st.ready[id] = true;
      return true;
    }
    if (msg.t !== "vote" || typeof msg.rej !== "boolean" || typeof msg.p !== "string") return false;
    if (msg.p === id || !st.inRound[msg.p]) return false;
    const key = `${st.cat}|${msg.p}`;
    const against = st.votes[key] || (st.votes[key] = {});
    if (!!against[id] === msg.rej) return false;
    if (msg.rej) against[id] = true; else delete against[id];
    return true;
  },

  /** Everything this phone may know right now: never the others' answers before the review. */
  viewFor(id) {
    const list = ranked();
    const view = {
      id: st.id, r: st.round, phase: st.phase, rounds: st.rounds, score: st.scores[id], paused: st.paused,
      rank: list.filter((p) => st.scores[p.id] > st.scores[id]).length + 1, total: list.length,
    };
    if (!st.inRound[id] && ["spin", "write", "collect", "review"].includes(st.phase)) return { ...view, phase: "wait" };
    if (st.phase !== "spin") view.letter = st.letter;
    if (["write", "collect"].includes(st.phase)) Object.assign(view, { cats: st.cats, ends: st.ends, finisher: st.finisher, mine: st.ans[id] || [] });
    if (st.phase === "review") {
      view.rev = {
        c: st.cat, n: st.cats.length, cat: st.cats[st.cat], ready: !!st.ready[id],
        // Only what this phone itself decided: how the others voted stays on the big screen.
        items: inRound().map((p) => {
          const a = answer(p.id, st.cat);
          return { p: p.id, name: p.name, a, v: !a ? "empty" : startsOK(a, st.letter) ? "ok" : "letter",
            mine: !!(st.votes[`${st.cat}|${p.id}`] || {})[id], me: p.id === id };
        }),
      };
    }
    if (st.phase === "summary") Object.assign(view, { got: (st.last[id] || { total: 0 }).total, cells: st.last[id] ? st.cats.map((cat, c) => ({ cat, ...st.last[id].cells[c] })) : [] });
    if (st.phase === "end") view.top = list.slice(0, 3).map((p) => [p.name, st.scores[p.id]]);
    return view;
  },

  // After a refresh of the big screen: the game goes on where it was.
  save: () => st,
  restore(data, hostSide) {
    if (!data || !data.scores || !Array.isArray(data.cats)) return false;
    st = data;
    api = hostSide;
    if (st.phase === "spin") enter("spin", SPIN);
    else if (st.phase === "write") st.ends = Math.max(st.ends, Date.now() + BACK);
    else if (st.phase === "collect") enter("collect", COLLECT);
    else if (st.phase === "review") startCat(st.cat);
    else if (st.phase === "summary") enter("summary", SUMMARY);
    return true;
  },

  settingsView(settings) {
    const root = el("div");
    const note = el("p.err", { role: "alert" });
    const saveSettings = () => store.set(SETTINGS, settings);
    const choice = (label, key, values, text) => el("label.field", label,
      el("select", { value: String(settings[key]), onchange: (e) => { settings[key] = Number(e.target.value); saveSettings(); } },
        values.map((v) => el("option", { value: String(v) }, text(v)))));
    const input = el("input", { maxLength: MAX_CAT, placeholder: S.newCat, autocomplete: "off", enterKeyHint: "done" });

    function add(text) {
      const cat = cleanText(text, MAX_CAT).trim();
      note.textContent = "";
      if (!cat) return;
      if (settings.cats.some((c) => norm(c) === norm(cat))) { note.textContent = S.catKnown(cat); return; }
      if (settings.cats.length >= MAX_CATS) { note.textContent = S.catMax; return; }
      settings.cats.push(cat);
      saveSettings();
      input.value = "";
      draw();
      input.focus();
    }
    function remove(i) {
      if (settings.cats.length <= MIN_CATS) { note.textContent = S.catMin; return; }
      note.textContent = "";
      settings.cats.splice(i, 1);
      saveSettings();
      draw();
    }
    const cats = el("div.letCats");
    const suggestions = el("div.letSuggest");
    function draw() {
      cats.replaceChildren(...settings.cats.map((c, i) => el("span.letCat", el("bdi", c),
        el("button", { type: "button", title: S.removeCat(c), "aria-label": S.removeCat(c), onclick: () => remove(i) }, "×"))));
      suggestions.replaceChildren(...SUGGEST.filter((x) => !settings.cats.some((c) => norm(c) === norm(x)))
        .map((x) => el("button", { type: "button", onclick: () => add(x) }, "+ ", x)));
    }
    draw();
    root.append(
      el("fieldset", el("legend", S.cats), cats,
        el("form.letAdd", { onsubmit: (e) => { e.preventDefault(); add(input.value); } }, input, el("button.go", S.add)),
        suggestions,
        el("button.letLink", { type: "button", onclick: () => { settings.cats = DEFAULT_CATS.slice(); saveSettings(); note.textContent = ""; draw(); } }, S.resetCats)),
      note,
      el("div.letChoices",
        choice(S.rounds, "rounds", ROUNDS, String),
        choice(S.time, "time", TIMES, S.seconds),
        el("label.field.letHard", el("input", { type: "checkbox", checked: settings.hard, onchange: (e) => { settings.hard = e.target.checked; saveSettings(); } }), S.hard)));
    return root;
  },

  hostView(state, hostSide) {
    api = hostSide;
    letIn();
    drawStage();
    drawBoard();
    if (!timer) timer = setInterval(tick, 100);
  },
};

function loadSettings() {
  const saved = store.get(SETTINGS) || {};
  const cats = Array.isArray(saved.cats)
    ? [...new Set(saved.cats.map((c) => cleanText(c, MAX_CAT).trim()).filter(Boolean))].slice(0, MAX_CATS) : [];
  return {
    cats: cats.length >= MIN_CATS ? cats : DEFAULT_CATS.slice(),
    rounds: ROUNDS.includes(saved.rounds) ? saved.rounds : 5,
    time: TIMES.includes(saved.time) ? saved.time : 90,
    hard: saved.hard === true,
  };
}

// ---------- big screen ----------

let ui = null; // the parts that change within a phase

const tile = (letter, cls = "") => el(`span.letTile${cls}`, letter);
const bar = () => el("div.letBar", ui.fill = el("i"));

const STAGES = {
  spin: () => [el("p.letRound", S.letterOf(st.round)), ui.spin = tile(LETTERS[0], ".letBig.letSpin"), el("p.letHint", S.getReady)],
  write: () => [
    el("div.letWriteTv",
      el("div.letLeft", tile(st.letter, ".letBig.letLand"), ui.secs = el("div.letSecs"), bar(),
        st.finisher && el("div.letFlash", el("bdi", st.finisher), " ", S.finished)),
      ui.prog = el("div.letProg")),
    el("p.letHint", S.writeNow, st.cats.join("، "))],
  collect: () => [tile(st.letter, ".letBig"), el("p.letRound", S.timeUp), el("p.letHint", S.collecting)],
  review: () => [
    el("div.letHead", tile(st.letter), el("h2", el("bdi", st.cats[st.cat])), el("span.letRound", S.catOf(st.cat + 1, st.cats.length))),
    ui.list = el("div.letList"),
    el("div.letFoot", el("p.letHint", S.rejectHint), ui.ready = el("span.note")),
    bar(),
    el("button", { onclick: () => { nextCat(); api.refresh(); } }, st.cat + 1 < st.cats.length ? S.nextCat : S.results)],
  summary: () => [el("p.letRound", S.roundResults(st.round, st.letter)), table(),
    el("button.go.huge", { onclick: () => { nextRound(); api.refresh(); } }, S.nextRound),
    bar(), el("p.note", st.paused ? S.isPaused : S.soon)],
  end: () => {
    const [first, second, third] = ranked();
    return [el("h2.letOver", S.over),
      el("div.letPodium", [[second, 2], [first, 1], [third, 3]].map(([p, n]) => p && el(`div.p${n}`,
        el("b", el("bdi", p.name)), el("span", String(st.scores[p.id]))))),
      el("div.row", el("button.go.huge", { onclick: api.start }, S.newGame), el("button.huge", { onclick: api.toLobby }, strings.common.toLobby))];
  },
};

function table() {
  return el("div.letTableBox", el("table.letTable",
    el("thead", el("tr", el("th", S.player), st.cats.map((c) => el("th", el("bdi", c))), el("th", S.thisRound), el("th", S.sum))),
    el("tbody", ranked().map((p) => {
      const last = st.last[p.id];
      return el("tr", el("td", el("bdi", p.name)),
        st.cats.map((_, c) => {
          const cell = last && last.cells[c];
          return el(cell && cell.pts ? "td.letCell" : "td.letCell.zero", el("b", String(cell ? cell.pts : 0)), el("small", el("bdi", cell && cell.a ? cell.a : "—")));
        }),
        el("td.letGot", `+${last ? last.total : 0}`), el("td", String(st.scores[p.id])));
    }))));
}

function drawStage() {
  if (!ui || ui.root !== api.root || !api.root.contains(ui.stage)) {
    ui = { root: api.root, stage: el("div.letStage"), board: el("aside.letBoard") };
    api.root.replaceChildren(el("div.letGame", ui.stage, ui.board));
  }
  const key = [st.id, st.round, st.phase, st.cat, st.paused, st.finisher].join(" ");
  if (key !== ui.key) { // otherwise a vote could swallow a click
    Object.assign(ui, { key, spin: null, fill: null, secs: null, prog: null, list: null, ready: null });
    ui.stage.replaceChildren(...STAGES[st.phase]().flat().filter(Boolean), ...(st.phase === "end" ? [] : [corner()]));
  }
  if (ui.prog) drawProgress();
  if (ui.list) drawReview();
}

function corner() {
  const end = el("button", { onclick: () => {
    if (end.dataset.sure) { finish(); api.refresh(); return; }
    end.dataset.sure = "1";
    end.textContent = S.endSure;
    setTimeout(() => { delete end.dataset.sure; end.textContent = S.end; }, 3000);
  } }, S.end);
  return el("div.letCorner", el("span", S.roundOf(st.round, st.rounds)),
    st.phase === "summary" && el("button", { onclick: togglePause }, st.paused ? S.resume : S.pause), end);
}

/** Dots for the fields each player filled in: never the words. */
function drawProgress() {
  const columns = `grid-template-columns: minmax(0, 7em) repeat(${st.cats.length}, minmax(0, 1fr))`;
  const key = JSON.stringify(inRound().map((p) => [p.name, p.online, st.cats.map((_, c) => !!answer(p.id, c))]));
  if (key === ui.progKey && ui.prog.childElementCount) return;
  ui.progKey = key;
  ui.prog.replaceChildren(
    el("div.letProgHead", { style: columns }, el("span"), st.cats.map((c) => el("span", el("bdi", c)))),
    ...inRound().map((p) => el(filled(p.id) ? "div.letProgRow.done" : "div.letProgRow", { style: columns + (p.online ? "" : ";opacity:.4") },
      el("span.letWho", el("bdi", p.name)), st.cats.map((_, c) => el(answer(p.id, c) ? "span.letDot.on" : "span.letDot")))));
}

function drawReview() {
  const res = results(st.cat);
  const rows = inRound().map((p) => {
    const r = res.get(p.id), kind = r.kind || r.v;
    const against = Object.keys(st.votes[`${st.cat}|${p.id}`] || {}).filter((v) => onlineIn().some((x) => x.id === v)).length;
    return [p.name, r.a, kind, r.v === "empty" || r.v === "letter" ? 0 : against];
  });
  const key = JSON.stringify(rows);
  if (key !== ui.listKey) {
    ui.listKey = key;
    ui.list.replaceChildren(...rows.map(([name, a, kind, against]) => el(kind === "solo" || kind === "ok" || kind === "dup" ? "div.letRow" : "div.letRow.bad",
      el("span.letWho", el("bdi", name)), el("span.letAnswer", el("bdi", a || "—")),
      el(`span.letBadge.${kind}`, BADGE[kind], against ? ` · 👎 ${against}` : ""))));
  }
  const ready = onlineIn();
  ui.ready.textContent = S.readyCount(ready.filter((p) => st.ready[p.id]).length, ready.length);
}

function showTime(left) {
  if (ui.secs) {
    const sec = Math.ceil(left / 1000);
    ui.secs.textContent = sec;
    ui.secs.classList.toggle("hot", sec <= 10);
  }
  if (!ui.fill) return;
  const part = st.total ? Math.min(1, left / st.total) : 0;
  ui.fill.style.width = `${100 * (st.phase === "summary" ? (st.paused ? 0 : 1 - part) : part)}%`;
}

function drawBoard() {
  const list = ranked();
  const key = JSON.stringify(list.map((p) => [p.name, p.online, st.scores[p.id]]));
  if (key === ui.boardKey) return;
  ui.boardKey = key;
  ui.board.replaceChildren(el("h3", S.scores), ...list.map((p, i) => {
    const row = el("div.letScore", el("span.letPlace", String(i + 1)), el("span.letWho", el("bdi", p.name)), el("b", String(st.scores[p.id])));
    row.classList.toggle("first", i === 0 && st.scores[p.id] > 0);
    row.classList.toggle("off", !p.online);
    return row;
  }));
}

function confetti() {
  const colours = ["#ff3d7f", "#ffc94d", "#3ddc97", "#7ac7ff", "#ffffff"];
  const box = el("div.letConfetti", { "aria-hidden": "true" }, Array.from({ length: 90 }, (_, i) => el("i", {
    style: `left:${Math.random() * 100}vw;background:${colours[i % colours.length]};animation-duration:${2 + Math.random() * 2.5}s;animation-delay:${Math.random() * 0.8}s`,
  })));
  document.body.append(box);
  setTimeout(() => box.remove(), 5500);
}

// ---------- keyboard: space pauses the results ----------

document.addEventListener("click", wake);
document.addEventListener("keydown", (e) => {
  wake();
  if (!st || !api.root || !api.root.isConnected || st.phase !== "summary") return;
  if (e.target.closest && e.target.closest("button, a, input, select, textarea")) return;
  if (e.code === "Space") { e.preventDefault(); if (!e.repeat) togglePause(); }
});

export default game;
