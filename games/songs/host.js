// من أول ثانية - the rules and the big screen.
//
//   load (the song gets ready) > cue (the DJ presses ▶) > clip (1 second) > wait (who knows it?)
//   > cue > clip (2 seconds) > wait > cue > clip (3 seconds) > wait > year (when did it come out?) > shown > load ... > end
//
// The big screen plays the songs (deck.js, bank.js). The DJ is the one who sees the answer.
// Anyone but the DJ can buzz from the moment a clip sounds. The first one says the answer out loud
// (buzz) and the DJ judges it. Wrong: out until the next clip. The sooner, the more points.
// Then everybody but the DJ guesses the year. Everyone is the DJ equally often.
import strings from "../../strings.js";
import { el, shuffle, store } from "../../engine/ui.js";
import { sounds, wake } from "../arena/sound.js";
import { allSongs, findSong } from "./bank.js";
import { deck, deckAsleep, wakeDeck } from "./deck.js";
import { library, quiet } from "./library.js";

const S = strings.songs;
const MAX = 10;
const CLIPS = [1, 2, 3];      // seconds
const POINTS = [3, 2, 1];
const YEAR_POINT = 1, YEAR_NEAR = 2; // a point for at most this many years off
const WAIT = 8000, AGAIN = 6000, ANSWER = 15000, YEAR = 20000, SHOWN = 7000;
const AUTO = 1500;            // the second and the third clip start by themselves after this
const TURNS = [1, 2, 3];      // how often everyone is the DJ
const MOVE = 20;              // seconds: "begin further on"
const FAILS = 6;              // so many songs in a row that don't play: something else is wrong
const SETTINGS = "songs-set", PLAYED = "songs-played";
const COLORS = ["#ffd23f", "#2ec4b6", "#ff7a9c", "#6db3ff", "#b594ff", "#ff9d5c", "#a5e06a", "#ff6b6b", "#7ce7ff", "#f4f1de"];


// st = {id, order, names, colors, score: {id: n}, n: which song (from 0), total, pile: [song ids], dj, song: {id, title, artist, alts, year}, key,
//   phase, clip: 0..2, out: {id: true}, buzz, winner, won, years: {id: year}, near: [ids], fails, ends}
let st = null;
let api = { players: () => [] };

const now = () => Date.now();
const isOn = (id) => api.players().some((p) => p.id === id && p.online);
const nameOf = (id) => (api.players().find((p) => p.id === id) || { name: st.names[id] || "؟" }).name;
const song = () => st.song;
const guessers = () => st.order.filter((id) => id !== st.dj && isOn(id));
const free = () => guessers().filter((id) => !st.out[id]);

function enter(phase, ms = 0) { Object.assign(st, { phase, ends: ms ? now() + ms : 0 }); }

/** The next song of the evening, by the next DJ. */
function nextSong() {
  st.n++;
  if (st.n >= st.total) { enter("end"); sounds.end(); return; }
  st.dj = st.order[st.n % st.order.length];
  st.fails = 0;
  putOn();
}

/** The DJ after this one, or null after the last song. */
function nextDj() {
  if (st.n + 1 >= st.total) return null;
  const at = (st.n + 1) % st.order.length;
  return [...st.order.slice(at), ...st.order.slice(0, at)].find(isOn) || st.order[at];
}

/** Another song for the same turn. A DJ who is gone is replaced. */
function putOn() {
  if (!isOn(st.dj)) {
    const at = st.order.indexOf(st.dj);
    st.dj = [...st.order.slice(at + 1), ...st.order.slice(0, at)].find(isOn) || st.dj;
  }
  deck.stop();
  st.pile = st.pile.filter(findSong);
  if (!st.pile.length) st.pile = shuffle(allSongs().map((s) => s.id));
  if (!st.pile.length) { Object.assign(st, { song: null, key: `${st.id}/${st.n}/${++st.put}` }); enter("broken"); return; } // no songs: the folder is closed
  const { id, title, artist, alts, year } = findSong(st.pile.shift());
  st.song = { id, title, artist, alts, year };
  Object.assign(st, { key: `${st.id}/${st.n}/${++st.put}`, clip: 0, out: {}, buzz: null, winner: null, won: 0, years: {}, near: [], news: null });
  enter("load");
}

