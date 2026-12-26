// Each game has its own look. See the top of style.css for how a theme works.
import games from "../games/index.js";
import { el } from "./ui.js";

export const findGame = (id) => games.find((g) => g.id === id);

/** Dresses the whole page for a game, or for the lobby when there is none. */
export function setTheme(game) {
  const root = document.documentElement;
  root.dataset.theme = game ? game.id : "lobby";
  const color = getComputedStyle(root).getPropertyValue("--bg").trim();
  document.querySelector("meta[name=theme-color]").content = color; // the phone's own top bar
}

export const art = (game) => el("img.art", { src: game.art, alt: "" });

/** The inside of a game's card: picture, name, one line, number of players. */
export const cardFace = (game) => [
  art(game),
  el("span.cardTitle", game.name),
  el("span.cardText", game.tagline),
  el("span.note", game.players),
];
