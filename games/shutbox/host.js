// أغلق الصندوق (Shut the Box) - the rules, and the big screen.
//
// Everyone has a box with the numbers 1 to 9 standing. On your turn you roll
// two dice, then shut either their total, or the number on each die. If one of
// the two dice numbers is already shut, the other may be shut alone. Nothing to
// shut: the turn passes. The first to shut all nine wins.
import strings from "../../strings.js";
import { ask, el, nameTag, pick } from "../../engine/ui.js";
import { TILES, box, die } from "./parts.js";

const S = strings.shutbox;
const ROLL_TIME = 1100;  // ms the dice tumble
const STUCK_TIME = 2600; // ms to read "nothing to shut"

// White text has to stay readable on every one of these.
const COLORS = ["#d42a44", "#1f66c9", "#1a7a45", "#b34a00", "#7d3fc4", "#0a7482", "#b82a86", "#7a5230"];

/** What may be shut with this roll: up to two choices, each a list of numbers. */
export function choices(open, a, b) {
  const result = [];
  if (open.has(a + b)) result.push([a + b]);
  const each = [...new Set([a, b])].filter((n) => open.has(n));
  if (each.length) result.push(each);
  return result;
}

let host = null;  // the engine's api, kept for the timers
let shown = null; // what is on the big screen: {key, content, actions}

const rollDie = () => 1 + Math.floor(Math.random() * 6);

const game = {
  id: "shutbox",
  name: S.name,
  minPlayers: 2,

  // {round, phase: roll | rolling | choose | stuck | result, turn: a counter,
  //  players: [{id, name, color, open: Set}], current: index,
  //  dice: [a, b] or null, last: {name, shut: [numbers]} or null, winner}
  state: null,

  // ---------- rules ----------

  onStart(players) {
    const list = players.map((p, i) => ({ ...p, color: COLORS[i % COLORS.length], open: new Set(TILES) }));
    game.state = {
      round: Date.now().toString(36),
      phase: "roll",
      turn: 1,
      players: list,
      current: list.indexOf(pick(list)),
      dice: null,
      last: null,
      winner: null,
    };
    return undefined;
  },

  /** A message from a phone. Never trust it. */
  onMessage(playerId, msg) {
    const st = game.state;
    const me = st.players[st.current];
    if (me.id !== playerId || msg.turn !== st.turn || msg.round !== st.round) return;
    if (msg.t === "roll" && st.phase === "roll") roll(st);
    else if (msg.t === "shut" && st.phase === "choose") {
      const options = choices(me.open, ...st.dice);
      if (Number.isInteger(msg.option) && options[msg.option]) shut(st, options[msg.option]);
    }
  },

  viewFor(playerId) {
    const st = game.state;
    const me = st.players.find((p) => p.id === playerId);
    const now = st.players[st.current];
    const view = { phase: st.phase, round: st.round, turn: st.turn, color: me.color, open: [...me.open] };
    if (st.phase === "result") return { ...view, won: st.winner === me, winner: st.winner.name };
    Object.assign(view, { mine: now === me, name: now.name, nowColor: now.color });
    if (st.phase === "choose" || st.phase === "stuck") view.dice = st.dice; // not while they still tumble
    if (st.phase === "choose" && now === me) view.options = choices(me.open, ...st.dice);
    return view;
  },

  // ---------- big screen ----------

  settingsView: () => el("p.rules", S.rules),

  hostView(st, api) {
    host = api;
    const over = st.phase === "result";
    const key = `${st.round} ${over}`;
    if (!shown || shown.key !== key || !api.root.contains(shown.content)) {
      shown = { key, content: el("div"), actions: el("div.row.actions", over ? endButtons(api) : playButtons(st, api)) };
      api.root.replaceChildren(shown.content, shown.actions);
    }
    shown.content.replaceChildren(...(over ? resultScreen(st) : playScreen(st, api)));
  },
};

// Runs `step` after a pause, unless the game has moved on in the meantime.
function later(st, ms, step) {
  const { turn, phase } = st;
  setTimeout(() => {
    if (game.state !== st || st.turn !== turn || st.phase !== phase) return;
    step();
    host.refresh();
  }, ms);
}

function roll(st) {
  st.dice = [rollDie(), rollDie()];
  st.phase = "rolling";
  later(st, ROLL_TIME, () => {
    if (choices(st.players[st.current].open, ...st.dice).length) { st.phase = "choose"; return; }
    st.phase = "stuck";
    later(st, STUCK_TIME, () => nextTurn(st, []));
  });
}

function shut(st, numbers) {
  const me = st.players[st.current];
  numbers.forEach((n) => me.open.delete(n));
  if (me.open.size) nextTurn(st, numbers);
  else { st.winner = me; st.phase = "result"; }
}

/** Passes the turn to the next player who is connected. */
function nextTurn(st, numbers) {
  st.last = numbers && { name: st.players[st.current].name, shut: numbers };
  const online = new Set(host.players().filter((p) => p.online).map((p) => p.id));
  const count = st.players.length;
  let step = 1;
  while (step < count && !online.has(st.players[(st.current + step) % count].id)) step++;
  st.current = (st.current + (step < count ? step : 1)) % count;
  st.turn++;
  st.phase = "roll";
  st.dice = null;
}

function status(st) {
  if (st.phase === "rolling") return S.rolling;
  if (st.phase === "stuck") return S.stuck;
  if (st.phase === "choose") return S.choosing;
  return S.waitRoll;
}

function playScreen(st, api) {
  const now = st.players[st.current];
  const online = new Set(api.players().filter((p) => p.online).map((p) => p.id));
  const tumbling = st.phase === "rolling";
  return [
    el("div.table",
      el("div",
        el("div.stage", S.turnOf, " ", el("bdi", now.name)),
        el("p.lead", online.has(now.id) ? status(st) : S.offline),
        el("p.note", st.last && [nameTag(st.last.name), ": ", st.last.shut.length ? S.shut(st.last.shut) : S.stuck])),
      el(tumbling ? "div.dice.tumble" : "div.dice",
        (st.dice || [0, 0]).map((n) => die(tumbling ? rollDie() : n, now.color)))),
    el("div.boxes", st.players.map((p) => card(p, p === now, online.has(p.id)))),
  ];
}

function card(p, active, online) {
  return el(`div.player${active ? ".active" : ""}${online ? "" : ".off"}`, { style: `--player:${p.color}` },
    el("div.playerName", el("bdi", p.name), el("span", S.left(p.open.size))),
    box([...p.open], p.color));
}

function resultScreen(st) {
  const ranking = [...st.players].sort((a, b) => a.open.size - b.open.size);
  return [
    el("div.stage.verdict", S.boxShut),
    el("p.answer", S.winner, " ", nameTag(st.winner.name)),
    el("div.boxes", ranking.map((p) => card(p, p === st.winner, true))),
  ];
}

const playButtons = (st, api) => [
  el("button", { onclick: () => { nextTurn(st, null); api.refresh(); } }, S.skip),
  el("button", { onclick: async () => { if (await ask(S.confirmEnd)) api.toLobby(); } }, S.end),
];

const endButtons = (api) => [
  el("button.go.huge", { onclick: api.start }, strings.common.newRound),
  el("button.huge", { onclick: api.toLobby }, strings.common.toLobby),
];

export default game;
