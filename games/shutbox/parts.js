// أغلق الصندوق (Shut the Box) - the wooden box, on both the big screen and the phones.
// It stays on the page between updates, so that flaps can fall and dice can roll.
import { el } from "../../engine/ui.js";
import { TILES, diceCount } from "./rules.js";

export const ROLL_TIME = 1500; // ms the dice take to come to rest

// Which of the nine spots on a face are filled, counted row by row.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// How to turn the cube so that this number faces you: degrees around x and y. style.css places the faces to match.
const TURN = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };

const between = (min, max) => min + Math.random() * (max - min);
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function createDie() {
  const cube = el("div.sbCube", Object.keys(PIPS).map((n) =>
    el(`span.sbFace.sbF${n}`, TILES.map((_, i) => el(PIPS[n].includes(i) ? "i.on" : "i")))));
  return { node: el("div.sbDie", { role: "img" }, el("div.sbTilt", cube)), cube };
}

const place = (x, y, scale) => `translate(-50%, -50%) translate(${x}cqw, ${y}cqh) scale(${scale})`;
const turned = (z, x, y) => `rotateZ(${z}deg) rotateX(${x}deg) rotateY(${y}deg)`;

/** Puts a die somewhere on the felt; with `roll` it is thrown in, hits the back of the box and rolls to its place. */
function putDie(die, index, count, value, roll) {
  const x = count === 1 ? between(42, 58) : index ? between(62, 74) : between(26, 38);
  const y = between(46, 56), z = between(-28, 28), [fx, fy] = TURN[value];
  die.node.style.transform = place(x, y, 1);
  die.cube.style.transform = turned(z, fx, fy);
  if (!roll || still()) return;
  const from = between(35, 65), wall = (from + x) / 2 + between(-8, 8), side = index ? -1 : 1;
  const time = ROLL_TIME - 150 - index * 90;
  die.node.animate([
    { transform: place(from, 175, 1.7), easing: "ease-out" },
    { transform: place(wall, 22, 1), offset: 0.36, easing: "ease-out" },
    { transform: place((wall + x) / 2, 50, 1.3), offset: 0.55, easing: "ease-in" },
    { transform: place(x + 2 * side, y + 5, 1), offset: 0.76, easing: "ease-out" },
    { transform: place(x + side, y + 2, 1.07), offset: 0.85, easing: "ease-in" },
    { transform: place(x, y, 1) },
  ], { duration: time });
  die.cube.animate([
    { transform: turned(z - 200 * side, fx + 1080, fy + 720 * side) },
    { transform: turned(z, fx, fy) },
  ], { duration: time, easing: "cubic-bezier(.2, .55, .35, 1)" });
}

/**
 * The box. `onTap(number)` makes the flaps buttons.
 * update({key, open, dice, phase, stamp, lid}) draws the new situation:
 * `key` changes with every step, `stamp` is a text on the felt, and with `lid` (a list of lines) the lid falls shut.
 */
export function createBox(onTap) {
  const flaps = TILES.map((n) => el(onTap ? "button.sbFlap" : "span.sbFlap", onTap ? { type: "button", onclick: () => onTap(n) } : null,
    el("span.sbFront", String(n)), el("span.sbBack")));
  const dice = [createDie(), createDie()];
  const pit = el("div.sbPit", dice.map((d) => d.node));
  const stamp = el("div.sbStamp");
  const lid = el("div.sbLid");
  const node = el("div.sbBox", el("div.sbWood", el("div.sbRail", flaps), pit, stamp), lid);
  let last = null, seen = "";

  function update({ key, open, dice: values, phase, stamp: text, lid: lines }) {
    TILES.forEach((n, i) => flaps[i].classList.toggle("shut", !open.includes(n)));
    if (key !== last) {
      const waiting = phase === "roll";
      // Waiting for a throw: as many dice as will be rolled. Otherwise the dice that were rolled.
      const count = waiting ? diceCount(open) : values.length;
      dice.forEach((die, i) => {
        die.node.hidden = i >= count;
        if (i >= count) return;
        const value = values[i] || i + 3;
        const now = `${count} ${value}`;
        if (phase === "rolling" || !last || die.shows !== now) putDie(die, i, count, value, phase === "rolling");
        die.shows = now;
        die.node.setAttribute("aria-label", waiting ? "" : String(value));
      });
      pit.classList.toggle("ready", waiting);
      last = key;
    }
    const mark = text == null ? "" : text;
    if (mark !== seen) {
      stamp.replaceChildren(...(mark ? [el("b", { dir: "ltr" }, mark)] : []));
      seen = mark;
    }
    lid.classList.toggle("down", !!lines);
    if (lines) lid.replaceChildren(...lines);
  }

  return { node, flaps, update };
}
