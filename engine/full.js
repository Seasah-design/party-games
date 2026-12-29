// Full screen, for the big screen and the phones, and the first press that also allows sound.
// Browsers allow neither before someone pressed something on this page itself, and a phone can't do it for them.

import { el, framed, isPhone, testNet } from "./ui.js";

const top = framed ? window.parent : window; // the page that fills the screen
const page = top.document.documentElement;
const canFill = () => !!page.requestFullscreen && top.document.fullscreenEnabled;
const filled = () => !!top.document.fullscreenElement || matchMedia("(display-mode: fullscreen)").matches; // also with F11
async function fill() {
  if (!canFill() || filled()) return;
  try { await page.requestFullscreen(); } catch (e) { /* the browser said no */ } // a phone stays the way it is held
}

/** The button for full screen. It is there only while the page doesn't fill the screen. `big`: this is the big screen. */
export function fullButton(text, big) {
  const button = el("button.full", { "data-tv": true, "aria-label": text, title: text, onclick: fill }, "⛶", big && el("span.fullWord", ` ${text}`));
  const show = () => { button.hidden = !canFill() || filled(); };
  top.document.addEventListener("fullscreenchange", show);
  addEventListener("resize", show);
  show();
  return button;
}

/** Asks for one press: any key, or a click on it, gives full screen and sound. A click elsewhere gives only sound. */
export function firstPress(textFull, textTouch, textSound) {
  const active = navigator.userActivation;
  if (!active || active.hasBeenActive) return;
  if (isPhone() && innerWidth < innerHeight) return; // no room for it there: the button at the top does it, and any press gives sound
  const ask = el("button.firstPress", { "data-tv": true }, canFill() && !filled() ? `⛶ ${isPhone() ? textTouch : textFull}` : `🔊 ${textSound}`);
  const stop = () => {
    removeEventListener("keydown", key, true);
    removeEventListener("click", click);
    ask.remove();
  };
  function key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(Escape|Tab|Shift|Control|Alt|Meta|AltGraph|F\d+)$/.test(e.key)) return;
    e.preventDefault(); // this press is only for this
    e.stopPropagation();
    stop();
    fill();
    document.body.click(); // the games wake their sound at a click
  }
  function click(e) {
    if (!e.isTrusted) return; // the leader's phone pressed something
    if (ask.contains(e.target)) fill();
    stop();
  }
  addEventListener("keydown", key, true);
  addEventListener("click", click);
  document.body.append(ask);
}

/**
 * A phone can be the big screen too. Held upright it has its own layout, see style.css. Held sideways, for
 * example mirrored to a TV, the page sits in a frame that is 720 high and made smaller to fit. (The usual way, a wider
 * "viewport", is ignored by Android as soon as the page is in full screen.) Returns whether it made the frame.
 */
export function phoneFrame() {
  if (!isPhone() || testNet || framed) return false;
  const view = el("iframe.phoneFrame", { src: location.href, title: document.title, allow: "autoplay; fullscreen; screen-wake-lock" });
  const fit = () => {
    const small = innerWidth > innerHeight * 1.2 ? innerHeight / 720 : 1;
    view.style.width = `${innerWidth / small}px`;
    view.style.height = `${innerHeight / small}px`;
    view.style.transform = `scale(${small})`;
  };
  addEventListener("resize", fit);
  fit();
  document.body.replaceChildren(view);
  return true;
}
