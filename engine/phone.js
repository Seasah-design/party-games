// The phone: join form, connection status, and showing the running game's view.
import S from "../strings.js";
import { isCode, joinRoom, randomKey } from "./net.js";
import { art, findGame, setTheme } from "./theme.js";
import { cleanName, el, keepAwake, session, store } from "./ui.js";

// A secret that identifies this phone, so it can come back as the same player.
function myKey() {
  let key = store.get("party-key");
  if (typeof key !== "string") { key = randomKey(); store.set("party-key", key); }
  return key;
}
const key = myKey();

export function runPhone(app) {
  keepAwake();
  const active = store.get("party-active", session()); // set while in a room
  if (active && isCode(active.code) && cleanName(active.name)) play(active.code, cleanName(active.name), true);
  else form();

  function form(error = "", code = "") {
    store.set("party-active", null, session());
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
      el("header.top", el("h2", S.join.title), el("a.button", { href: "./" }, S.common.back)),
      el("form", { onsubmit, noValidate: true },
        el("label", { htmlFor: "code" }, S.join.code), codeInput,
        el("label", { htmlFor: "name" }, S.join.name), nameInput,
        errorLine,
        el("button.go.wide", S.join.submit))));
  }

  function play(code, name, resume) {
    let view = null;
    let drawn = 0; // a slow game import must not draw over something newer
    const title = el("h2", el("bdi", name));
    const banner = el("p.banner", { role: "status", hidden: true }, S.play.reconnecting);
    const body = el("main", message(S.play.connecting, ""));
    app.replaceChildren(el("div.phone",
      el("header.top", title, el("button", { onclick: () => net.leave() }, S.common.exit)),
      banner, body));

    const net = joinRoom(code, {
      key, name, resume,
      onStatus(status) {
        banner.hidden = status === "online";
        if (status === "online") store.set("party-active", { code, name }, session());
      },
      onMessage(msg) {
        if (msg.t === "hi") title.replaceChildren(el("bdi", msg.name));
        if (msg.t === "view") { view = msg; draw(); }
      },
      onEnd(reason) { form(reason === "leave" ? "" : S.errors[reason] || S.errors.network, reason === "notfound" ? "" : code); },
    });

    async function draw() {
      const turn = ++drawn;
      const entry = findGame(view.g || view.pick);
      setTheme(entry);
      if (!view.g) {
        const [heading, text] = view.wait ? [S.play.waitTitle, S.play.waitText]
          : [S.play.joinedTitle, entry ? S.play.joinedText : S.play.choosing];
        body.replaceChildren(entry ? waiting(entry, heading, text) : message(heading, text));
        return;
      }
      if (!entry) { body.replaceChildren(message(S.play.oldPage, "")); return; }
      const game = (await entry.player()).default;
      if (turn !== drawn) return;
      game.playerView(view.v, { root: body, send: (m) => net.send({ t: "g", m }) });
    }
  }

  function waiting(game, title, text) {
    return el("div.panel.waiting", art(game), el("h2", game.name), el("p.lead", title), el("p", text));
  }

  function message(title, text) {
    return el("div.panel", el("h3", title), text && el("p", text));
  }
}
