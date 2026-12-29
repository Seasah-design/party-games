// فك الشيفرة - the phones: the leaders see the key and give the clue, their teams vote for the cards.
import strings from "../../strings.js";
import { el, nameTag } from "../../engine/ui.js";
import { checkClue } from "./deck.js";
import { cards, choiceText, clueText, newsBox, newsLine, numberText, overText, scoreBar, showHelp, turnBar, voteText } from "./parts.js";
import { ALL, STOP, TEAMS } from "./rules.js";

const S = strings.cipher;
const NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, ALL];
const blank = (turn) => ({ turn, word: "", number: 1, warned: "" });

let draft = blank(""); // what the leader is typing, kept while the screen changes

// A teammate's vote redraws this phone. That must not swallow a tap, so it waits until the finger is up.
let pressing = false, later = null;
const release = () => setTimeout(() => {
  pressing = false;
  const draw = later;
  later = null;
  if (draw) draw();
}, 60); // after the click
document.addEventListener("pointerdown", () => { pressing = true; }, true);
document.addEventListener("pointerup", release, true);
document.addEventListener("pointercancel", release, true);

const game = {
  playerView(view, api) {
    const here = api.root.querySelector(".cipherPlay, .cipherJoin");
    if (pressing && here) {
      later = () => { if (here.isConnected) game.playerView(view, api); }; // unless the engine shows something else by now
      return;
    }
    later = null;
    const send = (msg) => api.send({ ...msg, id: view.id });
    const typing = document.activeElement && document.activeElement.classList.contains("clueInput");
    api.root.replaceChildren(view.phase === "seats" ? seats(view, send) : play(view, send, api.now()));
    const input = typing && api.root.querySelector(".clueInput");
    if (input) input.focus();
  },
};

const colour = (view, i) => (view.mode === "duet" ? "green" : TEAMS[i]);
const seatButton = (view, send, s, i) => el(`button.seat.${colour(view, i)}`, {
  disabled: !!s.name && view.side !== i, "aria-pressed": String(view.side === i), onclick: () => send({ t: "seat", side: i }),
}, el("b", S.iAm(s.label)), el("span", view.side === i ? `✓ ${S.tapToLeave}` : s.name ? el("bdi", s.name) : S.free));
const teamButton = (view, send, label, i, names = []) => el(`button.seat.${colour(view, i)}`, {
  "aria-pressed": String(view.team === i), onclick: () => send({ t: "team", side: i }),
}, el("b", S.iAmIn(label)), el("span", view.team === i && "✓ ", names.map((name, j) => [j > 0 && "، ", el("bdi", name)])));

function seats(view, send) {
  const chosen = view.side !== null || view.team !== null;
  return el("div.cipherJoin",
    el("h3", view.mode === "duet" ? S.waitDuet : S.whoAreYou),
    view.seats.map((s, i) => [
      view.teams && teamButton(view, send, view.teams[i].label, i, view.teams[i].names),
      seatButton(view, send, s, i),
    ]),
    view.side !== null && el("button.go", { disabled: !view.ready, "data-main": "", onclick: () => send({ t: "begin" }) }, strings.host.start),
    el("p.note", !chosen ? S.orWatch : view.side === null ? S.waitBegin : view.ready ? S.allHere : view.mode === "duet" ? S.waitDuet : S.needTeams),
    el("button", { onclick: () => showHelp(view.mode) }, S.help));
}

function play(view, send, now) {
  const leader = view.side !== null, { vote, votes = [] } = view;
  const list = view.board.map((c, i) => {
    const count = votes.filter((v) => v.choice === i).length;
    return { ...c, key: view.key && view.key[i], open: vote && vote.open[i], votes: count ? [String(count)] : [] };
  });
  const tap = (i) => send({ t: "vote", n: view.n, choice: vote.mine === i ? null : i });
  return el(leader ? "div.cipherPlay.leader" : "div.cipherPlay",
    scoreBar(view, leader ? view.side : view.team, el("button.helpButton", { "aria-label": S.help, onclick: () => showHelp(view.mode) }, "؟")),
    turnBar(view, { side: view.side, team: view.team, votes: !!vote, voted: !!vote && vote.mine !== null }),
    leader && view.phase !== "over" && el("p.warning", view.mode === "duet" ? S.hideDuet : S.hideScreen),
    el("div.boardBox", cards(list, vote ? tap : null, vote && vote.mine), newsBox(view, now)),
    el("div.foot", foot(view, send, now)));
}

