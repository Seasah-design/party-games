// Small helpers shared by the engine and the games.
import S from "../strings.js";

/**
 * Builds an element: el("button.go", {onclick: start}, "ابدأ")
 * Text always becomes a text node, so player names can never turn into HTML.
 * Never use innerHTML in this project.
 */
export function el(spec, props, ...kids) {
  if (props != null && (typeof props !== "object" || props instanceof Node || Array.isArray(props))) {
    kids.unshift(props);
    props = null;
  }
  const [tag, ...classes] = spec.split(".");
  const node = document.createElement(tag);
  if (classes.length) node.className = classes.join(" ");
  const { value, ...rest } = props || {};
  for (const [k, v] of Object.entries(rest)) {
    if (v == null || v === false) continue;
    if (k in node) node[k] = v;
    else node.setAttribute(k, v === true ? "" : v);
  }
  node.append(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  if (value !== undefined) node.value = value; // after the kids, for <select>
  return node;
}

/** A player's name, kept apart from the text around it (Arabic next to Latin). */
export const nameTag = (name) => el("b", el("bdi", name));

// Control characters, invisible characters and direction overrides.
const JUNK = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;
const MAX_NAME = 16;

export function cleanName(text) {
  if (typeof text !== "string") return "";
  const clean = text.slice(0, 200).replace(JUNK, "").replace(/\s+/g, " ").trim();
  return Array.from(clean).slice(0, MAX_NAME).join("").trim();
}

export const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Like confirm(), but without freezing the page: a frozen host sends no heartbeat. */
export function ask(text) {
  return new Promise((resolve) => {
    const answer = (yes) => { box.remove(); resolve(yes); };
    const box = el("dialog.ask", { onclose: () => answer(false) }, // the Escape key
      el("p", text),
      el("div.row",
        el("button.go", { onclick: () => answer(true) }, S.common.yes),
        el("button", { onclick: () => answer(false) }, S.common.no)));
    if (!box.showModal) { resolve(confirm(text)); return; } // old browsers
    document.body.append(box);
    box.showModal();
  });
}

/** A question with more than one way on: [[text, what to do], ...], the usual one first. It stays on this screen, also while a phone leads. */
export function choices(text, options) {
  const box = el("dialog.choices", { "data-tv": true, onclose: () => box.remove() },
    el("p", text),
    options.map(([label, run], i) => el(i ? "button.wide" : "button.go.wide", { onclick: () => { box.close(); run(); } }, label)),
    el("button.wide", { onclick: () => box.close() }, S.common.cancel));
  document.body.append(box);
  if (box.showModal) box.showModal(); else box.setAttribute("open", "");
}

/**
 * Counts down in seconds: show(left) every second, then done().
 * It starts over while a dialog is open, so that nobody is interrupted.
 */
export function countdown(seconds, show, done) {
  let left = seconds;
  const restart = () => { left = seconds; show(left); };
  const timer = setInterval(() => {
    if (document.querySelector("dialog[open]")) { restart(); return; }
    left--;
    if (left > 0) { show(left); return; }
    clearInterval(timer);
    done();
  }, 1000);
  restart();
  return { restart, stop: () => clearInterval(timer) };
}

// In test mode (see test.js) this page is a frame, and each phone needs its own storage.
const testFrame = (() => { try { return window.parent.partyTestNet ? window.frameElement : null; } catch (e) { return null; } })();
export const testNet = testFrame && window.parent.partyTestNet;
export const TEST_CODE = "TEST";
const prefix = testFrame && testFrame.dataset.phone ? `test-${testFrame.dataset.phone}-` : "";

/** Storage that doesn't throw in private mode. */
export const store = {
  get(key, area = localStorage_()) {
    try { return JSON.parse(area.getItem(prefix + key)); } catch (e) { return null; }
  },
  set(key, value, area = localStorage_()) {
    try {
      if (value == null) area.removeItem(prefix + key);
      else area.setItem(prefix + key, JSON.stringify(value));
    } catch (e) { /* not saved, fine */ }
  },
};
function localStorage_() { try { return window.localStorage; } catch (e) { return null; } }
export function session() { try { return window.sessionStorage; } catch (e) { return null; } }

/**
 * Whether this is the only page of the site open under this name. `wait`: a refresh, so the page before is just closing.
 * The name is given back when the page closes. Without `https` browsers can't tell; then the answer is yes.
 */
export function claim(name, wait) {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks.request(name, wait ? {} : { ifAvailable: true }, (lock) => {
      resolve(!!lock);
      return lock && new Promise(() => {}); // held as long as the page is open
    }).catch(() => resolve(true));
  });
}

/** Saves a copy of the site on this computer, for when the internet fails: see sw.js. */
export function keepCopy() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { /* no copy, fine */ });
}

/** The big screen in a frame on a phone: see phoneFrame() in full.js. */
export const framed = window !== window.parent && !testNet;

/** A phone, not a TV (some are 960 by 540), a computer or a tablet. */
export const isPhone = () => Math.min(screen.width, screen.height) < 500;

/** Keeps the screen on, where the browser supports it (needs https or localhost). */
export function keepAwake() {
  if (!("wakeLock" in navigator)) return;
  let lock = null, asking = false;
  const ask = async () => {
    if (asking || document.visibilityState !== "visible" || (lock && !lock.released)) return;
    asking = true;
    try { lock = await navigator.wakeLock.request("screen"); } catch (e) { /* try at the next tap */ }
    asking = false;
  };
  document.addEventListener("visibilitychange", ask);
  document.addEventListener("click", ask);
  ask();
}
