// التقط المايك - the phone: one big button, or two to vote. No rules here.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";

const S = strings.mic;
let thaw = null;    // timer: draw again when the ice is gone
let counting = null; // timer: the countdown on the button
const DOUBLE = 1200; // ms: a second tap this soon after catching the mic is not "I am done"
let shaken = "";    // the turn this phone already vibrated for

const vibrate = (pattern) => { if (navigator.vibrate) navigator.vibrate(pattern); };

/** Acts when the finger comes down, not when it goes up: this is a race. */
function quick(node, action) {
  node.addEventListener("pointerdown", (e) => { e.preventDefault(); action(); });
  node.addEventListener("click", (e) => { if (e.detail === 0) action(); }); // keyboard
  node.addEventListener("contextmenu", (e) => e.preventDefault());
  return node;
}

const say = (...text) => el("p.micSay", text);
const small = (...text) => el("p.micSmall", text);
const name = (v) => el("bdi", v.singer);

const TEXT = {
  teams: () => say(S.pickTeam),
  early: () => [el("p.micSay.red", S.notYours), small(S.frozen)], // pressed before the mic was open
  countdown: () => [say(S.remember), small(S.dontPress)],
  open: (v) => [v.note && small(v.note, " ", !v.out && S.freeAgain), (v.out ? small(v.team ? S.teamOut : S.youAreOut) : say(v.frozen ? S.pressAgain : S.remember))],
  buzzed: (v) => (v.me ? [el("p.micSay.gold", S.singNow), small(S.ownSong)] : [say(name(v), " ", S.hasMic), v.by && small(v.by), small(v.mate ? S.cheer : S.isItRight)]),
  singing: (v) => (v.me ? [el("p.micSay.gold", S.singNow), small(S.pressWhenDone), v.min > 0 && small(S.minNote(v.min)), small(S.ownSong)] : TEXT.buzzed(v)),
  voting: (v) => (v.me ? [say(S.bravo), small(S.theyVote)] : TEXT.buzzed(v)),
  result: (v) => (v.me || v.mate ? el("p.micSay.green", S.wellDone) : say(S.pointFor, " ", el("bdi", v.by || v.singer))),
  nobody: (v) => (v.note ? [small(v.note), say(S.noPoint)] : small(S.nobodyPhone)),
  back: () => [say(S.back), small(S.backText)],
  end: (v) => [say(S.over), say(S.place(v.rank, v.total)),
    (v.top || []).map(([who, points], i) => small(["🥇", "🥈", "🥉"][i], " ", el("bdi", who), `: ${points}`)),
    v.longest && small(S.longest, " ", el("bdi", v.longest[0]), ` · ${v.longest[1]}`)],
};

const game = {
  playerView(v, api) {
    clearTimeout(thaw);
    clearInterval(counting);
    const send = (msg) => api.send({ ...msg, id: v.id, r: v.r });
    const ice = ["countdown", "open"].includes(v.phase) && !v.out ? v.frozen - api.now() : 0;
    if (ice > 0) thaw = setTimeout(() => { if (api.root.contains(screen)) game.playerView(v, api); }, ice + 30);
    if (v.me && ["buzzed", "singing"].includes(v.phase) && shaken !== `${v.id} ${v.n}`) { shaken = `${v.id} ${v.n}`; vibrate([80, 40, 80]); }

    const screen = el(ice > 0 ? "div.micPhone.early" : "div.micPhone",
      el("p.micPoints", v.team && { style: `border-color:${v.team.colour}` }, v.team && [el("span", { style: `color:${v.team.colour}` }, v.team.name), " · "], S.points(v.score), v.time && ` · 🎤 ${v.time}`),
      el("div.micText", v.word && el("div.micPhoneWord", { style: `--n:${Math.max(6, Array.from(v.word).length)}` }, el("bdi", v.word)), TEXT[ice > 0 ? "early" : v.phase](v)),
      v.phase === "end" ? null : v.phase === "teams" ? teams(v, send) : ["buzzed", "singing", "voting"].includes(v.phase) && !v.me && !v.mate ? votes(v, send) : mic(v, ice > 0, send, api));
    api.root.replaceChildren(screen);
  },
};

function mic(v, frozen, send, api) {
  const live = v.phase === "open" && !v.out && !frozen;
  const [look, text] = frozen ? ["frozen", S.wait]
    : v.mate && v.phase !== "result" ? ["idle", S.yourTeam]
      : v.phase === "buzzed" ? ["won", S.sing]
        : v.phase === "singing" ? ["won", S.done]
          : live ? ["live", S.press]
            : v.phase === "open" ? ["idle", S.out]
              : ["idle", S.wait];
  const button = el(`button.micBuzz.${look}`, { "data-main": "" }, frozen || v.phase === "countdown" ? el("b.micLock", "🔒") : el("i.micIcon"), el("span", text));
  if (v.phase === "countdown") {
    const label = button.lastChild;
    const count = () => { label.textContent = String(Math.min(3, Math.max(1, Math.ceil((v.ends - api.now()) / 1000)))); };
    count();
    counting = setInterval(() => (button.isConnected ? count() : clearInterval(counting)), 100);
  }
  // A press during the countdown is sent too: that is what freezes you.
  if (live || (v.phase === "countdown" && !frozen)) {
    quick(button, () => { if (send({ t: "buzz" })) { button.classList.add("pressed"); vibrate(live ? 30 : [200, 60, 200]); } });
  }
  if (v.phase === "singing" && v.me) {
    const label = button.lastChild;
    const wait = () => { // until the song is long enough to count
      const left = Math.ceil(v.min - (api.now() - v.since) / 1000);
      label.textContent = left > 0 ? S.toGo(left) : S.done;
    };
    counting = setInterval(() => (button.isConnected ? wait() : clearInterval(counting)), 200);
    wait();
    quick(button, () => {
      if (api.now() - v.since < DOUBLE) return;
      if (send({ t: "done", n: v.n })) { button.classList.add("pressed"); vibrate(30); }
    });
  }
  return button;
}

function teams(v, send) {
  return el("div.micTeams", v.teams.map((t, i) => el("button", {
    style: `--team:${t.colour}`, "aria-pressed": String(v.mine === i), onclick: () => { if (send({ t: "team", i })) vibrate(20); },
  }, el("b", t.name), el("small", t.who.join("، ")))));
}

function votes(v, send) {
  const button = (value, icon, text) => quick(el(`button.micVote.${value ? "micYes" : "micNo"}`, { "aria-pressed": String(v.vote === value) }, icon, el("span", text)), () => {
    if (!send({ t: "vote", n: v.n, v: value })) return;
    for (const b of row.children) b.setAttribute("aria-pressed", String(b === (value ? yes : no)));
    vibrate(20);
  });
  const yes = button(true, "👍", S.right), no = button(false, "👎", S.wrong);
  const row = el("div.micVoteRow", yes, no);
  const cheat = quick(el("button.micCheat", { "aria-pressed": String(v.cheat) }, S.cheat), () => {
    if (send({ t: "cheat", n: v.n, v: !v.cheat })) vibrate(20);
  });
  return [row, cheat];
}

export default game;
