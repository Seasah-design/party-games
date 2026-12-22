// أغلق الصندوق (Shut the Box) - the wooden box: the big one on the big screen, a side per player,, and a player's own on the phone.
// The pieces stay on the page between updates, so that flaps can fall and dice can roll.
import { el } from "../../engine/ui.js";
import { TILES, diceCount } from "./rules.js";

export const ROLL_TIME = 1500; // ms the dice take to come to rest

// Which of the nine spots on a face are filled, counted row by row.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// How to turn the cube so that this number faces you: degrees around x and y. style.css places the faces to match.
const TURN = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };

const between = (min, max) => min + Math.random() * (max - min);
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- dice ----------

function createDie() {
  const cube = el("div.sbCube", Object.keys(PIPS).map((n) =>
    el(`span.sbFace.sbF${n}`, TILES.map((_, i) => el(PIPS[n].includes(i) ? "i.on" : "i")))));
  return { node: el("div.sbDie", { role: "img" }, el("div.sbTilt", cube)), cube, shows: null };
}

const place = (x, y, scale) => `translate(-50%, -50%) translate(${x}cqw, ${y}cqh) scale(${scale})`;
const turned = (z, x, y) => `rotateZ(${z}deg) rotateX(${x}deg) rotateY(${y}deg)`;

/** Where a throw from this direction comes in, and where it hits the opposite wall. Angles go clockwise: 0 is right, 90 is down. */
function path(angle) {
  const c = Math.cos(angle * Math.PI / 180), s = Math.sin(angle * Math.PI / 180);
  return { from: [50 + c * 95 + s * between(-15, 15), 50 + s * 125], wall: [50 - c * 40 + s * between(-14, 14), 50 - s * 28 + c * between(-14, 14)] };
}

/** Puts a die somewhere on the felt; with an angle `from` it is thrown in from there and rolls to its place. */
function putDie(die, index, count, value, from) {
  const x = count === 1 ? between(42, 58) : index ? between(62, 74) : between(26, 38);
  const y = between(46, 56), z = between(-28, 28), [fx, fy] = TURN[value];
  die.node.style.transform = place(x, y, 1);
  die.cube.style.transform = turned(z, fx, fy);
  if (from == null || still()) return;
  const way = path(from), spin = index ? -1 : 1;
  const time = ROLL_TIME - 150 - index * 90;
  die.node.animate([
    { transform: place(...way.from, 1.7), easing: "ease-out" },
    { transform: place(...way.wall, 1), offset: 0.36, easing: "ease-out" },
    { transform: place((way.wall[0] + x) / 2, 50, 1.3), offset: 0.55, easing: "ease-in" },
    { transform: place(x + 2 * spin, y + 5, 1), offset: 0.76, easing: "ease-out" },
    { transform: place(x + spin, y + 2, 1.07), offset: 0.85, easing: "ease-in" },
    { transform: place(x, y, 1) },
  ], { duration: time });
  die.cube.animate([
    { transform: turned(z - 200 * spin, fx + 1080, fy + 720 * spin) },
    { transform: turned(z, fx, fy) },
  ], { duration: time, easing: "cubic-bezier(.2, .55, .35, 1)" });
}

/**
 * The felt with the dice. update(key, phase, values, open, angle): `key` changes with every step.
 * In "roll" the dice wait for the throw, in "rolling" they are thrown from `angle`, otherwise they lie there.
 */
function createDice() {
  const dice = [createDie(), createDie()];
  const node = el("div.sbPit", dice.map((d) => d.node));
  let last = null;
  function update(key, phase, values, open, angle = 90) {
    if (key === last) return;
    last = key;
    const waiting = phase === "roll", rolling = phase === "rolling";
    const count = waiting ? diceCount(open) : values.length;
    dice.forEach((die, i) => {
      die.node.hidden = i >= count;
      if (i >= count) { die.shows = null; return; }
      const value = values[i] || i + 3, now = `${count} ${value}`;
      if (rolling || die.shows !== now) putDie(die, i, count, value, rolling ? angle : null);
      die.shows = now;
      die.node.setAttribute("aria-label", waiting ? "" : String(value));
    });
    node.classList.toggle("ready", waiting);
  }
  return { node, update };
}