function foot(view, send, now) {
  if (view.phase === "over") {
    return el("div.voting.grow", overText(view) && el("p.voteText", overText(view)), view.side !== null && el("div.row",
      el("button.go.grow", { onclick: () => send({ t: "again" }) }, S.newGame),
      !view.shown && el("button.grow", { onclick: () => send({ t: "show" }) }, S.showKey)));
  }
  const places = (view.free || view.joins) && el("div.places",
    (view.joins || []).map((label, i) => teamButton(view, send, label, i)),
    (view.free || []).map((s) => seatButton(view, send, s, s.i))); // someone came late, or a leader left
  if (view.phase === "guessing") return el("div.voting.grow", clueText(view), voting(view, send, now), places);
  if (view.side === view.turn) return clueForm(view, send);
  return el("div.voting.grow", newsLine(view), places); // the bar at the top says who is next
}

/** Who wants what, and for those who vote: ending the guessing, and confirming when most agree. */
function voting(view, send, now) {
  const v = { ...view, words: view.board.map((c) => c.word) }, { vote } = view;
  const choices = [...new Set(view.votes.map((x) => x.choice))].filter((c) => c !== null);
  const stopping = vote && vote.mine === STOP;
  return [
    choices.length ? null : newsLine(view),
    voteText(v, now),
    !view.agreed && view.votes.length > 1 && choices.length > 0 && el("p.voteList", choices.map((c, i) => [i > 0 && " · ", el("b", choiceText(v, c)), ": ",
      view.votes.filter((x) => x.choice === c).map((x, j) => [j > 0 && "، ", el("bdi", x.name)])])),
    vote && el("div.row",
      vote.canStop && el("button.grow.stop", { "aria-pressed": String(stopping), onclick: () => send({ t: "vote", n: view.n, choice: stopping ? null : STOP }) },
        stopping && "✓ ", S.stop),
      vote.most && !view.agreed && el("button.go.grow.confirm", { "data-main": "", onclick: () => send({ t: "confirm", n: view.n, choice: vote.mine }) },
        S.confirm, " ", choiceText(v, vote.mine))),
  ];
}

function clueForm(view, send) {
  const turn = `${view.id}.${view.n}`;
  if (draft.turn !== turn) draft = blank(turn);
  const error = el("p.clueError", { role: "alert" });
  const input = el("input.clueInput", {
    value: draft.word, maxLength: 30, placeholder: S.clueWord, "aria-label": S.clueWord, autocomplete: "off", spellcheck: false, enterKeyHint: "send",
    oninput: () => { draft.word = input.value; draft.warned = ""; error.textContent = ""; button.textContent = S.send; },
  });
  const number = el("output.number", numberText(draft.number));
  const step = (by) => () => {
    const next = NUMBERS[NUMBERS.indexOf(draft.number) + by];
    if (next === undefined) return;
    draft.number = next;
    number.textContent = numberText(next);
  };
  const button = el("button.go", S.send);
  const onsubmit = (e) => {
    e.preventDefault();
    const { word, like, error: problem } = checkClue(input.value, view.board.map((c) => c.word));
    if (problem) { error.textContent = S.clueErrors[problem]; input.focus(); return; }
    if (like && draft.warned !== word) { // a warning only: the second tap sends it
      draft.warned = word;
      error.replaceChildren(S.similar, " ", nameTag(like));
      button.textContent = S.sendAnyway;
      return;
    }
    if (!send({ t: "clue", n: view.n, word, number: draft.number })) error.textContent = strings.play.reconnecting;
  };
  return el("form.clueForm", { onsubmit, noValidate: true },
    newsLine(view), el("p.clueHow", S.clueHow), error,
    el("div.clueRow", input,
      el("button.step", { type: "button", "aria-label": S.less, onclick: step(-1) }, "−"), number,
      el("button.step", { type: "button", "aria-label": S.more, onclick: step(1) }, "+")),
    button);
}

export default game;
