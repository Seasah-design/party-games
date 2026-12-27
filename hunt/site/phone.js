// The phone. h.html#<house>, from the printed code.
import S from "./words.js";
import { ask, clockLine, el, logo, nameTag, openLine, pick, randomKey, results, store, tab } from "./common.js";

document.title = S.title;
const T = S.phone;
const app = document.getElementById("app");
const house = location.hash.slice(1);
const key = store.get("hunt-key") || randomKey();
store.set("hunt-key", key);
window.addEventListener("hashchange", () => location.reload());

// A tab that was already used here may be reopened at home the next day, so only
// a fresh scan (a new tab), or being here when a new hunt starts, joins by itself.
const inside = window !== window.parent && location.search === "?in"; // over another game: see eyes.js
let auto = !inside && !tab.get("hunt-seen");
if (!inside) tab.set("hunt-seen", true);

let view = null, held = false;
const banner = el("p.banner", { role: "status", hidden: true }, S.retry);
const body = el("main");
const clock = clockLine();
const tell = (m) => { if (inside) parent.postMessage(m, location.origin); };
if (inside) document.documentElement.classList.add("inside");
app.replaceChildren(el("div.phone", el("header.top", el("div.brand", logo(), el("h2", S.title)), inside && el("button", { onclick: () => tell({ hunt: "close" }) }, S.back)), clock.line, banner, body));

if (!/^[a-z2-9]{20}$/.test(house)) body.append(el("p.lead", T.noHouse));
else start();