function nextClip() {
  if (st.clip + 1 >= CLIPS.length) { askYear(); return; }
  st.clip++;
  st.out = {};
  enter("cue", AUTO);
}

/** Loads the song of this turn; one that can't be played is replaced. */
async function ready() {
  const { key } = st;
  const ok = findSong(st.song.id) ? await deck.load(key, findSong(st.song.id), st.middle) : false;
  if (ok === null || !st || st.key !== key || st.phase !== "load") return;
  if (ok) { st.fails = 0; enter("cue", st.clip ? AUTO : 0); }
  else if (++st.fails >= FAILS) enter("broken");
  else putOn();
  if (st.phase === "cue") deck.warm(findSong(st.pile[0]));
  api.refresh();
}

function play() {
  if (st.phase !== "cue") return;
  if (deckAsleep()) { st.ends = 0; return; } // after a refresh the page needs a click first; the DJ presses again
  const { key, clip } = st;
  st.news = null;
  enter("clip");
  deck.clip(CLIPS[clip] * 1000, () => {
    if (!st || st.key !== key || st.clip !== clip || st.phase !== "clip") return;
    if (free().length) enter("wait", WAIT); else nextClip();
    api.refresh();
  });
}

function askYear() {
  st.buzz = null;
  remember(st.song.id);
  deck.full();
  if (!guessers().length || !st.song.year) { show(); return; }
  enter("year", YEAR);
}

/** `late`: nobody judged, the time to answer ran out. */
function judge(ok, late = false) {
  const id = st.buzz;
  st.buzz = null;
  if (ok) {
    st.winner = id;
    st.won = POINTS[st.clip];
    st.score[id] += st.won;
    sounds.win();
    askYear();
    return;
  }
  st.out[id] = true;
  st.news = { id, late };
  sounds.miss();
  if (free().length) enter("wait", AGAIN); else nextClip();
}

function show() {
  const { year } = song();
  st.near = Object.keys(st.years).filter((id) => Math.abs(st.years[id] - year) <= YEAR_NEAR);
  for (const id of st.near) st.score[id] += YEAR_POINT;
  enter("shown", SHOWN);
  if (st.near.length) sounds.ok();
}

const NEXT = { cue: play, wait: nextClip, buzz: () => judge(false, true), year: show, shown: nextSong };

/** Songs that were heard come back only when the others have been played. */
function remember(id) {
  const list = (store.get(PLAYED) || []).filter((x) => x !== id);
  store.set(PLAYED, [...list, id].slice(-Math.floor(allSongs().length * 0.7) || -1));
}

let timer = null, asked = "";
function tick() {
  if (!st || !api.root || !api.root.isConnected) { clearInterval(timer); timer = null; deck.stop(); return; }
  if (st.phase === "load" && asked !== st.key) { asked = st.key; ready(); }
  if (["load", "cue"].includes(st.phase) && !isOn(st.dj) && st.order.some(isOn)) { putOn(); api.refresh(); return; }
  if (st.phase === "buzz" && !isOn(st.dj)) { // nobody to judge: the big screen has the buttons too, so only the clock stops
    st.ends = now() + ANSWER;
  }
  if (st.ends && now() >= st.ends) { NEXT[st.phase](); api.refresh(); return; }
  if (ui && ui.clock) ui.clock.textContent = st.ends ? String(Math.ceil((st.ends - now()) / 1000)) : "";
}

const saved = store.get(SETTINGS) || {};

