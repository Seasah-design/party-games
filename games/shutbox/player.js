// أغلق الصندوق (Shut the Box) - the phone. Draws what host.js put in viewFor().
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { box, die } from "./parts.js";

const S = strings.shutbox;

function myTurn(view, api) {
  const send = (msg) => api.send({ ...msg, round: view.round, turn: view.turn });
  const dice = (values) => el("div.dice", values.map((n) => die(n, view.color)));
  switch (view.phase) {
    case "roll":
      return [dice([0, 0]), el("button.go.wide.big", { onclick: () => send({ t: "roll" }) }, S.roll)];
    case "rolling":
      return [el("p.lead.center", S.rolling)];
    case "stuck":
      return [dice(view.dice), el("p.lead.center", S.stuck)];
    default:
      return [dice(view.dice), el("p.lead.center", S.whatToShut),
        el("div.row", view.options.map((numbers, option) =>
          el("button.go.grow.big", { onclick: () => send({ t: "shut", option }) }, S.shut(numbers))))];
  }
}

function waiting(view) {
  return [
    el("p.lead.center", S.watch),
    view.dice && el("div.dice.small", view.dice.map((n) => die(n, view.nowColor))),
  ].filter(Boolean);
}

export default {
  playerView(view, api) {
    const mine = [el("h3.boxTitle", S.yourBox), box(view.open, view.color)];
    if (view.phase === "result") {
      api.root.replaceChildren(
        el(view.won ? "div.reveal.imp" : "div.reveal",
          el("span.big", view.won ? strings.common.won : strings.common.lost),
          el("span.mid", view.won ? S.boxShut : [S.winner, " ", el("b", el("bdi", view.winner))])),
        ...mine);
      return;
    }
    api.root.replaceChildren(
      el(view.mine ? "div.panel.turn.active" : "div.panel.turn", { style: `--player:${view.color}` },
        el("h3.center", view.mine ? S.yourTurn : [S.turnOf, " ", el("bdi", view.name)]),
        ...(view.mine ? myTurn(view, api) : waiting(view))),
      ...mine);
  },
};
