// The secret game inside the other games. party.js puts this file into their engine/ folder.
// The host turns it on or off, on the big screen or on the leader's phone, at any time. While it
// is on, every phone in the room has the eyes button. That opens the secret game's own page in a
// frame over the game, so nothing here knows any secret.
import { el } from "./ui.js";

const NAME = "لاطيلك صاحيلك";
const EYES = '<svg viewBox="0 0 60 34" aria-hidden="true"><g fill="#fff" stroke="#1c1020" stroke-width="4"><circle cx="17" cy="17" r="14.5"/><circle cx="43" cy="17" r="14.5"/></g><g fill="#1c1020"><circle cx="22" cy="18" r="6"/><circle cx="48" cy="18" r="6"/></g></svg>';
const withEyes = (button) => { button.insertAdjacentHTML("afterbegin", EYES); return button; };

// ---------- the phones ----------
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

/** The big screen says which secret game goes with this room, or "" for none. */
export function huntIs(id) {
  id = /^[a-z2-9]{20}$/.test(id) ? id : "";
  if (id === house) return;
  house = id;
  news = false;
  if (sheet) sheet.remove();
  sheet = frame = null;
  if (house) {
    frame = el("iframe", { src: `../h?in#${house}`, title: NAME });
    sheet = el("div.eyesSheet", { onclick: (e) => { if (e.target === sheet) open(false); } }, frame);
    document.body.append(sheet);
  }
  show();
}
addEventListener("message", (e) => {
  if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin || !e.data) return;
  if (e.data.hunt === "close") open(false);
  if (e.data.hunt === "state") { news = !!e.data.news; show(); }
});

/** For the top row of a phone. It is hidden while the secret game is off. */
export function eyesButton() {
  button = withEyes(el("button.eyes", { "aria-label": NAME, onclick: () => open(true) }));
  show();
  return button;
}

// ---------- the switch ----------
/** set(on): true, false, or null where there is nothing to switch. */
export function huntSwitch(turn) {
  const node = withEyes(el("button.huntSwitch", { role: "switch", "data-tv": true, hidden: true, onclick: () => turn(node.getAttribute("aria-checked") !== "true") }, el("b", NAME), el("i")));
  node.set = (on) => { node.hidden = typeof on !== "boolean"; node.setAttribute("aria-checked", String(!!on)); };
  return node;
}

/**
 * The big screen's side. `room` is told to the secret game, so that its printed code leads into the room too.
 * `changed(id)` runs when it is turned on or off, with what the phones need: see huntIs.
 */
export function tellRoom(room, changed, failed) {
  const read = () => { try { return JSON.parse(localStorage.getItem("hunt-house")); } catch (e) { return null; } };
  const choice = new URLSearchParams(location.search).get("hunt"); // from the two buttons on the secret game's page
  if (choice) {
    sessionStorage.setItem("hunt-with", choice);
    history.replaceState(null, "", location.pathname + location.hash); // after a reload, the switch counts
  }
  let mine = read(), on = !!mine && sessionStorage.getItem("hunt-with") === "1";
  let ws = null, again = 0, fails = 0, fresh = false, busy = false;

  async function connect() {
    const { PLANS } = await import("../../common.js");
    if (!on || ws) return;
    const line = ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/api/${mine.id}/line`);
    const send = (m) => { if (line.readyState === 1) line.send(JSON.stringify(m)); };
    const beat = setInterval(() => { if (line.readyState === 1) line.send("hb"); }, 30000);
    line.onopen = () => { fails = 0; send({ t: "screen", o: mine.owner, r: room }); };
    line.onmessage = ({ data }) => {
      let m = null;
      try { m = JSON.parse(data); } catch (e) { return; } // "hb"
      if (m.t !== "view") return;
      if (!m.v.plan) send({ t: "plan", p: { ...PLANS[1], tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
      if (fresh && m.v.s === "end") send({ t: "new" }); // turned on again after the last one ended
      fresh = false;
    };
    line.onclose = () => {
      clearInterval(beat);
      if (ws !== line) return;
      ws = null;
      if (on) again = setTimeout(connect, Math.min(1000 * 2 ** fails++, 15000));
    };
  }

  async function turn(yes) {
    if (yes === on || busy) return;
    if (yes && !mine) {
      busy = true;
      try { mine = await (await import("../../common.js")).makeHouse(); } catch (e) { failed("لم يعمل. تأكدوا من الإنترنت وجرّبوا مرة ثانية."); return; } finally { busy = false; }
    }
    on = yes;
    sessionStorage.setItem("hunt-with", on ? "1" : "0");
    clearTimeout(again);
    const old = ws;
    ws = null;
    if (old) old.close();
    if (on) { fresh = true; connect(); }
    button.set(on);
    changed(id());
  }
  const id = () => (on ? mine.id : "");
  const button = huntSwitch(turn);
  button.set(on);
  if (on) connect();
  return { button, turn, id, on: () => on };
}
