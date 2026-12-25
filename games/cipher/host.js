// فك الشيفرة - the big screen. The rules are in rules.js.
//
// This browser is the server, so it holds the key. It is never drawn here before
// the game is over, and viewFor() gives it to the leaders' phones only.
import strings from "../../strings.js";
import { ask, countdown, el, nameTag } from "../../engine/ui.js";
import { ownWords, parseWords, saveOwnWords, SIZE } from "./deck.js";
import { cards, clueText, numberText, outcome, outcomeColour, popup, scoreBar, showHelp } from "./parts.js";
import * as rules from "./rules.js";

const S = strings.cipher;
const AUTO_SECONDS = 5; // between the last leader sitting down and the start
const MODES = ["normal", "solo", "duet"];

let api = { players: () => [] };
let selected = null;  // the card that waits for "confirm"
let counting = null;  // the countdown on the leaders' screen
let drawn = "";       // what is on the screen, so that a phone can't swallow a tap

/** Who sits there. Someone who left the room gave up the seat; a lost connection keeps it. */
function holder(st, side) {
  const p = st.seats[side] && api.players().find((x) => x.id === st.seats[side]);
  return p && !p.left ? p : null;
}
const sideOf = (st, id) => st.seats.findIndex((_, i) => { const p = holder(st, i); return p && p.id === id; });
const ready = (st) => st.seats.every((_, i) => { const p = holder(st, i); return p && p.online; });
const seatName = (st, side) => (st.mode === "duet" ? S.duetSeats : st.mode === "solo" ? S.soloSeats : S.seats)[side];
const seatColour = (st, side) => (st.mode === "duet" ? "green" : rules.TEAMS[side]);

/** What everyone may know. */
function open(st) {
  const { id, n, mode, phase, turn, clue, left } = st;
  const counts = mode === "duet" ? [rules.greensLeft(st), st.turns] : [rules.remaining(st, 0), rules.remaining(st, 1)];
  const view = { id, n, mode, phase, turn, clue, left, counts };
  return phase === "over" ? { ...view, winner: st.winner, why: st.why } : view;
}
const board = (st) => st.words.map((word, i) => ({
  word, shown: st.revealed[i], marks: st.mode === "duet" && !st.revealed[i] ? [0, 1].filter((s) => st.marks[s].includes(i)) : [],
}));
/** After the game. In a duet a card is green if it was green for either player. */
const finalKey = (st) => st.keys.map((k) => (st.mode !== "duet" ? k : ["green", "black", "neutral"].find((c) => k.includes(c))));

