// The secret game inside the other games. party.js puts this file into their engine/ folder.
// It is the secret game's own page in a frame over the game, so nothing here knows any secret.
import { el } from "./ui.js";

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };

let sheet = null, frame = null, state = { on: false, news: false }, seen = -Infinity;
const buttons = new Set();

/** The secret game belongs to this evening only when the host started this very room with it. */
function together() {
  let here = null;
  try { here = JSON.parse(sessionStorage.getItem("party-active")); } catch (e) { /* no storage */ }
  if (state.on && here && here.code === state.room) seen = performance.now();
  return performance.now() - seen < 6000; // the laptop's line may drop for a moment
}
function show() {
  const on = together();
  if (!on) open(false);
  for (const b of buttons) {
    if (!b.isConnected && b.used) { buttons.delete(b); continue; }
    b.used = b.used || b.isConnected;
    b.hidden = !on;
    b.classList.toggle("news", state.news);
  }
}
function open(yes) {
  if (!sheet || yes === sheet.classList.contains("open")) return;
  sheet.classList.toggle("open", yes);
  frame.contentWindow.postMessage({ hunt: yes ? "open" : "close" }, location.origin);
  if (yes) frame.focus();
}

/** For the top row of a phone. It stays hidden when the games run without the secret game, and on a phone that is not in it. */
export function eyesButton() {
  const house = read("hunt-here");
  const button = el("button.eyes", { hidden: true, "aria-label": "لاطيلك صاحيلك", onclick: () => open(true) });
  button.innerHTML = '<svg viewBox="0 0 60 34" aria-hidden="true"><g fill="#fff" stroke="#1c1020" stroke-width="4"><circle cx="17" cy="17" r="14.5"/><circle cx="43" cy="17" r="14.5"/></g><g fill="#1c1020"><circle cx="22" cy="18" r="6"/><circle cx="48" cy="18" r="6"/></g></svg>';
  buttons.add(button);
  if (house && !sheet) {
    frame = el("iframe", { src: `../h?in#${house}`, title: "لاطيلك صاحيلك" });
    sheet = el("div.eyesSheet", { onclick: (e) => { if (e.target === sheet) open(false); } }, frame);
    document.body.append(sheet);
    addEventListener("message", (e) => {
      if (e.source !== frame.contentWindow || e.origin !== location.origin || !e.data) return;
      if (e.data.hunt === "close") open(false);
      if (e.data.hunt === "state") { state = e.data; show(); }
    });
    setInterval(show, 1000);
  }
  show();
  return button;
}

/** On the host's computer, only when the games were started together with the secret game: phones that scan the printed code are led into this room, for as long as this page is open. */
export function tellRoom(room) {
  const choice = new URLSearchParams(location.search).get("hunt"); // from the two buttons on the secret game's page
  if (choice) sessionStorage.setItem("hunt-with", choice);
  const mine = read("hunt-house");
  if (!mine || sessionStorage.getItem("hunt-with") !== "1") return;
  let fails = 0;
  (function connect() {
    const ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/api/${mine.id}/line`);
    const beat = setInterval(() => { if (ws.readyState === 1) ws.send("hb"); }, 30000);
    ws.onopen = () => { fails = 0; ws.send(JSON.stringify({ t: "screen", o: mine.owner, r: room })); };
    ws.onclose = () => { clearInterval(beat); setTimeout(connect, Math.min(1000 * 2 ** fails++, 15000)); };
  })();
}
