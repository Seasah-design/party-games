// ارسم وخمّن - the board: a snail. The way starts inside its shell, winds out and ends at its head.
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

// ---------- the way through the snail ----------

const WIDTH = 1000, HEIGHT = 620;
const SHELL = { x: 610, y: 288 }, INNER = 34, TURN = 88, TURNS = 2.5; // TURN: how far apart two rounds are
const OUTER = INNER + TURN * TURNS;
const GROUND = SHELL.y + OUTER; // where the way leaves the shell and goes on to the head
const HEAD = { x: 142, y: 292 };
const ROUNDS = TURNS * 90; // points on the way inside the shell
const SIZE = 66; // of a square, at most

/** Points along the middle of the way, close together: [{x, y, at: distance from the start}]. */
function trace() {
  const points = [];
  const add = (x, y) => {
    const last = points[points.length - 1];
    points.push({ x, y, at: last ? last.at + Math.hypot(x - last.x, y - last.y) : 0 });
  };
  for (let i = 0; i <= ROUNDS; i++) { // it ends at the bottom of the shell, going left
    const part = i / ROUNDS, a = Math.PI / 2 + (part - 1) * TURNS * 2 * Math.PI, r = INNER + part * TURN * TURNS;
    add(SHELL.x + r * Math.cos(a), SHELL.y + r * Math.sin(a));
  }
  const bend = 125;
  for (let x = SHELL.x - 10; x > HEAD.x + bend; x -= 10) add(x, GROUND);
  for (let i = 0; i <= 30; i++) {
    const a = (Math.PI / 2) * (1 + i / 30);
    add(HEAD.x + bend + bend * Math.cos(a), GROUND - bend + bend * Math.sin(a));
  }
  for (let y = GROUND - bend - 5; y >= HEAD.y; y -= 5) add(HEAD.x, y);
  return points;
}
const road = trace();
const total = road[road.length - 1].at;

/** Where the way is after this distance, and which way it goes (degrees). */
function along(distance) {
  const found = road.findIndex((p) => p.at >= distance), i = found < 0 ? road.length - 1 : Math.max(1, found);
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

/** The snail itself, behind the squares. */
function snail() {
  const { x, y } = HEAD, floor = GROUND + 46;
  // The edge of the shell runs halfway between two rounds of the way.
  const edge = road.slice(0, ROUNDS + 1).map((p) => {
    const away = Math.hypot(p.x - SHELL.x, p.y - SHELL.y), more = (away + TURN / 2) / away;
    return `${(SHELL.x + (p.x - SHELL.x) * more).toFixed(1)},${(SHELL.y + (p.y - SHELL.y) * more).toFixed(1)}`;
  });
  const eye = (ex, ey, bx) => [
    svg("path", { class: "stalk", d: `M${bx} ${y - 60}Q${bx} ${ey + 40} ${ex} ${ey}` }),
    svg("circle", { class: "eye", cx: ex, cy: ey, r: 24 }), svg("circle", { class: "pupil", cx: ex - 6, cy: ey + 2, r: 11 })];
  return svg("g", { class: "snail" },
    eye(x - 48, y - 176, x - 22), eye(x + 54, y - 186, x + 26),
    svg("path", { class: "body", d: `M${x - 62} ${y - 20}C${x - 62} ${y - 112} ${x + 66} ${y - 112} ${x + 62} ${y - 20}L${x + 62} ${GROUND - 125}Q${x + 64} ${GROUND - 50} ${x + 130} ${GROUND - 50}L860 ${GROUND - 50}Q940 ${GROUND - 30} 985 ${floor}L${x + 110} ${floor}Q${x - 62} ${floor} ${x - 62} ${GROUND - 130}Z` }),
    svg("path", { class: "smile", d: `M${x - 34} ${y - 62}Q${x - 18} ${y - 46} ${x} ${y - 58}` }),
    svg("polygon", { class: "shell", points: edge.slice(-91).join(" ") }),
    svg("polyline", { class: "groove", points: edge.join(" ") }));
}

/** A calmer version of a colour, so that the pieces stand out. */
const soft = (color) => `#${[1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * 0.74 + 235 * 0.26).toString(16).padStart(2, "0")).join("")}`;

/** The whole board with everyone on it. `teams` is [{name, color, pos}]. */
export function drawBoard({ teams, turn, length }) {
  const step = total / (length - 1);
  const size = Math.min(SIZE, step * 0.86);

  const squares = Array.from({ length }, (_, i) => {
    const { x, y, angle } = along(i * step), kind = squareKind(i, length);
    const s = kind === "start" ? size * 0.8 : size; // it is tight in the middle of the shell
    const fill = { start: "#fff", finish: "url(#checks)", back: "#14123a" }[kind] || soft(COLORS[squareColor(i, length)]);
    const taken = teams.some((team) => team.pos === i);
    return svg("g", { class: `square ${kind}` },
      svg("rect", { x: -s / 2, y: -s / 2, width: s, height: s, rx: s * 0.3, fill, transform: `translate(${x} ${y}) rotate(${angle})` }),
      taken ? "" : kind === "start" ? write(x, y, size * 0.4, "▶\uFE0E") : ICONS[kind] ? write(x, y, size * 0.52, ICONS[kind], kind === "back" ? "" : "icon")
        : i % 5 === 0 && kind !== "finish" ? write(x, y, size * 0.44, String(i), "number") : "");
  });

  const pieces = teams.map((t, i) => {
    const same = teams.map((o, j) => j).filter((j) => teams[j].pos === t.pos);
    const columns = Math.ceil(Math.sqrt(same.length)), rows = Math.ceil(same.length / columns);
    const n = same.indexOf(i), cell = Math.min(size * 0.86, 84 / columns), p = along(t.pos * step);
    const x = p.x + ((n % columns) - (columns - 1) / 2) * cell;
    const y = p.y + (Math.floor(n / columns) - (rows - 1) / 2) * cell;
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
    svg("defs", {}, checks), snail(), squares, pieces.map((p) => p.node));
}

export { ICONS };
