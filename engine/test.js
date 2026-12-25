// Test mode, for every game: the big screen and up to 8 phones on one screen,
// without a network. Each is the real page in a frame. net.js and ui.js notice
// `partyTestNet` on this page, and then use it instead of PeerJS.
//
// test.html opens the game picker, test.html#mic opens that game.
// The keys 1 to 9 (and 0 for the tenth) press the main button of that phone: the element with data-main.
// A game can add its own buttons (its `test` in games/index.js), shown while it is on the big screen.
import S from "../strings.js";
import games from "../games/index.js";
import { makeLocalNet } from "./localnet.js";
import { TEST_CODE, el, store } from "./ui.js";

const TV = [1280, 720], PHONE = [360, 640], GAP = 14;
const START = 3, MAX = 10;

export function runTest(app) {
  const phones = [];
  const tv = frame(TV, "host.html" + location.hash);
  const shelf = el("div.testPhones");
  const addButton = el("button", { onclick: () => { add(); fit(); } }, S.test.add);
  const screen = el("div.testTv", tv.box);
  const extras = el("span.testExtras");
  const phoneSides = () => phones.map(({ view }) => ({ window: view.contentWindow, document: view.contentDocument }));
  games.filter((g) => g.test).forEach(async (g) => {
    for (const tool of (await g.test()).default) {
      extras.append(el("button", { hidden: true, "data-game": g.id, onclick: () => tool.run(phoneSides()) }, tool.label));
    }
  });
  setInterval(() => { // show the buttons of the game on the big screen
    let shown = null;
    try { shown = tv.view.contentDocument.documentElement.dataset.theme; } catch (e) { /* still loading */ }
    for (const b of extras.children) b.hidden = b.dataset.game !== shown;
  }, 500);

  window.partyTestNet = makeLocalNet((id) => {
    if (id.endsWith(`-${TEST_CODE}`) && !phones.length) { for (let i = 0; i < START; i++) add(); fit(); }
  });

  function frame([width, height], src, number) {
    const view = el("iframe", { title: number ? S.test.phone(number) : S.test.tv, style: `width:${width}px;height:${height}px` });
    if (number) view.dataset.phone = number; // gives this phone its own storage: see ui.js
    view.addEventListener("load", () => {
      const { contentWindow: win } = view;
      if (!number && !/\/host(\.html)?$/.test(win.location.pathname)) { leave(); return; } // the host pressed "exit"
      win.addEventListener("keydown", press);
    });
    view.src = src;
    return { view, width, height, box: el(number ? "div.testFrame.testPhone" : "div.testFrame", view, number && el("b", String(number))) };
  }

  function add() {
    const number = phones.length + 1;
    if (number > MAX) return;
    // The phone finds a room it was in before, so it joins without the form.
    store.set(`test-${number}-party-room`, { code: TEST_CODE, name: S.test.names[number - 1] });
    const phone = frame(PHONE, `play.html#${TEST_CODE}`, number);
    phones.push(phone);
    shelf.append(phone.box);
    addButton.disabled = number === MAX;
  }

  function press(e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const phone = phones[e.key === "0" ? 9 : Number(e.key) - 1];
    const button = phone && phone.view.contentDocument.querySelector("[data-main]");
    if (!button) return;
    const { PointerEvent } = phone.view.contentWindow;
    button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
    phone.box.classList.add("hit");
    setTimeout(() => phone.box.classList.remove("hit"), 200);
  }

  function leave() { location.href = "index.html#menu"; }

  // Frames keep the size of a real screen and are made smaller to fit.
  function scale({ view, width, height, box }, size) {
    box.style.width = `${width * size}px`;
    box.style.height = `${height * size}px`;
    view.style.transform = `scale(${size})`;
  }
  function fit() {
    scale(tv, Math.min(screen.clientWidth / TV[0], screen.clientHeight / TV[1]));
    const n = Math.max(START, phones.length);
    const sizes = Array.from({ length: n }, (_, i) => i + 1).map((columns) => Math.min(
      (shelf.clientWidth - GAP * (columns - 1)) / columns / PHONE[0],
      (shelf.clientHeight - GAP * (Math.ceil(n / columns) - 1)) / Math.ceil(n / columns) / PHONE[1]));
    phones.forEach((p) => scale(p, Math.max(...sizes) * 0.995));
  }

  app.replaceChildren(el("div.test",
    el("header", el("b", S.test.title), el("span", S.test.how), extras, addButton, el("button", { onclick: leave }, S.common.exit)),
    el("div.testBody", screen, shelf)));
  window.addEventListener("keydown", press);
  new ResizeObserver(fit).observe(app.firstChild);
}
