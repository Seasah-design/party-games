// اسم، حيوان، نبات، جماد، بلاد - the phone. No rules here, except the ✓ and ! while typing.
//
// While writing, a new view never draws the fields again: that would wipe what
// someone is typing. Only the clock and the "finished" notice change.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { MAX_ANSWER, startsOK } from "./content.js";

const S = strings.letters;
const SEND_AFTER = 300; // ms of quiet before the answers go to the big screen

// What this phone typed, kept between views: {round: "game round", ans: [...], finished}
let mine = { round: "", ans: [], finished: false };
let drawn = "";   // the moment on screen
let clock = null, sendTimer = null;
let parts = null; // {timer, notice, root} while writing

const vibrate = (ms) => { if (navigator.vibrate) navigator.vibrate(ms); };
const say = (...text) => el("p.letSay", text);
const small = (...text) => el("p.letSmall", text);
const tile = (letter, cls = "") => el(`span.letTile${cls}`, letter);
const points = (v) => el("p.letPoints", S.points(v.score), " · #", String(v.rank));

const game = {
  playerView(v, api) {
    const round = `${v.id} ${v.r}`;
    if (mine.round !== round) mine = { round, ans: [], finished: false };
    if (v.mine && !mine.ans.some(Boolean)) mine.ans = v.mine.slice(); // after a reload or on another tab
    const send = (msg) => api.send({ ...msg, id: v.id, r: v.r });
    const moment = [round, v.phase, v.paused, v.rev ? v.rev.c : "", JSON.stringify(v.rev || "")].join(" ");

    if (v.phase === "write" && parts && drawn.startsWith(`${round} write`) && api.root.contains(parts.root)) {
      startClock(v, api);
      parts.notice.replaceChildren(...notice(v));
      return;
    }
    if (v.phase === "collect" && !drawn.startsWith(`${round} collect`)) { clearTimeout(sendTimer); send({ t: "ans", a: mine.ans }); }
    if (moment === drawn && api.root.firstChild) return;
    drawn = moment;
    clearInterval(clock);
    parts = null;

    const screen = SCREENS[v.phase](v, send, api);
    api.root.replaceChildren(el("div.letPhone", screen));
    if (v.phase === "write") startClock(v, api);
  },
};

function notice(v) {
  return v.finisher ? [el("p.letBanner", el("bdi", v.finisher), " ", S.finishedPhone)] : [];
}

function startClock(v, api) {
  clearInterval(clock);
  const show = () => {
    if (!parts || !api.root.contains(parts.timer)) { clearInterval(clock); return; }
    const sec = Math.max(0, Math.ceil((v.ends - api.now()) / 1000));
    parts.timer.textContent = sec;
    parts.timer.classList.toggle("hot", sec <= 10);
  };
  show();
  clock = setInterval(show, 250);
}

const SCREENS = {
  wait: (v) => [points(v), el("div.letMid", tile("؟", ".letPhoneTile"), say(S.waitRound), small(S.waitRoundText))],
  spin: (v) => [points(v), el("div.letMid", tile("؟", ".letPhoneTile"), say(S.newLetter), small(S.roundOf(v.r, v.rounds)))],
  write: (v, send) => write(v, send),
  collect: (v) => [points(v), el("div.letMid", tile(v.letter, ".letPhoneTile"), say(S.timeUp), small(S.lookUp))],
  review: (v, send) => review(v, send),
  summary: (v) => [points(v), el("div.letMid", small(S.yourRound), el("p.letGot", `+${v.got}`),
    v.cells.length > 0 && el("div.letMine", v.cells.map((c) => el(c.pts ? "div" : "div.zero", el("small", el("bdi", c.cat)), el("bdi", c.a || "—"), el("small", S.why[c.v] || ""), el("b", `+${c.pts}`)))),
    small(S.yourTotal(v.score, v.rank, v.total)), small(v.paused ? S.pausedPhone : S.soonPhone))],
  end: (v) => [points(v), el("div.letMid", el("p.letSay.big", S.over), say(S.place(v.rank, v.total)),
    (v.top || []).map(([who, n], i) => small(["🥇", "🥈", "🥉"][i], " ", el("bdi", who), `: ${n}`)))],
};

