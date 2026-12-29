// The secret game inside the other games. party.js puts this file into their engine/ folder.
// The host turns it on or off, on the big screen or on the leader's phone, at any time. While it
// is on, every phone in the room has the eyes button. That opens the secret game's own page in a
// frame over the game, so nothing here knows any secret.
import W from "./hunt-words.js";
import { huntLink, sender } from "./hunt-send.js";
import { ask, el } from "./ui.js";

const PLANS = { 1: { days: 1, end: "01:00" }, 2: { days: 2, end: "22:00", from: "02:00", to: "09:00" } }; // see src/time.js
const EYES = '<svg viewBox="0 0 60 34" aria-hidden="true"><g fill="#fff" stroke="#1c1020" stroke-width="4"><circle cx="17" cy="17" r="14.5"/><circle cx="43" cy="17" r="14.5"/></g><g fill="#1c1020"><circle cx="22" cy="18" r="6"/><circle cx="48" cy="18" r="6"/></g></svg>';
const withEyes = (button) => { button.insertAdjacentHTML("afterbegin", EYES); return button; };

// ---------- the phones ----------
let tellHost = null, me = 0; // which hunter this phone is, for the ranking of the evening
let house = "", news = false, sheet = null, frame = null, button = null;

function show() {
  if (!button) return;
  button.hidden = !house;
  button.classList.toggle("news", news);
}
function open(yes) {
  if (!sheet || yes === sheet.classList.contains("open")) return;
  sheet.classList.toggle("open", yes);
  frame.contentWindow.postMessage({ hunt: yes ? "open" : "close" }, location.origin);
  if (yes) frame.focus();
}

/** One of the secret game's pages, ready over this one. */
function sheetOver(page, id) {
  if (sheet) sheet.remove();
  frame = el("iframe", { src: `${page}#${id}`, title: W.title });
  sheet = el("div.eyesSheet", { onclick: (e) => { if (e.target === sheet) open(false); } }, frame);
  document.body.append(sheet);
}

/** The big screen says which secret game goes with this room, or "" for none. */
export function huntIs(id, tell) {
  tellHost = tell;
  id = /^[a-z2-9]{20}$/.test(id) ? id : "";
  if (id === house) { if (id && me && tell) tell(me); return; }
  house = id;
  me = 0;
  news = false;
  if (sheet) sheet.remove();
  sheet = frame = null;
  if (house) sheetOver("../h?in", house);
  show();
}
addEventListener("message", (e) => {
  if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin || !e.data) return;
  if (e.data.hunt === "close") open(false);
  if (e.data.hunt === "state") { news = !!e.data.news; show(); if (e.data.id && e.data.id !== me) { me = e.data.id; if (tellHost) tellHost(me); } }
});

/** For the top row of a phone. It is hidden while the secret game is off. */
export function eyesButton() {
  button = withEyes(el("button.eyes", { "aria-label": W.title, onclick: () => open(true) }));
  show();
  return button;
}

// ---------- the switch, on the big screen and on the leader's phone ----------
const inApp = / wv\)/.test(navigator.userAgent); // the Android app can neither print nor share: http makes it open the browser
const codeLink = (id) => new URL(`../code#${id}`, inApp ? location.href.replace(/^https:/, "http:") : location.href).href;

/**
 * The switch, and what belongs to it while it is on. `send` takes {v: on}, {p: how long}, {d: "start", "end", "new" or "board"} or {k: a person}.
 * set(state) takes state() of tellRoom, or null where there is nothing to switch.
 */
