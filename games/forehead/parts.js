// مكتوب عالجبين - what the phone shows, in a room and with one phone for all: choosing, the forehead, the words after.
import strings from "../../strings.js";
import { el, store } from "../../engine/ui.js";
import * as sound from "./sound.js";
import { allowTilt, nods, upFrom } from "./tilt.js";

const S = strings.forehead;
const TOUCH = "party-forehead-touch"; // this phone plays with buttons, not by tilting
const FLASH = 600; // ms: how long "right" stays, at least

export const catName = (c) => `${c.icon} ${c.name || S.mix}`;
const vibrate = (pattern) => { if (navigator.vibrate) navigator.vibrate(pattern); };

/** The categories. The tap also wakes the sound and, on an iPhone, asks for the sensor. */
export function chooser(offer, onPick) {
  let busy = false;
  const touch = el("input", { type: "checkbox", checked: !!store.get(TOUCH), onchange: () => { store.set(TOUCH, touch.checked || null); how(); } });
  const lines = el("div.hbHow");
  const how = () => lines.replaceChildren(...(touch.checked ? S.howTouch : S.howTilt).map(([icon, text]) => el("p", el("b", icon), text)));
  how();
  return el("div.hbChoose",
    lines,
    el("h3", S.pick),
    el("div.hbCats", offer.map((c, i) => el("button.go", { "data-main": i === 0, onclick: async () => {
      if (busy) return;
      busy = true;
      sound.wake();
      if (!touch.checked) await allowTilt();
      onPick(c.id);
      setTimeout(() => { busy = false; }, 1500); // the message may have been lost
    } }, el("span", c.icon), c.name || S.mix))),
    el("label.hbTouch", touch, S.touch));
}

/**
 * The phone on the forehead: fills the screen, and turns the word by itself when the phone's screen is locked upright.
 * It runs on its own clock and list, so a slow network never holds up the game.
 * onMark(n, right) for every word; again for those that `sync` says did not arrive.
 */
export function forehead({ words, cat, marks, starts, ends, now, onMark }) {
  const done = [...marks];
  const nod = nods();
  let tilts = false, busy = false, lastSec = null, state = "";
  const clock = el("b.hbTime"), middle = el("div.hbMiddle");
  const button = (ok, text) => {
    const b = el(ok ? "button.hbYes" : "button.hbNo", { "data-main": ok }, text);
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); mark(ok); });
    b.addEventListener("click", (e) => { if (e.detail === 0) mark(ok); }); // keyboard
    return b;
  };
  const buttons = el("div.hbButtons", button(true, S.right), button(false, S.pass));
  const inner = el("div.hbInner", el("div.hbTop", el("span", catName(cat)), clock), middle, buttons);
  const node = el("div.hbPlay", inner);
  const running = () => now() >= starts && now() < ends;

  function mark(ok) {
    if (busy || !running() || done.length >= words.length) return;
    busy = true;
    done.push(ok);
    onMark(done.length - 1, ok);
    (ok ? sound.right : sound.pass)();
    vibrate(ok ? 120 : [40, 60, 40]);
    draw(ok ? "yes" : "no");
    setTimeout(() => { busy = false; draw(); }, FLASH);
  }

  function draw(flash) {
    const wait = now() < starts, last = now() >= ends;
    node.className = `hbPlay${flash ? ` ${flash}` : ""}`;
    buttons.hidden = tilts || wait || last;
    const word = words[done.length];
    const text = last ? S.timeUp : flash ? (flash === "yes" ? S.rightNow : S.passed) : wait ? String(Math.min(5, Math.ceil((starts - now()) / 1000))) : word || S.noMore;
    // On one line, or two for a few words: --n is about how many letters have to fit side by side.
    const parts = text.split(" "), n = parts.length > 1 ? Math.max(...parts.map((p) => p.length), Math.ceil(text.length / 2) + 1) : text.length;
    middle.replaceChildren(wait && !last ? el("p.hbPut", S.put) : "", el(parts.length > 1 ? "div.hbWord.two" : "div.hbWord", { style: `--n:${Math.max(4, n)}` }, text));
  }

  function turn(up) {
    if (Math.abs(up.z) > 0.5) return; // tilted, not turned
    const locked = innerHeight > innerWidth && Math.abs(up.x) > Math.abs(up.y);
    node.style.setProperty("--turn", up.x > 0 ? "90deg" : "-90deg");
    inner.classList.toggle("turned", locked);
  }

  function move(e) {
    if (!node.isConnected) { if (state) stop(); return; }
    const up = upFrom(e);
    if (!up || store.get(TOUCH)) return;
    if (!tilts) { tilts = true; draw(); }
    turn(up);
    if (!running()) { nod(up); return; }
    if (busy) { return; }
    const way = nod(up);
    if (way) mark(way === "down");
  }

  function beat() {
    if (!node.isConnected) { if (state) stop(); return; }
    const next = now() < starts ? `w${Math.ceil((starts - now()) / 1000)}` : now() < ends ? "run" : "end";
    if (next !== state) {
      if (next === "run" && state) sound.go();
      else if (next === "end") { sound.over(); vibrate([200, 80, 200]); } else if (next !== "run") sound.tick();
      state = next;
      if (!busy) draw();
    }
    const sec = Math.max(0, Math.ceil((ends - Math.max(now(), starts)) / 1000));
    if (sec === lastSec) return;
    lastSec = sec;
    clock.textContent = sec;
    clock.classList.toggle("low", sec <= 10);
    if (sec <= 5 && sec > 0 && next === "run") sound.tick();
  }

  function stop() { clearInterval(timer); window.removeEventListener("deviceorientation", move); }
  const timer = setInterval(beat, 100);
  window.addEventListener("deviceorientation", move);
  draw();
  return { node, stop, done, sync(got) { for (let i = got.length; i < done.length; i++) onMark(i, done[i]); } };
}

/** The words of this turn. With onFix a tap changes right to passed and back. */
export function wordList(words, marks, onFix) {
  return el("div.hbList", marks.map((ok, i) => el(onFix ? "button" : "span", {
    class: `hbItem ${ok ? "yes" : "no"}`, onclick: onFix && (() => onFix(i)),
  }, el("b", ok ? "✓" : "✗"), words[i])));
}
