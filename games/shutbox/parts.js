// أغلق الصندوق (Shut the Box) - pieces drawn on both the big screen and the phone.
import { el } from "../../engine/ui.js";

export const TILES = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// Which of the nine spots on a die are filled, counted row by row.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

/** One die in the player's colour. Without a value it shows no spots. */
export function die(value, color) {
  const spots = PIPS[value] || [];
  return el("span.die", { style: `--player:${color}`, role: "img", "aria-label": value ? String(value) : "؟" },
    TILES.map((_, i) => el(spots.includes(i) ? "i.pip" : "i")));
}

/** A player's box: numbers still standing, and the ones already shut. */
export function box(open, color) {
  return el("div.box", { style: `--player:${color}` },
    TILES.map((n) => el(open.includes(n) ? "span.tile" : "span.tile.shut", String(n))));
}
