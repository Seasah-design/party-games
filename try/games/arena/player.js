// الساحة - the phone. No rules here: it shows what the big screen sends, and sends taps.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { Pad } from "../draw/ink.js";

const S = strings.arena;
let clock = null;
let drawn = "";
let easel = null; // the drawing pad, while this phone draws in a creative duel
let draft = { key: "", text: "" }; // what is being written, so that a redraw doesn't lose it
let chosen = { key: "", tile: null, opp: null, cat: null }; // what the challenger has tapped, before "attack"

const big = (icon) => el("div.arEmoji", icon);
const tag = (f) => el("span.arTag", { style: `--c:${f.c}` }, el("bdi", f.name));
const versus = (v) => el("div.arVs", tag(v.a), el("b", "⚔️"), tag(v.b));
const catLine = (c) => el("div.arCat", c.icon, " ", c.name);

const game = {
  playerView(v, api) {
    const key = JSON.stringify(v);
    if (key === drawn && api.root.firstChild) return;
    drawn = key;
    const send = (msg) => api.send({ ...msg, id: v.id });
    if (v.show && v.show.pad) { padScreen(v, send, api); return; }
    closeEasel();
    const time = el("span.arTime");
    const status = v.mode === "board" ? (v.out ? "✖" : S.tilesOf(v.land)) : "★".repeat(v.wins) + "☆".repeat(Math.max(0, 2 - v.wins));
    const clocks = []; // the duel's clocks on this screen, kept running below
    const screen = el("div.arPhone",
      el("div.arBar", el("i.arDot", { style: `--c:${v.c}` }), el("b", status), el("span", S.pointsOf(v.pts)), time),
      el("div.arBody", (SCREENS[v.phase] || SCREENS.spin)(v, send, api, clocks), v.paused && el("p.arGold", S.paused)));
    api.root.replaceChildren(screen);

    clearInterval(clock);
    const show = () => {
      if (!api.root.contains(time)) { clearInterval(clock); return; }
      time.hidden = !v.paused && !v.ends;
      time.textContent = v.paused ? "⏸" : Math.max(0, Math.ceil((v.ends - api.now()) / 1000));
      for (const [node, ms, since] of clocks) {
        const left = since ? Math.max(0, ms - (api.now() - since)) : ms;
        node.textContent = left >= 10000 ? Math.ceil(left / 1000) : (Math.ceil(left / 100) / 10).toFixed(1);
      }
    };
    show();
    clock = setInterval(show, 100);
  },
};

// ---------- creative duels ----------

function closeEasel() {
  if (!easel) return;
  clearInterval(easel.timer);
  easel.pad.close();
  easel = null;
}

/** Drawing. Built once for each round, so that a line is never cut off by a redraw. */
function padScreen(v, send, api) {
  const { show } = v, key = `arena/${v.id}/${v.a.p}/${v.b.p}/${show.r}/${show.clue}/${v.me}`;
  if (!easel || easel.key !== key || !easel.root.isConnected) {
    closeEasel();
    clearInterval(clock);
    const pad = new Pad(key, (msg) => easel.send({ t: "ink", r: show.r, ops: msg.ops }));
    const e = { key, pad, run: show.pad, time: el("span.arTime"), note: el("p.arGold") };
    e.root = el("div.arPhone.arDraw", el("div.arBar", el("b", el("bdi", show.clue)), e.time), pad.box, pad.tools, e.note);
    e.timer = setInterval(() => {
      if (!e.root.isConnected) { if (easel === e) closeEasel(); return; }
      e.time.textContent = e.v.paused ? "⏸" : Math.max(0, Math.ceil((e.v.ends - api.now()) / 1000));
      if (pad.lost) pad.resend();
    }, 200);
    e.v = v;
    e.send = send;
    easel = e;
    api.root.replaceChildren(e.root);
    pad.resend();
  }
  Object.assign(easel, { v, send });
  easel.pad.locked = v.phase !== "make" || !!v.paused;
  easel.note.textContent = v.paused ? S.paused : v.phase === "make" ? S.drawLive : S.theyVote;
  if (easel.run !== show.pad) { easel.run = show.pad; easel.pad.resend(); } // the big screen was refreshed
}

