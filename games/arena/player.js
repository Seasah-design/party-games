// الساحة - the phone. No rules here: it shows what the big screen sends, and sends taps.
// Every screen has one title and at most one thing to do.
import strings from "../../strings.js";
import { el, shuffle } from "../../engine/ui.js";

const S = strings.arena;
let clock = null;
let drawn = "";
let chosen = { key: "", tile: null }; // tapped, not sent yet; kept when the screen is drawn again

const big = (icon) => el("div.arEmoji", icon);
const catLine = (c) => el("div.arCat", c.icon, " ", c.name);
const fresh = (key) => { if (chosen.key !== key) chosen = { key, tile: null }; };

const game = {
  playerView(v, api) {
    const key = JSON.stringify(v);
    if (key === drawn && api.root.firstChild) return;
    drawn = key;
    const send = (msg) => api.send({ ...msg, id: v.id });
    const time = el("span.arTime", { hidden: !v.ends });
    api.root.replaceChildren(el("div.arPhone",
      el("div.arBar", el("i.arDot", { style: `--c:${v.c}` }), v.phase !== "choose" && el("span", v.land ? S.tilesOf(v.land, v.of) : S.noLand), el("span", S.rightOf(v.right)), time),
      el("div.arBody", v.paused ? [big("⏸"), el("h2", S.paused)] : SCREENS[v.phase](v, send),
        v.next && !v.paused && nextButton(v, send))));

    clearInterval(clock);
    if (!v.ends) return;
    const asking = ["ask", "try", "speed"].includes(v.phase);
    const show = () => {
      if (!api.root.contains(time)) { clearInterval(clock); return; }
      const sec = Math.max(0, Math.ceil((v.ends - api.now()) / 1000));
      time.hidden = !!v.next && sec * 1000 > v.warn;
      time.textContent = String(sec);
      time.classList.toggle("low", asking && sec <= 5);
    };
    show();
    clock = setInterval(show, 200);
  },
};

/** The game goes on when everyone has pressed this. */
function nextButton(v, send) {
  const b = el("button.go.huge", { "data-main": "", disabled: v.next === "sent" }, v.next === "sent" ? S.waitOthers : S.next);
  b.addEventListener("click", () => { if (send({ t: "next", step: v.step })) b.disabled = true; });
  return b;
}

/**
 * One category at a time, when it is your turn. While others choose you can already mark yours.
 * In the final it is your strongest one.
 */
function chooseScreen(v, send) {
  const mine = v.mine.length > 0 && el("div.arMine", v.mine.map(catLine));
  if (!v.cats) {
    return [big(v.final ? "🏆" : "🗺️"), el("h2", !v.final ? S.pickSent : v.mine.length ? S.champSent : S.finalTitle), mine, el("p", v.land || !v.final ? S.waitOthers : S.noLandText)];
  }
  fresh(`${v.id}/${v.phase}/${v.mine.length}`);
  if (!v.cats.some((c) => c.k === chosen.tile && c.open)) chosen.tile = null; // someone else took it
  const go = el("button.go", { "data-main": "" });
  const buttons = v.cats.map((c) => {
    const b = el(`button${c.by.length ? ".taken" : ""}`, { disabled: !c.open, style: c.by.length ? `--c:${c.by[0]}` : "" }, el("b", c.icon), el("span", c.name));
    b.addEventListener("click", () => { chosen.tile = c.k; show(); });
    return b;
  });
  const show = () => {
    buttons.forEach((b, i) => {
      const on = v.cats[i].k === chosen.tile;
      b.classList.toggle("sel", on);
      b.setAttribute("aria-pressed", String(on));
    });
    go.disabled = !v.go || !chosen.tile;
    go.replaceChildren(!v.go ? el("bdi", S.otherPicks(v.ch)) : chosen.tile ? S.pickDone : S.pickOne);
  };
  const sendCat = (k) => { if (send({ t: "cat", k, step: v.step })) go.disabled = true; };
  go.addEventListener("click", () => sendCat(chosen.tile));
  const open = v.cats.filter((c) => c.open);
  const auto = v.go && el("button", { "data-auto": "", onclick: () => sendCat(shuffle(v.final ? open.slice(0, 3) : open)[0].k) }, S.pickAuto);
  show();
  return [el("h2", v.go ? (v.final ? S.pick1 : S.pickYours) : el("bdi", S.otherPicks(v.ch))), el("p", v.go ? (v.final ? S.pick1Text : S.pick3Text) : S.pickAhead), mine,
    el("div.arGrid", buttons), el("div.arStick", auto, go)];
}

