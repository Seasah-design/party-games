// أغلق الصندوق (Shut the Box) - the phone. Draws what host.js put in viewFor().
// On your turn it is your box: you add up the dice and pick the flaps alone, and the phone never says which ones fit.
// Otherwise it shows only the dice as they fell, and your own flaps.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { createBox, createFelt, createRail, miniFlaps } from "./parts.js";
import { sum } from "./rules.js";

const S = strings.shutbox;

let ui = null;

function build(api, mine) {
  ui = { view: null, key: null, picked: new Set(), mine, title: el("h3.center"), text: el("p.sbText", { role: "status" }) };
  if (mine) {
    ui.box = createBox(tap);
    ui.button = el("div.sbButton");
    ui.node = el("div.sbPhone", ui.title, ui.box.node, ui.text, ui.button);
  } else {
    ui.felt = createFelt();
    ui.rail = createRail();
    ui.node = el("div.sbPhone", ui.title, ui.felt.node, ui.text, el("div.sbOwn", el("h4", S.yourNumbers), ui.rail.node));
  }
  api.root.replaceChildren(ui.node);
}

const choosing = () => ui.mine && ui.view.phase === "choose";
const send = (msg) => ui.api.send({ ...msg, id: ui.view.id, step: ui.view.step });

function tap(n) {
  if (!choosing() || !ui.view.open.includes(n)) return;
  if (!ui.picked.delete(n)) ui.picked.add(n);
  ui.text.textContent = whatToShut(ui.view);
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

const whatToShut = (v) => (v.dice.length > 1 ? S.whatToShut : S.whatToShutOne);

function text(v) {
  if (v.phase === "stuck") return [S.stuck(sum(v.dice), v.dice.length), v.next && (v.meNext ? S.nowYou : S.nextIs(v.next))].filter(Boolean).join(" ");
  if (v.phase === "boxed") return S.boxShut;
  if (v.phase === "rolling") return S.rolling;
  if (v.phase === "shutting") return !v.left ? S.boxShut : v.mine ? S.youShut(v.left) : S.shutting(v.name, v.left);
  if (!v.mine) return v.meNext ? S.youNext : v.next ? S.after(v.next) : "";
  if (v.phase === "choose") return whatToShut(v);
  return v.dice.length ? S.again : v.open.length < 9 ? S.goOn : S.yourRoll;
}

function button(v) {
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
        !v.won && el("span.mid", S.winner, " ", el("b", el("bdi", v.winner))),
        el("div.sbEnd", { style: `--c:${v.myColor}` }, miniFlaps(v.open)),
        !v.won && el("span.small", S.youLeft(v.open.length))));
      return;
    }
    if (!ui || ui.mine !== v.mine || !api.root.contains(ui.node)) build(api, v.mine);
    ui.view = v;
    ui.api = api;
    ui.title.style.setProperty("--player", v.color);
    ui.title.replaceChildren(...(v.mine ? [v.phase === "stuck" ? S.yourTurnOver : S.yourTurn] : [v.phase === "stuck" ? S.turnOver : S.turnOf, " ", el("bdi", v.name)]));
    const key = `${v.id} ${v.step} ${v.next}`;
    if (key !== ui.key) {
      ui.key = key;
      ui.picked.clear();
      ui.text.textContent = text(v);
      ui.text.classList.remove("bad");
      if (v.mine) ui.button.replaceChildren(...button(v));
    }
    if (v.mine) {
      ui.box.update({ key, open: v.open, dice: v.dice, phase: v.phase, lid: v.phase === "boxed" ? [el("b", S.boxShut)] : null });
      drawPicked();
    } else {
      ui.felt.update(key, v.phase, v.dice);
      ui.rail.update(v.open);
    }
  },
};
