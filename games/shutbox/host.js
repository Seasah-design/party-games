// أغلق الصندوق (Shut the Box) - the big screen, the clock and the messages. The rules are in rules.js.
import strings from "../../strings.js";
import { ask, el } from "../../engine/ui.js";
import { ROLL_TIME, createTable, miniFlaps } from "./parts.js";
import * as rules from "./rules.js";
import { sounds, wake } from "./sound.js";

const S = strings.shutbox;
// White text has to stay readable on every one of these. Neighbours at the box always differ.
const COLORS = ["#d42a44", "#1f66c9", "#1a7a45", "#b34a00", "#7d3fc4", "#0a7482", "#b82a86", "#3a3f4b"];

let host = null;  // the engine's api, kept for the timers
let ui = null;    // what is on the big screen
let waiting = ""; // the step a timer is running for
let celebrated = ""; // the game whose winner has had the tune and the confetti

const rollDie = () => 1 + Math.floor(Math.random() * 6);
const isOnline = (id) => host.players().some((p) => p.id === id && p.online);
const hasLeft = (id) => !host.players().some((p) => p.id === id && !p.left);

// These phases end by themselves.
const TIMED = {
  rolling: [ROLL_TIME, rules.settle],
  shutting: [900, rules.afterShut],
  stuck: [4500, (st) => rules.nextTurn(st, isOnline)],
  boxed: [4500, rules.finish],
};

/** Who plays after this one, or null when nobody else can. */
function upNext(st) {
  if (["boxed", "result"].includes(st.phase) || !rules.active(st).length) return null;
  const id = rules.nextUp(st, isOnline);
  return id === st.current ? null : rules.player(st, id);
}

const keyOf = (st) => `${st.id} ${st.step}`;

/** Starts the timer of this step, once. */
function clock(st) {
  const key = keyOf(st);
  if (!TIMED[st.phase] || waiting === key) return;
  waiting = key;
  const [ms, next] = TIMED[st.phase];
  setTimeout(() => {
    if (game.state !== st || keyOf(st) !== key) return; // the game has moved on
    next(st);
    host.refresh();
  }, ms);
}

const game = {
  id: "shutbox",
  minPlayers: 2,
  state: null,
  spot: (st) => [st.current],

  onStart(players) {
    game.state = rules.newGame(players, COLORS, Math.floor(Math.random() * players.length));
    return undefined;
  },

  /** A message from a phone. Never trust it. */
  onMessage(id, msg) {
    const st = game.state;
    if (id !== st.current || msg.id !== st.id || msg.step !== st.step) return false;
    if (msg.t === "roll") return rules.roll(st, rollDie);
    if (msg.t === "shut") return rules.shut(st, msg.tiles);
    return false;
  },

  // A phone gets its own flaps, and the dice; while they roll, only the phone that threw them.
  // No hints: it hears whether something can be shut, never what.
  viewFor(id) {
    const st = game.state;
    const me = rules.player(st, id), now = rules.player(st, st.current), mine = me === now, next = upNext(st);
    return {
      id: st.id, step: st.step, phase: st.phase, mine, name: now.name, color: now.color, myColor: me.color,
      open: me.open, dice: st.phase === "rolling" && !mine ? [] : st.dice, out: me.left,
      next: next && next.name, meNext: !!next && next === me, left: now.open.length,
      winner: st.winner && rules.player(st, st.winner).name, won: st.winner === id,
    };
  },

  /** For the ranking of the evening: the fewest flaps standing, then the lowest sum, as in rules.ranking(). */
  result: (stopped) => (game.state.phase !== "result" && !stopped ? null : { id: game.state.id, sides: game.state.players.map((p) => ({
    ids: [p.id], score: p.id === game.state.winner ? 1 : -(p.left ? 1000 : 0) - p.open.length - p.open.reduce((a, b) => a + b, 0) / 100,
  })) }),

  save: () => game.state,
  restore(data, api) {
    if (!data || !Array.isArray(data.players) || !data.players.every((p) => Array.isArray(p.open))) return false;
    host = api;
    game.state = data;
    if (data.phase === "result") celebrated = data.id; // not again after a refresh
    return true;
  },

  hostView(st, api) {
    host = api;
    rules.dropLeavers(st, hasLeft, isOnline);
    clock(st);
    draw(st);
  },
};

// ---------- big screen ----------

