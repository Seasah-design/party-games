// أغلق الصندوق (Shut the Box) - the phone. Draws what host.js put in viewFor().
// On your turn it is your box: you add up the dice and pick the flaps alone, and the phone never says which ones fit.
// Otherwise it shows only the dice as they fell, and your own flaps.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { createBox, createFelt, createRail, miniFlaps } from "./parts.js";
import { sum } from "./rules.js";
import { sounds, wake } from "./sound.js";

const S = strings.shutbox;

let ui = null;
let clapped = ""; // the game that has had its clapping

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
  if (v.phase === "stuck") return S.stuck;
  if (v.phase === "boxed") return S.boxShut;
  if (v.phase === "rolling") return S.rolling;
  if (!v.mine) return S.watch;
  if (v.phase === "choose") return S.whatToShut;
  return v.dice.length ? S.again : v.open.length < 9 ? S.goOn : S.yourRoll;
}

function button(v) {
  if (v.phase === "roll") return [el("button.go.wide.sbBig", { "data-main": true, onclick: () => send({ t: "roll" }) }, v.open.some((n) => n > 6) ? S.roll : S.rollOne)];
  if (v.phase === "choose") return [el("button.go.wide.sbBig", { "data-main": true, "data-shut": true, onclick: confirmPick }, S.shutPicked)];
  return [];
}

export default {
  playerView(v, api) {
    // Only the winner's phone claps, together with the big screen.
    if (clapped !== v.id && (v.won || (v.mine && v.phase === "boxed"))) { clapped = v.id; sounds.clap(); }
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
    ui.title.replaceChildren(...(v.mine ? [S.yourTurn] : [S.turnOf, " ", el("bdi", v.name)]));
    const key = `${v.id} ${v.step}`;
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

document.addEventListener("click", wake); // phones only play sound after a tap