/** For a phone that is waiting: only the dice as they fell, never the throw. */
export function createFelt() {
  const dice = createDice();
  return {
    node: el("div.sbFelt", dice.node),
    update: (key, phase, values) => dice.update(key, "still", phase === "rolling" ? [] : values),
  };
}

// ---------- flaps ----------

const createFlaps = (onTap) => TILES.map((n) =>
  el(onTap ? "button.sbFlap" : "span.sbFlap", onTap ? { type: "button", onclick: () => onTap(n) } : null,
    el("span.sbFront", el("span", String(n))), el("span.sbBack")));
const showOpen = (flaps, open) => flaps.forEach((flap, i) => flap.classList.toggle("shut", !open.includes(i + 1)));

/** A player's nine flaps as small shapes, for the list of players. */
export const miniFlaps = (open) => el("span.sbMini", { dir: "ltr", role: "img", "aria-label": String(open.length) },
  TILES.map((n) => el(open.includes(n) ? "i" : "i.shut")));

const setStamp = (stamp, on) => { if (stamp.hidden === on) stamp.hidden = !on; };

function setLid(lid, lines) {
  lid.classList.toggle("down", !!lines);
  if (lines) lid.replaceChildren(...lines);
}

/** Only the nine flaps, for a phone that is waiting. */
export function createRail() {
  const flaps = createFlaps();
  return { node: el("div.sbBox.sbOnly", el("div.sbWood", el("div.sbRail", flaps))), update: (open) => showOpen(flaps, open) };
}

const createStamp = () => el("div.sbStamp", { hidden: true, "aria-hidden": "true" }, el("b", "✕"));

/**
 * The player's own box, on the phone. `onTap(number)` makes the flaps buttons.
 * `stuck` puts a red cross on the felt, and with `lid` (a list of lines) the lid falls shut.
 */
export function createBox(onTap) {
  const flaps = createFlaps(onTap), dice = createDice(), stamp = createStamp(), lid = el("div.sbLid");
  return {
    flaps,
    node: el("div.sbBox", el("div.sbWood", el("div.sbRail", flaps), dice.node, stamp), lid),
    update({ key, open, dice: values, phase, lid: lines }) {
      showOpen(flaps, open);
      dice.update(key, phase, values, open);
      setStamp(stamp, phase === "stuck");
      setLid(lid, lines);
    },
  };
}

// ---------- the big box ----------

const ANGLES = { bottom: 90, left: 180, top: 270, right: 0 }; // clockwise, as the turns go around the table
const SIDES = Object.keys(ANGLES);
const SEATS = { 1: ["bottom"], 2: ["bottom", "top"], 3: ["right", "bottom", "left"], 4: SIDES };

/** Five players or more: a box with that many equal sides. All measures are in hundredths of its width. */
function polygon(n) {
  const step = (2 * Math.PI) / n, tan = Math.tan(step / 2);
  const corners = Array.from({ length: n }, (_, k) => {
    const a = Math.PI / 2 + (k + 0.5) * step;
    return [Math.cos(a) / Math.cos(step / 2), Math.sin(a) / Math.cos(step / 2)];
  });
  const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
  const left = Math.min(...xs), top = Math.min(...ys), unit = 100 / (Math.max(...xs) - left);
  const height = (Math.max(...ys) - top) * unit, x = -left * unit, y = -top * unit;
  const wall = unit - 2.6;                                  // from the middle to the frame
  const inner = (wall - 2.2) / (1 + (1.5 * 2 * tan) / 9);   // and to the hinges: flaps are 1.5 times as high as wide
  const width = 2 * inner * tan, deep = wall - inner, name = inner - (deep - 2.2) * 0.62 - 2.2;
  return {
    shape: 100 / height, x, y, wall, width, deep, name, room: 2 * name * tan,
    clip: (size) => `polygon(${corners.map(([a, b]) => `${(x + a * size).toFixed(2)}% ${(((y + b * size) / height) * 100).toFixed(2)}%`).join(", ")})`,
    outer: unit,
  };
}