const game = {
  id: "cipher",
  minPlayers: 0, // the leaders join on this game's own first screen
  settings: { mode: "normal" },
  state: null,

  onStart(players, settings) {
    const ids = new Set(players.map((p) => p.id));
    const before = game.state ? game.state.seats.map((id) => (ids.has(id) ? id : null)) : [];
    game.state = rules.newGame(settings.mode, before);
    selected = null;
    return undefined;
  },

  onJoin() { /* a viewer, until they take a free seat */ },

  /** A message from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(playerId, msg) {
    const st = game.state;
    if (msg.id !== st.id) return false;
    const mine = sideOf(st, playerId);
    if (msg.t === "seat") {
      if (st.phase === "over" || !Number.isInteger(msg.side) || msg.side < 0 || msg.side >= st.seats.length) return false;
      if (mine === msg.side && st.phase === "seats") { st.seats[mine] = null; return true; }
      if (holder(st, msg.side) || (mine >= 0 && st.phase !== "seats")) return false;
      if (mine >= 0) st.seats[mine] = null;
      st.seats[msg.side] = playerId;
      return true;
    }
    if (msg.t === "clue") return mine >= 0 && msg.n === st.n && rules.giveClue(st, mine, msg.word, msg.number);
    return false;
  },

  /** Everything this phone may know right now, and nothing more. */
  viewFor(playerId) {
    const st = game.state;
    const side = sideOf(st, playerId);
    const view = { ...open(st), side: side < 0 ? null : side };
    const seats = st.seats.map((_, i) => { const p = holder(st, i); return { label: seatName(st, i), name: p ? p.name : null }; });
    if (st.phase === "seats") return { ...view, seats };
    view.board = board(st);
    if (st.shown) view.key = finalKey(st); // the game is over and the big screen shows it too
    else if (side >= 0) view.key = rules.keyFor(st, side);
    if (side < 0 && st.phase !== "over" && seats.some((s) => !s.name)) view.seats = seats;
    return view;
  },

  settingsView(settings) {
    const root = el("div.cipherSettings");
    const draw = () => {
      const own = ownWords();
      root.replaceChildren(
        el("div.modes", { role: "group", "aria-label": S.mode }, MODES.map((m) => el(settings.mode === m ? "button.go" : "button", {
          "aria-pressed": String(settings.mode === m), onclick: () => { settings.mode = m; draw(); },
        }, el("span", S.modes[m]), el("small", S.modePlayers[m])))),
        el("p.note", S.modeText[settings.mode]),
        el("div.row",
          el("button", { onclick: () => showWords(draw) }, own.words.length ? S.ownCount(own.words.length) : S.ownWords),
          el("button", { onclick: () => showHelp(settings.mode) }, S.help)));
    };
    draw();
    return root;
  },

  hostView(st, hostSide) {
    api = hostSide;
    const seats = st.seats.map((_, i) => holder(st, i));
    const people = st.phase === "seats" ? api.players().filter((p) => !p.left) : [];
    const key = JSON.stringify([st.id, st.n, st.phase, st.shown, selected, seats, people]);
    if (key === drawn && api.root.firstChild) return;
    drawn = key;
    if (counting) counting.stop();
    counting = null;
    api.root.replaceChildren(st.phase === "seats" ? seatsScreen(st, people) : playScreen(st));
  },
};

// ---------- waiting for the leaders ----------

function seatsScreen(st, people) {
  const others = people.filter((p) => sideOf(st, p.id) < 0);
  const start = () => { if (ready(st) && rules.begin(st)) api.refresh(); };
  const swap = () => { st.seats.reverse(); api.refresh(); };
  // With all leaders here, the game starts by itself.
  const soon = el("p.lead", { role: "status" });
  if (ready(st)) counting = countdown(AUTO_SECONDS, (left) => { soon.textContent = strings.host.autoSoon(left); }, () => { if (soon.isConnected) start(); });
  return el("div.lobby.cipherSeats",
    el("section", api.joinInfo(), el("p.note", S.othersNeedNoPhone)),
    el("section",
      el("h2", S.modes[st.mode]),
      ready(st) ? soon : el("p.lead", st.mode === "duet" ? S.waitDuet : st.mode === "solo" ? S.waitSolo : S.waitLeaders),
      el("div.seatList", st.seats.map((_, i) => {
        const p = holder(st, i);
        return el(`div.seat.${seatColour(st, i)}`, el("b", seatName(st, i)),
          p ? el("span", p.online ? "✓ " : "… ", el("bdi", p.name)) : el("span.empty", S.waiting));
      })),
      others.length > 0 && el("p.note", S.viewers, " ", others.map((p, i) => [i > 0 && "، ", el("bdi", p.name)])),
      el("div.row.actions",
        el("button.go.huge", { disabled: !ready(st), onclick: start }, strings.host.start),
        st.seats.length > 1 && st.seats.some(Boolean) && el("button", { onclick: swap }, S.swap),
        el("button", { onclick: () => showHelp(st.mode) }, S.help),
        el("button", { onclick: api.toLobby }, strings.common.back))));
}

// ---------- playing ----------

const act = (action) => () => { if (action()) { selected = null; api.refresh(); } };

