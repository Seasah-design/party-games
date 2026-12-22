// أغلق الصندوق (Shut the Box) - the big screen, the clock and the messages. The rules are in rules.js.
import strings from "../../strings.js";
import { ask, el, store } from "../../engine/ui.js";
import { ROLL_TIME, createBox } from "./parts.js";
import * as rules from "./rules.js";
import { sounds, wake } from "./sound.js";

const S = strings.shutbox;
const SETTINGS = "shutbox-set";
const ROUNDS = [0, 3, 5]; // 0: until someone has 45 points
// White text has to stay readable on every one of these.
const COLORS = ["#d42a44", "#1f66c9", "#1a7a45", "#b34a00", "#7d3fc4", "#0a7482", "#b82a86", "#3a3f4b"];

let host = null;  // the engine's api, kept for the timers
let ui = null;    // what is on the big screen
let waiting = ""; // the step a timer is running for

const rollDie = () => 1 + Math.floor(Math.random() * 6);
const isOnline = (id) => host.players().some((p) => p.id === id && p.online);
const hasLeft = (id) => !host.players().some((p) => p.id === id && !p.left);

// These phases end by themselves.
const TIMED = {
  rolling: [ROLL_TIME, rules.settle],
  shutting: [900, rules.afterShut],
  stuck: [3600, (st) => rules.afterTurn(st, isOnline)],
  boxed: [4200, (st) => rules.afterTurn(st, isOnline)],
  roundEnd: [4800, (st) => rules.startRound(st, isOnline)],
};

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

const saved = store.get(SETTINGS);

