// أغلق الصندوق (Shut the Box) - the phone. Draws what host.js put in viewFor().
// The player adds up the dice and picks the flaps alone: the phone never says which ones fit.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { createBox } from "./parts.js";
import { sum } from "./rules.js";

const S = strings.shutbox;

let ui = null;

function build(api) {
  const box = createBox(tap);
  ui = {
    api, box, view: null, key: null, picked: new Set(),
    title: el("h3.center"), text: el("p.sbText", { role: "status" }), button: el("div.sbButton"), mine: el("p.sbMine"),
  };
  ui.node = el("div.sbPhone", ui.title, box.node, ui.text, ui.button, ui.mine);
  api.root.replaceChildren(ui.node);
}

const choosing = () => ui.view.mine && ui.view.phase === "choose";
const send = (msg) => ui.api.send({ ...msg, id: ui.view.id, step: ui.view.step });

function tap(n) {
  if (!choosing() || !ui.view.open.includes(n)) return;
  if (!ui.picked.delete(n)) ui.picked.add(n);
  ui.text.textContent = S.whatToShut;
  ui.text.classList.remove("bad");
  drawPicked();
}

function confirmPick() {
  const tiles = [...ui.picked];
  if (sum(tiles) === sum(ui.view.dice)) { send({ t: "shut", tiles }); return; }
  ui.text.textContent = S.wrongSum;
  ui.text.classList.remove("bad");
  void ui.text.offsetWidth; // so that it shakes again
  ui.text.classList.add("bad");
}

function drawPicked() {
  const active = choosing();
  ui.box.flaps.forEach((flap, i) => {
    const n = i + 1;
    flap.disabled = !active || !ui.view.open.includes(n);
    flap.classList.toggle("picked", active && ui.picked.has(n));
    flap.setAttribute("aria-pressed", String(ui.picked.has(n)));
  });
  const confirm = ui.button.querySelector("[data-shut]");
  if (confirm) confirm.disabled = !ui.picked.size;
}

function text(v) {
  if (v.phase === "stuck") return v.forced ? S.turnOver : S.stuck;
  if (v.phase === "boxed") return S.boxShut;
  if (v.phase === "roundEnd") return v.out ? S.youAreOut : S.stillIn;
  if (v.phase === "rolling") return S.rolling;
  if (!v.mine) return v.out ? S.youAreOut : S.watch;
  if (v.phase === "choose") return S.whatToShut;
  return v.dice.length ? S.again : S.yourRoll;
}

function button(v) {
  if (!v.mine) return [];
  if (v.phase === "roll") return [el("button.go.wide.sbBig", { "data-main": true, onclick: () => send({ t: "roll" }) }, v.open.some((n) => n > 6) ? S.roll : S.rollOne)];
  if (v.phase === "choose") return [el("button.go.wide.sbBig", { "data-main": true, "data-shut": true, onclick: confirmPick }, S.shutPicked)];
  return [];
}

export default {
  playerView(v, api) {
    if (v.phase === "result") {
      ui = null;
      api.root.replaceChildren(el(v.won ? "div.reveal.hot" : "div.reveal",
        el("span.big", v.won ? strings.common.won : strings.common.lost),
        el("span.mid", v.won ? S.points(v.total) : [S.winner, " ", el("b", el("bdi", v.winner))]),
        !v.won && el("span.small", S.yourPoints, " ", String(v.total))));
      return;
    }
    if (!ui || !api.root.contains(ui.node)) build(api);
    ui.view = v;
    ui.api = api;
    ui.node.style.setProperty("--player", v.color);
    ui.node.classList.toggle("mine", v.mine && v.phase !== "roundEnd");
    ui.title.replaceChildren(...(v.phase === "roundEnd" ? [S.roundOver(v.round)] : v.mine ? [S.yourTurn] : [S.turnOf, " ", el("bdi", v.name)]));
    const key = `${v.id} ${v.step}`;
    ui.box.update({
      key, open: v.open, dice: v.dice, phase: v.phase,
      stamp: v.phase === "stuck" ? `+${v.points}` : null,
      lid: v.phase === "boxed" ? [el("b", S.boxShut), el("span", S.noPoints)] : null,
    });
    if (key !== ui.key) {
      ui.key = key;
      ui.picked.clear();
      ui.text.textContent = text(v);
      ui.text.classList.remove("bad");
      ui.button.replaceChildren(...button(v));
    }
    ui.mine.replaceChildren(S.yourPoints, " ", el("b", String(v.total)), v.rounds ? "" : ` ${S.of45}`);
    drawPicked();
  },
};
