// The phone: join form, connection status, and showing the running game's view.
import S from "../strings.js";
import { fullButton } from "./full.js";
import { leadControls } from "./lead.js";
import { isCode, joinRoom, randomKey } from "./net.js";
import { art, cardLook, findGame, setTheme, showSteps, stepsList } from "./theme.js";
import { createWheel } from "./wheel.js";
import { cleanName, el, keepAwake, session, store, testNet } from "./ui.js";

// A secret that identifies this phone, so it can come back as the same player.
function myKey() {
  let key = store.get("party-key");
  if (typeof key !== "string") { key = randomKey(); store.set("party-key", key); }
  return key;
}
const key = myKey();

export function runPhone(app) {
  keepAwake();
  const linked = location.hash.slice(1).toUpperCase(); // play.html#ABCD, from the QR code
  const valid = (r) => r && isCode(r.code) && cleanName(r.name) && (!isCode(linked) || linked === r.code);
  const active = store.get("party-active", session()); // set while in a room
  const last = store.get("party-room");                // the same, but it survives closing the browser
  if (valid(active)) play(active.code, cleanName(active.name), true);
  else if (isCode(linked) && valid(last)) play(linked, cleanName(last.name), true);
  else form("", isCode(linked) ? linked : valid(last) ? last.code : "");
  window.addEventListener("hashchange", () => location.reload()); // another QR code in the same tab

  function form(error = "", code = "") {
    setTheme(null);
    const codeInput = el("input.codeInput", {
      id: "code", maxLength: 4, dir: "ltr", lang: "en", value: code, autocomplete: "off",
      autocapitalize: "characters", spellcheck: false, enterKeyHint: "next",
      oninput: () => { codeInput.value = codeInput.value.toUpperCase(); },
    });
    const nameInput = el("input", {
      id: "name", maxLength: 16, autocomplete: "off", enterKeyHint: "go", value: store.get("party-name") || "",
    });
    const errorLine = el("p.err", { role: "alert" }, error);
    const onsubmit = (e) => {
      e.preventDefault();
      const c = codeInput.value.trim().toUpperCase();
      const n = cleanName(nameInput.value);
      if (!isCode(c)) { errorLine.textContent = S.errors.code; codeInput.focus(); return; }
      if (!n) { errorLine.textContent = S.errors.name; nameInput.focus(); return; }
      store.set("party-name", n);
      play(c, n, false);
    };
    app.replaceChildren(el("div.phone",
      el("header.top", el("h2", S.join.title), el("a.button", { href: "index.html#menu" }, S.common.back)),
      el("form", { onsubmit, noValidate: true },
        el("label", { htmlFor: "code" }, S.join.code), codeInput,
        el("label", { htmlFor: "name" }, S.join.name), nameInput,
        errorLine,
        el("button.go.wide", S.join.submit))));
  }

  function play(code, name, resume) {
    let ahead = 0; // how far the host's clock is ahead of this one
    let view = null;
    let leads = false; // this phone controls the big screen
    const lead = leadControls((m) => net.send({ ...m, t: "l" }), code);
    let inGame = false; // what is on the screen was drawn by a game
    let drawn = 0; // a slow game import must not draw over something newer
    const title = el("h2", el("bdi", name));
    const banner = el("p.banner", { role: "status", hidden: true }, S.play.reconnecting);
    const how = el("button.howButton", { hidden: true, "aria-label": S.common.how, title: S.common.how, onclick: () => showSteps(findGame(view.g)) }, "؟"); // the leader has it under "control"
    const body = el("main", message(S.play.connecting, ""));
    app.replaceChildren(el("div.phone",
      el("header.top", title, lead.button, how, !testNet && fullButton(S.common.full), el("button", { onclick: () => net.leave() }, S.common.exit)),
      banner, lead.bar, body));

    const net = joinRoom(code, {
      key, name, resume,
      onStatus(status) {
        banner.hidden = status === "online";
        if (status !== "online") return;
        store.set("party-active", { code, name }, session());
        store.set("party-room", { code, name });
      },
      onMessage(msg) {
        if (msg.t === "hi") {
          title.replaceChildren(el("bdi", msg.name));
          if (Number.isFinite(msg.now)) ahead = msg.now - Date.now();
        }
        if (msg.t === "lead") {
          const before = leads;
          leads = lead.show(msg);
          showHow();
          if (leads !== before && view && !view.g) draw();
        }
        if (msg.t === "view") { view = msg; showHow(); draw(); }
      },
      onEnd(reason) {
        lead.close();
        store.set("party-active", null, session());
        store.set("party-room", null);
        form(reason === "leave" ? "" : S.errors[reason] || S.errors.network, reason === "notfound" ? "" : code);
      },
    });

    function showHow() { how.hidden = leads || !view || !findGame(view.g); }

    let disc = null; // {key, view, turned}: the same wheel as on the big screen, for whoever can't see that
    /** The wheel between two games: one phone spins it, and may skip what it chose. */
    function wheelView(w) {
      const button = (spec, a, text) => el(spec, { "data-main": a !== "skip", onclick: () => net.send({ t: "w", a, n: w.n }) }, text);
      const chosen = findGame(w.game);
      if (chosen) {
        return [el("article.gameCard.chosen", cardLook(chosen), art(chosen), el("span.cardTitle", chosen.name), stepsList(chosen)),
          w.mine && el("div.leadChoices", button("button.go.huge", "go", S.wheel.start), button("button", "skip", S.wheel.skip))].filter(Boolean);
      }
      const mine = w.mine && w.phase === "spin";
      if (!disc || disc.key !== w.k) disc = { key: w.k, turned: false, view: createWheel(w.ids.map(findGame)) };
      return [el("div.panel.spinPanel",
        el("h2", w.phase === "turn" ? S.wheel.turning : mine ? S.wheel.yourTurn : [S.wheel.turnOf, " ", el("bdi", w.name)]),
        disc.view.node,
        mine && button("button.go.spinButton", "spin", S.wheel.spin)), myPlace()].filter(Boolean);
    }

    /** This player's place in the ranking of the evening. */
    function myPlace() {
      const { me } = view, from = me && findGame(me.game);
      return me && el("div.panel.myPlace", el("h3", S.evening.title),
        el("p.lead", S.evening.place, " ", el("b.bigPlace", String(me.place)), " ", S.evening.with(S.evening.points(me.p))),
        me.gain > 0 && from && el("p.note", S.evening.gained(S.evening.points(me.gain), from.name)));
    }

    async function draw() {
      const turn = ++drawn;
      const entry = findGame(view.g || view.pick);
      setTheme(entry);
      if (!view.g) inGame = false;
      if (view.w) {
        const { w } = view, turning = w.phase === "turn";
        if (turning && disc && disc.key === w.k && disc.turned && disc.view.node.isConnected) return; // drawing again would stop it
        body.replaceChildren(...wheelView(w));
        if (turning) { disc.turned = true; disc.view.spin(w.i, w.ms); }
        return;
      }
      if (!view.g && leads && !view.wait) { if (lead.lobby.parentNode !== body) body.replaceChildren(lead.lobby); return; }
      if (!view.g) {
        const [heading, text] = view.wait ? [S.play.waitTitle, S.play.waitText]
          : [S.play.joinedTitle, entry ? (view.need ? S.play.joinedAuto(view.here, view.need) : S.play.joinedText) : S.play.choosing];
        body.replaceChildren(...[view.over ? message(S.evening.over, S.wheel.look) : entry ? waiting(entry, heading, text) : message(heading, text), myPlace()].filter(Boolean));
        return;
      }
      if (!entry) { body.replaceChildren(message(S.play.oldPage, "")); return; }
      const game = (await entry.player()).default;
      if (turn !== drawn) return;
      if (!inGame) body.replaceChildren(); // after a refresh of the big screen the same view comes again: an empty page tells the game to draw it
      inGame = true;
      game.playerView(view.v, { root: body, send: (m) => net.send({ t: "g", m }), now: () => Date.now() + ahead });
    }
  }

  function waiting(game, title, text) {
    return el("div.panel.waiting", el("div.leadTop", art(game), el("h2", game.name)), stepsList(game), el("p.lead", title), el("p", text));
  }

  function message(title, text) {
    return el("div.panel", el("h3", title), text && el("p", text));
  }
}
