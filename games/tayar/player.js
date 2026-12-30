// مع التيّار - the phone. It shows the question, the answers and the scores too, for who can't see the big screen.
//
// While writing, a new view never draws the field again: that would wipe what someone is typing.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { MAX_ANSWER } from "./rules.js";

const S = strings.tayar;
const SEND_AFTER = 300; // ms of quiet before half an answer goes to the big screen

let mine = { key: "", text: "" }; // what this phone typed
let drawn = "", parts = null, clock = null, soon = null;
let chosen = null; // the answer the leader tapped, to put another one with it

const icon = (name, alt = "") => el("img.tyIcon", { src: `games/tayar/${name}.svg`, alt });

export default {
  playerView(v, api) {
    const key = `${v.id} ${v.n}`;
    if (mine.key !== key) { mine = { key, text: v.mine || "" }; chosen = null; clearTimeout(soon); }
    const send = (msg) => api.send({ ...msg, id: v.id, n: v.n });
    const moment = v.phase === "write" ? `${key} write ${v.done}` : JSON.stringify(v);
    if (moment !== drawn || !api.root.firstChild) {
      drawn = moment;
      parts = null;
      clearInterval(clock);
      const screen = () => api.root.replaceChildren(el("div.tyPhone", mineLine(v), SCREENS[v.phase](v, send, screen)));
      screen();
    }
    if (parts) {
      parts.count.textContent = S.count(...v.count);
      clearInterval(clock);
      const tick = () => {
        if (!parts || !api.root.contains(parts.secs)) { clearInterval(clock); return; }
        const sec = Math.max(0, Math.ceil((v.ends - api.now()) / 1000));
        parts.secs.textContent = sec;
        parts.secs.classList.toggle("hot", sec <= 10);
      };
      tick();
      clock = setInterval(tick, 250);
    }
  },
};

const mineLine = (v) => el("p.tyMine", icon("fish"), el("b", { dir: "ltr" }, `${v.fish} / ${v.target}`), v.slip && [icon("slipper"), S.youHave]);

const board = (v) => el("div.tyList", el("h3", S.scores), v.board.map(([name, n, slip, me]) => el(`div${me ? ".me" : ""}`,
  el("bdi", name), slip && icon("slipper", S.slipper), el("b", String(n)))));

const SCREENS = {
  write(v, send) {
    parts = { secs: el("span.tySecs"), count: el("p.tySmall") };
    const top = [el("div.tyAsk", el("h2", v.q), parts.secs)];
    if (v.done) {
      return [top, el("div.tyMid", el("p.tySmall", S.yours), el("p.tyBig", el("bdi", v.mine)), parts.count,
        el("button", { onclick: () => send({ t: "edit" }) }, S.change))];
    }
    const input = el("input.tyInput", { value: mine.text, maxLength: MAX_ANSWER, placeholder: S.placeholder, "aria-label": v.q, autocomplete: "off", enterKeyHint: "send" });
    const button = el("button.go.wide", { "data-main": "", disabled: !mine.text.trim() }, S.send);
    input.addEventListener("input", () => {
      mine.text = input.value;
      button.disabled = !mine.text.trim();
      clearTimeout(soon);
      soon = setTimeout(() => send({ t: "ans", a: mine.text }), SEND_AFTER);
    });
    const onsubmit = (e) => {
      e.preventDefault();
      if (!mine.text.trim()) return;
      clearTimeout(soon);
      send({ t: "ans", a: mine.text, done: true });
    };
    return [top, el("form.tyForm", { onsubmit, noValidate: true }, input, button), el("p.tySmall", S.think), parts.count];
  },

  show(v, send, again) {
    const tap = (r) => {
      if (chosen === null) chosen = r.id;
      else { if (chosen !== r.id) send({ t: "join", a: chosen, b: r.id }); chosen = null; }
      again();
    };
    if (!v.rows.some((r) => r.id === chosen)) chosen = null;
    const row = (r) => el(`${v.leads ? "button" : "div"}.tyAns${r.won ? ".won" : ""}${r.me ? ".me" : ""}`,
      v.leads && { type: "button", "aria-pressed": String(chosen === r.id), onclick: () => tap(r) },
      el("b", el("bdi", r.a)), r.won && el("span.tyGet", "+1", icon("fish")), r.slip && icon("slipper", S.slipper),
      el("small", r.who.map((name, i) => [i ? "، " : "", el("bdi", name)])));
    const split = v.leads && v.rows.find((r) => r.id === chosen && r.mixed);
    return [el("h2.tyAsked", v.q),
      el(`p.tyResult${v.got ? ".good" : ""}`, icon(v.alone ? "slipper" : "fish"), v.got ? S.got : v.alone ? S.alone : v.why === "ok" ? S.none(v.rows.find((r) => r.won).a) : S.why[v.why]),
      el("div.tyAnswers", v.rows.map(row), v.blank.length > 0 && el("p.tySmall", S.blank, " ", v.blank.map((name, i) => [i ? "، " : "", el("bdi", name)]))),
      v.leads && v.rows.length > 1 && el("p.tySmall", chosen === null ? S.joinHow : S.joinWith),
      split && el("button", { onclick: () => { send({ t: "split", a: split.id }); chosen = null; } }, S.split),
      el("div.tyNext", el("button.go.wide", { "data-main": "", disabled: v.ready, onclick: () => send({ t: "ready" }) }, v.ready ? S.waiting : S.next)),
      board(v)];
  },

  end: (v) => [el("div.tyMid", icon("fish"), el("p.tyBig", v.won ? S.youWon : v.winner ? [S.winner, " ", el("bdi", v.winner)] : S.over)), board(v)],
};