const askCard = (v) => el("div.arJudgeClue.arAskCard", el("span", { dir: "auto" }, v.show.clue));

function makeScreen(v, send) {
  const { show } = v;
  if (show.kind === "draw") return [versus(v), askCard(v), el("p", S.watchDraw)];
  if (show.kind === "act") {
    if (!show.acting) return [catLine(v.cat), askCard(v), el("h2", el("bdi", S.actsNow(show.actor))), show.mine && el("p", S.actSoon)];
    const done = el("button.go", { "data-main": "", disabled: v.paused }, S.actDone);
    done.addEventListener("click", () => { if (send({ t: "acted", r: show.r })) done.disabled = true; });
    return [el("h2.arGold", S.actYou), askCard(v), done];
  }
  if (show.text) return [big("🤫"), el("h2", S.textSent), el("p", el("bdi", show.text))];
  const key = `${v.id}/${v.a.p}/${v.b.p}/${show.r}/${show.clue}`;
  if (draft.key !== key) draft = { key, text: "" };
  const box = el("textarea", { rows: 3, maxlength: String(show.max), placeholder: S.textHint, "aria-label": S.textHint });
  box.value = draft.text;
  const go = el("button.go", { "data-main": "", disabled: !draft.text.trim() || v.paused }, S.textSend);
  box.addEventListener("input", () => { draft.text = box.value; go.disabled = !box.value.trim() || !!v.paused; });
  go.addEventListener("click", () => { if (send({ t: "text", r: show.r, text: box.value })) go.disabled = true; });
  return [el("h3", show.mine ? S.textDuel : S.textCrowd), askCard(v), box, go];
}

function voteScreen(v, send) {
  const { show } = v;
  if (show.mine) return [big("🤞"), el("h2", S.theyVote)];
  const group = (list, chosenAt, fav) => {
    const box = el("div.arChoices.arFour");
    list.forEach((text, i) => {
      if (text === null) return;
      const b = el(`button${chosenAt === i ? ".sel" : ""}`, { disabled: v.paused }, el("bdi", text));
      b.addEventListener("click", () => {
        if (!send({ t: "vote", r: show.r, i, fav })) return;
        for (const x of box.children) x.classList.remove("sel");
        b.classList.add("sel");
      });
      box.append(b);
    });
    return box;
  };
  const others = show.others.some((t) => t !== null);
  return [el("h2", S.voteFor[show.kind]), group(show.two, show.vote, false), others && [el("h2.arGold", S.voteCrowd), group(show.others, show.fav, true)]];
}

function shownScreen(v) {
  const { res } = v.show;
  return [big(res.me === "won" ? "🏅" : res.me === "lost" ? "😅" : "❤️"), el("h2", el("bdi", res.win ? S.roundTo(res.win) : S.roundTie)),
    el("p", res.n.map(([name, n], i) => [i ? " · " : "", el("bdi", `${name}: ${n}`)])), res.favs > 0 && el("p.arGold", S.yourHearts(res.favs))];
}

/** The crowd answers too: four choices, one try. Then the question before, and whether they had it. */
function crowdView(v, send) {
  const { crowd, was } = v;
  const past = was && el(`p.arWasMine${was.right === true ? ".ok" : was.right === false ? ".no" : ""}`,
    was.right === true ? "✓ " : was.right === false ? "✗ " : "", S.was, " ", el("bdi", was.answer));
  const head = [el("div.row.arFan", catLine(v.cat), el("b", S.fan(v.fan)))];
  if (!crowd) return [...head, el("p", S.watch), past];
  const buttons = crowd.c.map((text, i) => {
    const b = el(`button${crowd.mine === i ? ".sel" : ""}`, { disabled: crowd.mine >= 0 || v.paused || (v.list && v.list.shut) }, el("bdi", text));
    b.addEventListener("click", () => {
      if (buttons.some((x) => x.disabled) || !send({ t: "crowd", s: crowd.s, i })) return;
      for (const x of buttons) x.disabled = true;
      b.classList.add("sel");
    });
    return b;
  });
  return [...head, el("h2", crowd.mine >= 0 ? S.crowdDone : v.list ? (v.list.shut ? S.listShut : S.listBet) : S.crowdAsk), el("div.arChoices.arFour", buttons), past];
}

