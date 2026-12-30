// من أول ثانية - the phone: a buzzer, the year, or the DJ's card. No rules here.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";

const S = strings.songs;
const CLIPS = [1, 2, 3];
const MIDDLE = 1985; // where the year starts

let picked = { key: "", y: MIDDLE };
let clock = null, drawn = "";

export default {
  playerView(v, api) {
    const send = (msg) => api.send({ ...msg, key: v.key });
    const key = JSON.stringify(v);
    if (key === drawn && api.root.firstChild) return;
    drawn = key;
    const time = el("span.soTime");
    api.root.replaceChildren(el("div.soPhone",
      el("div.soBar", { style: `--c:${v.c}` }, el("b", S.pointsOf(v.score)), el("span", el("bdi", S.djIs(v.djName))), time),
      el("div.soBody", v.dj && SCREENS[v.phase] && !["broken", "end"].includes(v.phase) ? djScreen(v, send) : (SCREENS[v.phase] || SCREENS.load)(v, send))));
    clearInterval(clock);
    const show = () => {
      if (!time.isConnected) { clearInterval(clock); return; }
      time.textContent = v.ends ? String(Math.max(0, Math.ceil((v.ends - api.now()) / 1000))) : "";
    };
    show();
    clock = setInterval(show, 200);
  },
};

const big = (icon) => el("div.soEmoji", icon);

function buzzer(v, send) {
  const { news } = v;
  if (v.out) return [big("🙊"), el("h2", news && news.me ? (news.late ? S.youLate : S.youWrong) : S.youOut), el("p", S.nextClip)];
  const open = v.phase !== "cue";
  const buzz = el("button.soBuzzer", { "data-main": "", disabled: !open }, open ? S.buzz : S.soon);
  const pass = open && el("button", S.dontKnow);
  // pointerdown and not click: here every moment counts
  buzz.addEventListener("pointerdown", () => { if (!buzz.disabled && send({ t: "buzz", clip: v.clip })) buzz.disabled = true; });
  buzz.addEventListener("click", () => { if (!buzz.disabled && send({ t: "buzz", clip: v.clip })) buzz.disabled = true; });
  if (pass) pass.addEventListener("click", () => { if (send({ t: "pass", clip: v.clip })) pass.disabled = buzz.disabled = true; });
  return [news && el("p.soBad", news.me ? (news.late ? S.youLate : S.youWrong) : el("bdi", (news.late ? S.wasLate : S.wasWrong)(news.name))), el("h2", S.clipOf(CLIPS[v.clip])), buzz, pass];
}

const SCREENS = {
  load: (v) => [big("🎧"), el("h2", S.getsReady)],
  cue: buzzer,
  clip: buzzer,
  wait: buzzer,
  buzz: (v) => (v.buzz.me ? [big("🔔"), el("h1", S.youBuzzed)] : [big("🤐"), el("h2", el("bdi", S.answers(v.buzz.name)))]),
  year(v, send) {
    const song = [el("h2", el("bdi", v.title)), el("p", el("bdi", v.artist)), v.won > 0 ? el("p.soGold", S.youWon(v.won)) : el("p", v.winner ? el("bdi", S.knewIt(v.winner, S.pointsOf(v.pts))) : S.nobody)];
    if (v.said) return [...song, big(String(v.said)), el("p", S.yearSent)];
    if (picked.key !== v.key) picked = { key: v.key, y: MIDDLE };
    const [FIRST, LAST] = v.span;
    const shown = el("b.soPick", String(picked.y));
    const slide = el("input", { type: "range", min: String(FIRST), max: String(LAST), value: String(picked.y), dir: "ltr", "aria-label": S.whenOut });
    const set = (y) => { picked.y = Math.min(LAST, Math.max(FIRST, y)); shown.textContent = String(picked.y); slide.value = String(picked.y); };
    slide.addEventListener("input", () => set(Number(slide.value)));
    const go = el("button.go", { "data-main": "" }, S.yearSend);
    go.addEventListener("click", () => { if (send({ t: "year", y: picked.y })) go.disabled = true; });
    return [...song, el("h2", S.whenOut), el("div.soYearRow", { dir: "ltr" }, el("button", { onclick: () => set(picked.y - 1), "aria-label": "−1" }, "−"), shown, el("button", { onclick: () => set(picked.y + 1), "aria-label": "+1" }, "+")),
      slide, el("p", S.yearRule), go];
  },
  shown: (v) => [big(v.near ? "🎯" : "🎶"), v.year > 0 && el("h1", String(v.year)), el("h2", el("bdi", v.title)),
    v.said ? el("p", S.youSaid(v.said)) : null, v.near && el("p.soGold", S.nearYear),
    v.next && el("p", v.nextMe ? S.nextDjYou : el("bdi", S.nextDj(v.next)))],
  broken: () => [big("📡"), el("h2", S.broken)],
  end: (v) => [big(v.rank === 1 ? "👑" : "🎶"), el("h1", v.rank === 1 ? S.youChampion : S.place(v.rank)), v.rank > 1 && el("p", el("bdi", S.champion(v.best))), el("p.soGold", S.pointsOf(v.score))],
};

// ---------- the DJ: sees the answer, starts the first clip, and judges ----------

function djScreen(v, send) {
  const { dj, phase } = v;
  const card = el("div.soCard", el("b", { dir: "auto" }, dj.title), el("span", el("bdi", dj.artist), dj.artist && dj.year ? " · " : "", dj.year ? String(dj.year) : ""),
    dj.alts.length > 0 && el("small", S.alsoOk, " ", el("bdi", dj.alts.join("، "))));
  const button = (spec, text, msg, attributes = {}) => {
    const b = el(spec, attributes, text);
    b.addEventListener("click", () => { if (send(msg)) b.disabled = true; });
    return b;
  };
  if (phase === "buzz") {
    return [el("h2", el("bdi", S.djJudge(v.buzz.name))), card, el("p", S.djHear),
      el("div.soJudge", button("button.go.soYes", S.right, { t: "judge", ok: true }, { "data-judge": "ok" }), button("button.soNo", S.wrong, { t: "judge", ok: false }, { "data-judge": "no" }))];
  }
  const first = phase === "cue" && v.clip === 0;
  return [el("h2.soGold", S.youDj), card,
    first ? button("button.go.soPlay", `▶ ${S.clipOf(CLIPS[v.clip])}`, { t: "play", clip: v.clip }, { "data-main": "" })
      : el("p", { load: S.getsReady, cue: S.quiet, clip: S.listen, wait: S.whoKnows, year: S.djEnjoy, shown: S.djEnjoy }[phase] || ""),
    first && el("div.row", el("button", { onclick: () => send({ t: "move" }) }, S.move), button("button", S.other, { t: "other" }))];
}
