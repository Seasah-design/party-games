// مولّد الحارة - the big screen, the clock and the messages. The rules are in rules.js.
//
// This browser is the server, so it holds every wire. Before the game is over it
// only draws what everyone may know, and a phone only gets its own wires.
import strings from "../../strings.js";
import { ask, el, shuffle } from "../../engine/ui.js";
import { bundles, label, numberLine, wire } from "./parts.js";
import * as rules from "./rules.js";
import { sounds, wake } from "./sound.js";

const S = strings.wires;
const COLORS = ["#ff8fb1", "#6cc5ff", "#7be08a", "#ffc46b", "#c9a4ff"]; // the players' names
const LAST = rules.LEVELS.length - 1;

let host = null;  // the engine's api, kept for the timers
let waiting = ""; // the step a timer is running for
let played = "";  // the step whose sound has been heard
let drawn = "";   // what is on the screen, so that a phone can't swallow a click

const isOnline = (id) => host.players().some((p) => p.id === id && p.online);
const hasLeft = (id) => !host.players().some((p) => p.id === id && !p.left);
const keyOf = (st) => `${st.id} ${st.step}`;

// These phases end by themselves.
const TIMED = {
  aim: [() => 1900, rules.settle],
  shown: [(st) => (st.move.ok ? 3000 : 4500), (st) => rules.next(st, isOnline)],
};

/** Starts the timer of this step, once. */
function clock(st) {
  const key = keyOf(st);
  if (!TIMED[st.phase] || waiting === key) return;
  waiting = key;
  const [time, next] = TIMED[st.phase];
  setTimeout(() => {
    if (game.state !== st || keyOf(st) !== key) return; // the game has moved on
    next(st);
    host.refresh();
  }, time(st));
}

/** A wire as everyone may see it. */
const open = (w) => (w.seen ? { v: w.v, b: w.b, cut: w.cut, seen: true } : { b: w.b });

const game = {
  id: "wires",
  minPlayers: rules.MIN,
  maxPlayers: rules.MAX,
  settings: { level: 0 },
  state: null,
  spot: (st) => [st.turn],

  onStart(players, settings) {
    if (players.length > rules.MAX) return S.tooMany;
    game.state = rules.newGame(players, COLORS, settings.level, shuffle);
    return undefined;
  },

  /** For the ranking of the evening: everyone is on one team, so there are no points. */
  result: () => (game.state.phase === "over" ? { id: game.state.id } : null),

  /** A message from a phone. Never trust it. */
  onMessage(id, msg) {
    const st = game.state;
    if (msg.id !== st.id) return false;
    if (msg.t === "hint") return rules.hint(st, id, msg.at); // everyone at the same time, so without the step
    if (msg.step !== st.step) return false;
    if (msg.t === "point") return rules.point(st, id, msg.v, msg.to, msg.at);
    if (msg.t === "alone") return rules.cutAlone(st, id, msg.v);
    return false;
  },

  /** This phone's own wires, and what everyone may know. */
  viewFor(id) {
    const st = game.state, me = rules.player(st, id), mine = st.turn === id;
    return {
      id: st.id, step: st.step, phase: st.phase, mine, name: rules.player(st, st.turn).name,
      hint: st.phase === "hint" && rules.needsHint(me), heat: st.heat, max: st.max,
      hand: me.hand.map(({ v, b, cut, seen }) => ({ v, b, cut, seen })),
      done: rules.uncut(me).every((w) => w.v === "r"),
      alone: st.phase === "play" && mine ? rules.alone(st, me) : [],
      mates: st.players.filter((p) => p !== me).map((p) => ({ id: p.id, name: p.name, color: p.color, says: p.says, hand: p.hand.map(open) })),
      ...(st.phase === "aim" && { asks: { v: st.move.v, solo: st.move.solo, to: rules.player(st, st.move.to).name, me: st.move.to === id } }),
      ...(st.phase === "shown" && { said: verdict(st), ok: st.move.ok, next: upNext(st) && rules.player(st, upNext(st)).name, meNext: upNext(st) === id }),
      won: st.won, why: st.why,
    };
  },

  save: () => game.state,
  restore(data, api) {
    if (!data || !Array.isArray(data.players) || !data.players.every((p) => Array.isArray(p.hand))) return false;
    host = api;
    game.state = data;
    game.settings.level = data.level;
    played = keyOf(data); // not again after a refresh
    return true;
  },

  settingsView(settings) {
    const root = el("div.wrSettings");
    const draw = () => root.replaceChildren(
      el("div.wrLevels", { role: "group", "aria-label": S.level }, S.levels.map((name, i) => el(settings.level === i ? "button.go" : "button", {
        "aria-pressed": String(settings.level === i), onclick: () => { settings.level = i; draw(); },
      }, name))),
      el("p.note", S.levelText[settings.level]),
      el("p.wrSilence", "🤫 ", S.silence));
    draw();
    return root;
  },

  hostView(st, api) {
    host = api;
    rules.dropLeavers(st, hasLeft, isOnline);
    clock(st);
    const key = JSON.stringify([st, st.players.map((p) => isOnline(p.id))]);
    if (key !== drawn || !api.root.querySelector(".wrGame")) {
      drawn = key;
      api.root.replaceChildren(screen(st));
    }
    if (played !== keyOf(st)) { played = keyOf(st); play(st); }
  },
};