/** One clock of the duel; `clocks` keeps it ticking. */
function clockFor(v, p, clocks) {
  const [, ms, since] = v.clk.find(([id]) => id === p);
  const node = el("b");
  clocks.push([node, ms, since]);
  return node;
}

/** The challenger's map: their own land, and the tiles they may attack. */
function picker(v, send) {
  const { rows, cols, t } = v.board;
  const pickKey = v.id + v.ch.p + "board";
  if (chosen.key !== pickKey) chosen = { key: pickKey, tile: null };
  const go = el("button.go", { "data-main": "", disabled: chosen.tile == null }, chosen.tile == null ? S.chooseTile : `⚔️ ${t[chosen.tile][5]}`);
  go.addEventListener("click", () => { if (chosen.tile != null && send({ t: "pick", tile: chosen.tile })) go.disabled = true; });
  const grid = el("div.arPick", { style: `--cols:${cols};--rows:${rows}` }, t.map(([r, c, color, icon, state], i) => {
    const cell = el(state === 2 ? `button.arCell.can${chosen.tile === i ? ".sel" : ""}` : `div.arCell${state === 1 ? ".mine" : ""}`,
      { style: `--c:${color};grid-row:${r + 1};grid-column:${c + 1}` }, icon);
    if (state === 2) cell.addEventListener("click", () => {
      chosen.tile = i;
      for (const b of grid.querySelectorAll(".sel")) b.classList.remove("sel");
      cell.classList.add("sel");
      go.disabled = false;
      go.textContent = `⚔️ ${t[i][5]}`;
    });
    return cell;
  }));
  return [el("h2", S.youChallenge), el("p", S.chooseTile), grid, go];
}

/** With 2 or 3 players: the opponent (with 3) and one of three categories. */
function duelPicker(v, send) {
  const pickKey = v.id + v.ch.p + "duel";
  if (chosen.key !== pickKey) chosen = { key: pickKey, opp: v.opps ? null : "auto", cat: null };
  const go = el("button.go", { "data-main": "" }, "⚔️");
  const ready = () => { go.disabled = !(chosen.opp && chosen.cat); };
  go.addEventListener("click", () => {
    if (go.disabled) return;
    const msg = { t: "pick", cat: chosen.cat };
    if (v.opps) msg.opp = chosen.opp;
    if (send(msg)) go.disabled = true;
  });
  const group = (items, field, face) => {
    const box = el("div.arChoices");
    for (const it of items) {
      const value = field === "opp" ? it.p : it.k;
      const b = el(`button${chosen[field] === value ? ".sel" : ""}`, face(it));
      b.addEventListener("click", () => {
        chosen[field] = value;
        for (const x of box.children) x.classList.remove("sel");
        b.classList.add("sel");
        ready();
      });
      box.append(b);
    }
    return box;
  };
  ready();
  return [el("h2", S.youChallenge),
    v.opps && [el("p", S.chooseOpp), group(v.opps, "opp", (f) => tag(f))],
    el("p", S.chooseCat), group(v.opts, "cat", (c) => [el("b", c.icon), el("span", c.name)]), go];
}

