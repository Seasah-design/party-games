// حكي الجيران - the phone. It shows the question and the board too, for who can't see the big screen.
//
// While someone types, a new view never draws the field again: that would wipe the answer.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { MAX_ANSWER } from "./rules.js";

const S = strings.jiran;
const SEND_AFTER = 300; // ms of quiet before half an answer goes to the big screen

let drawn = "", clock = null, soon = null, secs = null;
let chosen = null; // the refused answer the leader tapped

const team = (side) => el("b.jiTeamName", { style: `--team:${S.teams[side].colour}` }, S.teams[side].name);
const say = (big, ...small) => el("div.jiSay", el("p.jiBig", big), small.filter(Boolean).map((text) => el("p.jiSmall", text)));

export default {
  playerView(v, api) {
    const moment = JSON.stringify({ ...v, ends: 0 });
    if (moment !== drawn || !api.root.firstChild) {
      drawn = moment;
      clearTimeout(soon);
      secs = null;
      const send = (msg) => api.send({ ...msg, id: v.id, m: v.m });
      const screen = () => api.root.replaceChildren(el("div.jiPhone", v.phase !== "teams" && scores(v), v.paused && el("p.jiSmall", S.paused), SCREENS[v.phase](v, send, screen)));
      if (v.phase !== "show") chosen = null;
      screen();
      const input = api.root.querySelector(".jiInput");
      if (input) { input.focus({ preventScroll: true }); if (navigator.vibrate && !v.again) navigator.vibrate([80, 40, 80]); }
    }
    clearInterval(clock);
    if (!secs || v.paused) return;
    const tick = () => {
      if (!secs || !secs.isConnected) { clearInterval(clock); return; }
      const left = Math.max(0, Math.ceil((v.ends - api.now()) / 1000));
      secs.textContent = left;
      secs.classList.toggle("hot", left <= 5);
    };
    tick();
    clock = setInterval(tick, 250);
  },
};

const scores = (v) => el("div.jiScores", [0, 1].map((side) => el(`div${v.side === side ? ".mine" : ""}`, { style: `--team:${S.teams[side].colour}` }, el("span", S.teams[side].name), el("b", String(v.score[side])))));

const ask = (v) => el("div.jiQ", el("h2", v.q), secs = el("b.jiSecs"));

const board = (v) => el("div.jiRows", v.rows.map((r, i) => el(`div${r ? (r[2] ? ".open" : ".shown") : ""}`, el("span", r ? r[0] : String(i + 1)), r && el("b", String(r[1])))));

const pots = (v) => el("div.jiPots", { role: "img", "aria-label": S.pots(v.broken) }, [0, 1, 2].map((i) => el("img.jiPot", { src: `games/jiran/${i < v.broken ? "broken" : "pot"}.svg`, alt: "" })));

function form(v, send, hint) {
  const input = el("input.jiInput", { maxLength: MAX_ANSWER, placeholder: S.placeholder, "aria-label": v.q, autocomplete: "off", enterKeyHint: "send", disabled: v.paused });
  const button = el("button.go.wide", { "data-main": "", disabled: true }, S.send);
  input.addEventListener("input", () => {
    button.disabled = !input.value.trim();
    clearTimeout(soon);
    soon = setTimeout(() => send({ t: "ans", a: input.value }), SEND_AFTER);
  });
  const onsubmit = (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    clearTimeout(soon);
    send({ t: "ans", a: input.value, done: true });
  };
  return el("form.jiForm", { onsubmit, noValidate: true }, hint, input, button);
}

const playing = (v, send) => [ask(v),
  v.me ? form(v, send, el("p.jiBig", v.again ? S.already(v.again.a) : v.steal ? S.youSteal : S.yourTurn))
    : say([S.turnOf, " ", el("bdi", v.name)], v.steal ? (v.active === v.side ? S.helpSteal : S.theySteal) : v.active === v.side ? S.thinkAhead : S.getReady),
  pots(v), board(v)];

const SCREENS = {
  teams: (v, send) => [el("h2", S.pickTeam),
    el("div.jiSides", v.teams.map((names, side) => el(`section.jiSide${v.side === side ? ".mine" : ""}`, { style: `--team:${S.teams[side].colour}` },
      el("h3", S.teams[side].name), el("p", names.map((name, i) => [i ? "، " : "", el("bdi", name)])),
      v.side !== side && el("button", { onclick: () => send({ t: "side", i: side }) }, S.join)))),
    v.ready ? el("p.jiSmall", S.waiting) : el("button.go.wide", { "data-main": "", onclick: () => send({ t: "ready" }) }, S.imReady)],
  face: (v, send) => [ask(v),
    v.me && !v.sent ? form(v, send, el("p.jiBig", S.youFace))
      : say(v.me ? S.sent : [el("bdi", v.names[0]), " × ", el("bdi", v.names[1])], S.faceHint),
    board(v)],
  faceShow: (v) => [el("h2", v.q),
    el("div.jiDuel", [0, 1].map((side) => el("div", { style: `--team:${S.teams[side].colour}` }, el("small", el("bdi", v.names[side])), el("b", v.hit[side] ? "✓ " : "✗ ", el("bdi", v.ans[side].trim() || S.nothing))))),
    el("p.jiBig", v.won === null ? S.bothWrong : [S.boardTo, " ", team(v.won)]), board(v)],
  turn: playing,
  steal: playing,
  check: (v) => [el("h2", v.q),
    el(`div.jiSay.jiGuess${v.guess.ok === null ? "" : v.guess.ok ? ".ok" : ".no"}`, el("p.jiSmall", el("bdi", v.name)), el("p.jiBig", v.guess.a ? el("bdi", v.guess.a) : S.timeUp, v.guess.ok === null ? "" : v.guess.ok ? " ✓" : " ✗"), v.guess.out && el("p.jiSmall", v.guess.out)),
    pots(v), board(v)],
  show(v, send, again) {
    const closed = v.rows.some((r) => !r[2]), miss = v.missed[chosen];
    if (!miss) chosen = null;
    return [el("h2", v.q),
      el("p.jiBig", v.gain.points ? [team(v.gain.side), " ", S.gain(v.gain.points, v.gain.stolen)] : S.noGain, v.gain.why && el("small.jiSmall", " ", v.gain.why)),
      board(v),
      v.source && el("p.jiSource", S.source(v.source)),
      v.leads && closed && v.missed.length > 0 && el("details.jiFix", { open: chosen !== null }, el("summary", S.unfair),
        el("p.jiSmall", miss ? S.fixRow : S.fixMiss),
        miss ? v.rows.map((r, row) => !r[2] && el("button", { onclick: () => { chosen = null; send({ t: "fix", i: v.missed.indexOf(miss), row }); } }, r[0]))
          : v.missed.map((m, i) => el("button", { style: `border-color:${S.teams[m.side].colour}`, onclick: () => { chosen = i; again(); } }, el("bdi", m.a)))),
      el("div.jiNext", el("button.go.wide", { "data-main": "", disabled: v.ready, onclick: () => send({ t: "ready" }) }, v.ready ? S.waiting : S.next))];
  },
  end: (v) => say(v.won < 0 ? S.tie : [S.winner, " ", team(v.won)], v.won >= 0 && (v.won === v.side ? S.youWon : S.youLost)),
};
