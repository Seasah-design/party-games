// إيقاع الزيتون - turns, scores and the big screen. The song itself is in grove.js.
//
//   beats (everybody taps along, to measure each phone) > ready > song > final
//
// Timing: a phone sends when the finger came down, on this page's clock (see player.js), so a
// slow network does not change the score. What the TV, the phone and the player's own hand add
// is measured once, by tapping along to a drum, and taken off every tap.
import strings from "../../strings.js";
import { el, shuffle, store } from "../../engine/ui.js";
import { PHRASES, createGrove } from "./grove.js";

const S = strings.zaytoun;
const MAX = 10;
const BEATS = 12, SKIP = 2;          // drum beats to tap along to; the first ones don't count
const ENOUGH = 6, UNEVEN = 0.045;    // taps needed, and how uneven (seconds) they may be
const EARLIEST = -0.06, LATEST = 0.35;
const TOO_LATE = 0.09;               // the note of a pick may sound this much after the finger; else the phone plays it
const EASY = [0, 1, 2, 3, 4, 5], HARD = [6, 7, 8, 9, 10, 11]; // phrases
const COLOURS = ["#b83220", "#1f7a72", "#8a4fa0", "#c77a12", "#3f6fb0", "#6f8a2c", "#c0437a", "#7a5232", "#2f8f4e", "#5a5a8a"];
const SETTINGS = "zaytoun-settings-v1";
const SOUNDS = Object.keys(S.sounds);

// st = {id, phase, order: [player id], names, song: [{phrase, who}], taps: {id: [{beat, off, way}]},
//   pong: {id: [their number, our clock]}, at: tree on the big screen, by: {id: counts}, paused}
let st = null;
let api = { players: () => [] };
let timer = null;
const timing = {}; // player id -> {late, way, sure}: kept for the next game of the same room

const canvas = el("canvas");
const grove = createGrove(canvas, { onEnd: songOver, onPause: () => { st.paused = true; api.refresh(); } });

const nameOf = (id) => (api.players().find((p) => p.id === id) || { name: st.names[id] || "" }).name;
const isOnline = (id) => api.players().some((p) => p.id === id && p.online);
const colourOf = (id) => COLOURS[st.order.indexOf(id) % COLOURS.length];
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- rules ----------

/** Everybody gets as many easy trees as hard ones, so nobody has it harder for playing last. */
export function makeSong(order) {
  const rounds = order.length <= 3 ? 2 : 1; // of each kind
  return [EASY, HARD].flatMap((pool) => Array.from({ length: rounds * order.length },
    (_, i) => ({ phrase: pool[i % pool.length], who: order[i % order.length] })));
}

/** The one-player game's formula, as a percentage of the player's own olives. */
export function percent(counts, olives) {
  return Math.round(100 * Math.max(0, (counts.p + 0.4 * counts.g - 0.3 * counts.x) / olives));
}
const olivesOf = (id) => st.song.reduce((n, tree) => n + (tree.who === id ? PHRASES[tree.phrase].n.length : 0), 0);
const scoreOf = (id) => percent(st.by[id], olivesOf(id));
const ranked = () => [...st.order].sort((a, b) => scoreOf(b) - scoreOf(a));

function awards() {
  const free = new Set(st.order), list = [];
  for (const kind of ["p", "x", "early", "late", "m"]) {
    const [best] = [...free].sort((a, b) => st.by[b][kind] - st.by[a][kind]);
    if (best === undefined || st.by[best][kind] < 2) continue;
    free.delete(best); // one each
    list.push([best, ...S.awards[kind]]);
  }
  return list.slice(0, 4);
}

// ---------- timing ----------

async function measure() {
  const game = st;
  Object.assign(st, { phase: "beats", loading: true, taps: Object.fromEntries(st.order.map((id) => [id, []])) });
  try {
    await grove.playBeats(BEATS, () => { game.loading = false; if (st === game) api.refresh(); });
  } catch (e) {
    if (st === game) { grove.stop(); api.toLobby(); api.error(S.noSound); }
    return;
  }
  if (st !== game || st.phase !== "beats") return;
  const unsure = [];
  for (const id of st.order) {
    const taps = st.taps[id].filter((t) => t.beat >= SKIP && t.beat < BEATS);
    const late = taps.length ? middle(taps.map((t) => t.off)) : 0;
    const way = st.taps[id].length ? middle(st.taps[id].map((t) => t.way)) : 0.03;
    const sure = taps.length >= ENOUGH && middle(taps.map((t) => Math.abs(t.off - late))) <= UNEVEN;
    if (sure) timing[id] = { late: clamp(late, EARLIEST, LATEST), way, sure };
    else unsure.push([id, way]);
  }
  // Someone who tapped at random gets what the others have: they hear the same TV.
  const others = st.order.filter((id) => timing[id] && timing[id].sure).map((id) => timing[id].late);
  for (const [id, way] of unsure) {
    if (!timing[id] || !timing[id].sure) timing[id] = { late: others.length ? middle(others) : grove.latency() + 0.03, way, sure: false };
  }
  st.phase = "ready";
  api.refresh();
}

