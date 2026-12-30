// عامل حالو فاهم - the phone. No rules here.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { TYPES } from "./prompts.js";

const S = strings.fahem;
let clock = null;
let drawn = "";

const typeName = (v) => `${TYPES[v.type]} ${S.types[v.type].name}`;
const big = (icon) => el("div.fhEmoji", icon);
const plus = (n) => el("div.fhDelta", `+${n}`);
const asked = (v) => el("div.fhQ", v.q);
/** This player's own answer, so they can say it out loud. */
function mine(v) {
  if (v.mine == null) return el("div.fhMine", el("small", S.yourAnswer), el("b", S.noAnswer));
  return el("div.fhMine", el("small", S.yourAnswer), el("b", el("bdi", String(v.mine))));
}

const game = {
  playerView(v, api) {
    const key = JSON.stringify(v);
    if (key === drawn && api.root.firstChild) return;
    drawn = key;
    const send = (msg) => api.send({ ...msg, id: v.id, r: v.r, k: v.k });
    const time = el("span.fhTime");
    const screen = el("div.fhPhone",
      el("div.fhPhoneBar", el("i", { style: `background:${v.c}` }), el("b", S.points(v.score)), time),
      el("div.fhBody", SCREENS[v.phase](v, send), v.paused && el("p.fhGold", S.paused)));
    api.root.replaceChildren(screen);

    clearInterval(clock);
    const show = () => {
      if (!api.root.contains(time)) { clearInterval(clock); return; }
      time.hidden = !v.paused && !v.ends;
      time.textContent = v.paused ? "⏸" : Math.max(0, Math.ceil((v.ends - api.now()) / 1000));
    };
    show();
    clock = setInterval(show, 250);
  },
};

/** Every answer can be sent once: all buttons go grey after a tap. */
function once(node, msg, send, root) {
  node.addEventListener("click", () => {
    if (node.disabled) return;
    if (!send(msg())) return;
    for (const b of root.querySelectorAll("button, input")) b.disabled = true;
  });
  return node;
}

const SCREENS = {
  // Nobody knows yet who the faker is, not even the faker.
  intro: (v) => [el("div.fhRole", big("🤫"), el("h1", S.whoKnows), el("p", S.whoKnowsText)), el("p", typeName(v))],
  answer: (v, send) => {
    const box = el("div.fhAnswer");
    const head = [el("p", S.taskOf(v.k + 1), " · ", typeName(v)), asked(v)];
    if (v.done) { box.append(el("div.fhOk", "✓"), mine(v), el("p", S.answered)); return [...head, box]; }
    if (v.type === "number") {
      box.className = "fhAnswer fhNumbers";
      for (let n = 0; n <= 10; n++) box.append(once(el("button", String(n)), () => ({ t: "ans", v: n }), send, box));
    } else {
      const digits = v.type === "range";
      const input = el("input", { maxLength: digits ? 4 : 24, inputMode: digits ? "numeric" : "text", autocomplete: "off", placeholder: S.types[v.type].hint, enterKeyHint: "send" });
      const go = el("button.go", S.send);
      const submit = () => {
        let text = input.value.trim();
        if (digits) { // Arabic digits are fine too
          text = text.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660);
          if (!/^\d+$/.test(text)) { input.value = ""; return; }
          text = Number(text);
        }
        if (text === "" || go.disabled || !send({ t: "ans", v: text })) return;
        go.disabled = input.disabled = true;
      };
      go.addEventListener("click", submit);
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
      box.className = "fhAnswer fhWrite";
      box.append(input, go);
    }
    return [...head, box];
  },
  // The question and all answers are on the big screen now. The faker sees both questions.
  talk: (v, send) => {
    const ready = el(v.skip ? "button.go" : "button", { "data-main": "" }, v.skip ? S.ready : S.readyQ);
    ready.addEventListener("click", () => send({ t: "skip" }));
    return [v.fk && el("div.fhQ.fake", S.youFake, el("small", S.yourQuestion, " ", v.odd)),
      asked(v), mine(v), el("h2", v.fk ? S.defend : S.sayAloud), ready];
  },
  suspense: () => [big("🥁"), el("h2", S.lookUp)],
  vote: (v, send) => {
    if (v.voted) return [el("div.fhOk", "✓"), el("h2", S.votedFor(v.voted)), el("p", S.waitOthers)];
    const box = el("div.fhAnswer.fhPeople");
    for (const o of v.opts || []) box.append(once(el("button", { style: `--c:${o.c}` }, el("bdi", o.name)), () => ({ t: "vote", v: o.p }), send, box));
    return [el("h2", v.fk ? S.voteAway : S.whoIsIt), box];
  },
  verdict: (v) => {
    const r = v.res;
    const [icon, text] = v.fk ? (r.caught ? ["🙈", S.gotCaught] : ["😏", S.notCaught])
      : r.caught ? ["🎯", S.foundIt] : ["🤔", r.top ? S.isInnocent(r.top) : S.noOne];
    return [big(icon), el("h2", el("bdi", text)), !v.fk && el("p", el("bdi", S.fakerWas(r.faker))),
      r.pts ? [plus(r.pts), el("p", S.because[v.fk ? "survived" : r.caught ? "caught" : "missed"])] : el("p", S.nothing), asked(v), !r.last && el("p", S.newTask)];
  },
  roundEnd: (v) => [
    ...(v.delta ? [plus(v.delta), el("p", S.thisRound)] : [el("p", S.nothing)])],
  final: (v) => [big(["🏆", "🥈", "🥉"][v.rank - 1] || "🎉"), el("h1", S.place(v.rank)), el("h2", S.points(v.score)), el("p", S.seeAwards)],
};

export default game;
