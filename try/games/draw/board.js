// ارسم وخمّن - the board: a street that winds through the neighbourhood.
// squareKind() says where the obstacles are; the rules for them are in rules.js.
import strings from "../../strings.js";
import { COLORS, ORDER } from "./deck.js";

const S = strings.draw;

// ---------- the squares ----------

const BACK = [8, 21, 33, 44];                      // step back one, onto a hard word
const CHALLENGE = [4, 12, 17, 25, 29, 37, 41, 47]; // a random challenge from fun.js

/** "start", "finish", "back", "hard", "challenge" or "" for an ordinary square. */
export function squareKind(i, length) {
  if (i === 0) return "start";
  if (i === length - 1) return "finish";
  if (i >= length - 2) return "";
  if (BACK.includes(i)) return "back";
  if (BACK.includes(i + 1)) return "hard";
  return CHALLENGE.includes(i) ? "challenge" : "";
}
export const squareColor = (i, length) => (i === length - 1 ? "m" : ORDER[(i * 2 + Math.floor(i / 5)) % 5]);

const ICONS = { back: "↩\uFE0E", hard: "🔥", challenge: "🎲" };

// ---------- the road ----------

const WIDTH = 1000, HEIGHT = 620;
const LEFT = 136, RIGHT = 864, TOP = 84, GAP = 149, ROWS = 4;
const ROAD = 90;
const wave = (side) => 15 * Math.sin(Math.PI * side) * Math.sin(4 * Math.PI * side);

/** Points along the middle of the road, close together: [{x, y, at: distance from the start}]. */
function trace() {
  const points = [];
  const add = (x, y) => {
    const last = points[points.length - 1];
    points.push({ x, y, at: last ? last.at + Math.hypot(x - last.x, y - last.y) : 0 });
  };
  for (let row = 0; row < ROWS; row++) {
    const y = TOP + row * GAP, leftwards = row % 2 === 0; // it starts at the top right, like Arabic text
    for (let i = 0; i <= 100; i++) {
      const t = i / 100, side = leftwards ? 1 - t : t;
      add(LEFT + (RIGHT - LEFT) * side, y + wave(side));
    }
    if (row === ROWS - 1) break;
    for (let i = 1; i < 40; i++) { // the bend down to the next row
      const a = (Math.PI * i) / 40, r = GAP / 2;
      add((leftwards ? LEFT - r * Math.sin(a) : RIGHT + r * Math.sin(a)), y + r - r * Math.cos(a));
    }
  }
  return points;
}
const road = trace();
const total = road[road.length - 1].at;

/** Where the road is after this distance, and which way it goes (degrees). */
function along(distance) {
  const i = Math.min(road.length - 1, Math.max(1, road.findIndex((p) => p.at >= distance)));
  const a = road[i - 1], b = road[i], part = (distance - a.at) / (b.at - a.at);
  return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
}

// ---------- drawing it ----------

function svg(tag, attributes, ...kids) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  node.append(...kids.flat(Infinity));
  return node;
}
const write = (x, y, size, text, spec = "") => svg("text", { x, y, "font-size": size, class: spec }, text);

// The neighbourhood, in the places the road leaves free: [picture, x, size] for
// each strip between two rows. The big ones stand where the road doesn't bend.
const SCENERY = [
  [["🏠", 950, 66], ["🌴", 872, 36], ["🐈", 700, 34], ["🌳", 525, 36], ["☕", 345, 32]],
  [["🏡", 50, 66], ["🌳", 130, 36], ["🐓", 320, 34], ["🌷", 490, 32], ["🚲", 690, 34]],
  [["🕌", 950, 64], ["🌴", 872, 36], ["🐑", 650, 34], ["🌳", 440, 36], ["🍉", 260, 32]],
];
const scenery = () => SCENERY.map((strip, row) => strip.map(([picture, x, size]) => {
  const side = Math.min(1, Math.max(0, (x - LEFT) / (RIGHT - LEFT)));
  return write(x, TOP + (row + 0.5) * GAP + wave(side), size, picture, "icon");
}));

