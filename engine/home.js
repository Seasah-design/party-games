// The first page: join, open a room, or look at the games.
import S from "../strings.js";
import games from "../games/index.js";
import { cardFace, findGame, setTheme } from "./theme.js";
import { el, keepAwake, keepCopy } from "./ui.js";

const LOCAL = "#local-"; // index.html#local-<game id>: the game without a room

/** A phone, not a TV (some are 960 by 540), a computer or a tablet. */
const isPhone = () => Math.min(screen.width, screen.height) < 500;

export function runHome(app) {
  // A big screen opens a room at once, a phone goes to the join form. The page itself is still at #menu.
  if (!location.hash || location.hash === "#") { location.replace(isPhone() ? "play.html" : "host.html"); return; }
  const menu = el("main",
    el("div.hero",
      el("h1", S.home.title),
      el("p.lead", S.home.intro),
      el("div.row",
        el("a.button.go.huge", { href: "play.html" }, S.home.join),
        el("a.button.huge", { href: "host.html" }, S.home.host)),
      el("p.note", S.home.hostNote),
      el("p.note", el("a.testLink", { href: "test.html" }, S.home.test))),
    el("div.games", games.map((g) => el("article.gameCard", { "data-theme": g.id },
      cardFace(g),
      // The version without a room (one phone, no phones) is offered inside, on the room's page.
      el("div.row", el("a.button.go", { href: `host.html#${g.id}` }, S.home.host))))));

  const running = new Map(); // #local-... -> its screen, kept while the page is open

  async function route() {
    const { hash } = location;
    const [id, part] = hash.startsWith(LOCAL) ? hash.slice(LOCAL.length).split("/") : [];
    const game = findGame(id); // "part" is for games with a second window
    const local = game && game.local;
    setTheme(local ? game : null);
    app.classList.toggle("host", !!local && !!game.wide); // made for a big screen
    if (!local) { app.replaceChildren(menu); scrollTo(0, 0); return; }
    if (!running.has(hash)) {
      const body = el("div");
      const header = el("header.top", el("h2", game.name), el("a.button", { href: "#menu" }, S.common.back));
      running.set(hash, game.wide ? [header, el("main", body)] : [el("main.phone", header, body)]);
      keepAwake();
      (await game.local()).runLocal(body, part);
    }
    if (location.hash === hash) app.replaceChildren(...running.get(hash));
    scrollTo(0, 0);
  }
  keepCopy();
  window.addEventListener("hashchange", route);
  route();
}