const game = {
  id: "shutbox",
  minPlayers: 2,
  settings: { rounds: saved && ROUNDS.includes(saved.rounds) ? saved.rounds : 0 },
  state: null,

  settingsView(settings) {
    return el("label.field", S.length, el("select", {
      value: String(settings.rounds),
      onchange: (e) => { settings.rounds = Number(e.target.value); store.set(SETTINGS, settings); },
    }, ROUNDS.map((n) => el("option", { value: String(n) }, n ? S.shortGame(n) : S.fullGame))));
  },

  onStart(players, settings) {
    game.state = rules.newGame(players, COLORS, settings.rounds);
    rules.startRound(game.state, () => true); // they are all here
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

  // No hints: a phone hears whether something can be shut, never what.
  viewFor(id) {
    const st = game.state;
    const me = rules.player(st, id), now = rules.player(st, st.current);
    return {
      id: st.id, step: st.step, phase: st.phase, open: st.open, dice: st.dice, points: st.points,
      mine: id === st.current, name: now.name, color: now.color, forced: forced(st),
      total: me.total, out: !!me.out || me.left, rounds: st.rounds, round: st.round,
      winner: st.winner && rules.player(st, st.winner).name, won: st.winner === id,
    };
  },

  save: () => game.state,
  restore(data, api) {
    if (!data || !Array.isArray(data.players) || !Array.isArray(data.order)) return false;
    host = api;
    game.state = data;
    return true;
  },

  hostView(st, api) {
    host = api;
    rules.dropLeavers(st, hasLeft);
    clock(st);
    draw(st);
  },
};

/** The turn was ended by the host, not by the dice. */
const forced = (st) => st.phase === "stuck" && !st.dice.length;

// ---------- big screen ----------

function draw(st) {
  if (!ui || !host.root.contains(ui.node)) {
    const box = createBox();
    ui = { box, title: el("div.stage"), status: el("p.lead", { role: "status" }), scores: el("div.sbScores"), actions: el("div.row.actions"), key: null, buttons: null };
    ui.node = el("div.sbGame",
      el("div.sbHead", ui.title, ui.status),
      el("div.sbStage", box.node),
      el("aside.sbSide", ui.scores, ui.actions));
    host.root.replaceChildren(ui.node);
  }
  const now = rules.player(st, st.current), over = st.phase === "result";
  const name = (p) => el("bdi", p.name);
  ui.node.style.setProperty("--player", now.color);

  const winner = over && rules.player(st, st.winner);
  ui.title.replaceChildren(...(over ? [S.winner, " ", name(winner)]
    : st.phase === "roundEnd" ? [S.roundOver(st.round)] : [S.turnOf, " ", name(now)]));
  ui.status.replaceChildren(...status(st, now));

  ui.box.update({
    key: keyOf(st), open: st.open, dice: st.dice, phase: st.phase,
    stamp: st.phase === "stuck" ? `+${st.points}` : null,
    lid: over ? [el("b", name(winner)), el("span", S.points(winner.total))]
      : st.phase === "boxed" ? [el("b", S.boxShut), el("span", S.noPoints)] : null,
  });

  ui.scores.replaceChildren(
    el("h3", st.rounds ? S.roundOf(st.round, Math.max(st.round, st.rounds)) : S.round(st.round), el("small", st.rounds ? S.fewest : S.limit)),
    el(`div.sbList${st.players.length > 12 ? ".many" : ""}`, (over ? rules.ranking(st) : st.players).map((p) => scoreRow(st, p, over ? winner : now))));

  const buttons = `${st.id} ${over} ${["roll", "choose"].includes(st.phase)} ${rules.canPostpone(st)}`;
  if (buttons !== ui.buttons) {
    ui.actions.replaceChildren(...(over ? endButtons() : playButtons(st)));
    ui.buttons = buttons;
  }
  if (ui.key !== keyOf(st)) { ui.key = keyOf(st); play(st); }
}

function status(st, now) {
  if (st.phase === "result") return [st.rounds ? S.wonRounds : S.wonLast];
  if (st.phase === "roundEnd") {
    const gone = st.gone.map((id) => rules.player(st, id));
    return gone.length ? [S.goneNow, " ", ...gone.flatMap((p, i) => [i ? "، " : "", el("bdi", p.name)])] : [S.noneGone];
  }
  if (forced(st)) return [S.turnOver];
  if (["roll", "choose"].includes(st.phase) && !isOnline(now.id)) return [S.offline];
  if (st.phase === "roll") return [rules.diceCount(st.open) === 1 ? S.waitRollOne : S.waitRoll];
  return [{ rolling: S.rolling, choose: S.choosing, shutting: S.shutting, stuck: S.stuck, boxed: S.boxShut }[st.phase]];
}

function scoreRow(st, p, marked) {
  // At the end of a short game nobody is "out": they only have more points.
  const out = p.left || (p.out > 0 && !(st.rounds && st.phase === "result"));
  const full = st.rounds ? 0 : Math.min(100, (p.total / rules.LIMIT) * 100);
  return el(`div.sbRow${p === marked ? ".on" : ""}${out ? ".out" : ""}${isOnline(p.id) || out ? "" : ".off"}`, { style: `--player:${p.color}; --full:${full}%` },
    el("i"), el("bdi", p.name), out && el("small", p.left ? S.leftGame : S.out), el("b", String(p.total)));
}

function play(st) {
  if (st.phase === "rolling") sounds.roll(st.dice.length);
  else if (st.phase === "shutting") sounds.shut(1);
  else if (st.phase === "stuck") sounds.stuck();
  else if (st.phase === "boxed") sounds.boxed();
  else if (st.phase === "result") sounds.end();
  else if (st.phase === "roll" && !st.dice.length) sounds.turn();
}

function playButtons(st) {
  const postpone = rules.canPostpone(st);
  return [
    el("button", {
      disabled: !["roll", "choose"].includes(st.phase),
      onclick: async () => {
        const key = keyOf(st);
        if (!postpone && !(await ask(S.confirmEndTurn))) return;
        if (game.state === st && keyOf(st) === key && rules.skip(st, isOnline)) host.refresh();
      },
    }, postpone ? S.skip : S.endTurn),
    el("button", { onclick: async () => { if (await ask(S.confirmEnd)) host.toLobby(); } }, S.end),
  ];
}

const endButtons = () => [
  el("button.go", { onclick: () => host.start() }, strings.common.newRound),
  el("button", { onclick: () => host.toLobby() }, strings.common.toLobby),
];

document.addEventListener("click", wake);

export default game;