const game = {
  id: "songs",
  minPlayers: 2,
  maxPlayers: MAX,
  settings: { turns: TURNS.includes(saved.turns) ? saved.turns : 2, middle: saved.middle === true },
  get state() { return st; },

  onStart(players, settings) {
    if (players.length > MAX) return S.tooMany;
    const all = shuffle(allSongs().map((s) => s.id));
    if (!all.length) return S.noSongs;
    wakeDeck();
    quiet();
    const ids = shuffle(players.map((p) => p.id)), played = store.get(PLAYED) || [];
    // With few songs everyone is the DJ less often, but still equally often if that is possible.
    const turns = Math.min(settings.turns, Math.floor(all.length / ids.length));
    st = {
      id: now().toString(36), order: ids, names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      colors: Object.fromEntries(ids.map((id, i) => [id, COLORS[i % COLORS.length]])),
      score: Object.fromEntries(ids.map((id) => [id, 0])),
      n: -1, put: 0, total: turns ? ids.length * turns : all.length, years0: span(), middle: settings.middle === true,
      pile: [...all.filter((id) => !played.includes(id)), ...played.filter((id) => all.includes(id))],
    };
    sounds.start();
    nextSong();
    return undefined;
  },

  /** For the ranking of the evening. */
  result: (stopped) => (st.phase === "end" || stopped ? { id: st.id, sides: st.order.map((id) => ({ ids: [id], score: st.score[id] })) } : null),

  /** A tap from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    if (msg.key !== st.key || !st.order.includes(id)) return false;
    if (id === st.dj) {
      if (msg.t === "other" && ["load", "cue"].includes(st.phase) && st.clip === 0) { putOn(); return true; }
      if (msg.t === "move" && st.phase === "cue" && st.clip === 0) { deck.move(MOVE); return true; }
      if (msg.t === "play" && st.phase === "cue" && msg.clip === st.clip) { play(); return true; }
      if (msg.t === "judge" && st.phase === "buzz" && typeof msg.ok === "boolean") { judge(msg.ok); return true; }
      return false;
    }
    if (["clip", "wait"].includes(st.phase) && msg.clip === st.clip && !st.out[id]) {
      if (msg.t === "buzz") { deck.stop(); st.buzz = id; enter("buzz", ANSWER); sounds.up(); return true; }
      if (msg.t === "pass") {
        st.out[id] = true;
        if (st.phase === "wait" && !free().length) nextClip();
        return true;
      }
    }
    if (msg.t === "year" && st.phase === "year" && Number.isInteger(msg.y) && msg.y >= 1900 && msg.y <= 2100 && !(id in st.years)) {
      st.years[id] = msg.y;
      if (guessers().every((p) => p in st.years)) show();
      return true;
    }
    return false;
  },

  /** Everything this phone may know now. Until the year is asked, only the DJ knows the song. */
  viewFor(id) {
    const { phase } = st, dj = id === st.dj;
    const v = { id: st.id, key: st.key, phase, me: id, c: st.colors[id], score: st.score[id], clip: st.clip, dj: null, djName: nameOf(st.dj), ends: st.ends };
    if (phase === "end") {
      const list = ranking();
      return { ...v, rank: 1 + list.filter((p) => st.score[p] > st.score[id]).length, best: nameOf(list[0]) };
    }
    const s = song() || {};
    if (dj) v.dj = { title: s.title, artist: s.artist, alts: s.alts, year: s.year };
    v.out = !!st.out[id];
    if (st.news && ["cue", "wait"].includes(phase)) v.news = { me: st.news.id === id, late: st.news.late, name: nameOf(st.news.id) };
    if (phase === "buzz") v.buzz = { name: nameOf(st.buzz), me: st.buzz === id };
    if (phase === "year" || phase === "shown") {
      Object.assign(v, { title: s.title, artist: s.artist, winner: st.winner ? nameOf(st.winner) : "", won: st.winner === id ? st.won : 0, pts: st.won });
    }
    if (phase === "year") Object.assign(v, { said: st.years[id] || 0, span: st.years0 });
    if (phase === "shown") Object.assign(v, { year: s.year, said: st.years[id] || 0, near: st.near.includes(id), next: nextDj() && nameOf(nextDj()), nextMe: nextDj() === id });
    return v;
  },

  save: () => st,
  restore(data, hostSide) {
    if (!data || !Array.isArray(data.order) || !data.score || !data.key) return false;
    st = data;
    api = hostSide;
    asked = "";
    if (["cue", "clip", "wait", "buzz"].includes(st.phase)) { st.buzz = null; enter("load"); } // the song has to be put on again
    else if (st.ends) st.ends = Math.max(st.ends, now() + 5000);
    return true;
  },

  settingsView(settings, hostSide) {
    api = hostSide;
    const keep = () => store.set(SETTINGS, settings);
    return el("div.soSetup",
      library(),
      el("label.field", S.turns,
        el("select", { value: String(settings.turns), onchange: (e) => { settings.turns = Number(e.target.value); keep(); } },
          TURNS.map((n) => el("option", { value: String(n) }, S.turnsOf(n))))),
      el("label.field", S.from,
        el("select", { value: settings.middle ? "middle" : "start", onchange: (e) => { settings.middle = e.target.value === "middle"; keep(); } },
          el("option", { value: "start" }, S.fromStart), el("option", { value: "middle" }, S.fromMiddle))));
  },

  hostView(state, hostSide) {
    api = hostSide;
    draw();
    if (!timer) timer = setInterval(tick, 100);
  },
};

