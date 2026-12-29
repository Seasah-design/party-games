// Pieces that both the big screen and the phones draw.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { STOP, TEAMS } from "./rules.js";

const S = strings.cipher;

/**
 * The 25 cards: [{word, shown: open colour, key: secret colour (leaders), marks: [0, 1], open: can be tapped, on: chosen by this player,
 * votes: [short texts], just: the card that was opened last}].
 * With `tap` they are buttons.
 */
export function cards(list, tap) {
  return el("div.cipherBoard", list.map((c, i) => {
    const longest = Math.max(...c.word.split(" ").map((w) => Array.from(w).length));
    const node = el(tap ? "button.card" : "div.card", {
      style: `--n:${Math.max(4, longest)}`,
      disabled: tap ? !c.open : null,
      "aria-pressed": tap ? String(!!c.on) : null,
      "aria-label": [c.word, S.colours[c.shown || c.key]].filter(Boolean).join("، "),
      onclick: tap ? () => tap(i) : null,
    }, el("span", el("bdi", c.word)), (c.marks || []).map((side) => el("i.mark", S.sides[side])),
      c.votes && c.votes.length > 0 && el("small.votes", c.votes.map((v) => el("bdi", v))));
    if (c.shown) node.classList.add("shown", c.shown);
    else if (c.key) node.classList.add("key", c.key);
    if (c.just) node.classList.add("just");
    if (c.marks && c.marks.length === 2) node.classList.add("dead");
    return node;
  }));
}

/** For each side its leader and the words it still has to find. In a duet: green words and turns. `mine`: this phone's team. */
export function scoreBar(v, mine, ...more) {
  const duet = v.mode === "duet", solo = v.mode === "solo";
  const count = (colour, n, label, side) => el(`span.count.${colour}`,
    el("span.side", el("small", label), v.leaders && v.leaders[side] && el("small.lead", S.leader, " ", el("bdi", v.leaders[side]))), " ", el("b", String(n)));
  const label = (side) => (solo ? S.soloLeft[side] : mine === side ? S.yourLeft : S.wordsLeft[side]);
  return el("div.scoreBar",
    duet ? count("green", v.counts[0], S.greens) : count("red", v.counts[0], label(0), 0),
    duet ? count("grey", v.counts[1], S.turns) : count("blue", v.counts[1], label(1), 1),
    more);
}

const bannerColour = (v) => (v.mode === "duet" ? "green" : TEAMS[v.turn]);

/**
 * One coloured bar that says whose turn it is and what has to happen now. `me` is this phone's player:
 * {side, team, votes: may vote now, chosen: [its votes]}, or null on the big screen. `more` stands beside it.
 */
export function turnBar(v, me, ...more) {
  if (v.phase === "over") return el("div.turnBar.none", el("b", outcome(v)));
  const duet = v.mode === "duet", clue = v.phase === "clue";
  const mine = !!me && (duet ? me.side !== null : (me.side !== null ? me.side : me.team) === v.turn);
  let title = duet ? S.duetTurn(v.giver) : v.mode === "solo" ? S.yourTurn : S.turnOf[v.turn];
  let text = clue ? (v.giver ? S.waitClueFrom(v.giver) : S.waitAnyClue) : S.guessNow;
  if (me && me.side === v.turn) { title = clue ? S.nowYou : duet ? S.mateGuesses : S.teamGuesses; text = !clue ? S.dontHelp : duet ? S.writeClueDuet : S.writeClue; }
  else if (me && me.votes) {
    const n = me.chosen.length, stop = me.chosen.includes(STOP);
    title = !n ? S.nowYou : stop ? S.youStop : S.chosen(n, v.left);
    text = !n ? S.tapWords(v.left) : stop ? S.canChange : n < v.left ? S.tapMore : S.tapToUndo;
  }
  else if (mine && v.mode === "normal") title = S.yourTeam;
  else if (me && !clue) text = me.side === null && me.team === null ? S.theyGuess : S.waitYourTurn;
  const yours = me && (me.votes ? !me.chosen.length : clue && me.side === v.turn);
  return el(`div.turnBar.${bannerColour(v)}${yours ? ".yours" : ""}`, { role: "status" }, el("b", title), el("span", text), more);
}

/** The clue, large, and the guesses: one dot for each word of the clue. */
export const clueText = (v) => el("p.clue",
  el("b", el("bdi", v.clue.word)), " ", el("b.clueNumber", String(v.clue.number)),
  el("span.dots", { "aria-hidden": "true" },
    Array.from({ length: v.clue.number }, (_, i) => el(i < v.guesses ? "i.done" : "i", i < v.guesses ? "✓" : ""))),
  el("small", S.guessesLeft(v.left)));