/**
 * The box on the big screen, with a side per player: four sides for up to four players, then five, six, seven...
 * update({key, phase, dice, lid, seats: [{name, color, open, now, shut: text for the cover, or null}]}), always with `count` seats.
 */
export function createTable(count) {
  const dice = createDice(), stamp = createStamp(), lid = el("div.sbLid");
  const many = count > 4 ? polygon(count) : null;

  function createSeat(k) {
    const side = many ? null : SIDES[k];
    const angle = many ? 90 + (k * 360) / count : ANGLES[side], turn = angle + 90;
    const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180);
    const flaps = createFlaps(), cover = el("div.sbCover");
    // Numbers read from left to right on every side, or from top to bottom.
    const shown = c < -0.01 || (c < 0.01 && s < 0) ? [...flaps].reverse() : flaps;
    const rail = el("div.sbRail.sbSeat", shown, cover), plate = el("div.sbPlate");
    rail.style.setProperty("--turn", `${turn}deg`);
    cover.classList.toggle("flip", c < -0.01);
    if (many) {
      // The names stand upright, so on the left and right they need to come in further.
      const dx = Math.cos(angle * Math.PI / 180), dy = Math.sin(angle * Math.PI / 180), far = many.name - Math.abs(dx) * 5;
      plate.style.left = `${many.x + dx * far}cqw`;
      plate.style.top = `${many.y + dy * far}cqw`;
      plate.style.maxWidth = `${Math.abs(dx) < 0.6 ? Math.min(30, many.room) : 18}cqw`;
    } else { rail.classList.add(side); plate.classList.add(side); }
    return { side, angle, flaps, cover, rail, plate };
  }

  const all = Array.from({ length: many ? count : 4 }, (_, k) => createSeat(k));
  const seated = many ? all : SEATS[count].map((side) => all.find((x) => x.side === side));
  const node = el(many ? "div.sbTable.many" : "div.sbTable",
    many && el("div.sbShape", el("div.sbFrame"), el("div.sbFloor")),
    el("div.sbWood", all.map((x) => x.rail), all.map((x) => x.plate), dice.node, stamp), lid);
  if (many) {
    const set = (name, value) => node.style.setProperty(name, value);
    set("--shape", many.shape); set("--x", `${many.x}cqw`); set("--y", `${many.y}cqw`);
    set("--half", `${many.wall}cqw`); set("--wide", `${many.width}cqw`); set("--deep", `${many.deep}cqw`);
    set("--flap", `${many.deep - 2.2}cqw`); set("--digit", `${many.width / 9}cqw`);
    set("--room", `${many.name - 5}cqw`);
    set("--name", `${Math.max(2.2, Math.min(3.2, many.room / 7))}cqw`);
    node.querySelector(".sbFrame").style.clipPath = many.clip(many.outer);
    node.querySelector(".sbFloor").style.clipPath = many.clip(many.wall);
    lid.style.clipPath = many.clip(many.outer);
  }

  function update({ key, phase, dice: values, lid: lines, seats: list }) {
    let throwing = 90, open = TILES;
    for (const place of all) {
      const { flaps, cover, rail, plate } = place, seat = list[seated.indexOf(place)];
      for (const part of [rail, plate]) {
        part.classList.toggle("now", !!seat && seat.now);
        if (seat) part.style.setProperty("--c", seat.color);
      }
      plate.hidden = !seat;
      // A side where nobody sits is covered, and so is one that has been shut.
      cover.classList.toggle("down", !seat || !!seat.shut);
      cover.classList.toggle("gold", !!seat && !!seat.shut);
      cover.replaceChildren(...(seat && seat.shut ? [el("span", seat.shut)] : []));
      showOpen(flaps, seat ? seat.open : TILES);
      if (!seat) continue;
      plate.replaceChildren(el("bdi", seat.name));
      if (seat.now) { throwing = place.angle; open = seat.open; }
    }
    dice.update(key, phase, values, open, throwing);
    setStamp(stamp, phase === "stuck");
    setLid(lid, lines);
  }
  return { node, count, update };
}
