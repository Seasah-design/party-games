// الساحة - the phone. No rules here: it shows what the big screen sends, and sends taps.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";

const S = strings.arena;
let clock = null;
let drawn = "";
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
  ready: (v) => [versus(v), catLine(v.cat), el("h2", S.getReady)],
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
    return [versus(v), catLine(v.cat), el("div.arTwo", [v.a, v.b].map((f) => el(`div${v.turn.p === f.p ? ".on" : ""}`, { style: `--c:${f.c}` },
      el("bdi", f.name), clockFor(v, f.p, clocks)))), el("p", S.watch)];
  },
  recap: (v) => {
    const r = v.res;
    return [big(r.me === "won" ? "🏆" : r.me === "lost" ? "💥" : "⚔️"),
      el("h2", el("bdi", r.me === "won" ? S.youWon : r.me === "lost" ? S.youLost : S.beats(r.winner, r.loser))),
      r.guess && el("p.arGold", r.guess === "right" ? S.guessRight : S.guessWrong),
      v.out && r.me !== "lost" && el("p", S.youOutText)];
  },
  end: (v) => [big(v.rank === 1 ? "👑" : ["", "", "🥈", "🥉"][v.rank] || "🎉"),
    el("h1", v.rank === 1 ? S.youChampion : S.place(v.rank)),
    v.rank !== 1 && el("p", el("bdi", S.champion(v.champ))), el("p.arGold", S.pointsOf(v.pts))],
};

export default game;
