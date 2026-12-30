// من المندسّ؟ - the phone. Draws what host.js put in viewFor(), no rules here.
import strings from "../../strings.js";
import { el, nameTag } from "../../engine/ui.js";

const S = strings.imposter;
let openRound = null; // the round whose card is face up right now

const SCREENS = {
  reveal(view, api) {
    const open = openRound === view.round;
    const flip = () => { openRound = open ? null : view.round; game.playerView(view, api); };
    const face = !open
      ? [el("span.big", S.tapToShow), el("span.small", S.hidePhone)]
      : view.imposter
        ? [el("span.big", S.youAreImposter),
          view.hint ? el("span.mid", S.hint, " ", el("b", view.hint)) : el("span.mid", S.noHint),
          el("span.small", S.tryToGuess)]
        : [el("span.mid", S.yourWord), el("span.big", view.word), el("span.small", S.dontSay)];
    return [
      el("p.note", S.category, ": ", el("b", view.category)),
      // The same look for everyone: a different colour would show the imposter to anyone glancing over.
      el("button.reveal", { onclick: flip }, face),
      open && el("p.note.center", S.tapToHide),
      el("p.lead.center", view.turn === 1 ? S.youStart : [S.starts, " ", nameTag(view.first), " · ", el("bdi", S.yourTurnAfter(view.turn, view.after))]),
      el("p.center", S.whatNow),
    ];
  },

  vote: (view, api) => [
    el("div.panel",
      el("h3", S.whoDoYouThink),
      el("div.vote", view.choices.map(({ id, name }) => el(view.mine === id ? "button.on" : "button", {
        "aria-pressed": String(view.mine === id),
        onclick: () => api.send({ t: "vote", round: view.round, to: id }),
      }, el("bdi", name)))),
      el("p.lead", view.mine ? el("bdi", S.voteSent(view.choices.find((c) => c.id === view.mine).name)) : S.tapName),
      view.mine && view.waiting.length > 0 && el("p.note", S.waitVotes, " ", el("bdi", view.waiting.join("، "))),
      el("p.note", S.canChange)),
  ],

  result: (view) => [
    el("div.reveal",
      el("span.big", view.won ? strings.common.won : strings.common.lost),
      el("span.mid", view.caught ? S.caught : S.escaped),
      el("span.mid", view.who.length > 1 ? S.impostersAre : S.imposterIs, " ", view.who.flatMap((n, i) => [i ? S.and : "", nameTag(n)])),
      el("span.mid", S.wordIs, " ", el("b", view.word)),
      el("span.small", el("bdi", view.why)),
      el("span.mid", S.point(view.points)),
      view.imposter && view.caught && el("span.small", S.canStillWin)),
  ],
};

const game = {
  playerView(view, api) {
    api.root.replaceChildren(...SCREENS[view.phase](view, api).filter(Boolean));
  },
};

export default game;