const SCREENS = {
  spin: (v) => [big("🎲"), el("h2", S.waitSpin), v.out && [el("p.arGold", S.youOut), el("p", S.youOutText)]],
  pick: (v, send) => {
    if (v.board) return picker(v, send);
    if (v.opts) return duelPicker(v, send);
    return [big("🤔"), el("h2", el("bdi", S.otherPicks(v.ch.name)))];
  },
  predict: (v, send) => {
    if (v.judgeNext) return [big("⚖️"), el("h2", S.judgeNext), versus(v), catLine(v.cat), el("p", S.judgeNextText)];
    if (!v.can) {
      return [big("⚔️"), el("h2", el("bdi", v.me === v.a.p ? S.youAttack(v.b.name) : S.attacked(v.a.name))), catLine(v.cat), el("p", S.getReady)];
    }
    const box = el("div.arChoices.two");
    for (const f of [v.a, v.b]) {
      const b = el(`button${v.guess === f.p ? ".sel" : ""}`, { style: `--c:${f.c}` }, el("bdi", f.name));
      b.addEventListener("click", () => { if (send({ t: "guess", p: f.p })) { for (const x of box.children) x.classList.remove("sel"); b.classList.add("sel"); } });
      box.append(b);
    }
    return [el("h2", S.whoWins), catLine(v.cat), box, v.guess && el("p", el("bdi", S.guessed(v.guess === v.a.p ? v.a.name : v.b.name)))];
  },
  ready: (v) => [versus(v), catLine(v.cat), el("h2", v.cat.show ? S.showHow[v.cat.show] : S.getReady)],
  make: makeScreen,
  vote: voteScreen,
  shown: shownScreen,
  duel: (v, send, api, clocks) => {
    const mine = [v.a, v.b].find((f) => f.p === v.me); // this phone's player is in the duel
    if (v.judge) {
      const j = v.judge;
      const ok = el("button.go.arOk", { "data-main": "", "data-judge": "ok" }, S.correct);
      const no = el("button.arNo", { "data-judge": "pass" }, S.pass);
      const tap = (yes) => { if (ok.disabled) return; if (send({ t: "judge", s: j.s, ok: yes })) ok.disabled = no.disabled = true; };
      ok.addEventListener("click", () => tap(true));
      no.addEventListener("click", () => tap(false));
      return [el("h3", S.judgeTitle), el("p", el("bdi", S.judgeFor(v.turn.name))),
        el("div.arJudgeClue", j.img ? el("img", { src: j.img, alt: "" }) : el("span", { dir: "auto" }, j.clue)),
        el("div.arAnswer", el("small", S.answer), el("b", { dir: "auto" }, j.answer),
          j.alts.length ? el("small", S.alsoOk, ": ", el("bdi", j.alts.join("، "))) : null),
        el("div.arJudge", ok, no),
        mine && el("p", el("bdi", S.theirTurn(v.turn.name)), " · ", clockFor(v, v.turn.p, clocks))];
    }
    if (mine) {
      const myTurn = v.turn.p === mine.p;
      const them = mine.p === v.a.p ? v.b : v.a;
      return [el(`div.arMyClock${myTurn ? ".on" : ""}`, el("small", myTurn ? S.yourTurn : el("bdi", S.theirTurn(them.name))), clockFor(v, myTurn ? mine.p : them.p, clocks)),
        catLine(v.cat), el("p", S.watch)];
    }
    return [el("div.arTwo.slim", [v.a, v.b].map((f) => el(`div${v.turn.p === f.p ? ".on" : ""}`, { style: `--c:${f.c}` },
      el("bdi", f.name), clockFor(v, f.p, clocks)))), ...crowdView(v, send)];
  },
  recap: (v) => {
    const r = v.res;
    return [big(r.me === "won" ? "🏆" : r.me === "lost" ? "💥" : "⚔️"),
      el("h2", el("bdi", r.me === "won" ? S.youWon : r.me === "lost" ? S.youLost : S.beats(r.winner, r.loser))),
      r.star && el("h2.arGold", S.youStar, " ", S.prizes[r.star]),
      r.guess && el("p.arGold", r.guess === "right" ? S.guessRight : S.guessWrong),
      v.out && r.me !== "lost" && el("p", S.youOutText)];
  },
  end: (v) => [big(v.rank === 1 ? "👑" : ["", "", "🥈", "🥉"][v.rank] || "🎉"),
    el("h1", v.rank === 1 ? S.youChampion : S.place(v.rank)),
    v.rank !== 1 && el("p", el("bdi", S.champion(v.champ))), el("p.arGold", S.pointsOf(v.pts))],
};

export default game;