/** The years to choose from on the phones: all the songs', and some more so that they give nothing away. */
function span() {
  const years = allSongs().map((s) => s.year).filter(Boolean);
  return [Math.min(1940, Math.floor(Math.min(...years, 1940) / 10) * 10), new Date().getFullYear()];
}

const ranking = () => [...st.order].sort((a, b) => st.score[b] - st.score[a]);

// ---------- big screen ----------

let ui = null;
const act = (fn) => () => { fn(); api.refresh(); };


/** The record, turning while the song sounds, with what is happening in its middle. */
const record = (text, on) => el(`div.soRecord${on ? ".on" : ""}`, el("div.soDisc"), el("b", text));

const steps = () => el("div.soSteps", CLIPS.map((s, i) => el(`div${i === st.clip ? ".now" : i < st.clip ? ".past" : ""}`, el("b", S.seconds(s)), el("small", S.pointsOf(POINTS[i])))));

const tag = (id) => el("span.soTag", { style: `--c:${st.colors[id]}` }, el("bdi", nameOf(id)));

const news = () => st.news && el("p.soBad", { role: "status" }, el("bdi", (st.news.late ? S.wasLate : S.wasWrong)(nameOf(st.news.id))));

const STAGES = {
  load: () => [steps(), record("🎧", false), el("h2", S.getsReady)],
  cue: () => [steps(), record(S.seconds(CLIPS[st.clip]), false), news(), el("h2", deckAsleep() ? S.clickHere : st.clip ? S.quiet : el("bdi", S.djStarts(nameOf(st.dj))))],
  clip: () => [steps(), record(S.seconds(CLIPS[st.clip]), true), el("h2", S.listen)],
  wait: () => [steps(), record("؟", false), news(), el("h2", st.news ? S.othersTry : S.whoKnows), Object.keys(st.out).length > 0 && el("p", S.outNow, " ", Object.keys(st.out).map(tag))],
  buzz: () => [steps(), el("h1.soBuzz", { style: `--c:${st.colors[st.buzz]}` }, "🔔 ", el("bdi", nameOf(st.buzz))), el("h2", S.sayIt),
    // Only when the DJ is gone: otherwise the leader's phone would get the DJ's buttons.
    !api.players().some((p) => p.id === st.dj && p.online) && el("div.row", el("button", { onclick: act(() => { if (st.phase === "buzz") judge(true); }) }, S.right), el("button", { onclick: act(() => { if (st.phase === "buzz") judge(false); }) }, S.wrong))],
  year: () => [answer(), el("h1.soAsk", S.whenOut), el("p", S.saidYear(Object.keys(st.years).length, guessers().length))],
  shown: () => [answer(), el("div.soYear", String(song().year || "")),
    el("div.soYears", Object.entries(st.years).sort((a, b) => a[1] - b[1]).map(([id, y]) => el(`div${st.near.includes(id) ? ".near" : ""}`, tag(id), el("b", String(y)), st.near.includes(id) && " +1"))),
    nextDj() && el("p", el("bdi", S.nextDj(nameOf(nextDj()))))],
  broken: () => [el("h1", "🎵"), el("h2", allSongs().length ? S.broken : S.openAgain), library(act(() => { if (st.phase === "broken" && allSongs().length) { st.fails = 0; putOn(); } })),
    allSongs().length > 0 && el("button.go.huge", { onclick: act(() => { st.fails = 0; putOn(); }) }, S.again)],
  end: () => [el("div.soCrown", "👑"), el("h1", el("bdi", S.champion(nameOf(ranking()[0])))),
    el("div.row", el("button.go.huge", { onclick: api.start }, S.newGame), el("button.huge", { onclick: api.toLobby }, strings.common.toLobby))],
};