/** The board in small: your own land is bright, the rest is dim. `tap` gets the index of a tile that may be attacked. */
function miniMap(v, tap) {
  const { rows, cols, t } = v.board;
  const cells = t.map((tile, i) => {
    const can = tap && tile.can;
    const cls = [can ? "can" : "", tile.mine ? "mine" : "", tile.hit ? "hit" : "", tile.got ? "got" : ""].filter(Boolean).map((c) => "." + c).join("");
    const cell = el(`${can ? "button" : "div"}.arCell${cls}`,
      { style: `--c:${tile.color};grid-row:${tile.r + 1};grid-column:${tile.c + 1}`, "aria-label": `${tile.owner}، ${tile.name}` }, tile.icon);
    if (can) cell.addEventListener("click", () => tap(i));
    return cell;
  });
  return { cells, map: el(`div.arPick${tap ? "" : ".small"}`, { style: `--cols:${cols};--rows:${rows}` }, cells) };
}

/** Whom to attack, and in which category. */
function pickScreen(v, send) {
  if (!v.go) return [el("h2", el("bdi", S.otherPicks(v.ch))), miniMap(v).map, el("p", v.land ? S.lookUp : S.noLandText)];
  fresh(`${v.id}/${v.step}`);
  const { t } = v.board;
  const go = el("button.go", { "data-main": "" });
  const { cells, map } = miniMap(v, (i) => { chosen.tile = i; show(); });
  const show = () => {
    const tile = t[chosen.tile];
    cells.forEach((cell, i) => cell.classList.toggle("sel", v.final ? !!tile && t[i].owner === tile.owner && t[i].can : i === chosen.tile));
    go.disabled = !tile;
    go.replaceChildren(tile ? el("bdi", S.attack(tile.owner, tile.name)) : S.chooseTile);
  };
  go.addEventListener("click", () => { if (chosen.tile != null && send({ t: "pick", tile: chosen.tile })) go.disabled = true; });
  show();
  return [el("h2", S.yourTurn), map, el("p", v.final ? S.stakeAll : S.stake), go];
}

/** Who took what, and how much is yours now. */
function recapScreen(v) {
  const { res } = v, { map } = miniMap(v);
  if (v.final) return [res.won && big("🏆"), el(`h2${res.won ? ".arRight" : ""}`, el("bdi", res.won ? S.tookAll(res.l) : res.lost ? S.lostLand : S.tookLand(res.w, res.l))), map,
    el("p", !v.land ? S.noLandText : res.won ? S.nowOwn(v.land, v.of) : S.lookUp)];
  const won = res.got ? res.me === "attack" : res.me === "defend";
  const title = res.got ? { attack: S.youTook(res.cat), defend: S.youLost(res.cat), "": S.tookFrom(res.a, res.d) }[res.me]
    : { attack: S.notTaken, defend: S.youKept(res.cat), "": S.keeps(res.d) }[res.me];
  return [won && big(res.got ? "🏆" : "🛡️"), el(`h2${won ? ".arRight" : ""}`, el("bdi", title)), map,
    el("p", !v.land ? S.noLandText : res.me ? (res.got ? S.nowOwn : S.tilesOf)(v.land, v.of) : S.lookUp)];
}