function start() {
  const send = openLine(house, { t: "phone", k: key }, {
    onStatus: (ok) => { banner.hidden = ok; },
    onNo: (r) => { auto = false; form(r === "ended" ? T.ended : T.full); },
    onView(v) {
      const before = view;
      view = v;
      if (v.s !== "end") sawEnd = false;
      clock.update(v);
      report();
      if (v.s === "new") {
        const name = store.get("hunt-name");
        if (name && (auto || (before && before.s === "end"))) { auto = false; send({ t: "join", n: name }); return; }
        form();
        return;
      }
      auto = false;
      if (held && before && before.target === v.target && before.challenge === v.challenge) return; // keep it open while it is held
      draw();
      const told = (x) => JSON.stringify([x.target, x.news || null]);
      if (before && told(before) !== told(v)) scrollTo(0, 0); // the new secret and the news are at the top
    },
  });
  /** The button in the other games shows a red dot when there is something to press or to read. */
  let warned = false, opened = false, sawEnd = false;
  function report() {
    if (!inside || !view) return;
    const soon = clock.soon() && view.s === "hunt" && !warned;
    tell({ hunt: "state", news: !!(view.news || view.asked || view.no || (view.admits && !view.claim) || soon || (view.s === "new" && !opened) || (view.s === "end" && !sawEnd)) });
  }
  if (inside) {
    setInterval(report, 10000);
    addEventListener("message", (e) => {
      if (e.source !== parent || e.origin !== location.origin || !e.data) return;
      if (e.data.hunt === "open") { opened = true; sawEnd = view && view.s === "end"; if (clock.soon()) warned = true; scrollTo(0, 0); report(); }
      if (e.data.hunt === "close" && held) { held = false; draw(); }
    });
  }

  /** The host has opened the other games: this phone goes there as the same person. */
  const games = (v) => !inside && v.room && el("div.panel.alert.center", el("h3", T.room), el("button.go.huge.wide", {
    onclick: () => { store.set("party-name", v.name); store.set("party-room", { code: v.room, name: v.name }); location.href = `party/play#${v.room}`; },
  }, T.enter));

  const act = (a) => () => send({ t: "do", a });
  const sure = (text, a) => async () => { if (await ask(text)) send({ t: "do", a }); };

  /** Accuses someone of being the hunter. Asks again, because a wrong guess is gone. */
  const accuse = (v) => async () => {
    const x = await pick(T.spotAsk(v.guesses), v.suspects);
    if (x && await ask(T.spotSure(x.name))) send({ t: "do", a: "spot", id: x.id });
  };

  function form(error = "") {
    const input = el("input", { id: "name", maxLength: 16, autocomplete: "off", enterKeyHint: "go", value: store.get("hunt-name") || store.get("party-name") || "" });
    const onsubmit = (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) { input.focus(); return; }
      store.set("hunt-name", name);
      send({ t: "join", n: name });
    };
    body.replaceChildren(el("p.lead", T.hello), el("form", { onsubmit }, el("label", { htmlFor: "name" }, T.name), input,
      el("p.err", { role: "alert" }, error), el("button.go.wide", T.join)));
  }

  const rules = () => el("details", el("summary", T.how), el("ul", T.rules.map((r) => el("li", r))));
  const leave = () => el("button.quiet", { onclick: sure(T.leaveAsk, "leave") }, T.leave);
  const count = (v) => el("p.count", T.count, " ", el("b", String(v.count)));

  /** Shows the secret only while a finger is on it. Until then it isn't on the page. */
  function secret(v) {
    const closed = () => [el("span.big", T.hold), el("span.small", T.hide)];
    const open = () => [el("span.small", T.target), el("span.big", el("bdi", v.target)), el("span.small", T.task), el("span.mid", v.challenge)];
    const button = el("button.secret", { type: "button", oncontextmenu: (e) => e.preventDefault() }, closed());
    const show = () => { held = true; button.replaceChildren(...open()); };
    const hide = () => { if (!held) return; held = false; button.replaceChildren(...closed()); draw(); };
    button.addEventListener("pointerdown", (e) => { try { button.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } show(); });
    for (const end of ["pointerup", "pointercancel", "blur", "keyup"]) button.addEventListener(end, hide);
    button.addEventListener("keydown", (e) => { if (!e.repeat && (e.key === " " || e.key === "Enter")) show(); });
    return button;
  }

  /** For a challenge that must happen more than once: only this phone knows the count. */
  const counter = (v) => el("div.panel.center.counter",
    el("div.dots", { role: "img", "aria-label": T.counter(v.done, v.times) }, Array.from({ length: v.times }, (_, i) => el(i < v.done ? "span.dot.on" : "span.dot"))),
    v.done < v.times && el("button.go.huge.wide", { onclick: act("plus") }, T.plus[v.done]),
    v.done > 0 && el("button.quiet", { onclick: act("minus") }, T.minus));

  const news = (v) => el("div.panel.alert", el("p", T.news[v.news.k](v.news)), !v.night && el("button", { onclick: act("ok") }, S.ok));

  const SCREENS = {
    wait: (v) => [el("p.lead", nameTag(v.name)), el("div.panel", el("h3", T.wait(v.need)), el("p", T.waitText)), rules(), leave()],
    alone: (v) => [el("div.panel.center", el("p.winner", T.alone), el("p", T.aloneText)), count(v), leave()],
    hunt: (v) => v.night ? [v.news && news(v), secret(v), count(v), rules(), leave()] : [
      v.news && news(v),
      v.asked && el("div.panel.alert", el("h3", T.asked), el("p", T.askedText, " ", el("b", v.asked)),
        el("div.row", el("button.go.grow", { onclick: act("caught") }, T.askedYes), el("button.grow", { onclick: act("deny") }, S.no))),
      v.admits && !v.claim && el("p.panel.alert", T.admits),
      v.no && el("p.panel.alert", T.said),
      secret(v),
      v.swaps > 0 && !v.claim && el("button.quiet", { onclick: sure(T.swapAsk(v.swaps), "swap") }, T.swap(v.swaps)),
      count(v),
      v.times > 1 && !v.claim && counter(v),
      el("div.pair",
        el("div", el("p.side", T.asHunter),
        v.claim ? el("div.panel", el("p", T.gotWait), el("button", { onclick: act("ungot") }, T.undo)) : v.ready && el("button.go.huge", { onclick: act("got") }, T.got),
        v.mayAdmit && el("button.huge", { onclick: sure(T.exposedAsk, "exposed") }, T.exposed)),
        el("div", el("p.side", T.asTarget),
        v.suspects.length > 0 && el("button.huge", { onclick: accuse(v) }, T.spot),
        v.caught ? el("div.panel", el("p", T.caughtWait), el("button", { onclick: act("uncaught") }, T.undo))
          : !v.asked && el("button.huge", { onclick: act("caught") }, T.caught))),
      rules(),
      leave(),
    ],
    out: (v) => [el("div.panel.center", logo(), el("p.winner", T.out), el("p", v.back ? T.outBack : T.outText)), count(v), leave()],
    end: (v) => [results(v), el("button.wide", { onclick: async () => { if (await ask(T.againAsk)) send({ t: "new" }); } }, T.again)],
  };
  function draw() { if (view && SCREENS[view.s]) body.replaceChildren(...[games(view), ...SCREENS[view.s](view)].filter(Boolean)); }
  document.addEventListener("visibilitychange", () => { if (document.hidden && held) { held = false; draw(); } });
}
