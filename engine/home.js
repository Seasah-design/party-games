// The first page: join, open a room, or look at the games.
import S from "../strings.js";
import games from "../games/index.js";
import { cardFace, findGame, setTheme } from "./theme.js";
import { el, keepAwake } from "./ui.js";

const LOCAL = "#local-"; // index.html#local-<game id>: the game on one phone

export function runHome(app) {
  const menu = el("main",
    el("div.hero",
      el("h1", S.home.title),
      el("p.lead", S.home.intro),
      el("div.row",
        el("a.button.go.huge", { href: "play.html" }, S.home.join),
        el("a.button.huge", { href: "host.html" }, S.home.host)),
      el("p.note", S.home.hostNote)),
    el("div.games", games.map((g) => el("article.gameCard", { "data-theme": g.id },
      cardFace(g),
      el("div.row",
        el("a.button.go", { href: `host.html#${g.id}` }, S.home.host),
        g.local && el("a.button", { href: LOCAL + g.id }, S.home.local))))));

  const running = new Map(); // game id -> its one-phone screen, kept while the page is open

  async function route() {
    const game = location.hash.startsWith(LOCAL) && findGame(location.hash.slice(LOCAL.length));
    const local = game && game.local;
    setTheme(local ? game : null);
    if (!local) { app.replaceChildren(menu); scrollTo(0, 0); return; }
    if (!running.has(game.id)) {
      const body = el("div");
      running.set(game.id, el("main.phone",
        el("header.top", el("h2", game.name), el("a.button", { href: "#" }, S.common.back)), body));
      keepAwake();
      (await game.local()).runLocal(body);
    }
    if (location.hash === LOCAL + game.id) app.replaceChildren(running.get(game.id));
    scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  route();
}
