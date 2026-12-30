// ارسم وخمّن - the phone, and the drawer's window when playing without phones.
// Draws what host.js put in viewFor().
import strings from "../../strings.js";
import { el, nameTag, store } from "../../engine/ui.js";
import { drawBoard } from "./board.js";
import { Pad } from "./ink.js";
import { farScreen, farLive, saidLine, watching } from "./far.js";
import { category, dice, dot, ring, twistCard } from "./parts.js";

const S = strings.draw;
const WARNED = "party-draw-warned"; // the "small screen" remark was shown

let pad = null;        // the canvas of this turn, kept while the view changes
let lastView = "";
let onScreen = false;  // draw on this screen instead of on a real board
let peeked = "";       // the moment for which the secret word is shown
let meaning = false;   // the "شو يعني؟" box is open

/**
 * The secret word, hidden until the drawer taps it, and again after another tap: the drawer's own teammates
 * usually sit right next to them, and they are the ones guessing. `moment`: a new one hides it again.
 */
function secretWord(word, moment, spec = "button.peek") {
  const face = el("span");
  const node = el(spec, { "data-tv": true, onclick: () => { peeked = peeked === moment ? "" : moment; show(); } }, face); // never on the leader's phone: see engine/remote.js
  const show = () => {
    const on = peeked === moment;
    node.classList.toggle("on", on);
    face.replaceChildren(...(on ? [el("b", word), el("small", S.unpeek)] : [S.peek]));
  };
  show();
  return node;
}

export default {
  live: farLive,

  playerView(view, api) {
    const json = JSON.stringify(view);
    const again = json === lastView; // the same view twice means we were gone for a moment
    lastView = json;
    const drawing = view.isDrawer && view.pad && ["draw", "who"].includes(view.phase);
    if (pad && (!drawing || pad.key !== view.key)) { pad.close(); pad = null; }
    if (!view.isDrawer || !["card", "draw"].includes(view.phase)) meaning = false;

    const send = (msg) => api.send({ ...msg, key: view.key });
    const redraw = () => { lastView = ""; this.playerView(view, api); };
    const tools = { send, redraw, now: api.now };

    if (drawing && view.phase === "draw") {
      watching(view, tools);
      const fresh = !pad;
      if (fresh) pad = new Pad(view.key, send, view.limits);
      else if (again || pad.lost) pad.resend();
      pad.locked = view.over;
      api.root.replaceChildren(padScreen(view, tools));
      if (fresh) pad.fit();
      return;
    }
    watching(view, tools);
    if (view.far && !view.isDrawer && view.paper) { farScreen(view, tools, api.root); return; }
    const screen = view.isDrawer && DRAWER[view.phase] ? DRAWER[view.phase] : SCREENS[view.phase];
    api.root.replaceChildren(el("div.drawPhone", screen(view, tools)));
  },
};

const turnLine = (view) => el("h3.center", dot(view.team.color), " ", S.turnOf, " ", el("bdi", view.team.name));
const drawerLine = (view) => view.named && el("p.lead.center", "✎ ", S.draws, " ", nameTag(view.drawer));

// ---------- everyone ----------

const farBoard = (view) => view.board && drawBoard(view.board);
const rolling = (view) => [turnLine(view), view.roll ? dice(view.roll) : dice(6, true), farBoard(view)];

const SCREENS = {
  idle: () => el("div.panel.center", el("p.lead", S.drawerWaiting)),

  pick: (view, { send }) => (view.solo
    ? [el("h3.center", S.yourColor),
      el("div.swatches", view.colors.map(({ c, taken }) => el("button.swatch", {
        style: `background:${c}`, disabled: taken, "aria-label": c, "aria-pressed": String(c === view.color), onclick: () => send({ t: "color", color: c }),
      }, c === view.color ? "✓" : taken ? "✕" : ""))),
      el("p.note.center", S.waitBegin)]
    : [el("h3.center", S.yourTeam),
      view.teams.map((t, i) => el("button.teamChoice", { style: `--team:${t.color}`, "aria-pressed": String(i === view.team), onclick: () => send({ t: "team", team: i }) },
        el("b", i === view.team && "✓ ", el("bdi", t.name)), el("small", t.names.join("، ")))),
      el("p.note.center", S.waitBegin)]),

  roll: (view, { send }) => [
    view.isDrawer ? el("div.notice", S.yourTurn) : view.mine && !view.solo ? el("div.notice.calm", S.yourTeamTurn) : turnLine(view),
    view.isDrawer ? el("p.lead.center", S.rollFirst) : drawerLine(view),
    view.isDrawer || (view.mine && !view.solo) ? el("button.rollButton", { onclick: () => send({ t: "roll" }) }, dice(6), S.roll) : !view.far && el("p.note.center", S.watch),
    farBoard(view),
  ],
  rolling,
  moving: rolling,

  card: (view) => [turnLine(view), drawerLine(view), category(view.cat, view.level), twistCard(view.twist), el("p.note.center", view.far ? S.soon : S.watch), farBoard(view)],

  draw: (view, { now }) => [
    turnLine(view),
    view.over ? el("div.notice.calm", S.timeUp) : ring(view.end, view.time, view.cat, now),
    category(view.cat, view.level),
    view.far && el("p.note.center", S.noPad),
    (view.mine || view.solo) && !view.over && el("div.notice.calm", S.guessAloud),
  ],

  who: (view) => [turnLine(view), el("div.notice.calm", S.whoGuessed)],

  result: (view, { send }) => [
    el("p.note.center", S.wordWas),
    el("div.word.center", view.word),
    el(view.ok ? "p.cheer" : "p.cheer.sad", view.text),
    view.ok && el("p.lead.center", S.guessedBy, " ", nameTag(view.guesser)),
    el("p.lead.center", view.moved),
    view.next && el("p.lead.center", S.nextTurn, " ", nameTag(view.next)),
    view.isDrawer && el("button.go.wide", { onclick: () => send({ t: "next" }) }, S.next),
  ],

  award: (view) => el(view.mine ? "div.award.mine" : "div.award",
    view.mine && el("p.lead", S.youWon),
    el("div.awardTitle", view.title),
    el("div.awardName", el("bdi", view.name)),
    el("p.awardLine", `«${view.line}»`)),

  won: (view) => el(view.mine ? "div.award.mine" : "div.award",
    el("div.awardTitle", view.together ? S.arrivedTogether : view.mine ? strings.common.won : S.winner),
    el("div.awardName", !view.together && [dot(view.color), " "], el("bdi", view.name)),
    view.score && el("p.lead", view.score)),
};

