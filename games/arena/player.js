// الساحة - the phone. No rules here: it shows what the big screen sends, and sends taps.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { makeDj } from "./dj.js";

const S = strings.arena;
let clock = null;
let drawn = "";
let deck = null; // the song player, while this phone is the judge of a song duel
let slot = { s: 0, at: null }; // where the player has tapped to put the song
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
    if (v.dj) { djScreen(v, send, api); return; }
    closeDeck();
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

/** The crowd answers too: four choices, one try. Then the question before, and whether they had it. */
function crowdView(v, send) {
  const { crowd, was } = v;
  const past = was && el(`p.arWasMine${was.right === true ? ".ok" : was.right === false ? ".no" : ""}`,
    was.right === true ? "✓ " : was.right === false ? "✗ " : "", S.was, " ", el("bdi", was.answer));
  const head = [el("div.row.arFan", catLine(v.cat), el("b", S.fan(v.fan)))];
  if (!crowd) return [...head, el("p", v.song ? S.songListen : S.watch), past];
  const buttons = crowd.c.map((text, i) => {
    const b = el(`button${crowd.mine === i ? ".sel" : ""}`, { disabled: crowd.mine >= 0 || v.paused }, el("bdi", text));
    b.addEventListener("click", () => {
      if (buttons.some((x) => x.disabled) || !send({ t: "crowd", s: crowd.s, i })) return;
      for (const x of buttons) x.disabled = true;
      b.classList.add("sel");
    });
    return b;
  });
  return [...head, el("h2", crowd.mine >= 0 ? S.crowdDone : v.song ? S.songWhere : S.crowdAsk), el("div.arChoices.arFour", buttons), past];
}

// ---------- the judge of a song duel ----------

function closeDeck() {
  if (!deck) return;
  clearInterval(deck.timer);
  deck.root.remove();
  deck = null;
}

/** The DJ's screen. It is built once and then only filled in again, so that the video goes on playing. */
function djScreen(v, send, api) {
  if (!deck || deck.root.parentNode !== api.root) {
    closeDeck();
    clearInterval(clock);
    const d = { v, send, told: 0, was: false };
    d.dj = makeDj((ev) => { if (ev === "bad") d.send({ t: "song", s: d.v.dj.s, ev }); });
    d.head = el("p");
    d.answer = el("div.arAnswer");
    d.hint = el("p.arGold");
    d.named = el("button.go", { "data-main": "", onclick: () => { d.named.disabled = d.send({ t: "named", s: d.v.dj.s }) !== false; } }, S.songNamed);
    d.other = el("button", { onclick: () => d.send({ t: "song", s: d.v.dj.s, ev: "bad" }) }, S.songOther);
    d.root = el("div.arPhone.arDj", el("div.arBody", el("h3", S.djTitle), d.head, d.dj.node, d.hint, d.answer, d.named,
      el("div.row", el("button", { onclick: () => d.dj.skip(30) }, S.songSkip), d.other)));
    deck = d;
    api.root.replaceChildren(d.root);
    // Tells the big screen when the song is heard and when it isn't, until it knows.
    d.timer = setInterval(() => {
      if (!d.root.isConnected) { closeDeck(); return; }
      const on = d.dj.heard();
      if (d.v.paused || d.v.song.shown || on === d.v.song.on || Date.now() - d.told < 600) return;
      d.told = Date.now();
      d.send({ t: "song", s: d.v.dj.s, ev: on ? "play" : "wait" });
    }, 150);
  }
  const d = deck;
  const { dj, song } = v;
  if (v.paused && !d.v.paused) d.dj.pause();
  if (!v.paused && d.v.paused) d.dj.resume();
  d.v = v;
  d.send = send;
  d.dj.show(dj);
  d.head.replaceChildren(el("bdi", S.judgeFor(v.turn.name)));
  d.hint.textContent = v.paused ? S.paused : song.shown ? (song.shown.ok ? S.songRight : S.songWrong) : song.on ? S.djLoud : S.djPress;
  d.answer.replaceChildren(el("b", { dir: "auto" }, dj.title), el("small", el("bdi", dj.artist), " · ", String(dj.year)),
    ...(dj.alts.length ? [el("small", S.alsoOk, ": ", el("bdi", dj.alts.join("، ")))] : []));
  d.named.disabled = !dj.heard || dj.named || !!v.paused;
  d.other.disabled = !!song.shown || !!v.paused;
}

/** The player's row of songs, oldest first, with a place to tap between every two. */
function songRow(v, send) {
  const { heard, cards } = v.line, { s, shown } = v.song;
  if (shown) {
    return [big(shown.ok ? "✅" : "❌"), el("h1", String(shown.year)), el("h2", el("bdi", shown.title)), el("p", el("bdi", shown.artist)),
      el("p.arGold", shown.ok ? S.songRight : S.songWrong)];
  }
  if (slot.s !== s) slot = { s, at: null };
  const go = el("button.go", { "data-main": "", disabled: !heard || slot.at == null || v.paused }, S.songPut);
  go.addEventListener("click", () => { if (slot.at != null && send({ t: "place", s, slot: slot.at })) go.disabled = true; });
  const gap = (i) => {
    const text = cards.length === 0 ? "" : i === 0 ? S.songBefore(cards[0][0]) : i === cards.length ? S.songAfter(cards[i - 1][0]) : S.songBetween(cards[i - 1][0], cards[i][0]);
    const b = el(`button.arGap${slot.at === i ? ".sel" : ""}`, text);
    b.addEventListener("click", () => {
      slot.at = i;
      for (const x of list.querySelectorAll(".sel")) x.classList.remove("sel");
      b.classList.add("sel");
      go.disabled = !heard || !!v.paused;
    });
    return b;
  };
  const list = el("div.arRowList", gap(0), cards.flatMap(([year, title], i) => [el("div.arCard", el("b", String(year)), el("bdi", title)), gap(i + 1)]));
  return [el("p", heard ? S.songWhere : S.songSoon), list, go];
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
      return [el(`div.arMyClock${myTurn ? ".on" : ""}${v.line ? ".slim" : ""}`, el("small", myTurn ? (v.song ? S.songTurn : S.yourTurn) : el("bdi", S.theirTurn(them.name))), clockFor(v, myTurn ? mine.p : them.p, clocks)),
        v.line ? songRow(v, send) : [catLine(v.cat), el("p", v.song ? S.songListen : S.watch)]];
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