export function huntPanel(send, onScreen) {
  const T = W.panel, P = W.plan;
  let now = null, last = "";
  const toggle = withEyes(el("button.huntSwitch", { role: "switch", onclick: () => send({ v: !now.on }) }, el("b", W.title), el("i")));
  const inner = el("div.huntMore"), more = el("details", el("summary", T.more), inner);
  const board = el("button.huntBoard", { onclick: () => send({ d: "board" }) }); // opens on the big screen, for everybody
  const link = inApp ? el("a.button.go", { target: "_blank" }, W.link.button) // the page that opens has the same button
    : el("button.go", { onclick: sender(() => huntLink(now.id, "../"), W.link) }, W.link.button);
  const start = el("button.go", { onclick: () => sure(T.startAsk(now.people.length), { d: "start" })() });
  const node = el("div.huntPanel", { "data-tv": true, hidden: true }, toggle, el("div.huntGo", link, start), el("div.huntLine", more, board));
  document.addEventListener("click", (e) => { // a press anywhere else closes the options, but not one in a question they ask
    if (more.open && !e.composedPath().some((x) => x === more || x.localName === "dialog")) more.open = false;
  });
  const sure = (text, m) => async () => { if (await ask(text)) send(m); };

  function draw() {
    const { plan, s, people } = now;
    const field = (k, label) => el("label.field", label, " ", el("select", { onchange: (e) => send({ p: { ...plan, [k]: e.target.value } }) },
      now.choices[plan.days][k].map((o) => el("option", { value: o, selected: o === plan[k] }, o))));
    inner.replaceChildren(...[
      el("div.row", [1, 2].map((d) => el(plan.days === d ? "button.go" : "button", { "aria-pressed": String(plan.days === d), onclick: () => { if (plan.days !== d) send({ p: PLANS[d] }); } }, P.days[d]))),
      el("div.row", field("end", P.end[plan.days]), plan.days === 2 && [field("from", P.from), field("to", P.to)]),
      P.text[plan.days] && el("p.note", P.text[plan.days]),
      s !== "end" && people.length > 0 && el("p.note", T.here(people.length)),
      s !== "end" && people.length > 0 && el("div.chips", people.map((p) => el("button.chip", { onclick: sure(T.kickAsk(p.name), { k: p.id }) }, el("bdi", p.name), el("span.x", " ×")))),
      el("div.row", el("a.button", { href: codeLink(now.id), target: "_blank" }, T.code),
        s === "hunt" && el("button", { onclick: sure(T.endAsk, { d: "end" }) }, T.end),
        s === "end" && el("button", { onclick: sure(T.againAsk, { d: "new" }) }, T.again)),
    ].filter(Boolean));
  }
  node.set = (state) => {
    const json = JSON.stringify(state);
    if (json === last) return;
    last = json;
    now = state;
    node.hidden = !state;
    if (!state) return;
    toggle.setAttribute("aria-checked", String(state.on));
    more.hidden = !state.on || !state.plan;
    board.hidden = more.hidden || state.s === "empty";
    if (!board.hidden) {
      const left = (state.board || []).filter((p) => p.in).length;
      board.textContent = `${onScreen ? "🏆" : "📺"} ${state.s === "end" ? T.results : state.s === "wait" ? T.here(left) : W.board.left(left, state.board.filter((p) => p.in !== null).length)}`;
      board.classList.toggle("go", state.s === "end");
    }
    link.hidden = more.hidden || state.s === "end";
    start.hidden = more.hidden || !["empty", "wait"].includes(state.s);
    if (!start.hidden) {
      start.disabled = state.need > 0;
      start.textContent = T.start(state.people.length, state.need);
    }
    link.classList.toggle("go", start.hidden || start.disabled); // one yellow button: what to do next
    if (inApp && !more.hidden) link.href = codeLink(state.id);
    if (!more.hidden) draw();
  };
  return node;
}

/**
 * The big screen's side. `changed(id)` runs when something changed, with what the phones need: see huntIs.
 * `points` leads to the evening of engine/evening.js: {evening(), people(), ranking(), keep()}.
 */
