// من المندسّ؟ on one phone, passed from hand to hand. No network needed.
import strings from "../../strings.js";
import { cleanName, el, nameTag, pick } from "../../engine/ui.js";
import { draw } from "./deck.js";

const S = strings.imposter;
const MIN = 3;
const DOUBLE_TAP = 450; // ms

export function runLocal(root) {
  const names = [];
  let hint = true;
  let r = null; // current round
  let lastFlip = 0;

  function show(...nodes) { root.replaceChildren(...nodes); scrollTo(0, 0); }

  function setup(focus) {
    const input = el("input", { maxLength: 16, placeholder: S.playerName, "aria-label": S.playerName, autocomplete: "off", enterKeyHint: "done" });
    show(
      el("form.row.add", {
        onsubmit: (e) => {
          e.preventDefault();
          const name = cleanName(input.value);
          if (name && !names.includes(name)) names.push(name);
          setup(true);
        },
      }, input, el("button", S.add)),
      el("div.chips", names.length
        ? names.map((n, i) => el("button.chip", { "aria-label": S.removeName(n), onclick: () => { names.splice(i, 1); setup(); } }, el("bdi", n), " ×"))
        : el("span.note", S.addNames)),
      el("label.field", S.knows,
        el("select", { value: hint ? "hint" : "category", onchange: (e) => { hint = e.target.value === "hint"; } },
          el("option", { value: "hint" }, S.knowsHint),
          el("option", { value: "category" }, S.knowsCategory))),
      el("button.go.wide", { disabled: names.length < MIN, onclick: start }, S.start),
    );
    if (focus) input.focus();
  }

  function start() {
    r = { ...draw(), turn: 0, open: false, imposter: pick(names), first: pick(names) };
    pass();
  }

  // An accidental double tap must not open the next player's card.
  const careful = (action) => () => {
    if (Date.now() - lastFlip < DOUBLE_TAP) return;
    lastFlip = Date.now();
    action();
  };

  function pass() {
    const name = names[r.turn];
    const imposter = name === r.imposter;
    if (!r.open) {
      show(
        el("p.note", S.category, ": ", el("b", r.category)),
        el("button.reveal", { onclick: careful(() => { r.open = true; pass(); }) },
          el("span.mid", S.passTo), el("span.big", el("bdi", name)), el("span.small", S.tapToSeeYours)),
      );
      return;
    }
    show(el(imposter ? "button.reveal.hot" : "button.reveal", {
      onclick: careful(() => {
        r.open = false;
        r.turn++;
        if (r.turn < names.length) pass(); else talk();
      }),
    },
    imposter
      ? [el("span.big", S.youAreImposter), hint ? el("span.mid", S.hint, " ", el("b", r.hint)) : el("span.mid", S.noHint)]
      : [el("span.mid", S.yourWord), el("span.big", r.word)],
    el("span.small", S.hideAndPass)));
  }

  function talk() {
    show(
      el("div.panel", el("h3", S.allSeen), el("p.lead", S.starts, " ", nameTag(r.first), ". ", S.pointTogether)),
      el("button.go.wide", { onclick: careful(done) }, S.showImposter),
    );
  }

  function done() {
    show(
      el("div.reveal.hot",
        el("span.mid", S.imposterIs), el("span.big", el("bdi", r.imposter)),
        el("span.mid", S.wordIs, " ", el("b", r.word))),
      el("div.row.actions",
        el("button.go.grow", { onclick: start }, strings.common.newRound),
        el("button", { onclick: () => setup() }, S.editNames)),
    );
  }

  setup();
}