function draw(st) {
  if (!ui || !host.root.contains(ui.node)) {
    ui = { box: null, stage: el("div.sbStage"), title: el("div.stage"), status: el("p.lead", { role: "status" }), players: el("div.sbPlayers"), actions: el("div.row.actions"), key: null, buttons: null };
    ui.node = el("div.sbGame",
      el("div.sbHead", ui.title, ui.status),
      ui.stage,
      el("aside.sbSide", ui.players, ui.actions));
    host.root.replaceChildren(ui.node);
  }
  const now = rules.player(st, st.current), over = st.phase === "result";
  const name = el("bdi", now.name);
  const shut = !now.open.length; // false when the others just left

  const seated = rules.active(st).length ? rules.active(st) : [now];
  if (!ui.box || ui.box.count !== seated.length) { // a side per player
    ui.box = createTable(seated.length);
    ui.stage.replaceChildren(ui.box.node);
  }

  ui.title.replaceChildren(over ? S.winner : st.phase === "stuck" ? S.turnOver : S.turnOf, " ", name);
  ui.status.textContent = over ? (shut ? S.boxShut : S.othersLeft) : status(st, now);
  ui.box.update({
    key: keyOf(st), dice: st.dice, phase: st.phase,
    seats: seated.map((p) => ({
      name: p.name, color: p.color, open: p.open, now: p === now,
      shut: p.open.length || st.phase === "shutting" ? null : S.boxShut,
    })),
    lid: over ? [el("b", el("bdi", now.name)), el("span", shut ? S.shutIt : S.othersLeft)] : null,
  });

  ui.players.replaceChildren(el("h3", S.left),
    el(`div.sbList${st.players.length > 5 ? ".some" : ""}${st.players.length > 12 ? ".many" : ""}`, (over ? rules.ranking(st) : st.players).map((p) => row(p, p === now))));

  const buttons = `${over} ${["roll", "choose"].includes(st.phase)}`;
  if (buttons !== ui.buttons) {
    ui.actions.replaceChildren(...(over ? endButtons() : playButtons(st)));
    ui.buttons = buttons;
  }
  if (ui.key !== keyOf(st)) { ui.key = keyOf(st); play(st); }
}

function status(st, now) {
  if (["roll", "choose"].includes(st.phase) && !isOnline(now.id)) return S.offline;
  if (st.phase === "roll") return rules.diceCount(now.open) === 1 ? S.waitRollOne : S.waitRoll;
  if (st.phase === "stuck") return [S.stuck(rules.sum(st.dice), st.dice.length), upNext(st) && S.nextIs(upNext(st).name)].filter(Boolean).join(" ");
  if (st.phase === "shutting" && now.open.length) return S.shutting(now.name, now.open.length);
  return { rolling: S.rolling, choose: S.choosing, shutting: S.boxShut, boxed: S.boxShut }[st.phase];
}

const row = (p, marked) => el(`div.sbRow${marked ? ".on" : ""}${p.left ? ".out" : isOnline(p.id) ? "" : ".off"}`, { style: `--c:${p.color}` },
  el("span.sbDot"), el("bdi", p.name), p.left ? el("small", S.leftGame) : el("b", p.open.length ? String(p.open.length) : "✓"), miniFlaps(p.open));

/** Once per game, when someone wins. */
function celebrate(st) {
  if (celebrated === st.id) return;
  celebrated = st.id;
  sounds.end();
  const colours = ["#ff3d7f", "#ffc94d", "#3ddc97", "#7ac7ff", "#ffffff"];
  const box = el("div.sbConfetti", { "aria-hidden": "true" }, Array.from({ length: 90 }, (_, i) => el("i", {
    style: `left:${Math.random() * 100}vw;background:${colours[i % colours.length]};animation-duration:${2 + Math.random() * 2.5}s;animation-delay:${Math.random() * 0.8}s`,
  })));
  document.body.append(box);
  setTimeout(() => box.remove(), 5500);
}

function play(st) {
  if (st.phase === "rolling") sounds.roll(st.dice.length);
  else if (st.phase === "shutting") sounds.shut();
  else if (st.phase === "stuck") sounds.stuck();
  else if (["boxed", "result"].includes(st.phase)) celebrate(st);
  else if (st.phase === "roll" && !st.dice.length) sounds.turn();
}

const playButtons = (st) => [
  el("button", { disabled: !["roll", "choose"].includes(st.phase), onclick: () => { if (rules.skip(game.state, isOnline)) host.refresh(); } }, S.skip),
  el("button", { onclick: async () => { if (await ask(S.confirmEnd)) host.toLobby(); } }, S.end),
];

const endButtons = () => [
  el("button.go", { onclick: () => host.start() }, strings.common.newRound),
  el("button", { onclick: () => host.toLobby() }, strings.common.toLobby),
];

document.addEventListener("click", wake);

export default game;