/** Whether this player's own phone plays the note of a pick, because the TV would be late. */
function ownSound(id) {
  const { sound } = game.settings, t = timing[id];
  return sound === "phone" || (sound === "auto" && !!t && t.way + Math.max(0, t.late) > TOO_LATE);
}

// ---------- the song ----------

async function play(example) {
  if (st.phase !== "ready") return;
  st.phase = example ? "example" : "song";
  st.at = -1;
  for (const id of st.order) grove.lateOf[id] = timing[id].late;
  api.refresh();
  await grove.start(example ? { auto: true, song: [{ phrase: 0 }, { phrase: 3 }] } : { song: st.song, practice: false });
}

function songOver(G) {
  if (st.phase === "example") { grove.stop(); st.phase = "ready"; } else if (st.phase === "song") { st.by = G.by; st.phase = "final"; }
  api.refresh();
}

function tick() {
  if (!st || !api.root || !api.root.isConnected) { clearInterval(timer); timer = null; return; }
  const { tree } = grove;
  if (st.phase === "song" && tree && tree.i !== st.at) { st.at = tree.i; api.refresh(); }
}

async function togglePause() {
  if (st.paused) { await grove.resume(); st.paused = false; } else if (grove.pause()) st.paused = true;
  api.refresh();
}

const game = {
  id: "zaytoun",
  minPlayers: 2,
  maxPlayers: MAX,
  settings: loadSettings(),
  get state() { return st; },

  onStart(players) {
    if (players.length > MAX) return S.tooMany;
    const order = shuffle(players.map((p) => p.id));
    st = {
      id: Date.now().toString(36), phase: "ready", order, names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      song: makeSong(order), taps: {}, pong: {}, at: -1, by: {}, paused: false,
    };
    grove.stop();
    if (order.some((id) => !timing[id])) measure();
    return undefined;
  },

  /** A message from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    const now = performance.now();
    if (msg.t === "ping" && Number.isFinite(msg.a)) { st.pong[id] = [msg.a, now]; return true; }
    if (msg.t !== "tap" || msg.id !== st.id || !Number.isFinite(msg.at) || msg.at > now + 60 || msg.at < now - 700) return false;
    if (st.phase === "beats" && !st.loading && st.taps[id] && st.taps[id].length < 40) {
      st.taps[id].push({ ...grove.fromBeat(msg.at), way: clamp((now - msg.at) / 1000, 0, 0.5) });
      return true;
    }
    if (st.phase === "song" && timing[id]) grove.tapFrom(id, msg.at, timing[id].late, msg.own === true);
    return false;
  },

  viewFor(id) {
    const view = { id: st.id, phase: st.phase, paused: st.paused };
    if (st.pong[id]) view.pong = st.pong[id];
    if (st.phase === "beats") view.loading = st.loading;
    if (st.phase === "ready" || st.phase === "song") view.own = ownSound(id);
    if (st.phase === "song") {
      const now = st.song[Math.max(0, st.at)], next = st.song[Math.max(0, st.at) + 1];
      view.at = st.at;
      view.turn = now.who === id ? "now" : next && next.who === id ? "next" : st.song.some((t, i) => i > st.at && t.who === id) ? "wait" : "done";
      view.who = nameOf(now.who);
      const { tree } = grove;
      // When to pick, and which note: for a phone that plays its own notes.
      if (view.own && tree && tree.who === id) view.notes = tree.ol.map((o) => [Math.round(grove.stampOf(o.hit + timing[id].late)), o.f]);
    }
    if (st.phase === "final") Object.assign(view, { score: scoreOf(id), counts: st.by[id], rank: placeOf(id), total: st.order.length });
    return view;
  },

  settingsView(settings) {
    return el("div",
      el("div.ztHow", S.how.map(([icon, text]) => el("div", el("b", icon), text))),
      el("label.field", S.sound, el("select", {
        value: settings.sound, onchange: (e) => { settings.sound = e.target.value; store.set(SETTINGS, settings); },
      }, SOUNDS.map((k) => el("option", { value: k }, S.sounds[k])))),
      credit());
  },

  hostView(state, hostSide) {
    api = hostSide;
    draw();
    if (!timer) timer = setInterval(tick, 60);
  },
};

const placeOf = (id) => st.order.filter((x) => scoreOf(x) > scoreOf(id)).length + 1;

function loadSettings() {
  const saved = store.get(SETTINGS) || {};
  return { sound: SOUNDS.includes(saved.sound) ? saved.sound : "auto" };
}

// ---------- big screen ----------

let ui = null; // {root, over, key}

/** The licence of the string sounds asks for this line: keep it. */
const credit = () => el("p.note.ztCredit", S.credit);

const who = (id, more) => el(`span.ztWho${isOnline(id) ? "" : ".off"}`, { style: `--c:${colourOf(id)}` }, el("bdi", nameOf(id)), more);

function delayOf(id) {
  const t = timing[id];
  return el("small", t.sure ? S.delay(Math.round((t.way + Math.max(0, t.late)) * 1000)) : S.usual, ownSound(id) ? " 📱" : " 📺");
}

const SCREENS = {
  beats: () => [el("section.panel.center.ztCard", el("h2", st.loading ? S.loading : S.tapAlong), el("p.lead", S.tapAlongText),
    el("div.chips.ztNames", st.order.map((id) => who(id, el("b", "🥁".repeat(Math.min(3, Math.ceil(st.taps[id].length / 4))))))))],
  ready: () => [el("section.panel.center.ztCard", el("h2", S.order),
    el("div.chips.ztNames", st.order.map((id) => who(id, timing[id] && delayOf(id)))),
    el("p.note", S.delayNote),
    el("div.row.actions", el("button.go.huge", { onclick: () => play(false) }, S.begin), el("button.huge", { onclick: () => play(true) }, S.example),
      el("button", { onclick: () => { grove.stop(); measure(); api.refresh(); } }, S.again)),
    credit())],
  example: () => [],
  song: () => {
    const at = Math.max(0, st.at), next = st.song[at + 1];
    return [el("div.ztTurn", el("div", el("small", S.turnOf), el("strong", who(st.song[at].who))),
      el("p", next ? [S.next, " ", who(next.who)] : S.lastTree)), controls(),
    st.paused && el("button.go.huge.ztResume", { onclick: togglePause }, S.resume)];
  },
  final: () => [el("section.panel.center.ztCard.ztFinal", el("h2", S.winner, " ", ranked().filter((id) => placeOf(id) === 1).map((id, i) => [i > 0 && S.and, el("bdi", nameOf(id))])),
    el("div.ztCols",
      el("ol.ztRank", ranked().map((id) => el("li", el("b", String(placeOf(id))), who(id), el("strong", `${scoreOf(id)}%`)))),
      el("div.ztAwards", awards().map(([id, icon, title, joke]) => el("div", el("b", icon), el("strong", title, ": ", el("bdi", nameOf(id))), el("span", joke))))),
    el("div.row.actions", el("button.go.huge", { onclick: api.start }, S.newGame), el("button.huge", { onclick: api.toLobby }, strings.common.toLobby)))],
};

function controls() {
  const end = el("button", { title: S.end, "aria-label": S.end, onclick: () => {
    if (end.dataset.sure) { api.toLobby(); return; }
    end.dataset.sure = "1";
    end.title = S.endSure;
    end.textContent = S.endSure;
    setTimeout(() => { delete end.dataset.sure; end.title = S.end; end.textContent = "✕"; }, 2500);
  } }, "✕");
  return el("div.ztControls", el("button", { title: st.paused ? S.resume : S.pause, "aria-label": st.paused ? S.resume : S.pause, onclick: togglePause }, st.paused ? "▶" : "⏸"), end);
}

function draw() {
  if (!ui || ui.root !== api.root || !api.root.contains(canvas)) {
    ui = { root: api.root, over: el("div.ztOver"), key: "" };
    api.root.replaceChildren(el("div.ztGame", canvas, ui.over));
  }
  const key = JSON.stringify([st.id, st.phase, st.at, st.paused, st.loading, st.order.map((id) => [nameOf(id), isOnline(id), timing[id]]),
    st.phase === "beats" && st.order.map((id) => Math.min(3, Math.ceil(st.taps[id].length / 4)))]);
  if (key === ui.key) return;
  ui.key = key;
  ui.over.replaceChildren(...SCREENS[st.phase]().filter(Boolean));
}

document.addEventListener("keydown", (e) => { // space pauses
  if (!st || !api.root || !api.root.isConnected || st.phase !== "song" || e.code !== "Space") return;
  if (e.target.closest && e.target.closest("button, a, input, select, textarea")) return;
  e.preventDefault();
  if (!e.repeat) togglePause();
});

export { grove }; // for the automatic tests
export default game;