// ---------- big screen ----------

function screen(st) {
  const over = st.phase === "over";
  const [title, text] = headline(st);
  const mood = over ? (st.won ? ".won" : st.why === "alone" ? "" : ".blown") : st.phase === "shown" ? (st.move.ok ? ".good" : ".bad") : "";
  // Two players have the longest hands and the most room: their bundles go under each other.
  const lines = st.players.length === rules.MIN ? rules.BUNDLES(rules.MIN) : 1;
  const longest = Math.max(...st.players.map((p) => (lines > 1 ? p.hand.filter((w) => !w.b).length : p.hand.length)));
  return el(`div.wrGame${mood}`,
    el("div.wrHead", el("div.stage", title), el("p.lead", { role: "status" }, text)),
    el(lines > 1 ? "div.wrRacks.stacked" : "div.wrRacks", { style: `--rows:${st.players.length};--lines:${lines};--wires:${longest}` }, st.players.map((p) => rack(st, p))),
    el("aside.wrSide", generator(st), el("div.wrButtons", over ? endButtons(st) : playButtons(st))),
    lineBox(st));
}

/** The big line and the small one under it. */
function headline(st) {
  const { phase, move } = st;
  const name = (id) => { const p = rules.player(st, id); return el("bdi", { style: `color:${p.color}` }, p.name); };
  if (phase === "hint") return [S.hintTitle, S.hintText];
  if (phase === "over") return [st.won ? S.won : st.why === "alone" ? S.stopped : S.blown, S.why[st.why]];
  if (phase === "play") return [[S.turnOf, " ", name(st.turn)], isOnline(st.turn) ? S.choosing : S.offline];
  const title = move.solo ? [name(move.from), " ", S.alone, " ", label(move.v)] : S.isIt(move.v);
  if (phase === "aim") return [title, move.solo ? "✂️" : [name(move.from), " ✂️ ", name(move.to)]];
  const next = upNext(st);
  return [title, [verdict(st), next && [" ", S.nextIs, " ", name(next)]]];
}

/** What the last cut did, in one line. */
function verdict(st) {
  const { move } = st;
  if (move.ok) return `✓ ${move.solo ? S.rightAlone : S.right}`;
  const { v } = rules.player(st, move.to).hand[move.at[0]];
  return `✗ ${v === "r" ? S.wrongRed : S.wrong(v)}`;
}

/** Who plays after a cut that everyone can see now, or null when the game ends with it. */
function upNext(st) { return st.phase === "shown" && !rules.lost(st) ? rules.nextUp(st, isOnline) || null : null; }

