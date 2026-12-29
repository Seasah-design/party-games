// How the wheel, the ranking and the end of the evening look. What happens is in lobby.js, the counting in evening.js.
import S from "../strings.js";
import { art } from "./theme.js";
import { el } from "./ui.js";

const NS = "http://www.w3.org/2000/svg";
const R = 186, FLAT = 5; // up to this many games there is room to write the names across
const TURNS = 5;

function svg(tag, attrs, ...kids) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
}

/** The point at this angle, clockwise from the top. */
const at = (angle, r) => `${(r * Math.sin(angle)).toFixed(2)} ${(-r * Math.cos(angle)).toFixed(2)}`;

/** A name in one or two lines, whichever is shorter. */
function lines(name) {
  const words = name.split(" ");
  if (name.length <= 9 || words.length < 2) return [name];
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  return cuts.sort((a, b) => Math.max(a[0].length, a[1].length) - Math.max(b[0].length, b[1].length))[0];
}

/** The wheel with these games. `spin(index, ms)` turns it until that one is at the top. */
export function createWheel(games) {
  const step = (2 * Math.PI) / games.length;
  const flat = games.length <= FLAT;
  const slices = games.map((g, i) => {
    const mid = i * step, { color, ink = "#fff", name = g.name } = g.wheel;
    const shape = games.length === 1 ? svg("circle", { r: R })
      : svg("path", { d: `M0 0L${at(mid - step / 2, R)}A${R} ${R} 0 ${step > Math.PI ? 1 : 0} 1 ${at(mid + step / 2, R)}Z` });
    shape.setAttribute("fill", color);
    const text = lines(name), longest = Math.max(...text.map((t) => t.length));
    const size = flat ? 21 : Math.min(19, 150 / longest);
    const label = svg("g", { transform: flat ? "translate(0 -92)" : "translate(0 -73) rotate(90)", "font-size": size, fill: ink },
      ...text.map((t, n) => svg("text", { "text-anchor": "middle", direction: "rtl", y: (n - (text.length - 1) / 2) * size + size * 0.35 }, t)));
    const icon = flat ? 60 : 46;
    return svg("g", {}, shape, svg("g", { transform: `rotate(${(mid * 180) / Math.PI})` },
      svg("image", { href: g.art, x: -icon / 2, y: -R + 14, width: icon, height: icon }), label));
  });
  const disc = svg("g", { class: "wheelDisc" }, ...slices, svg("circle", { r: 24, class: "wheelHub" }));
  const node = svg("svg", { viewBox: "-196 -208 392 404", class: "wheel", role: "img", "aria-label": S.wheel.title },
    disc, svg("path", { d: "M-20 -206H20L0 -168Z", class: "wheelPin" }));
  const degrees = 360 / games.length;
  let now = degrees * 0.3;
  const turn = (deg) => { now = deg; disc.style.transform = `rotate(${deg}deg)`; };
  turn(now);
  return {
    node,
    /** Only when the wheel is on the page. Not a CSS transition: "reduce motion", often on in Windows, switches those off. */
    spin(index, ms) {
      const from = now;
      turn(360 * TURNS - degrees * (index + (Math.random() - 0.5) * 0.7));
      disc.animate([{ transform: `rotate(${from}deg)` }, { transform: `rotate(${now}deg)` }], { duration: ms, easing: "cubic-bezier(.12,.7,.15,1)" });
    },
  };
}

const MOST = 12; // more names don't fit beside the QR code; everyone sees their own place on their phone

/** What someone is called tonight. */
export const nickView = (nick) => S.evening.nicks[nick] && el("small.nick", S.evening.nicks[nick]);

/** The ranking of the evening. A phone shows everybody (`all`), and marks its own player. */
export function boardView(list, all = false) {
  return el(`div.board${all ? ".all" : `${list.length > 4 ? ".two" : ""}${list.length > 6 ? ".many" : ""}`}`, list.slice(0, all ? list.length : MOST).map((p) =>
    el(`div${p.place === 1 && p.p ? ".first" : ""}${p.here ? "" : ".off"}${p.mine ? ".mine" : ""}`,
      el("span.boardPlace", String(p.place)), el("span.who", el("bdi", p.name), nickView(p.nick)),
      p.gain > 0 && el("i", { dir: "ltr" }, `+${p.gain}`), el("b", String(p.p)))));
}

/** The games this group has tried, and how many there are. */
export const triedView = (tried, total) => el("div.tried", el("h3", S.wheel.tried(tried.length, total)),
  el("div.triedGames", tried.map((g) => el("span", { title: g.name }, art(g)))));

/** The winners of the evening. */
export function finaleView(list, games) {
  const top = list.filter((p) => p.place === 1), [first, second, third] = list;
  const names = top.length > 3 ? [S.evening.many(top.length)] : top.flatMap((p, i) => (i ? [S.evening.and, el("bdi", p.name)] : [el("bdi", p.name)]));
  return el("div.finale",
    el("h1", "🏆 ", S.evening.top, " ", names),
    el("p.lead", S.evening.played(games)),
    el("div.podium", [second, first, third].map((p) => p && p.p > 0 && el(`div.p${Math.min(p.place, 3)}`,
      el("strong", String(p.place)), el("bdi", p.name), nickView(p.nick), el("span", S.evening.points(p.p))))),
    el("div.chips.center", list.filter((p, i) => i > 2 || !p.p).slice(0, 17).map((p) => el("span.chip", el("bdi", p.name), ` ${p.p}`, p.nick && " ", nickView(p.nick)))));
}