/** The whole board with everyone on it. `teams` is [{name, color, pos}]. */
export function drawBoard({ teams, turn, length }) {
  const step = total / (length - 1);
  const size = Math.min(84, step * 0.86), half = size / 2;
  const line = road.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  const squares = Array.from({ length }, (_, i) => {
    const { x, y, angle } = along(i * step), kind = squareKind(i, length);
    const fill = { start: "#fff", finish: "url(#checks)", back: "#14123a" }[kind] || COLORS[squareColor(i, length)];
    const here = teams.some((t) => t.pos === i);
    return svg("g", { class: `square ${kind}` },
      svg("rect", { x: -half, y: -half, width: size, height: size, rx: size * 0.2, fill, transform: `translate(${x} ${y}) rotate(${angle})` }),
      kind === "start" ? "" : kind === "finish"
        ? [svg("rect", { class: "sign", x: x - 41, y: y - 17, width: 82, height: 34, rx: 10 }), write(x, y, 25, S[kind], "signText")]
        : [write(x, y - (ICONS[kind] ? size * 0.3 : here ? size * 0.28 : 0), size * (ICONS[kind] || here ? 0.25 : 0.36), String(i), "number"),
          ICONS[kind] ? write(x, y + size * 0.13, size * 0.46, ICONS[kind], kind === "back" ? "" : "icon") : ""]);
  });

  // Small arrows between the squares show the way.
  const gap = step - size;
  const arrows = Array.from({ length: length - 1 }, (_, i) => {
    const { x, y, angle } = along((i + 0.5) * step), a = Math.min(7, gap * 0.42);
    return svg("path", { class: "way", d: `M${-a} ${-a * 1.6}L${a} 0L${-a} ${a * 1.6}Z`, transform: `translate(${x} ${y}) rotate(${angle})` });
  });

  const pieces = teams.map((t, i) => {
    const same = teams.map((o, j) => j).filter((j) => teams[j].pos === t.pos);
    const columns = Math.ceil(Math.sqrt(same.length)), rows = Math.ceil(same.length / columns);
    const n = same.indexOf(i), cell = Math.min(size * 0.5, (size * 0.98) / columns), p = along(t.pos * step);
    const x = p.x + ((n % columns) - (columns - 1) / 2) * cell;
    const y = p.y + size * 0.1 + (Math.floor(n / columns) - (rows - 1) / 2) * cell;
    const r = cell * 0.44;
    // A pawn: a round head on a body.
    return { now: i === turn, node: svg("g", { class: i === turn ? "pawn now" : "pawn" },
      svg("title", {}, t.name),
      svg("path", { d: `M${x - r} ${y + r}Q${x - r * 0.5} ${y} ${x} ${y - r * 0.2}Q${x + r * 0.5} ${y} ${x + r} ${y + r}Z`, fill: t.color }),
      svg("circle", { cx: x, cy: y - r * 0.45, r: r * 0.62, fill: t.color })) };
  }).sort((a, b) => a.now - b.now); // whoever is playing stands in front

  const checks = svg("pattern", { id: "checks", width: 24, height: 24, patternUnits: "userSpaceOnUse" },
    svg("rect", { width: 24, height: 24, fill: "#fff" }), svg("path", { d: "M0 0h12v12H0zM12 12h12v12H12z", fill: "#14123a" }));

  return svg("svg", { class: "board", viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: "img", "aria-label": S.board },
    svg("defs", {}, checks),
    scenery(),
    write(958, TOP + 3 * GAP + 10, 58, "🏆", "icon"),
    svg("polyline", { class: "kerb", points: line, "stroke-width": ROAD + 12 }),
    svg("polyline", { class: "road", points: line, "stroke-width": ROAD }),
    svg("rect", { class: "flag", x: 914, y: TOP - 22, width: 84, height: 40, rx: 10 }),
    write(956, TOP - 1, 25, S.start, "flagText"),
    arrows, squares, pieces.map((p) => p.node));
}

export { ICONS };