function write(v, send) {
  const timer = el("span.letTime");
  const noticeBox = el("div.letNotice", notice(v));
  const note = el("p.letNote", { role: "status" });
  const done = el("button.go.wide.letDone", { "data-main": "" }, S.done);
  const queue = () => { clearTimeout(sendTimer); sendTimer = setTimeout(() => send({ t: "ans", a: mine.ans }), SEND_AFTER); };

  const fields = v.cats.map((cat, i) => {
    const input = el("input", {
      maxLength: MAX_ANSWER, value: mine.ans[i] || "", autocomplete: "off", autocorrect: "off", autocapitalize: "off",
      spellcheck: false, enterKeyHint: i + 1 < v.cats.length ? "next" : "done", "aria-label": cat,
    });
    return { input, box: el("label.letField", el("span", el("bdi", cat)), input, el("i")) };
  });

  function check() {
    let bad = 0;
    fields.forEach(({ input, box }) => {
      const text = input.value.trim(), ok = !!text && startsOK(text, v.letter);
      box.classList.toggle("ok", ok);
      box.classList.toggle("bad", !!text && !ok);
      if (text && !ok) bad++;
    });
    note.textContent = bad ? S.mustStart(v.letter) : "";
    done.disabled = mine.finished || !fields.every(({ input }) => input.value.trim());
    done.textContent = mine.finished ? S.sent : S.done;
  }

  fields.forEach(({ input }, i) => {
    input.addEventListener("input", () => { mine.ans[i] = input.value; check(); queue(); });
    input.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (fields[i + 1]) fields[i + 1].input.focus(); else input.blur();
    });
    // The keyboard must not hide the field being typed in.
    input.addEventListener("focus", () => setTimeout(() => input.scrollIntoView({ block: "center", behavior: "smooth" }), 300));
  });
  done.addEventListener("click", () => {
    if (done.disabled) return;
    clearTimeout(sendTimer);
    send({ t: "ans", a: mine.ans });
    if (send({ t: "finish" })) { mine.finished = true; vibrate(30); }
    check();
  });
  check();
  const root = el("div.letWrite",
    el("div.letWriteTop", tile(v.letter), el("div", el("b", S.allStart(v.letter))), timer),
    noticeBox, fields.map((f) => f.box), note, done);
  parts = { timer, notice: noticeBox, root };
  return root;
}

function review(v, send) {
  const r = v.rev;
  const items = r.items.map((it) => {
    const fixed = it.v !== "ok"; // empty or the wrong letter: already worth nothing
    const button = el(`button.letItem${it.mine ? ".rejected" : ""}${it.me ? ".me" : ""}${fixed && !it.me ? ".fixed" : ""}`,
      { disabled: it.me || fixed, "aria-pressed": it.me || fixed ? null : String(it.mine) },
      el("span.letItemText", el("small", it.me ? S.yours : el("bdi", it.name), it.v === "letter" ? ` · ${S.wrongLetter}` : ""),
        el("b", el("bdi", it.a || "—"))),
      !it.me && !fixed && el("span.letThumb", "👎"));
    if (!it.me && !fixed) button.addEventListener("click", () => {
      const rej = !button.classList.contains("rejected");
      if (!send({ t: "vote", c: r.c, p: it.p, rej })) return;
      button.classList.toggle("rejected", rej);
      button.setAttribute("aria-pressed", String(rej));
      vibrate(15);
    });
    return button;
  });
  const ready = el("button.go.wide", { "data-main": "", disabled: r.ready }, r.ready ? S.waitOthers : S.ready);
  ready.addEventListener("click", () => {
    if (ready.disabled || !send({ t: "ready", c: r.c })) return;
    ready.disabled = true;
    ready.textContent = S.waitOthers;
  });
  return [points(v),
    el("div.letCatTop", tile(v.letter), el("div", el("small", S.catOf(r.c + 1, r.n)), el("b", el("bdi", r.cat)))),
    el("div.letItems", items), small(S.tapWrong), ready];
}

export default game;
