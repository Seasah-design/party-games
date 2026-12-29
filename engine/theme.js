// Each game has its own look. See the top of style.css for how a theme works.
import games from "../games/index.js";
import S from "../strings.js";
import { el } from "./ui.js";

export const findGame = (id) => games.find((g) => g.id === id);

/** Dresses the whole page for a game, or for the lobby when there is none. */
export function setTheme(game) {
  const root = document.documentElement;
  root.dataset.theme = game ? game.id : "lobby";
  const color = getComputedStyle(root).getPropertyValue("--bg").trim();
  document.querySelector("meta[name=theme-color]").content = color; // the phone's own top bar
}

/** Light or dark, see night.js. `short`: only the picture. `choose` takes the new one. */
export function nightButton(choose, short) {
  const button = el(short ? "button.nightButton" : "button", { onclick: () => choose(!night.on()) });
  const show = () => {
    const text = night.on() ? S.common.light : S.common.dark, icon = night.on() ? "☀️" : "🌙";
    button.title = text;
    button.setAttribute("aria-label", text);
    button.replaceChildren(short ? icon : `${icon} ${text}`);
  };
  addEventListener("night", show);
  show();
  return button;
}

export const art = (game) => el("img.art", { src: game.art, alt: "" });

/** For how many players: a picture of people and the numbers, such as 2+ or 3–8. */
export function playersMark({ players }) {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  icon.setAttribute("viewBox", "0 0 24 20");
  path.setAttribute("d", "M8 9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4 0-7 2.200-7 5.500V19h14v-2.500C15 13.200 12 11 8 11Zm8.500-2a3.500 3.500 0 1 0-2.600-5.800 6 6 0 0 1-.4 5C14.300 8.700 15.400 9 16.500 9Zm-.9 2.100c1.500 1.300 2.400 3.100 2.400 5.400V19h5v-2.500c0-3.200-3-5.500-7.400-5.400Z");
  icon.append(path);
  return el("span.note.players", { role: "img", "aria-label": S.common.players(players) }, icon, el("bdi", { dir: "ltr" }, players));
}

/** How to play, in three or four short steps with a picture each. A game without them shows its rules. */
export const stepsList = ({ steps, rules }) => (steps
  ? el("ol.steps", steps.map(([icon, text]) => el("li", el("b", { "aria-hidden": "true" }, icon), el("span", text)))) : el("p", rules));

/** The same in a window, for whoever forgot in the middle of a game. `more(close)` gives what else stands in it. */
export function showSteps(game, more = () => []) {
  const box = el("dialog.howBox", { "data-tv": true, onclose: () => box.remove() }, // the leader's phone doesn't press this
    el("h3", S.common.how), stepsList(game), more(() => box.close()), el("button.go.wide", { onclick: () => box.close() }, S.common.gotIt));
  document.body.append(box);
  if (box.showModal) box.showModal(); else box.setAttribute("open", "");
}

/** One design for every card, in the game's own colour: the one it has on the wheel. */
export const cardLook = (game) => ({ "data-theme": game.id, style: `--game:${game.wheel ? game.wheel.card || game.wheel.color : "#1d6f78"}` });

/** The name on a card in a list: all in one size and on one line, so a long name has a shorter one. */
export const cardName = (game) => (game.wheel && game.wheel.name) || game.name;

/** The inside of a game's card: picture, name, one line, number of players. */
export const cardFace = (game) => [
  art(game),
  el("span.cardTitle", cardName(game)),
  el("span.cardText", game.tagline),
  playersMark(game),
];
