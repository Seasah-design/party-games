// مولّد الحارة - the phone. Draws what host.js put in viewFor(): your own wires,
// and of your teammates' wires only what everyone may know.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { bundles, label, wire } from "./parts.js";

const S = strings.wires;

let key = "";       // the step the choices below belong to
let value = null;   // the number named
let target = null;  // {to, at}: the teammate's wire pointed at
let shown = null;   // the own wire to show at the start

export default {
  playerView(v, api) {
    if (v.phase === "over") {
      api.root.replaceChildren(el(v.won ? "div.reveal.hot" : "div.reveal",
        el("span.big", v.won ? S.won : v.why === "alone" ? S.stopped : S.blown),
        el("span.mid", S.why[v.why])));
      return;
    }
    const now = `${v.id} ${v.step}`;
    if (key !== now) {
      key = now;
      value = target = shown = null;
      if (v.mine && v.phase === "play") scrollTo(0, 0); // your turn starts at your own wires
    }
    draw(v, api);
  },
};

function draw(v, api) {
  const again = () => draw(v, api);
  const send = (msg) => api.send({ ...msg, id: v.id, step: v.step });
  const acting = v.phase === "play" && v.mine;

  const own = bundles(v.hand, (w, i) => {
    if (v.hint && typeof w.v === "number") return wire(w, { place: i, pressed: shown === i, onclick: () => { shown = i; again(); } });
    if (acting && !w.cut && w.v !== "r") return wire(w, { place: i, pressed: value === w.v, onclick: () => {
      value = w.v;
      again();
      const first = api.root.querySelector(".wrMate"); // with many wires the teammates are below the edge
      if (first) first.scrollIntoView({ block: "start", behavior: "smooth" });
    } });
    return wire(w, { place: i });
  });

  const mates = v.mates.map((m) => el("section.wrMate", { style: `--c:${m.color}` },
    el("h4", el("bdi", m.name), m.says.map((x) => el("small", S.has(label(x))))),
    bundles(m.hand, (w, i) => {
      if (!acting || w.cut || value === null || w.v === "r") return wire(w, { place: i });
      return wire(w, {
        place: i,
        pressed: target && target.to === m.id && target.at === i,
        onclick: () => { target = { to: m.id, at: i }; again(); },
      });
    })));

  const alone = acting && value !== null && v.alone.includes(value);
  const count = v.hand.filter((w) => !w.cut && w.v === value).length;
  api.root.replaceChildren(el(acting || v.hint ? "div.wrPhone.act" : "div.wrPhone",
    el("div.wrStep", el("div.wrTop", el("h3", ...title(v)), el("span.wrHeat", { "aria-label": S.heatOf(v.heat, v.max) },
      "🌡️", Array.from({ length: v.max }, (_, i) => el(i < v.heat ? "i.on" : "i")))),
      el("p.wrText", { role: "status" }, text(v, alone))),
    el("section.wrOwn", el("h4", S.yours), own),
    !v.hint && !alone && mates,
    !acting && v.phase !== "shown" && el("p.note.center", S.known),
    v.hint && shown !== null && bar(S.showIt, () => send({ t: "hint", at: shown })),
    alone && bar(S.cutAll(value, count), () => send({ t: "alone", v: value })),
    acting && !alone && target && bar(el("span", "✂️ ", S.cut(label(value)), " ", el("bdi", v.mates.find((m) => m.id === target.to).name)),
      () => send({ t: "point", v: value, to: target.to, at: target.at }))));
}

/** The button for the last step stays in view at the bottom. It works once. */
function bar(text, onclick) {
  const button = el("button.go.wide", { "data-main": true, onclick: () => { button.disabled = true; onclick(); } }, text);
  return el("div.wrBar", button);
}

function title(v) {
  if (v.phase === "hint") return [S.hintTitle];
  return v.mine ? [S.yourTurn] : [S.turnOf, " ", el("bdi", v.name)];
}

function text(v, alone) {
  if (v.phase === "hint") return v.hint ? S.pickHint : S.waitHints;
  if (v.phase === "aim") return v.asks.solo ? [S.alone, " ", label(v.asks.v)] : [S.isIt(v.asks.v), " (", el("bdi", v.asks.to), ")"];
  if (v.phase === "shown") return [el(v.ok ? "b.wrOk" : "b.wrNo", v.said), v.next && [" ", v.meNext ? S.nowYou : [S.nextIs, " ", el("bdi", v.next)]]];
  if (!v.mine) return v.done ? S.done : S.watch;
  if (value === null || alone) return S.pickNumber;
  return S.pickWire(value);
}