const answer = () => el("div.soAnswer", el("h1", el("bdi", song().title)), el("h2", el("bdi", song().artist)),
  el("p", st.winner ? [tag(st.winner), ` +${st.won}`] : S.nobody));

function draw() {
  if (!ui || ui.root !== api.root || !api.root.contains(ui.stage)) {
    ui = { root: api.root, info: el("span.soInfo"), clock: el("b.soClock"), stage: el("div.soStage"), side: el("div.soSide") };
    const end = el("button", { title: S.end, "aria-label": S.end, onclick: () => {
      if (end.dataset.sure) { api.toLobby(); return; }
      end.dataset.sure = "1";
      end.textContent = S.endSure;
      setTimeout(() => { delete end.dataset.sure; end.textContent = "✕"; }, 2500);
    } }, "✕");
    ui.skip = el("button", { title: S.skip, "aria-label": S.skip, onclick: act(() => {
      if (NEXT[st.phase] && st.phase !== "buzz") NEXT[st.phase](); else if (["load", "cue"].includes(st.phase)) putOn();
    }) }, "⏭");
    api.root.replaceChildren(el("div.soGame", el("div.soTop", ui.info, ui.clock, ui.skip, end), el("div.soMain", ui.stage, ui.side)));
  }
  const over = st.phase === "end";
  ui.info.replaceChildren(over ? "" : S.songNo(st.n + 1, st.total), over ? "" : " · ", over ? "" : el("bdi", S.djIs(nameOf(st.dj))));
  ui.skip.hidden = over || ["clip", "buzz", "broken"].includes(st.phase);
  const key = JSON.stringify([st, st.phase === "cue" && deckAsleep(), api.players().map((p) => [p.name, p.online])]);
  if (key !== ui.key) {
    ui.key = key;
    document.documentElement.dataset.soPhase = st.phase;
    ui.stage.replaceChildren(...STAGES[st.phase]().flat().filter(Boolean));
    ui.side.replaceChildren(...ranking().map((id) => el(`div.soRow${isOn(id) ? "" : ".off"}${st.out[id] ? ".out" : ""}`, { style: `--c:${st.colors[id]}` },
      el("bdi", nameOf(id)), !over && id === st.dj && " 🎧", el("b", String(st.score[id])))));
  }
  tick();
}

document.addEventListener("click", () => { wake(); if (st && api.root && api.root.isConnected) { wakeDeck(); setTimeout(() => { if (st && st.phase === "cue") api.refresh(); }, 200); } });

export default game;