// ---------- the drawer ----------

function wordCard(view, tools) {
  return category(view.cat, view.level,
    secretWord(view.word, `${view.key} ${view.phase}`),
    el("button.ask", { onclick: () => { meaning = true; tools.send({ t: "hint" }); tools.redraw(); } }, S.meaning));
}

/** A picture and a short text. They come from the big screen, only when asked for. */
function meaningBox(view, tools) {
  if (!meaning || !view.hint) return false;
  const { note, title, text, picture, credit } = view.hint;
  return el("div.meaning", { onclick: () => { meaning = false; tools.redraw(); } },
    el("div.panel",
      el("h3", view.word),
      picture && el("img", { src: `data:image/jpeg;base64,${picture}`, alt: "" }),
      text && el("p", text),
      note && el("p.lead", el("bdi", note)),
      title && el("p.source", S.source, " ", title, credit && ` · ${credit}`),
      el("button.go.wide", S.close)));
}

const judge = (view, { send }) => el("div.judge",
  el("button.yes", { onclick: () => send({ t: "yes" }) }, el("i", "✓"), S.guessed),
  el("button.nobody", { onclick: () => send({ t: "no" }) }, el("i", "✗"), S.nobody));

const DRAWER = {
  card(view, tools) {
    if (view.mustPad) onScreen = true; // somebody far away can't see a real board
    const warn = onScreen && innerWidth < 600 && !store.get(WARNED);
    const where = (label, value) => el(onScreen === value ? "button.chip.on" : "button.chip",
      { "aria-pressed": String(onScreen === value), onclick: () => { onScreen = value; tools.redraw(); } }, label);
    return [
      wordCard(view, tools),
      twistCard(view.twist),
      !view.mustPad && el("div.where", where(S.whereBoard, false), where(S.whereScreen, true)),
      warn && el("p.note.center", S.smallScreen),
      el("button.go.wide.huge", {
        onclick: () => { if (onScreen) store.set(WARNED, true); tools.send({ t: "start", pad: onScreen }); },
      }, S.startTime),
      el("button.wide", { onclick: () => tools.send({ t: "skip" }) }, S.skip),
      meaningBox(view, tools),
    ];
  },

  draw: (view, tools) => [
    view.over ? el("div.notice.calm", S.timeUp) : ring(view.end, view.time, view.cat, tools.now),
    wordCard(view, tools),
    saidLine,
    judge(view, tools),
    meaningBox(view, tools),
  ],

  who: (view, { send }) => [
    el("h3.center", S.whoGuessed),
    el("div.names", view.guessers.map((p) => el("button", { onclick: () => send({ t: "guess", id: p.id }) }, el("bdi", p.name)))),
    el("div.row", el("button.grow", { onclick: () => send({ t: "back" }) }, S.back), el("button.grow", { onclick: () => send({ t: "no" }) }, S.nobody)),
  ],
};

/** Covers the whole phone. */
function padScreen(view, tools) {
  return el("div.padScreen",
    el("header",
      view.over ? el("b.timeUp", S.timeUp) : ring(view.end, view.time, view.cat, tools.now),
      secretWord(view.word, `${view.key} ${view.phase}`, "button.peek.padWord"),
      el("button", { onclick: () => { meaning = true; tools.send({ t: "hint" }); tools.redraw(); } }, S.meaning)),
    pad.box, saidLine, pad.tools, judge(view, tools), meaningBox(view, tools));
}