function rack(st, p) {
  const { phase, move } = st;
  const busy = phase === "aim" || phase === "shown";
  const marks = (i) => {
    if (busy && move.to === p.id && move.at.includes(i)) return phase === "aim" ? ".aim" : move.ok ? ".hit" : ".miss";
    return phase === "shown" && move.ok && !move.solo && move.from === p.id && move.mine === i ? ".hit" : "";
  };
  const now = phase !== "hint" && phase !== "over" && st.turn === p.id;
  return el(`div.wrRack${now ? ".now" : ""}${p.left || isOnline(p.id) ? "" : ".off"}`, { style: `--c:${p.color}` },
    el("div.wrName", el("b", el("bdi", p.name)),
      p.left ? el("small", S.leftGame)
        : phase === "hint" ? el("small", rules.needsHint(p) ? "…" : "✓")
          : el("span.wrSays", p.says.map((v) => el("small", S.has(label(v)))))),
    bundles(p.hand, (w, i) => wire(phase === "over" ? { ...w, seen: true } : open(w), { marks: marks(i), place: i })));
}

function generator(st) {
  const lost = st.phase === "over" && !st.won && st.why !== "alone";
  const level = lost ? st.max : st.won ? 0 : st.heat; // all wires cut: it cools down
  return el(`div.wrGenerator${lost ? ".dead" : st.won ? ".cool" : ""}`, { style: `--heat:${level / st.max}`, role: "img", "aria-label": st.won ? S.cold : S.heatOf(level, st.max) },
    el("div.wrSmoke", el("i"), el("i"), el("i")),
    el("div.wrMeter", Array.from({ length: st.max }, (_, i) => el(i < level ? "i.on" : "i"))),
    el("div.wrBody", el("span", lost ? "💥" : st.won ? "😎" : ["😌", "😐", "😰", "🥵"][Math.min(3, Math.floor((level / st.max) * 4.5))]), el("small", st.won ? S.cold : S.heat)));
}

function lineBox(st) {
  const { top, yellow, red } = rules.LEVELS[st.level];
  const done = {};
  for (const p of st.players) for (const w of p.hand) if (w.cut) done[w.v] = (done[w.v] || 0) + 1;
  return el("div.wrFoot",
    numberLine(top, done, st.gaps),
    el("div.wrLegend",
      yellow > 0 && el("span.yel", S.places.y(yellow, st.gaps.y.length)),
      el("span.red", S.places.r(red, st.gaps.r.length)),
      el("span", S.order)));
}

/** Once per step, when it begins. */
function play(st) {
  if (st.phase === "aim") sounds.aim();
  else if (st.phase === "shown") {
    if (st.move.ok) sounds.cut();
    else sounds.wrong();
  } else if (st.phase === "play") sounds.turn();
  else if (st.phase === "over") {
    if (st.won) { sounds.end(); confetti(); } else if (st.why !== "alone") sounds.boom();
  }
}

function confetti() {
  const colours = ["#ff8a2b", "#ffd23f", "#3ddc97", "#7ac7ff", "#ffffff"];
  const box = el("div.wrConfetti", { "aria-hidden": "true" }, Array.from({ length: 90 }, (_, i) => el("i", {
    style: `left:${Math.random() * 100}vw;background:${colours[i % colours.length]};animation-duration:${2 + Math.random() * 2.5}s;animation-delay:${Math.random() * 0.8}s`,
  })));
  document.body.append(box);
  setTimeout(() => box.remove(), 5500);
}

const playButtons = (st) => [
  st.phase === "play" && !isOnline(st.turn) && el("button.go", { onclick: () => { if (rules.skip(game.state, isOnline)) host.refresh(); } }, S.skip),
  el("button", { onclick: async () => { if (await ask(S.confirmEnd)) host.toLobby(); } }, S.end),
];

const startAt = (level) => () => { game.settings.level = level; host.start(); };
const endButtons = (st) => [
  st.won && st.level < LAST && el("button.go", { onclick: startAt(st.level + 1) }, S.nextLevel),
  el(st.won && st.level < LAST ? "button" : "button.go", { onclick: startAt(st.level) }, st.won ? strings.common.newRound : S.again),
  el("button", { onclick: () => host.toLobby() }, strings.common.toLobby),
];

document.addEventListener("click", wake);

export default game;
