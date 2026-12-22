// إيقاع الزيتون - the phone: one big button, because eyes should be on the big screen.
// It sends when the finger came down, on the big screen's clock.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { NEAR, PERFECT, loadSounds, makeSound } from "./grove.js";

const S = strings.zaytoun;
const PINGS = 8, PING_EVERY = 130; // ms

let view = null, api = null;
let drawn = "";      // what is on screen

// ---------- the big screen's clock ----------
// Ask "what time is it?" a few times, and believe the fastest answer.
let ahead = null, best = Infinity; // ms that the big screen's clock is ahead of ours
let asked = new Set(), syncedFor = "";

function sync(reason) {
  if (reason === syncedFor) return;
  syncedFor = reason;
  best = Infinity;
  asked = new Set();
  for (let i = 0; i < PINGS; i++) setTimeout(() => { const a = performance.now(); asked.add(a); api.send({ t: "ping", a }); }, i * PING_EVERY);
}
function answered([a, theirs]) {
  if (!asked.delete(a)) return;
  const now = performance.now();
  if (now - a < best) { best = now - a; ahead = theirs - (a + now) / 2; }
}

// ---------- sound: only when the big screen's would come too late ----------
let context = null, sound = null, loading = false;

/** Browsers only allow sound after a tap, so this runs in one. */
function wake() {
  try {
    context = context || new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === "suspended") context.resume().catch(() => {});
  } catch (e) { /* the big screen plays the notes, then */ }
}
async function prepare() {
  if (!context || sound || loading) return;
  loading = true;
  try { sound = makeSound(context, await loadSounds(context)); } catch (e) { /* the same */ }
  loading = false;
}

let picked = { tree: "", notes: new Set() };
/** Plays what this tap sounds like. Returns whether it did. */
function playTap(at) {
  if (!view.own || !view.notes || !sound || context.state !== "running") return false;
  const tree = `${view.id} ${view.at}`;
  if (picked.tree !== tree) picked = { tree, notes: new Set() };
  let near = null;
  view.notes.forEach(([hit], i) => { if (!picked.notes.has(i) && (near === null || Math.abs(at - hit) < Math.abs(at - view.notes[near][0]))) near = i; });
  const off = near === null ? Infinity : Math.abs(at - view.notes[near][0]) / 1000, now = context.currentTime;
  if (off <= NEAR) {
    picked.notes.add(near);
    sound[off <= PERFECT ? "pick" : "squash"](view.notes[near][1], now);
  } else if (at > view.notes[0][0] - 420) sound.empty(now);
  return true;
}

// ---------- the button ----------

function press(e) {
  e.preventDefault();
  wake();
  const now = performance.now(), stamp = e.timeStamp;
  if (ahead === null || !view || view.paused) return;
  const at = (Math.abs(now - stamp) < 500 ? stamp : now) + ahead;
  const own = view.phase === "song" && playTap(at);
  api.send({ t: "tap", id: view.id, at, own });
  if (navigator.vibrate) navigator.vibrate(15);
  const button = e.currentTarget;
  button.classList.add("hit");
  setTimeout(() => button.classList.remove("hit"), 90);
}

function bigButton(text) {
  const button = el("button.go.ztPick", { "data-main": true }, text);
  button.addEventListener("pointerdown", press);
  button.addEventListener("contextmenu", (e) => e.preventDefault());
  return button;
}

const say = (title, text) => [el("h2", title), text && el("p.lead", text)];
const names = (parts) => parts.map((t) => el("bdi", t));

function screen(v) {
  if (v.paused) return say(S.paused);
  switch (v.phase) {
    case "beats": return [bigButton(S.tap), el("p.lead", v.loading ? S.loading : S.listen)];
    case "song":
      if (v.turn === "now") return [el("h2.ztYou", S.yourTurn), bigButton(S.pick), el("p.lead", S.look)];
      if (v.turn === "next") return [el("h2", S.youNext), el("p.lead", S.ready), el("p", names(S.turnNow(v.who)))];
      return say(names(S.turnNow(v.who)), v.turn === "done" ? S.done : S.wait);
    case "final": return [el("h2", S.place(v.rank, v.total)), el("p.ztScore", `${v.score}%`),
      el("div.nums", Object.keys(S.counts).map((k) => el("span", el("b", String(v.counts[k])), S.counts[k])))];
    default: return say(strings.zaytoun.card.name, S.soon);
  }
}

export default {
  playerView(v, side) {
    view = v;
    api = side;
    if (v.pong) answered(v.pong);
    // At the start, and again just before each turn: a phone's clock may stop while it sleeps.
    if (!syncedFor.startsWith(v.id)) sync(v.id);
    if (v.turn === "next") sync(`${v.id} ${v.at}`);
    if (v.own) prepare();
    const key = JSON.stringify([v.id, v.phase, v.paused, v.loading, v.turn, v.who, v.rank, v.score]);
    if (key === drawn && side.root.firstChild) return; // a new button would lose a tap
    drawn = key;
    side.root.replaceChildren(el(`div.ztPhone${v.turn === "now" ? ".now" : ""}`, el("div.panel.center", screen(v))));
  },
};
