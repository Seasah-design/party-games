// The big screen: makes the host's code, prints it, and shows the result.
// The owner's key stays in this browser. Without it nobody can end a hunt or remove someone.
import S from "./words.js";
import { ask, clockLine, el, logo, openLine, randomKey, results, store } from "./common.js";
import { qrCode } from "./qr.js";

document.title = S.title;
const T = S.screen;
const app = document.getElementById("app");
const CHARS = "abcdefghijkmnpqrstuvwxyz23456789"; // 32 of them, so that every one is equally likely
const PLANS = { 1: { days: 1, end: "01:00" }, 2: { days: 2, end: "22:00", from: "02:00", to: "09:00" } };
const newHouse = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => CHARS[b % 32]).join("");

const banner = el("p.banner", { role: "status", hidden: true }, S.retry);
const body = el("main");
app.classList.add("host");
const clock = clockLine();
app.replaceChildren(el("header.top", el("div.brand", logo(), el("h2", S.title)), clock.line), banner, body);

const gamesOnly = () => el("a.button", { href: "party/host?hunt=0" }, T.withoutHunt);
const mine = store.get("hunt-house");
if (mine) run(mine); else welcome();

function welcome() {
  const error = el("p.err", { role: "alert" });
  const button = el("button.go.huge", {
    onclick: async () => {
      button.disabled = true;
      const house = { id: newHouse(), owner: randomKey() };
      try {
        const answer = await fetch(`/api/${house.id}/create`, { method: "POST", body: house.owner });
        if (!answer.ok || !(await answer.json()).ok) throw new Error("create");
        store.set("hunt-house", house);
        run(house);
      } catch (e) { error.textContent = T.failed; button.disabled = false; }
    },
  }, T.make);
  body.replaceChildren(el("div.hero", logo(), el("h1", S.title), el("p.lead", T.intro), el("div.row", button), el("div.row", gamesOnly()), el("p.note", T.guests), error));
}

function run({ id, owner }) {
  const code = () => qrCode(new URL(`h#${id}`, location.href).href, T.qr);
  document.body.append(el("div.sheet", logo(), el("h1", S.title), el("p", T.scan), code(), el("p", T.printText)));
  const send = openLine(id, { t: "screen", o: owner }, { onStatus: (ok) => { banner.hidden = ok; }, onNo: welcome, onView: draw });
  const sure = (text, m) => async () => { if (await ask(text)) send(m); };

  /** How long it runs. It counts for the hunt that is running and for the next ones. */
  function planPanel(v) {
    const P = S.plan, now = v.plan;
    const save = (p) => send({ t: "plan", p: { ...p, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
    const field = (k, label) => el("label.field", label, " ", el("select", { onchange: (e) => save({ ...now, [k]: e.target.value }) },
      v.choices[now.days][k].map((o) => el("option", { value: o, selected: o === now[k] }, el("bdi", o)))));
    return el("div.panel.plan", el("h3", P.title),
      el("div.row", [1, 2].map((d) => el(now.days === d ? "button.go" : "button", { "aria-pressed": String(now.days === d), onclick: () => { if (now.days !== d) save(PLANS[d]); } }, P.days[d]))),
      el("div.row", field("end", P.end[now.days]), now.days === 2 && [field("from", P.from), field("to", P.to)]),
      P.text[now.days] && el("p.note", P.text[now.days]));
  }

  function draw(v) {
    clock.update(v);
    if (!v.plan) { send({ t: "plan", p: { ...PLANS[1], tz: Intl.DateTimeFormat().resolvedOptions().timeZone } }); return; } // the first time
    body.replaceChildren(el("div.lobby",
      el("section.center", el("p.lead", T.scan), code(), el("div.row.middle", el("button", { onclick: () => print() }, T.print)),
        el("div.row.middle", el("a.button", { href: "party/host?hunt=1" }, T.withHunt), gamesOnly())),
      el("section",
        v.s === "end" && results(v),
        v.s === "hunt" && el("div.panel.center", el("p.lead", T.caught), el("p.number", String(v.caught))),
        v.s === "wait" && el("p.lead", T.wait(v.need)),
        el("h3", T.here(v.players.length)),
        el("div.chips", v.players.length ? v.players.map((p) => (v.s === "end" ? el("span.chip", el("bdi", p.name))
          : el("button.chip", { "aria-label": T.kick(p.name), title: T.kick(p.name), onclick: sure(T.kickAsk(p.name), { t: "kick", id: p.id }) }, el("bdi", p.name), " ×")))
          : el("span.note", T.nobody)),
        planPanel(v),
        el("div.row.actions",
          v.s === "hunt" && el("button", { onclick: sure(T.endAsk, { t: "end" }) }, T.end),
          v.s === "end" && el("button.go", { onclick: sure(T.againAsk, { t: "new" }) }, T.again)))));
  }
}
