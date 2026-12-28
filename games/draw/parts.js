// ارسم وخمّن - pieces drawn on both the big screen and the phone.
import strings from "../../strings.js";
import { el, nameTag } from "../../engine/ui.js";
import { COLORS } from "./deck.js";

const S = strings.draw;
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const SPOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8];

export function dice(value, spinning) {
  return el(spinning ? "div.cube.spin" : "div.cube", { role: "img", "aria-label": spinning ? "" : String(value) },
    SPOTS.map((i) => el(PIPS[value].includes(i) ? "i.on" : "i")));
}

export const dot = (color) => el("i.dot", { style: `background:${color}` });

/** The colour of the square, the kind of word, and how hard it is. */
export const category = (cat, level, ...inside) => el("div.category", { style: `background:${COLORS[cat]}` },
  el("div.categoryName", S.categories[cat]),
  el("div.stars", { title: S.levels[level] }, "★".repeat(level) + "☆".repeat(3 - level), " ", el("small", S.levels[level])),
  inside);

/** What players far away guessed: [[name, guess]] */
export const saidNames = (list) => list.map(([name, guess]) => el("span", nameTag(name), ": ", el("bdi", guess)));

export const twistCard = (text) => text && el("div.twist", el("b", S.twist), " ", text, el("small", S.bonus));

/** A countdown that keeps itself up to date. now() is the host's clock. */
export function ring(end, time, cat, now) {
  const node = el("div.ring", { style: `--c:${COLORS[cat]}`, role: "timer" }, el("b"));
  const show = () => {
    const left = Math.max(0, (end - now()) / 1000);
    const seconds = Math.ceil(Math.min(left, time) - 0.02);
    node.style.setProperty("--p", Math.min(1, left / time));
    node.classList.toggle("low", seconds <= 10);
    node.firstChild.textContent = String(Math.max(0, seconds));
  };
  show();
  const timer = setInterval(() => {
    if (node.isConnected) show();
    else clearInterval(timer);
  }, 200);
  return node;
}
