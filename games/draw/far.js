// ارسم وخمّن - the phone of someone who can't see the big screen: the drawing as it is made, and a field to guess in.
// The changes come one after another from host.js (passOn), numbered. If one is missing, this asks for the whole drawing.
import strings from "../../strings.js";
import { el, nameTag } from "../../engine/ui.js";
import { Ink } from "./ink.js";
import { dot, ring, saidNames, twistCard } from "./parts.js";

const S = strings.draw;
const ASK_AGAIN = 1500; // ms

let sheet = null; // the drawing of this turn: {key, ink, n: the last change, ready, send, timer}
let field = null; // the guess, kept while the view changes, so that nothing typed gets lost: {key, form}
let turn = "";    // the turn on this phone, for the guesses

/** The wrong guesses. The drawer sees them too. */
export const saidLine = el("p.said", { hidden: true, role: "status" });

function showSaid(list) {
  saidLine.hidden = !list.length;
  saidLine.replaceChildren(...saidNames(list));
}

function ask() {
  const mine = sheet;
  mine.ready = false;
  clearTimeout(mine.timer);
  mine.send({ t: "sheet" });
  mine.timer = setTimeout(() => { if (sheet === mine && !mine.ready) ask(); }, ASK_AGAIN);
}

/** Every new view comes here first. */
export function watching(view, { send }) {
  if (turn !== view.key) { turn = view.key; showSaid([]); }
  const watch = view.far && !view.isDrawer && view.paper;
  if (sheet && (!watch || sheet.key !== view.key)) { clearTimeout(sheet.timer); sheet = null; }
  if (!watch) return;
  if (!sheet) sheet = { key: view.key, ink: new Ink(), n: 0, ready: false };
  sheet.send = send;
  ask(); // also after a lost connection: something may have been drawn in the meantime
}

/** What comes between two views. */
export function farLive(m) {
  if (!m || m.key !== turn) return;
  if (m.said) showSaid(m.said);
  if (!m.ops || !sheet || sheet.key !== m.key) return;
  if (m.whole === "first") sheet.ready = true;
  if (!sheet.ready) return;
  if (!m.whole && m.n !== sheet.n + 1) { ask(); return; }
  sheet.n = m.n;
  if (Math.abs(m.ratio - sheet.ink.ratio) > 0.001) sheet.ink.setRatio(m.ratio);
  m.ops.forEach((op) => sheet.ink.apply(op));
}

function guessField(key, send) {
  if (field && field.key === key) return field.form;
  const input = el("input", { maxLength: 40, placeholder: S.yourGuess, "aria-label": S.yourGuess, autocomplete: "off", enterKeyHint: "send" });
  const form = el("form.guess", {
    onsubmit: (e) => {
      e.preventDefault();
      if (input.value.trim() && send({ t: "say", w: input.value.trim() }) !== false) input.value = "";
      input.focus(); // the keyboard stays open for the next guess
    },
  }, input, el("button.go", { "data-main": "", onpointerdown: (e) => e.preventDefault() }, S.sendGuess));
  field = { key, form };
  return form;
}

export function farScreen(view, { send, now }, root) {
  const typing = view.type && root.contains(document.activeElement) && document.activeElement.tagName === "INPUT";
  const { phase, team } = view;
  root.replaceChildren(el("div.drawPhone.farDraw",
    el("header",
      phase === "draw" && !view.over ? ring(view.end, view.time, view.cat, now) : phase === "draw" && el("b.timeUp", S.timeUp),
      el("div", el("h3", dot(team.color), " ", S.turnOf, " ", el("bdi", team.name)),
        el("p.note", view.named && ["✎ ", nameTag(view.drawer), " · "], S.categories[view.cat], " ", "★".repeat(view.level)))),
    el("div.farPaper", sheet.ink.canvas),
    view.type && guessField(view.key, send),
    phase === "draw" && saidLine,
    phase === "draw" && twistCard(view.twist),
    phase === "who" && el("div.notice.calm", S.whoGuessed),
    phase === "result" && [
      el("p.note.center", S.wordWas),
      el("div.word.center", view.word),
      el(view.ok ? "p.cheer" : "p.cheer.sad", view.text),
      view.ok && el("p.lead.center", S.guessedBy, " ", nameTag(view.guesser)),
      view.lost && el("p.lead.center", S.bothLose),
    ]));
  if (typing && view.type) field.form.querySelector("input").focus();
}
