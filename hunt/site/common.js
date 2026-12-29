// Shared by the phone page and the big screen page of the hunt.
import S from "./words.js";

/** el("button.go", {onclick}, "text"): the same helper as in engine/ui.js. Text never becomes HTML. */
export function el(spec, props, ...kids) {
  if (props != null && (typeof props !== "object" || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  const [tag, ...classes] = spec.split(".");
  const node = document.createElement(tag);
  if (classes.length) node.className = classes.join(" ");
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k in node) node[k] = v; else node.setAttribute(k, v === true ? "" : v);
  }
  node.append(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  return node;
}

/** The logo. The name is always written next to it, so it says nothing to a screen reader. */
export const logo = () => el("img.logo", { src: "art.svg", alt: "" });

export const nameTag = (name) => el("b", el("bdi", name));

export function randomKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
}

const area = (kind) => { try { return window[kind]; } catch (e) { return null; } };
const box = (kind) => ({
  get(key) { try { return JSON.parse(area(kind).getItem(key)); } catch (e) { return null; } },
  set(key, value) { try { area(kind).setItem(key, JSON.stringify(value)); } catch (e) { /* private window */ } },
});
export const store = box("localStorage");
export const tab = box("sessionStorage");

export function ask(text) {
  return new Promise((resolve) => {
    const answer = (yes) => { dialog.remove(); resolve(yes); };
    const dialog = el("dialog", { onclose: () => answer(false) }, el("p", text), el("div.row",
      el("button.go", { onclick: () => answer(true) }, S.yes), el("button", { onclick: () => answer(false) }, S.no)));
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** A list of names to pick one from. Gives null when nothing was picked. */
export function pick(text, people) {
  return new Promise((resolve) => {
    const answer = (x) => { dialog.remove(); resolve(x); };
    const dialog = el("dialog", { onclose: () => answer(null) }, el("p", text),
      el("div.pick", people.map((x) => el("button", { onclick: () => answer(x) }, el("bdi", x.name)))),
      el("button.quiet.wide", { onclick: () => answer(null) }, S.back));
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** One line that says when it ends. In the last half hour it counts the minutes. */
export function clockLine() {
  const line = el("p.clock", { hidden: true });
  let v = null, ahead = 0;
  const show = () => {
    const now = Date.now() + ahead;
    line.hidden = !v || !v.end || v.s === "end" || v.s === "new" || v.end <= now;
    if (line.hidden) return;
    const clock = (t) => new Date(t - ahead).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const left = Math.ceil((v.end - now) / 60000);
    line.classList.toggle("soon", left <= 30);
    line.textContent = v.night > now ? S.time.night(clock(v.night)) : left <= 30 ? S.time.soon(left) : S.time.end(clock(v.end), left > 14 * 60);
  };
  setInterval(show, 10000);
  return { line, update(view) { v = view; if (view.now) ahead = view.now - Date.now(); show(); }, soon: () => !line.hidden && line.classList.contains("soon") };
}

/** The open line to the house. It comes back by itself, at once when the phone is unlocked. */
export function openLine(house, hello, { onView, onNo, onStatus }) {
  let ws = null, timer = 0, heard = 0, fails = 0;
  function connect() {
    clearTimeout(timer);
    timer = 0;
    if (ws) { ws.onclose = null; ws.close(); }
    const mine = ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/api/${house}/line`);
    heard = Date.now();
    mine.onopen = () => mine.send(JSON.stringify(hello));
    mine.onmessage = ({ data }) => {
      heard = Date.now();
      if (data === "hb") return;
      const m = JSON.parse(data);
      fails = 0;
      onStatus(true);
      if (m.t === "view") onView(m.v);
      if (m.t === "no") onNo(m.r);
    };
    mine.onclose = () => { ws = null; onStatus(false); timer = setTimeout(connect, Math.min(1000 * 2 ** fails++, 15000)); };
  }
  const wake = () => {
    if (document.visibilityState !== "visible") return;
    if (!ws || Date.now() - heard > 25000) connect();
    else if (ws.readyState === 1) ws.send("hb");
  };
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("online", wake);
  setInterval(() => { if (document.visibilityState === "visible") wake(); }, 10000);
  connect();
  return (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); else wake(); };
}

/** Who is here, who is still in, and the points. Before the start only the names. */
export function board(v) {
  const B = S.board, list = v.board || [];
  const hunting = list.filter((p) => p.in !== null); // the others only play the other games
  if (v.s === "wait") return el("section.board", el("h3", `${B.here}: ${hunting.length}`), el("div.names", hunting.map((p) => el("span.chip", el("bdi", p.name)))));
  const place = (p) => 1 + list.filter((x) => x.p > p.p).length;
  return el("section.board", el("h3", B.title), el("p.note", B.all), v.s !== "end" && el("p.left", B.left(list.filter((p) => p.in).length, hunting.length)),
    el("ol", list.map((p) => el(p.in !== false || v.s === "end" ? "li" : "li.gone",
      el("span.place", p.p ? ["🥇", "🥈", "🥉"][place(p) - 1] || String(place(p)) : ""),
      el("span.who", el("bdi", p.name), p.k && el("small.nick", p.k)), p.in === false && v.s !== "end" && el("small", B.out), el("b", String(p.p))))));
}

/** Who caught whom, for both pages. */
export function results(v) {
  const R = S.result;
  return el("section.panel.result",
    v.winners.length
      ? [el("p.lead", R.winner), el("p.winner", v.winners.map((n, i) => [i > 0 && "، ", nameTag(n)])), el("p.note", R.most(v.most))]
      : el("p.winner", R.none),
    v.board && v.board.some((p) => p.p) && board(v),
    v.log.length > 0 && el("table", el("thead", el("tr", el("th", R.hunter), el("th", R.victim), el("th", R.task))),
      el("tbody", v.log.map((l) => el("tr", el("td", nameTag(l.hunter)), el("td", nameTag(l.victim)), el("td", l.challenge))))),
    v.spots.length > 0 && el("table", el("thead", el("tr", el("th", R.awake), el("th", R.spotted), el("th", R.task))),
      el("tbody", v.spots.map((l) => el("tr", el("td", nameTag(l.by)), el("td", nameTag(l.hunter)), el("td", l.challenge))))),
    v.open.length > 0 && el("table", el("thead", el("tr", el("th", R.open), el("th", R.openVictim), el("th", R.task))),
      el("tbody", v.open.map((l) => el("tr", el("td", nameTag(l.hunter)), el("td", nameTag(l.victim)), el("td", l.challenge))))));
}

const CHARS = "abcdefghijkmnpqrstuvwxyz23456789"; // 32 of them, so that every one is equally likely

/** Makes the host's own code, once for this browser. */
export async function makeHouse() {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => CHARS[b % 32]).join("");
  const house = { id, owner: randomKey() };
  const answer = await fetch(`/api/${id}/create`, { method: "POST", body: house.owner });
  if (!answer.ok || !(await answer.json()).ok) throw new Error("create");
  store.set("hunt-house", house);
  return house;
}
