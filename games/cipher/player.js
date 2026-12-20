// فك الشيفرة - the phones: the leaders see the key and give the clue, others only watch.
import strings from "../../strings.js";
import { el, nameTag } from "../../engine/ui.js";
import { checkClue } from "./deck.js";
import { cards, clueText, numberText, outcome, scoreBar, showHelp } from "./parts.js";
import { ALL, TEAMS } from "./rules.js";

const S = strings.cipher;
const NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, ALL];
const blank = (turn) => ({ turn, word: "", number: 1, warned: "" });

let draft = blank(""); // what the leader is typing, kept while the screen changes

const game = {
  playerView(view, api) {
    const send = (msg) => api.send({ ...msg, id: view.id });
    const typing = document.activeElement && document.activeElement.classList.contains("clueInput");
    api.root.replaceChildren(view.phase === "seats" ? seats(view, send) : play(view, send));
    const input = typing && api.root.querySelector(".clueInput");
    if (input) input.focus();
  },
};

const seatButton = (view, send, s, i) => el(`button.seat.${view.mode === "duet" ? "green" : TEAMS[i]}`, {
  disabled: !!s.name && view.side !== i, "aria-pressed": String(view.side === i), onclick: () => send({ t: "seat", side: i }),
}, el("b", S.iAm(s.label)), el("span", view.side === i ? `✓ ${S.tapToLeave}` : s.name ? el("bdi", s.name) : S.free));

const seats = (view, send) => el("div.cipherJoin",
  el("h3", view.mode === "duet" ? S.waitDuet : S.whoLeads),
  view.seats.map((s, i) => seatButton(view, send, s, i)),
  el("p.note", view.side === null ? S.orWatch : S.waitBegin),
  el("button", { onclick: () => showHelp(view.mode) }, S.help));

function play(view, send) {
  const leader = view.side !== null;
  return el(leader ? "div.cipherPlay.leader" : "div.cipherPlay",
    scoreBar(view, el("button.helpButton", { "aria-label": S.help, onclick: () => showHelp(view.mode) }, "؟")),
    leader && view.phase !== "over" && el("p.warning", view.mode === "duet" ? S.hideDuet : S.hideScreen),
    el("div.boardBox", cards(view.board.map((c, i) => ({ ...c, key: view.key && view.key[i] })))),
    el("div.foot", foot(view, send)));
}

function foot(view, send) {
  if (view.phase === "over") return el("p.clue", outcome(view));
  if (view.seats) return view.seats.map((s, i) => !s.name && seatButton(view, send, s, i)); // a leader left
  if (view.phase === "guessing") return clueText(view);
  return view.side === view.turn ? clueForm(view, send) : el("p.clue.wait", view.side === null ? S.waitAnyClue : S.notYourTurn);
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
    error,
    el("div.clueRow", input,
      el("button.step", { type: "button", "aria-label": S.less, onclick: step(-1) }, "−"), number,
      el("button.step", { type: "button", "aria-label": S.more, onclick: step(1) }, "+")),
    button);
}

export default game;
