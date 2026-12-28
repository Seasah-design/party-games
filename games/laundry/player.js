// نشر الغسيل - the phone. No rules here.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";

const S = strings.laundry;
const LAST_CHANCE = 700; // ms before the end: what is typed but not sent goes to the big screen
let clock = null;
let drawn = "";
let draft = { key: "", text: "" }; // what is being typed, kept when the screen is drawn again
let sendDraft = null;

/** The question, with the name of whoever it is about. */
const question = ({ q, name }) => el("div.laQ", el("b", q.split(/(@)/).filter(Boolean).map((part) => (part === "@" ? el("bdi.laWho", name) : part))));
const big = (icon) => el("div.laEmoji", icon);

const game = {
  playerView(v, api) {
    const key = JSON.stringify(v);
    if (key === drawn && api.root.firstChild) return;
    drawn = key;
    sendDraft = null;
    const send = (msg) => api.send({ ...msg, id: v.id, r: v.r });
    const time = el("span.laTime");
    api.root.replaceChildren(el("div.laPhone",
      el("div.laPhoneBar", el("i", { style: `background:${v.c}` }), el("b", S.points(v.score)), time),
      el("div.laBody", SCREENS[v.phase](v, send), v.left ? el("p", S.paused) : null)));

    clearInterval(clock);
    const show = () => {
      if (!api.root.contains(time)) { clearInterval(clock); return; }
      const ms = v.ends - api.now();
      time.hidden = !v.left && !v.ends;
      time.textContent = v.left ? "⏸" : Math.max(0, Math.ceil(ms / 1000));
      if (!v.left && sendDraft && ms < LAST_CHANCE) sendDraft();
    };
    show();
    clock = setInterval(show, 200);
  },
};

const SCREENS = {
  intro: (v) => [big("🧺"), el("h1", S.kinds[v.kind][0]), el("p", S.kinds[v.kind][1]), v.double && el("p.laDouble", S.double)],

  write: (v, send) => {
    if (v.mine == null) return [question(v), el("p", S.lookUp)];
    if (v.mine) return [big("👕"), el("div.laMine", el("bdi", v.mine)), el("p", S.sent)];
    const id = `${v.id} ${v.r}`;
    if (draft.key !== id) draft = { key: id, text: "" };
    const input = el("textarea.laInput", { rows: 2, maxLength: v.max, value: draft.text, autocomplete: "off", enterKeyHint: "send", "aria-label": S.fill, placeholder: S.fill });
    const go = el("button.go.wide", { "data-main": "" }, S.send);
    const idea = el("button.laIdea", S.noIdea);
    const sent = () => { sendDraft = null; go.disabled = idea.disabled = input.disabled = true; };
    const submit = () => { if (!go.disabled && send({ t: "text", v: input.value })) sent(); };
    const check = () => {
      draft.text = input.value;
      go.disabled = !input.value.trim();
      sendDraft = go.disabled ? null : submit;
    };
    input.addEventListener("input", check);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
    go.addEventListener("click", submit);
    idea.addEventListener("click", () => { if (send({ t: "idea" })) sent(); });
    check();
    return [question(v), input, go, idea];
  },

  show: (v, send) => {
    const button = el("button.laLaugh", { "data-main": "", "aria-label": S.laugh }, "😂");
    button.addEventListener("pointerdown", () => { send({ t: "laugh" }); if (navigator.vibrate) navigator.vibrate(15); });
    return [el("h2", S.lookUp), button, el("p", S.laugh)];
  },

  vote: (v, send) => {
    if (v.voted) return [big("🗳️"), el("h2", S.voted), el("p", S.lookUp)];
    if (!v.opts.length) return [big("🗳️"), el("p", S.noVote)];
    const box = el(`div.laOpts${v.opts.length > 4 ? ".many" : ""}`);
    for (const o of v.opts) {
      const button = el("button", el("span", el("bdi", o.text)));
      button.addEventListener("click", () => {
        if (button.disabled || !send({ t: "vote", v: o.i })) return;
        for (const b of box.children) b.disabled = b !== button;
        button.disabled = true;
      });
      box.append(button);
    }
    return [el("h2", S.pickBest), question(v), box];
  },

  result: (v) => [big(v.best ? "🥇" : v.pts ? "👏" : "🧦"), v.best && el("h1", S.won),
    ...(v.pts ? [el("div.laPlus", `+${v.pts}`), el("p", S.got)] : [el("p", S.nothing)])],

  final: (v) => [big(["🏆", "🥈", "🥉"][v.rank - 1] || "🎉"), el("h1", S.place(v.rank)), el("h2", S.points(v.score)), el("p", S.seeHall)],
};

export default game;
