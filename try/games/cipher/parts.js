// Pieces that both the big screen and the phones draw.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { ALL, STOP } from "./rules.js";

const S = strings.cipher;

export const numberText = (n) => (n === ALL ? "∞" : String(n));

/**
 * The 25 cards: [{word, shown: open colour, key: secret colour (leaders), marks: [0, 1], open: can be tapped,
 * votes: [short texts]}].
 * With `tap` they are buttons.
 */
export function cards(list, tap, selected) {
  return el("div.cipherBoard", list.map((c, i) => {
    const longest = Math.max(...c.word.split(" ").map((w) => Array.from(w).length));
    const node = el(tap ? "button.card" : "div.card", {
      style: `--n:${Math.max(4, longest)}`,
      disabled: tap ? !c.open : null,
      "aria-pressed": tap ? String(selected === i) : null,
      "aria-label": [c.word, S.colours[c.shown || c.key]].filter(Boolean).join("، "),
      onclick: tap ? () => tap(i) : null,
    }, el("span", el("bdi", c.word)), (c.marks || []).map((side) => el("i.mark", S.sides[side])),
      c.votes && c.votes.length > 0 && el("small.votes", c.votes.map((v) => el("bdi", v))));
    if (c.shown) node.classList.add("shown", c.shown);
    else if (c.key) node.classList.add("key", c.key);
    if (c.marks && c.marks.length === 2) node.classList.add("dead");
    return node;
  }));
}

/** Red words left, whose turn, blue words left. In a duet: green words, the clue giver, turns. */
export function scoreBar(v, ...more) {
  const duet = v.mode === "duet", solo = v.mode === "solo", ended = v.phase === "over";
  const count = (colour, n, label, small) => el(`span.count.${colour}`, { title: label, role: "img", "aria-label": `${label}: ${n}` }, String(n), small && el("small", small));
  const turn = ended ? S.ended : duet ? S.clueFrom(S.sides[v.turn]) : solo ? S.yourTurn : S.turnOf[v.turn];
  return el("div.scoreBar",
    duet ? count("green", v.counts[0], S.greens, S.greens) : count("red", v.counts[0], S.colours.red, solo && S.you),
    el(`span.turn.${ended ? "none" : duet ? "green" : v.turn ? "blue" : "red"}`, turn),
    duet ? count("grey", v.counts[1], S.turns, S.turns) : count("blue", v.counts[1], S.colours.blue, solo && S.theBoard),
    more);
}

/** The clue, large. */
export const clueText = (v) => el("p.clue",
  el("b", el("bdi", v.clue.word)), " ", el("b.clueNumber", numberText(v.clue.number)),
  el("small", v.left == null ? S.noLimit : S.guessesLeft(v.left)));

/**
 * How the vote is going. votes: [{name, choice}] of everyone who can vote now, agreed: {choice, at}.
 * While the whole team agrees a bar runs out, and then the card opens.
 */
export const WAIT = 3000;
export const choiceText = (v, choice) => (choice === STOP ? S.stop : el("bdi", v.words[choice]));
export function voteText(v, now) {
  if (!v.votes.length) return el("p.voteText", S.noVoters);
  if (v.agreed) {
    const gone = Math.min(WAIT, Math.max(0, WAIT - (v.agreed.at - now)));
    return el("p.voteText.agreed", { style: `--wait:${WAIT}ms;--gone:-${Math.round(gone)}ms` }, S.agreed, " ", el("b", choiceText(v, v.agreed.choice)));
  }
  const voted = v.votes.filter((x) => x.choice !== null).length;
  return el("p.voteText", S.voted(voted, v.votes.length), voted === v.votes.length && ` ${S.notAgreed}`);
}

export function outcome(v) {
  if (v.mode === "duet") return v.winner === 0 ? S.duetWon : v.why === "black" ? S.duetBlack : S.duetTurns;
  const title = v.mode === "solo" ? (v.winner === 0 ? S.soloWon : S.soloLost) : S.won[v.winner];
  return v.why === "black" ? `${S.black} ${title}` : title;
}
export const outcomeColour = (v) => (v.mode === "duet" ? (v.winner === 0 ? "green" : "black") : v.winner ? "blue" : "red");

export function popup(heading, ...kids) {
  const box = el("dialog.cipherPopup", { onclose: () => box.remove() },
    el("header.top", el("h3", heading), el("button", { onclick: () => box.close() }, S.close)), kids);
  document.body.append(box);
  if (box.showModal) box.showModal(); else box.setAttribute("open", "");
  return box;
}

export const showHelp = (mode, ...more) => popup(S.help, more,
  el("ul", S.rules[mode].map((line) => el("li", line))));