function askScreen(v, send) {
  const { q } = v, done = q.mine >= 0;
  const buttons = q.c.map((text, i) => {
    const b = el(`button${q.mine === i ? ".sel" : ""}`, { disabled: done, "data-choice": "" }, el("b", S.letters[i]), el("span", { dir: "auto" }, text));
    b.addEventListener("click", () => {
      if (b.disabled || !send({ t: "ans", s: q.s, i })) return;
      for (const x of buttons) x.disabled = true;
      b.classList.add("sel");
    });
    return b;
  });
  return [askBox(q, q.trial ? S.tryTitle : S.question(q.n)),
    el("div.arAnswers", buttons), el("p", done ? `${S.sent} ${S.waitOthers}` : S.chooseAnswer)];
}

/** The speed round: tap fast, or pass. */
function speedScreen(v, send) {
  const score = el("div.arRace", v.two.map((p) => el(`div.arRacer${p.on ? ".on" : ""}`, { style: `--c:${p.c}` }, el("bdi", p.name), el("b", String(p.n)))));
  if (!v.go) return [score, big(v.role === "crowd" ? "👀" : "✋"), el("h2", el("bdi", S.otherPicks(v.on))), el("p", S.lookUp)];
  const { q } = v, over = q.ok !== undefined;
  const all = [];
  const answer = (i, b) => { if (!b.disabled && send({ t: "ans", s: q.s, i })) for (const x of all) x.disabled = true; };
  q.c.forEach((text, i) => {
    const b = el(`button${over && i === q.ok ? ".ok" : over && i === q.mine ? ".sel" : ""}`, { disabled: over, "data-choice": "" }, el("b", over && i === q.ok ? "✓" : S.letters[i]), el("span", { dir: "auto" }, text));
    b.addEventListener("click", () => answer(i, b));
    all.push(b);
  });
  const pass = el("button", { disabled: over }, S.pass);
  pass.addEventListener("click", () => answer(-1, pass));
  const list = el("div.arAnswers", [...all]);
  all.push(pass);
  return [score, askBox(q), list, pass];
}

const askBox = (q, title) => el("div.arAsk", title && el("small", title), (q.ask || !q.clue) && el("small", q.ask), q.clue && el("span", { dir: "auto" }, q.clue), q.img && el("img", { src: q.img, alt: "" }));

function showScreen(v) {
  const { q } = v, right = q.mine === q.ok;
  return [el(`h2${right ? ".arRight" : ""}`, right ? S.right : q.mine < 0 ? S.noAnswer : S.wrong),
    el("div.arResult", q.c.map((text, i) => el(`div${i === q.ok ? ".ok" : ""}`, el("b", i === q.ok ? "✓" : S.letters[i]), el("span", { dir: "auto" }, text),
      el("div.arVotes", q.votes[i].map((p) => el(`span${p.main ? ".main" : ""}`, { style: `--c:${p.c}` }, el("bdi", p.name))))))),
    q.why && el("p", "💡 ", q.why)];
}

const SCREENS = {
  choose: chooseScreen,
  champ: chooseScreen,
  how: () => [big("👀"), el("h2", S.howTitle), el("p", S.lookUp)],
  try: askScreen,
  pick: pickScreen,
  ready: (v) => {
    const [a, b] = v.two;
    return [el("h2", el("bdi", v.role === "attack" ? S.youAttack(b.name) : v.role === "defend" ? S.youDefend(a.name) : S.attacks(a.name, b.name))),
      catLine(v.cat), miniMap(v).map, el("p", v.final ? (v.role === "crowd" ? S.lookUp : S.speedRule) : v.role === "crowd" ? S.youCrowd : v.role === "attack" ? S.stake : S.guard)];
  },
  ask: askScreen,
  show: showScreen,
  speed: speedScreen,
  recap: recapScreen,
  end: (v) => [big({ 1: "👑", 2: "🥈", 3: "🥉" }[v.rank] || "🎉"),
    el("h2", v.won ? S.youWon : S.place(v.rank)), !v.won && el("p", el("bdi", S.champion(v.champ))), el("p", v.why),
    v.mind && el("p.arGold", S.mind), miniMap(v).map],
};

export default game;
