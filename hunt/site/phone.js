// The phone. h.html#<house>, from the printed code.
import S from "./words.js";
import { ask, board, clockLine, el, logo, nameTag, openLine, pick, randomKey, results, store, tab } from "./common.js";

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

let view = null, held = false, closing = 0; // held: the secret is on the screen
const banner = el("p.banner", { role: "status", hidden: true }, S.retry);
const body = el("main");
const clock = clockLine();
const tell = (m) => { if (inside) parent.postMessage(m, location.origin); };
if (inside) document.documentElement.classList.add("inside");
document.documentElement.classList.add("guest");
const points = el("button.points", { hidden: true, onclick: () => showBoard() }); // opens the leaderboard
let showBoard = () => {};
app.replaceChildren(el("div.phone", el("header.top", el("div.brand", logo(), el("div", el("h2", S.title), clock.line)), points, inside && el("button", { onclick: () => tell({ hunt: "close" }) }, S.back)), banner, body));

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
        if (!body.querySelector("#name")) form(); // someone else came: what is being typed here stays
        return;
      }
      auto = false;
      if (held && !(before && before.s === v.s && before.target === v.target && before.challenge === v.challenge)) hide(); // a new secret is hidden again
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
    tell({ hunt: "state", id: view.id || 0, news: !!(view.news || view.asked || view.no || (view.admits && !view.claim) || soon || (view.s === "new" && !opened) || (view.s === "end" && !sawEnd)) });
  }
  if (inside) {
    setInterval(report, 10000);
    addEventListener("message", (e) => {
      if (e.source !== parent || e.origin !== location.origin || !e.data) return;
      if (e.data.hunt === "open") { opened = true; sawEnd = view && view.s === "end"; if (clock.soon()) warned = true; scrollTo(0, 0); report(); }
      if (e.data.hunt === "close" && held) { hide(); draw(); }
    });
  }

  /** The host has opened the other games: this phone goes there as the same person. */
  const games = (v) => !inside && v.room && el("button.go.toGames", {
    onclick: () => { store.set("party-name", v.name); store.set("party-room", { code: v.room, name: v.name }); location.href = `party/play#${v.room}`; },
  }, T.room, " ", T.enter);

  const act = (a) => () => send({ t: "do", a });
  const sure = (text, a) => async () => { if (await ask(text)) send({ t: "do", a }); };

  /** Accuses someone of being the hunter. Asks again, because a wrong guess is gone. */
  const accuse = (v) => async () => {
    const x = await pick(T.spotAsk(v.guesses), v.suspects);
    if (x && await ask(T.spotSure(x.name))) send({ t: "do", a: "spot", id: x.id });
  };

  const hello = () => el("div.hello", el("b", T.hello), el("ol", T.steps.map((s) => el("li", s))));

  function form(error = "") {
    const input = el("input", { id: "name", maxLength: 16, autocomplete: "off", enterKeyHint: "go", value: store.get("hunt-name") || store.get("party-name") || "" });
    const onsubmit = (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) { input.focus(); return; }
      store.set("hunt-name", name);
      send({ t: "join", n: name });
    };
    body.replaceChildren(hello(), el("form", { onsubmit }, el("label", { htmlFor: "name" }, T.name), input,
      el("p.err", { role: "alert" }, error), el("button.go.wide", T.join)));
  }

  const rules = () => {
    const dialog = el("dialog.rules", { onclose: () => dialog.remove() }, el("h3", T.how), el("ul", T.rules.map((r) => el("li", r))), el("button.go.wide", { onclick: () => dialog.close() }, S.ok));
    document.body.append(dialog);
    dialog.showModal();
    dialog.scrollTop = 0; // the browser goes to the button
  };
  let table = null;
  showBoard = () => {
    const dialog = table = el("dialog.rules", { onclose: () => { dialog.remove(); table = null; } }, board(view), el("button.go.wide", { onclick: () => dialog.close() }, S.ok));
    document.body.append(dialog);
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  const foot = (v) => el("div.foot", v && v.swaps > 0 && !v.claim && el("button.quiet", { onclick: sure(T.swapAsk(v.swaps), "swap") }, T.swap(v.swaps)), el("button.quiet", { onclick: rules }, T.how), el("button.quiet", { onclick: sure(T.leaveAsk, "leave") }, T.leave));

  /** A tap shows the secret, another one hides it, and it hides by itself. While it is hidden it isn't on the page. */
  function secret(v) {
    const button = el("button.secret", { type: "button", "aria-expanded": String(held), onclick: () => { held ? hide() : show(); draw(); } }, held
      ? [el("span.small", T.target), el("span.big", el("bdi", v.target)), el("span.task", v.see ? T.see : T.hear, " ", el("bdi", v.target), ":"), el("span.mid", v.challenge), el("span.small", T.quietly), el("span.small.last", T.shut)]
      : [el("span.big", T.show), el("span.task", T.inside), el("span.small", T.hide)]);
    return button;
  }
  function show() { held = true; clearTimeout(closing); closing = setTimeout(() => { hide(); draw(); }, 20000); }
  function hide() { held = false; clearTimeout(closing); }

  /** For a challenge that must happen more than once: only this phone knows the count. */
  const counter = (v) => el("div.counter",
    el("div.dots", { role: "img", "aria-label": T.counter(v.done, v.times) }, Array.from({ length: v.times }, (_, i) => el(i < v.done ? "span.dot.on" : "span.dot"))),
    v.done < v.times && el("button.go.grow", { onclick: act("plus") }, T.plus[v.done]),
    v.done > 0 && el("button.quiet", { "aria-label": T.minus, title: T.minus, onclick: act("minus") }, "↶"));

  const news = (v) => el("div.panel.alert", el("p", T.news[v.news.k](v.news)), !v.night && el("button", { onclick: act("ok") }, S.ok));

  const busy = (v) => v.news || v.asked || v.admits || v.no; // then only what matters now, so that it still fits on one page

  const SCREENS = {
    wait: (v) => [el("p.lead", nameTag(v.name)), el("div.panel", el("h3", T.wait(v.need)), el("p", T.waitText)), hello(), foot()],
    alone: (v) => [el("div.panel.center", el("p.winner", T.alone), el("p", T.aloneText)), foot()],
    hunt: (v) => v.night ? [v.news && news(v), secret(v), foot()] : [
      v.news && news(v),
      v.asked && el("div.panel.alert", el("h3", T.asked), el("p", T.askedText, " ", el("b", v.asked)),
        el("div.row", el("button.go.grow", { onclick: act("caught") }, T.askedYes), el("button.grow", { onclick: act("deny") }, S.no))),
      v.admits && !v.claim && el("p.panel.alert", T.admits),
      v.no && el("p.panel.alert", T.said),
      secret(v),
      v.times > 1 && !v.claim && !v.asked && counter(v),
      el("div.pair",
        el("div", el("p.side", T.asHunter),
        v.claim ? el("div.panel", el("p", T.gotWait), el("button", { onclick: act("ungot") }, T.undo)) : v.ready && el("button.go.huge", { onclick: act("got") }, T.got),
        v.mayAdmit && el("button.huge", { onclick: sure(T.exposedAsk, "exposed") }, T.exposed)),
        el("div", el("p.side", T.asTarget),
        v.suspects.length > 0 && el("button.huge", { onclick: accuse(v) }, T.spot),
        v.caught ? el("div.panel", el("p", T.caughtWait), el("button", { onclick: act("uncaught") }, T.undo))
          : !v.asked && el("button.huge", { onclick: act("caught") }, T.caught))),
      !busy(v) && foot(v),
    ],
    out: (v) => [el("div.panel.center", logo(), el("p.winner", T.out), el("p", v.back ? T.outBack : T.outText)), foot()],
    end: (v) => [results(v), el("button.wide", { onclick: async () => { if (await ask(T.againAsk)) send({ t: "new" }); } }, T.again)],
  };
  function draw() {
    if (!view || !SCREENS[view.s]) return;
    points.hidden = !view.board || view.s === "end";
    if (!points.hidden) {
      const left = view.board.filter((p) => p.in).length;
      points.replaceChildren(...(view.s === "wait" ? [el("b", `${S.board.here}: ${left}`)] : [el("b", `🏆 ${T.count} ${(view.board.find((p) => p.id === view.id) || view).p ?? view.count}`), el("small", S.board.left(left, view.board.filter((p) => p.in !== null).length))]));
    }
    if (table) table.firstChild.replaceWith(board(view)); // it is open: keep it up to date
    body.replaceChildren(...[!busy(view) && games(view), ...SCREENS[view.s](view)].filter(Boolean));
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden && held) { hide(); draw(); } });
}