function playScreen(st) {
  const view = open(st);
  const final = st.shown && finalKey(st);
  const list = board(st).map((c, i) => (final ? { ...c, key: final[i] } : { ...c, open: rules.canGuess(st, i) }));
  const tap = (i) => {
    selected = selected === i ? null : i;
    api.refresh();
    const again = api.root.querySelectorAll(".card")[i];
    if (again) again.focus({ preventScroll: true }); // for playing with a keyboard
  };
  return el("div.cipherPlay",
    scoreBar(view, el("button.helpButton", { "aria-label": S.help, title: S.help, onclick: () => showMenu(st) }, "؟")),
    el("div.clueLine", { role: "status" }, clueLine(st, view)),
    el("div.boardBox", cards(list, final ? null : tap, selected), st.phase === "over" && !final && overBox(st, view)),
    el("div.foot", foot(st)));
}

function clueLine(st, view) {
  if (st.phase === "over") return el("p.clue", outcome(view));
  if (st.phase === "guessing") return clueText(view);
  const p = holder(st, st.turn);
  if (!p) return el("p.clue.wait", S.needLeader(seatName(st, st.turn)));
  if (p.online) return el("p.clue.wait", S.waitClue, " ", nameTag(p.name));
  return el("p.clue.wait", S.offline, " ", nameTag(p.name),
    el("button", { onclick: () => { st.seats[st.turn] = null; api.refresh(); } }, S.freeSeat));
}

function foot(st) {
  if (st.shown) return [el("button.go.grow", { onclick: api.start }, S.newGame), el("button", { onclick: api.toLobby }, strings.common.toLobby)];
  const undo = el("button", { disabled: !rules.canUndo(st), onclick: act(() => rules.undo(st)) }, S.undo);
  if (selected !== null) {
    const i = selected;
    return [undo, el("button.go.grow.confirm", { onclick: act(() => rules.guess(st, i)) }, S.confirm, " ", el("bdi", st.words[i]))];
  }
  return [undo, el("button.grow.stop", { disabled: !rules.canStop(st), onclick: act(() => rules.stop(st)) }, S.stop)];
}

const overBox = (st, view) => el("div.overBox", el(`div.panel.${outcomeColour(view)}`,
  el("h2", outcome(view)),
  el("button.go", { onclick: api.start }, S.newGame),
  el("button", { onclick: () => { st.shown = true; api.refresh(); } }, S.showKey)));

function showMenu(st) {
  const clues = st.log.filter((e) => e.t === "clue");
  const box = showHelp(st.mode,
    el("details", el("summary", S.connect), api.joinInfo()),
    clues.length > 0 && el("details", el("summary", S.clues), el("div.chips", clues.map((c) =>
      el(`span.chip.${seatColour(st, c.side)}`, el("bdi", c.word), ` ${numberText(c.number)}`)))),
    el("button", { onclick: async () => { if (await ask(S.confirmEnd)) { box.close(); api.toLobby(); } } }, S.endGame));
}

// ---------- the group's own words ----------

function showWords(done) {
  const own = ownWords();
  const area = el("textarea", { value: own.words.join("\n"), rows: 8, spellcheck: false, placeholder: S.wordsExample, "aria-label": S.ownWords });
  const mix = el("input", { type: "radio", name: "cipherWords", checked: !own.only });
  const only = el("input", { type: "radio", name: "cipherWords", checked: own.only });
  const note = el("p.lead", { role: "status" });
  const save = () => {
    const { words, tooLong } = parseWords(area.value);
    if (only.checked && words.length < SIZE) { note.textContent = S.tooFew(words.length); return; }
    saveOwnWords(words, only.checked);
    area.value = words.join("\n");
    note.textContent = (words.length ? S.saved(words.length) : S.savedNone) + (tooLong ? ` ${S.tooLong(tooLong)}` : "");
    done();
  };
  popup(S.ownWords, el("p.note", S.wordsHelp), area,
    el("label.row.choice", mix, S.mix), el("label.row.choice", only, S.only),
    el("button.go", { onclick: save }, S.save), note);
}

export default game;