export function tellRoom(room, changed, failed, points) {
  const read = () => { try { return JSON.parse(localStorage.getItem("hunt-house")); } catch (e) { return null; } };
  const KEY = "hunt-on"; // for this evening: this tab only
  if (new URLSearchParams(location.search).get("hunt") === "1") { // older versions of the Android app ask for it at the start
    if (sessionStorage.getItem(KEY) === null) setTimeout(() => turn(true));
    history.replaceState(null, "", location.pathname + location.hash);
  }
  let mine = read(), on = !!mine && sessionStorage.getItem(KEY) === "1";
  let ws = null, again = 0, fails = 0, fresh = false, busy = false, view = null;

  const say = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
  const setPlan = ({ days, end, from, to }) => say({ t: "plan", p: { days, end, from, to, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
  const id = () => (on ? mine.id : "");
  const state = () => ({ on, id: id(), ...(on && view && { s: view.s, need: view.need, board: view.board, plan: view.plan, choices: view.choices, people: view.players }) });
  const tell = () => { panel.set(state()); changed(id()); };

  function connect() {
    if (!on || ws) return;
    const line = ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/api/${mine.id}/line`);
    const beat = setInterval(() => { if (line.readyState === 1) line.send("hb"); }, 30000);
    line.onopen = () => { fails = 0; say({ t: "screen", o: mine.owner, r: room, b: 1 }); }; // the printed code now leads into this room
    line.onmessage = ({ data }) => {
      if (ws !== line || data === "hb") return;
      const m = JSON.parse(data);
      if (m.t !== "view") return;
      view = m.v;
      if (!view.plan) setPlan(PLANS[1]);
      if (fresh && view.s === "end") say({ t: "new" }); // turned on again after the last one ended
      fresh = false;
      sync();
      tell();
    };
    line.onclose = () => {
      clearInterval(beat);
      if (ws !== line) return;
      ws = null;
      sent = "";
      if (on) again = setTimeout(connect, Math.min(1000 * 2 ** fails++, 15000));
    };
  }

  // ---------- one ranking for the hunt and all other games ----------
  const hunters = new Map(); // the key of someone in this room -> who they are in the hunt, as their phone says
  let sent = "";
  /** The hunt's points go into the evening, and the evening's other points go to the hunt's own pages. */
  function sync() {
    if (!on || !view || !view.board) return;
    const people = points.people(), rows = view.board.filter((x) => x.id);
    const keyOf = (x) => ([...hunters].find(([, id]) => id === x.id) || [])[0]
      || (people.find((p) => p.name === x.name && !hunters.has(p.key)) || {}).key || `hunt:${view.start}:${x.id}`;
    const keys = new Map(rows.map((x) => [keyOf(x), x])), give = {}, out = [...keys].filter(([, x]) => x.in === false).map(([key]) => key);
    for (const [key, x] of keys) if (x.n) give[key] = x.n;
    const e = points.evening(), mine = !!e.hunt && e.hunt.start === view.start, old = mine ? e.hunt.give : {};
    if (JSON.stringify([old, mine ? e.hunt.out : []]) !== JSON.stringify([give, out])) {
      for (const [key, n] of Object.entries(old)) if (e.people[key]) e.people[key].p -= n;
      for (const [key, n] of Object.entries(give)) (e.people[key] = e.people[key] || { name: keys.get(key).name, p: 0 }).p += n;
      e.hunt = { start: view.start, give, out };
      e.at = Date.now();
      points.keep(); // comes back here
      return;
    }
    const list = points.ranking().map((x) => ({ ...(keys.has(x.key) ? { i: keys.get(x.key).id } : { n: x.name }), p: x.p - (give[x.key] || 0), k: x.nick })).filter((x) => x.p > 0 || (x.i && x.k));
    const m = JSON.stringify({ t: "scores", start: view.start, list });
    if (m !== sent && ws && ws.readyState === 1) { sent = m; ws.send(m); }
  }
  /** Someone's phone says which hunter it is. */
  function hunter(key, id) {
    if (!Number.isInteger(id) || hunters.get(key) === id) return;
    for (const [k, v] of hunters) if (v === id) hunters.delete(k);
    hunters.set(key, id);
    sync();
  }

  async function turn(yes) {
    if (yes === on || busy) return;
    if (yes && !mine) {
      busy = true;
      try { mine = await (await import("../../common.js")).makeHouse(); } catch (e) { failed(W.panel.failed); return; } finally { busy = false; }
    }
    on = yes;
    sessionStorage.setItem(KEY, on ? "1" : "0");
    clearTimeout(again);
    const old = ws;
    ws = view = null;
    if (old) old.close();
    if (on) { fresh = true; connect(); }
    tell();
  }

  /** What the panel sends, here or on the leader's phone. The service checks it again. */
  function use(m) {
    if ("v" in m) turn(!!m.v);
    if (m.p && typeof m.p === "object") setPlan(m.p);
    if (["start", "end", "new"].includes(m.d)) say({ t: m.d });
    if (m.k) say({ t: "kick", id: m.k });
    if (m.d === "board" && on && view) showBoard();
  }

  /** The leaderboard over whatever is on the big screen. Pressed again it goes away, and during a hunt also by itself. */
  let closing = 0;
  function showBoard() {
    clearTimeout(closing);
    if (sheet && sheet.classList.contains("open")) { open(false); return; }
    sheetOver("../results", mine.id);
    open(true);
    if (view.s !== "end") closing = setTimeout(() => open(false), 30000);
  }

  const panel = huntPanel(use, true);
  panel.set(state());
  if (on) connect();
  return { panel, use, id, state, sync, hunter };
}
