// The leaderboard, and the end of a hunt, on the big screen, in a sheet over the games: see eyes.js.
import S from "./words.js";
import { board, el, logo, openLine, results, store } from "./common.js";

document.title = S.title;
document.documentElement.classList.add("inside");
const body = el("main");
const app = document.getElementById("app");
app.classList.add("host");
app.append(el("header.top", el("div.brand", logo(), el("h2", S.title)),
  el("button", { onclick: () => parent.postMessage({ hunt: "close" }, location.origin) }, S.back)), body);
const mine = store.get("hunt-house");
if (mine) openLine(mine.id, { t: "screen", o: mine.owner }, { onStatus() {}, onNo() {}, onView(v) { body.replaceChildren(v.s === "end" ? results(v) : board(v)); } });
