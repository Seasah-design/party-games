// The leader's phone as the remote control of the big screen. This half runs on the big screen.
//
// Games draw their buttons and settings on the big screen, as always. Everything that can be pressed there is
// listed here, shown on the leader's phone (lead.js) and pressed for them. Meanwhile style.css hides the
// buttons on the big screen itself (html.led). So a game gets its controls on the phone without doing anything.
//
// Put `data-tv` on what must stay on the computer: what needs a keyboard, a mouse or a file, or shows a secret.
import S from "../strings.js";
import { el } from "./ui.js";

const CONTROLS = "button, a.button, select, input:not([type=file], [type=radio], [type=password])";
const NUMBERS = ".numbers"; // "how many are you": one list on the phone instead of up to 19 buttons
const TEXTS = "legend, .note, [role=status], [role=alert]"; // explains the settings
// Browsers only allow full screen after a press on this page itself, so that button stays here.
const STAYS = new Set(Object.values(S).map((part) => part.fullscreen).filter(Boolean));
const READABLE = /[\p{L}\p{N}]/u;
const MAX_TEXT = 200;

const ids = new WeakMap();
const nodes = new Map(); // id -> the element, of the list that was sent last
let nextId = 1;

function idOf(node) {
  if (!ids.has(node)) ids.set(node, nextId++);
  const id = ids.get(node);
  nodes.set(id, node);
  return id;
}

/** The text in a node, with spaces between its parts, without the control in it. */
function words(node, without) {
  const parts = [];
  const walk = (n) => {
    if (n === without || n.hidden || (n !== node && n.tagName === "BUTTON")) return;
    if (n.nodeType === Node.TEXT_NODE) parts.push(n.data);
    else n.childNodes.forEach(walk);
  };
  walk(node);
  return parts.join(" ").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
}

function labelOf(node) {
  if (/^(SELECT|INPUT)$/.test(node.tagName)) {
    const label = node.closest("label");
    return (label && words(label, node)) || node.getAttribute("aria-label") || node.placeholder || "";
  }
  // "Press again to be sure": some games say it in the title only.
  if (node.dataset.sure && node.title && node.title !== node.getAttribute("aria-label")) return node.title;
  const text = words(node); // an icon alone says nothing on the phone
  return READABLE.test(text) ? text : node.getAttribute("aria-label") || node.title || text;
}

function describe(node) {
  if (node.matches(NUMBERS)) {
    const on = node.querySelector("[aria-pressed=true]");
    return { id: idOf(node), k: "s", l: node.getAttribute("aria-label"), v: on ? on.textContent : "", o: [["", "–"], ...[...node.children].map((b) => [b.textContent, b.textContent])] };
  }
  if (!node.matches(CONTROLS)) {
    const text = words(node);
    return text && { k: /^(LEGEND|H3)$/.test(node.tagName) ? "h" : node.matches("[role=alert]") ? "e" : "p", id: idOf(node), l: text };
  }
  const item = { id: idOf(node), l: labelOf(node), ...(node.disabled && { off: true }) };
  if (node.tagName === "SELECT") return { ...item, k: "s", v: node.value, o: [...node.options].map((o) => [o.value, o.textContent]) };
  if (node.type === "checkbox") return { ...item, k: "c", on: node.checked };
  if (node.tagName === "INPUT") return { ...item, k: "i", v: node.value, max: node.maxLength > 0 ? node.maxLength : 40, ph: node.placeholder };
  const pressed = node.getAttribute("aria-pressed");
  return {
    ...item, k: "b",
    ...(pressed !== null && { on: pressed === "true" }),
    ...(node.classList.contains("swatch") && { c: node.style.backgroundColor }),
    ...(pressed === null && node.classList.contains("go") && !node.closest("form") && { main: true }), // the button to go on
  };
}

/** Everything in there that the leader can press, in the order of the screen. `texts`: with the explanations. */
export function list(roots, texts) {
  const items = [];
  let parent = null, group = 0;
  for (const root of roots) {
    for (const node of root.querySelectorAll(`${CONTROLS}, ${NUMBERS}${texts ? `, ${TEXTS}` : ""}`)) {
      if (node.parentElement.closest(NUMBERS)) continue;
      if (node.closest("[data-tv], [hidden]")) continue;
      if (!node.matches(`${CONTROLS}, ${NUMBERS}`) && node.parentElement.closest(TEXTS)) continue; // already in the text around it
      const item = describe(node);
      if (!item || STAYS.has(item.l)) continue;
      const place = node.parentElement.closest(":not(span, label)"); // what stands together there, stands together here
      if (place !== parent) { parent = place; group++; }
      items.push({ ...item, g: group, ...(node.closest("section.panel") && { set: true }) }); // `set`: a setting of the game
    }
  }
  return items;
}

/** The question or window that is open on the big screen, or null. */
export function openBox() {
  const box = [...document.querySelectorAll("dialog[open]:not([data-tv])")].pop();
  if (!box) return null;
  const heading = box.querySelector("h3");
  return { l: heading ? words(heading) : words(box.querySelector("p") || box), look: !!heading, items: list([box], false) };
}

/** Forgets the last list. Call it before making a new one. */
export const clear = () => nodes.clear();

/** The leader pressed or changed something. What is no longer on the screen, or not theirs, is ignored. */
export function use(id, value) {
  const node = nodes.get(id);
  if (!node || !node.isConnected || node.disabled || node.closest("[data-tv], [hidden]")) return;
  if (node.matches(NUMBERS)) {
    const button = [...node.children].find((b) => (value ? b.textContent === value : b.getAttribute("aria-pressed") === "true"));
    if (button && (!value || button.getAttribute("aria-pressed") !== "true")) button.click();
    return;
  }
  if (node.tagName === "SELECT") {
    if (![...node.options].some((o) => o.value === value)) return;
    node.value = value;
  } else if (node.type === "checkbox") {
    if (node.checked !== (value === true)) node.click();
    return;
  } else if (node.tagName === "INPUT") {
    if (typeof value !== "string") return;
    node.value = value.slice(0, node.maxLength > 0 ? node.maxLength : 40);
  } else {
    node.click();
    return;
  }
  node.dispatchEvent(new Event("input", { bubbles: true }));
  node.dispatchEvent(new Event("change", { bubbles: true }));
}