// ---------- why a turn ended ----------

/** What the last card or the last stop did, in one or two sentences. */
export function newsText(v) {
  const { last, mode } = v, { why, side, word } = last;
  if (why === "right") return `${S.news.right(word)} ${v.phase === "guessing" ? S.guessesLeft(v.left) : ""}`;
  const team = S.short[side], other = S.short[1 - side];
  const text = why === "stop" ? S.news.stop
    : why === "used" ? S.news.used(word, last.number)
    : why === "neutral" ? (mode === "duet" ? S.news.neutralFor(word, v.sides[side]) : mode === "solo" ? S.news.neutralSolo(word) : S.news.neutral(word))
    : why === "wrong" ? (mode === "solo" ? S.news.wrongSolo(word) : S.news.wrong(word, other))
    : mode === "normal" ? S.news.black(word, team) : S.news.blackSolo(word);
  return last.board ? `${text} ${S.news.board(last.board)}` : text;
}
const endedTitle = (v) => (v.mode === "normal" ? S.turnEnded[v.last.side] : v.mode === "solo" ? S.turnEndedSolo : S.turnEndedDuet);
/** The same in one line, until the next clue. */
export const newsLine = (v) => v.last && el("p.news", v.last.ended && v.phase !== "over" && el("b", endedTitle(v), ": "), newsText(v));

/** Right or wrong, and who gets the point: the first thing everyone wants to know. */
function verdict(v) {
  const { why, side } = v.last;
  if (why === "stop") return null;
  const right = why === "right" || why === "used";
  const point = v.mode !== "normal" ? null : right ? S.point[side] : why === "wrong" ? S.point[1 - side] : null;
  return el(`h2.${right ? "right" : "wrong"}`, right ? `✓ ${S.right}` : `✗ ${S.wrong}`, point && el("span", ` ${point}`));
}

/** Over the board, on every screen. After a right word only for a moment; when a turn ends long enough to read why, and who is next. */
const NEWS = 7000, QUICK = 2400;
export function newsBox(v, now) {
  if (!v.last || v.phase === "over") return null;
  const { ended, at } = v.last, time = ended ? NEWS : QUICK, age = Math.max(0, now - at);
  if (age >= time || ended !== (v.phase === "clue")) return null;
  return el(ended ? "div.newsBox" : "div.newsBox.quick", { style: `--news:${time}ms;--gone:-${Math.round(age)}ms` },
    el("div.panel", verdict(v), el("p", newsText(v)),
      ended && el("p.ended", endedTitle(v)),
      ended && el(`p.next.${bannerColour(v)}`, v.mode === "normal" ? S.nextTeam[v.turn] : S.nextClue, " ", v.giver && S.waitClueFrom(v.giver))));
}

/** Why the game is over, when the title doesn't say it all. */
export function overText(v) {
  const { last, mode, why, winner } = v;
  if (!last || (mode === "duet" && why !== "black")) return null;
  if (why === "black") return newsText(v);
  if (mode === "solo") return winner === 0 ? S.news.allSolo : S.news.boardAll;
  return last.side === winner ? S.news.all(S.short[winner]) : S.news.gift(last.word, S.short[last.side], S.short[winner]);
}

/**
 * How the vote is going. votes: [{name, choices}] of everyone who can vote now, agreed: {choice, all, at, wait},
 * away: [names of voters whose phone lost its connection].
 * While the whole team agrees, or most of it, a bar runs out, and then the card opens.
 */
export const WAIT = 3000;
export const WAIT_LONG = 10000; // not everyone agrees, or a phone may be back in a moment
const names = (list) => list.map((name, i) => [i > 0 && "، ", el("bdi", name)]);
export const choiceText = (v, choice) => (choice === STOP ? S.stop : el("bdi", v.words[choice]));
export function voteText(v, now) {
  const away = v.away.length > 0 && el("small", S.away, " ", names(v.away));
  if (!v.votes.length) return el("p.voteText", away || S.noVoters);
  if (v.agreed) {
    const { wait, at } = v.agreed, gone = Math.min(wait, Math.max(0, wait - (at - now)));
    return el("p.voteText.agreed", { style: `--wait:${wait}ms;--gone:-${Math.round(gone)}ms` }, v.agreed.all ? S.agreed : S.mostAgreed, " ", el("b", choiceText(v, v.agreed.choice)), " ", away);
  }
  const missing = v.votes.filter((x) => !x.choices.length).map((x) => x.name);
  const others = missing.filter((name) => !v.vote || v.vote.mine.length || name !== v.vote.name); // the bar already tells this player
  return el("p.voteText", others.length ? [S.waitFor, " ", names(others)] : !missing.length && S.notAgreed, " ", away);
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
