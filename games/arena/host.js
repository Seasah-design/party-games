// الساحة - the rules, the clocks, and the big screen.
//
//   spin (who challenges) > pick (a tile, or an opponent and a category) > predict (5 s)
//   > ready (3 s) > duel (chess clocks) > recap (8 s) > spin ... > end
//
// From 4 players there is a board and losers are out. With 2 or 3 there is no
// board: duels until someone has won two. The clocks run here only; phones only
// send taps. Only the judge's phone gets the answer, and only for the clue in play.
//
// The crowd plays too: everyone outside the duel, except the judge, gets each question on their
// phone with four choices and one try. The one with the most right answers in a duel wins a tile
// of the land that was lost; a player who was out comes back with it.
//
// The song category (زمن الأغاني) is played differently: each duelist has a row of songs in the
// order of their years, starting with one. A song plays on the judge's phone (see dj.js), and
// the player whose turn it is puts it in the right place in their row, on their phone.
// The clock only runs while the song is heard.
//
// Creative duels (write, act, draw) have no judge and no chess clock. Two rounds of
//   make (both write or draw at once, or act one after the other) > vote (everyone else) > shown
// and the most votes win; a tie gets one more round. In a writing duel the crowd writes too.
//
// In a "list" question the players name things in turn and the question stays until one of them passes.
import strings from "../../strings.js";
import { el, shuffle, store } from "../../engine/ui.js";
import { Ink } from "../draw/ink.js";
import { imageUrl, loadBank, SHOWS } from "./questions.js";
import { LAYOUTS, readLayout, touching } from "./layouts.js";
import { sounds, wake } from "./sound.js";

const S = strings.arena;
const MAX = 10;
const SPIN = 2000, PICK = 15000, PREDICT = 5000, READY = 2000, RECAP = 7000;
const BONUS = 500, PENALTY = 3000, GUESS = 10, WINS = 2;
const CROWD = 5;          // points for a right answer from the crowd
const STAR_MIN = 2;       // right answers in one duel to be the crowd's star
const STAR_POINTS = 20;   // the star's prize when there is no tile to win
const COMEBACKS = 2;      // so many players may come back into the arena in one game
const CHOICES = 4;
const LEVELS = ["hard", "easy"];
const SONG_TIME = 2;      // a song takes longer than a question: twice the time on the clock
const SONG_SHOW = 4000;   // the song's name and year, after each turn
const SONG_NAMED = 3000;  // extra time for naming the singer and the song
const SONG_MIN = 8;       // fewer songs left than this: another category
const SONG_FAILS = 4;     // so many songs in a row that don't play: another category
const CLOCKS = [20, 30, 45, 60];
const SETTINGS = "arena-set";
const COLORS = ["#ffb703", "#2ec4b6", "#ff5d8f", "#5aa9ff", "#a77dff", "#ff8c42", "#8ed34f", "#ff4d4d", "#4de1ff", "#f2e85c"];
const TIMED = ["spin", "pick", "predict", "ready", "make", "vote", "shown", "recap"];
const MAKE = { write: 45000, act: 20000, draw: 45000 };
const VOTE = 15000, SHOWN = 6000;
const ROUNDS = { write: 2, act: 2, draw: 1 }; // and one more when the votes are equal
const TEXT_MAX = 80;       // characters in a written answer
const CREATIVE = 0.4;      // this part of the board is creative duels
const LIST_BETS = 2;       // the crowd bets on a list before this many things are named
const biggest = Math.max(...Object.keys(LAYOUTS).map((n) => readLayout(Number(n)).tiles.length));

// The questions load once, when this file is first used.
let bank = null;
const RUN = Math.random().toString(36).slice(2); // a new one after a refresh: the phones send their drawings again
const loading = loadBank().then((b) => { bank = b; });

// st = {id, mode: "board"|"duel", phase, order, names, colors, alive, rows, cols, tiles: [{r, c, o, cat}],
//   cats: {key: {name, icon}}, decks: {key: [item indexes]}, next: {key: n}, challenged, challenger, defender,
//   tile, cat, options, opps, guesses, pred, wins, duelNo, judgeTurn, judge, duo, clocks, turn, since, seq, clue,
//   log, flash, swapped, result, ends, total, paused,
//   song: null | {on, heard, named, until, ok}, lines: {id: [item indexes, oldest first]}, fails,
//   crowd: null | {c: [choices], ok: [indexes of the right ones], picks: {id: index}}, fans: {id: {n, at}},
//   was: null | {answer, ok, picks: {id: was it right}}: the question before; comebacks,
//   show: null | {kind, round, i, actor, texts: {id: text}, order: [the two duelists as shown], others: [crowd writers as shown],
//     votes: {id: duelist}, favs: {id: writer}, sum: {id: votes in all rounds}, res: null | {n: {id: votes}, win}, done: [{i, win, text}]}}
let st = null;
let api = { players: () => [] };

// ---------- helpers ----------

const now = () => Date.now();
const online = () => api.players().filter((p) => p.online && st.order.includes(p.id)).map((p) => p.id);
const nameOf = (id) => (api.players().find((p) => p.id === id) || { name: st.names[id] || "؟" }).name;
const duelists = () => [st.challenger, st.defender];
const other = (id) => (id === st.challenger ? st.defender : st.challenger);
const landOf = (id) => st.tiles.filter((t) => t.o === id);
const isOn = (id) => online().includes(id);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const left = () => (st.paused && TIMED.includes(st.phase) ? st.paused : Math.max(0, st.ends - now()));

/** Is a duelist's clock running? In a song duel only while the song is heard. */
const running = () => st.phase === "duel" && !st.paused && (!st.song || st.song.on);

/** Milliseconds left on a duelist's clock. Only the one whose turn it is runs. */
function clockOf(id) {
  const base = st.clocks[id] || 0;
  return id === st.turn && running() ? Math.max(0, base - (now() - st.since)) : base;
}

/** Everyone who watches the duel and can answer from their phone. */
const crowdOf = () => st.order.filter((id) => !duelists().includes(id) && id !== judgeOf());

/** Tiles the challenger may attack: an opponent's tile, side by side with one of theirs. */
function targets() {
  const mine = landOf(st.challenger);
  return st.tiles.map((t, i) => i).filter((i) => {
    const t = st.tiles[i];
    return t.o !== st.challenger && st.alive[t.o] && mine.some((m) => touching(m, t));
  });
}

/**
 * Who can judge: everyone not in the duel and online, in turn. With 2 players, the one waiting.
 * The judge is chosen before the predictions and doesn't predict, so they gain nothing from either result.
 * A judge who takes over in the middle of a duel is, if possible, someone who didn't predict.
 */
function chooseJudge() {
  if (st.order.length === 2) { st.judge = null; return; }
  const free = st.order.filter((id) => !duelists().includes(id) && isOn(id));
  const clean = free.filter((id) => !(id in st.guesses));
  const list = clean.length ? clean : free;
  st.judge = list.length ? list[st.judgeTurn++ % list.length] : null;
}
// A song needs a phone to play it: without a free player, the waiting duelist's.
const judgeOf = () => (st.duo ? other(st.turn) : st.judge || (st.song ? other(st.turn) : null));

// ---------- rules ----------

function enter(phase, ms) {
  Object.assign(st, { phase, total: ms, ends: ms ? now() + ms : 0, paused: 0 });
}

function over() {
  if (st.mode === "board") return st.order.filter((id) => st.alive[id]).length <= 1;
  return st.order.some((id) => (st.wins[id] || 0) >= WINS);
}

function nextChallenge() {
  if (over()) { finish(); return; }
  const alive = st.order.filter((id) => st.alive[id]);
  const fresh = (list) => list.filter((id) => !st.challenged[id]);
  let pool = fresh(alive.filter(isOn));
  if (!pool.length) { st.challenged = {}; pool = alive.filter(isOn); }
  if (!pool.length) pool = fresh(alive).length ? fresh(alive) : alive;
  const challenger = pick(pool);
  st.challenged[challenger] = true;
  Object.assign(st, { challenger, defender: null, tile: null, cat: null, guesses: {}, result: null, swapped: false });
  if (st.mode === "duel") {
    const keys = shuffle(Object.keys(st.cats).filter(enough));
    const all = keys.length ? keys : shuffle(Object.keys(st.cats));
    const first = all.find(isShow); // one creative duel among the three, when there is one
    st.options = first ? shuffle([first, ...all.filter((k) => !isShow(k)).slice(0, 2)]) : all.slice(0, 3);
    st.opps = st.order.filter((id) => id !== challenger);
  }
  enter("spin", SPIN);
  sounds.spin();
}

const left0 = (key) => st.decks[key].length - st.next[key];
const isSongs = (key) => !!st.cats[key].song;
const isShow = (key) => !!st.cats[key].show;
const enough = (key) => left0(key) >= (isSongs(key) ? SONG_MIN : isShow(key) ? ROUNDS[st.cats[key].show] + 1 : 1);

function afterSpin() {
  enter("pick", PICK);
  sounds.up();
}

/** The challenger's choice, or a random one when the time is up. */
function choose(choice) {
  if (st.mode === "board") {
    st.tile = choice;
    st.defender = st.tiles[choice].o;
    st.cat = st.tiles[choice].cat;
  } else {
    st.defender = choice.opp;
    st.cat = choice.cat;
  }
  preload(st.cat, st.next[st.cat], 3); // while the others predict
  st.guesses = {};
  if (isShow(st.cat)) { st.judge = null; startReady(); return; } // those who vote must not bet on the result
  chooseJudge();
  const guessers = st.order.filter((id) => !duelists().includes(id) && id !== st.judge && isOn(id));
  if (guessers.length) { enter("predict", PREDICT); sounds.up(); } else startReady();
}

function autoChoose() {
  if (st.mode === "board") choose(pick(targets()));
  else choose({ opp: pick(st.opps), cat: pick(st.options) });
}

function startReady() {
  enter("ready", READY);
  sounds.beep();
}

function startDuel() {
  st.duelNo++;
  st.duo = st.order.length === 2;
  // Nobody to vote: an ordinary duel.
  if (isShow(st.cat) && !voters().length) {
    st.cat = pick(Object.keys(st.cats).filter((k) => !isShow(k)));
    st.swapped = true;
  }
  if (!st.duo && (!st.judge || !isOn(st.judge))) chooseJudge(); // chosen at the pick; gone since
  // A category with no clues left: the duel moves to the one with the most.
  if (!enough(st.cat)) {
    const best = Object.keys(st.cats).filter((k) => !isShow(k)).sort((a, b) => enough(b) - enough(a) || left0(b) - left0(a))[0];
    if (!enough(best)) for (const k of Object.keys(st.decks)) st.next[k] = 0; // every clue used: start again
    else { st.cat = best; st.swapped = true; }
  }
  Object.assign(st, {
    turn: st.challenger, since: now(), log: [], flash: null, song: null, lines: {}, fails: 0,
    crowd: null, fans: {}, was: null, show: null,
  });
  if (isShow(st.cat)) { startShow(); return; }
  setClocks();
  enter("duel", 0);
  if (!drawClue()) endByClues();
  sounds.go();
}

/** Full clocks for the duel's category; in a song duel also each duelist's first song. */
function setClocks() {
  for (const id of duelists()) {
    st.clocks[id] = st.clockMs * (isSongs(st.cat) ? SONG_TIME : 1);
    if (isSongs(st.cat)) st.lines[id] = [st.decks[st.cat][st.next[st.cat]++]];
  }
}

/** The next clue of the duel's category, never one used before in this game. */
function drawClue() {
  st.song = isSongs(st.cat) ? { on: false, heard: false, named: false, until: 0, ok: false } : null;
  st.crowd = null;
  if (left0(st.cat) <= 0) { st.clue = null; return false; }
  const i = st.decks[st.cat][st.next[st.cat]++];
  st.seq++;
  st.clue = { s: st.seq, cat: st.cat, i, n: 0 }; // n: how many things were named, in a list
  preload(st.cat, st.next[st.cat], 2); // the next photos, so they show at once
  if (crowdOf().length) st.crowd = { ...(st.song ? songChoices() : isList() ? { c: duelists().map(nameOf), ok: [] } : choicesFor(item(st.clue))), picks: {} };
  return true;
}

const isList = () => !!st.clue && item(st.clue).type === "list";
/** In a list the crowd bets on who gives up first: this is known when one of them does. */
const listLost = (p) => { if (st.crowd && isList()) st.crowd.ok = [duelists().indexOf(p)]; };

const plain = (text) => text.replace(/[\u064b-\u0652\u0640]/g, "").trim().toLowerCase();

/** Four choices for the crowd: the question's own wrong answers, or answers of others in its category. */
function choicesFor(it) {
  const taken = new Set([it.answer, ...it.alts].map(plain));
  const wrong = [];
  const add = (text, all) => {
    if (wrong.length >= CHOICES - 1 || all.some((a) => taken.has(plain(a)))) return;
    all.forEach((a) => taken.add(plain(a)));
    wrong.push(text);
  };
  shuffle(it.wrong).forEach((w) => add(w, [w]));
  shuffle(bank.cats[st.cat].items).forEach((o) => add(o.answer, [o.answer, ...o.alts]));
  const c = shuffle([it.answer, ...wrong]);
  return { c, ok: [c.indexOf(it.answer)] };
}

/** For a song, the crowd's choices are the places in the player's row. */
function songChoices() {
  const years = st.lines[st.turn].map(yearOf), year = yearOf(st.clue.i);
  const c = years.map((y, i) => (i ? S.songBetween(years[i - 1], y) : S.songBefore(y)));
  c.push(S.songAfter(years[years.length - 1]));
  return { c, ok: c.map((_, i) => i).filter((i) => fits(years, i, year)) };
}
const fits = (years, slot, year) => (slot === 0 || years[slot - 1] <= year) && (slot === years.length || year <= years[slot]);

/** The question is over: points for everyone in the crowd who had it right. */
function settleCrowd(ok) {
  const { crowd } = st;
  st.was = { answer: item(st.clue).answer, ok, picks: {} };
  if (!crowd) return;
  for (const [id, i] of Object.entries(crowd.picks)) {
    const right = crowd.ok.includes(i);
    st.was.picks[id] = right;
    if (!right) continue;
    st.pred[id] = (st.pred[id] || 0) + CROWD;
    st.fans[id] = { n: ((st.fans[id] || {}).n || 0) + 1, at: now() };
  }
  st.crowd = null;
}

/** The crowd's star of this duel, and their prize: a tile of the lost land, or points. */
function rewardStar(winner, lost) {
  const [id] = Object.keys(st.fans).filter((p) => st.fans[p].n >= STAR_MIN && !duelists().includes(p))
    .sort((a, b) => st.fans[b].n - st.fans[a].n || st.fans[a].at - st.fans[b].at);
  if (!id) return null;
  const star = { id, n: st.fans[id].n, prize: "points" };
  const inGame = st.order.filter((p) => st.alive[p]).length;
  const back = !st.alive[id];
  if (st.mode === "board" && lost.length > 1 && (!back || (inGame >= 3 && st.comebacks < COMEBACKS))) {
    const mine = landOf(id);
    const near = lost.filter((t) => mine.some((m) => touching(m, t)));
    pick(near.length ? near : lost).o = id;
    star.prize = back ? "back" : "tile";
    if (back) { st.alive[id] = true; st.comebacks++; }
  } else st.pred[id] = (st.pred[id] || 0) + STAR_POINTS;
  return star;
}
const item = (c) => bank.cats[c.cat].items[c.i];

/** Starts loading the photos of the next clues of a category, so the big screen doesn't wait for them. */
function preload(cat, from, count) {
  for (const i of st.decks[cat].slice(from, from + count)) {
    const it = bank.cats[cat].items[i];
    if (it.type === "image" && it.image) new Image().src = imageUrl(it.image);
  }
}

const yearOf = (i) => bank.cats[st.cat].items[i].year;

/** Starts or stops the clock with the song. */
function hear(on) {
  if (st.song.on === on) return;
  if (on) st.since = now(); else st.clocks[st.turn] = clockOf(st.turn);
  st.song.on = on;
  if (on) { st.song.heard = true; st.fails = 0; }
}

/** The player puts the song before place number `slot` in their row (0: before the oldest). Same year: both sides are right. */
function place(slot) {
  const p = st.turn, line = st.lines[p];
  const ok = fits(line.map(yearOf), slot, yearOf(st.clue.i));
  hear(false);
  settleCrowd(ok);
  st.clocks[p] += ok ? BONUS : -PENALTY;
  st.log.push({ p, cat: st.clue.cat, i: st.clue.i, ok, by: judgeOf() });
  st.flash = { ok, p, at: now() };
  if (ok) { line.splice(slot, 0, st.clue.i); sounds.ok(); } else sounds.pass();
  if (st.clocks[p] <= 0) { st.clocks[p] = 0; endDuel(p, "time"); return; }
  Object.assign(st.song, { ok, until: now() + SONG_SHOW });
}

/** After the song's name was shown: the other player's turn, or a new song for the same one. */
function afterSong() {
  if (st.song.ok) st.turn = other(st.turn);
  if (!drawClue()) endByClues();
}

/** The song doesn't play: another one, and no time lost. After a few in a row, another category. */
function badSong() {
  st.song.on = false;
  st.fails++;
  const rest = Object.keys(st.cats).filter((k) => !isSongs(k) && !isShow(k) && enough(k));
  if ((st.fails >= SONG_FAILS || left0(st.cat) <= 0) && rest.length) {
    Object.assign(st, { cat: pick(rest), swapped: true, lines: {}, log: [], flash: null });
    setClocks();
    st.since = now();
  }
  if (!drawClue()) endByClues();
}

/** The judge's decision: right (the other player's turn) or pass (−3 s, a new clue). */
function decide(ok) {
  if (st.phase !== "duel" || st.paused || !st.clue || st.song) return;
  const p = st.turn, t = now();
  if (ok && isList()) { // the same list, now for the other player
    st.clocks[p] = clockOf(p) + BONUS;
    st.clue = { ...st.clue, s: ++st.seq, n: st.clue.n + 1 };
    Object.assign(st, { flash: { ok, p, at: t }, turn: other(p), since: t });
    sounds.ok();
    return;
  }
  listLost(p);
  settleCrowd(ok);
  st.clocks[p] = clockOf(p) + (ok ? BONUS : -PENALTY);
  st.log.push({ p, cat: st.clue.cat, i: st.clue.i, ok, by: judgeOf() });
  st.flash = { ok, p, at: t };
  if (ok) sounds.ok(); else sounds.pass();
  if (st.clocks[p] <= 0) { st.clocks[p] = 0; endDuel(p, "time"); return; }
  if (ok) st.turn = other(p);
  st.since = t;
  if (!drawClue()) endByClues();
}

function endByClues() {
  const [a, b] = duelists();
  const loser = clockOf(a) < clockOf(b) ? a : clockOf(b) < clockOf(a) ? b : st.challenger; // a tie: the defender keeps the land
  endDuel(loser, "clues");
}

function endDuel(loser, reason) {
  for (const id of duelists()) st.clocks[id] = clockOf(id);
  if (st.crowd && st.clue) { listLost(loser); settleCrowd(false); } // answers to the question that was open still count
  const winner = other(loser);
  let taken = 0, star = null;
  if (st.mode === "board") {
    st.alive[loser] = false;
    const lost = landOf(loser);
    for (const t of lost) t.o = winner;
    star = rewardStar(winner, lost);
    taken = lost.filter((t) => t.o === winner).length;
  } else st.wins[winner] = (st.wins[winner] || 0) + 1;
  const right = Object.keys(st.guesses).filter((id) => st.guesses[id] === winner);
  for (const id of right) st.pred[id] = (st.pred[id] || 0) + GUESS;
  st.result = { winner, loser, reason, taken, right, star };
  st.clue = null;
  st.song = null;
  enter("recap", RECAP);
  sounds.win();
}

// ---------- creative duels ----------

/** Everyone who votes: all but the two duelists. */
const voters = () => st.order.filter((id) => !duelists().includes(id) && isOn(id));
const writers = () => (st.show.kind === "write" ? st.order.filter(isOn) : []);

function startShow() {
  st.show = { kind: st.cats[st.cat].show, round: 0, sum: Object.fromEntries(duelists().map((p) => [p, 0])), done: [] };
  nextRound();
  sounds.go();
}

function nextRound() {
  const { show } = st;
  if (left0(st.cat) <= 0) st.next[st.cat] = 0;
  Object.assign(show, {
    round: show.round + 1, i: st.decks[st.cat][st.next[st.cat]++], texts: {}, order: duelists(), others: [], votes: {}, favs: {}, res: null,
    actor: duelists()[show.round % 2], // the other one starts in the next round
  });
  enter("make", MAKE[show.kind]);
}

/** Everything is made (or the time is up): the second actor, or the vote. */
function afterMake() {
  const { show } = st;
  if (show.kind === "act" && show.actor === duelists()[(show.round - 1) % 2]) {
    show.actor = other(show.actor);
    enter("make", MAKE.act);
    sounds.go();
    return;
  }
  if (show.kind === "write") {
    show.order = shuffle(duelists()); // nobody knows who wrote what
    show.others = shuffle(Object.keys(show.texts).filter((id) => !duelists().includes(id)));
    if (duelists().some((p) => !show.texts[p])) { afterVote(); return; } // nothing to compare
  }
  if (!voters().length) { afterVote(); return; }
  enter("vote", VOTE);
  sounds.up();
}

function afterVote() {
  const { show } = st, [a, b] = duelists();
  const n = { [a]: 0, [b]: 0 };
  for (const p of Object.values(show.votes)) n[p]++;
  // Only one of them wrote something: that one gets every vote.
  if (show.kind === "write" && !show.texts[a] !== !show.texts[b]) n[show.texts[a] ? a : b] = Math.max(1, voters().length);
  for (const p of [a, b]) show.sum[p] += n[p];
  for (const p of Object.values(show.favs)) {
    st.pred[p] = (st.pred[p] || 0) + CROWD;
    st.fans[p] = { n: ((st.fans[p] || {}).n || 0) + 1, at: now() };
  }
  const win = n[a] > n[b] ? a : n[b] > n[a] ? b : null;
  show.res = { n, win };
  show.done.push({ i: show.i, win, text: (win && show.texts[win]) || "" });
  enter("shown", SHOWN);
  sounds.win();
}

function afterShown() {
  const { show } = st, [a, b] = duelists(), rounds = ROUNDS[show.kind];
  const tie = show.sum[a] === show.sum[b];
  if (show.round < rounds || (tie && show.round === rounds)) { nextRound(); sounds.go(); return; }
  endDuel(tie || show.sum[a] < show.sum[b] ? a : b, "votes"); // still a tie: the defender keeps the land
}

/** Did everyone send what this phase waits for? Then it ends early. */
function allDone() {
  const { show } = st;
  if (st.phase === "make") return show.kind === "write" && writers().every((id) => show.texts[id]);
  return voters().every((id) => show.votes[id] && (show.favs[id] || !show.others.some((o) => o !== id)));
}

function onShow(id, msg) {
  const { show } = st, mine = duelists().includes(id);
  if (!show || st.paused || msg.r !== show.round) return false;
  if (st.phase === "make") {
    if (msg.t === "text" && show.kind === "write" && typeof msg.text === "string" && !show.texts[id]) {
      const text = [...msg.text.replace(/\s+/g, " ").trim()].slice(0, TEXT_MAX).join("");
      if (!text) return false;
      show.texts[id] = text;
    } else if (msg.t === "acted" && show.kind === "act" && id === show.actor) { afterMake(); return true; }
    else return false;
  } else if (st.phase === "vote" && !mine && msg.t === "vote" && Number.isInteger(msg.i)) {
    const list = msg.fav === true ? show.others : show.order;
    const p = list[msg.i];
    if (!p || p === id) return false;
    (msg.fav === true ? show.favs : show.votes)[id] = p; // they may change their mind until all have voted
  } else return false;
  if (allDone()) NEXT[st.phase]();
  return true;
}

// The two drawings live here, not in st: they are big, and the phones have them too.
let sheets = { key: "", inks: {} };
function inkOf(id) {
  const key = `${st.id}/${st.duelNo}/${st.show.round}`;
  if (sheets.key !== key) sheets = { key, inks: {} };
  return (sheets.inks[id] = sheets.inks[id] || new Ink(1));
}

/** Changes to a drawing. After the time is up only the last bit still on its way, or all of it after a refresh of the big screen. */
function receiveInk(id, msg) {
  const { show } = st;
  if (!show || show.kind !== "draw" || msg.r !== show.round || !duelists().includes(id) || !Array.isArray(msg.ops)) return;
  const ink = inkOf(id);
  const late = st.phase === "vote" && (left() > VOTE - 1500 || !ink.lines.length || ink.again);
  if (st.phase === "vote" && !ink.lines.length) ink.again = true;
  if (st.phase === "make" || late) msg.ops.forEach((op) => ink.apply(op));
}

/** A creative duel on a phone. Who wrote what is told only after the vote. */
function showView(v, id) {
  const { show } = st, mine = duelists().includes(id), { phase } = st;
  v.show = { r: show.round, kind: show.kind, clue: bank.cats[st.cat].items[show.i].clue, mine };
  if (phase === "make") {
    if (show.kind === "act") Object.assign(v.show, { actor: nameOf(show.actor), acting: id === show.actor });
    if (show.kind === "write") Object.assign(v.show, { text: show.texts[id] || "", max: TEXT_MAX });
  }
  if (show.kind === "draw" && mine && phase !== "shown") v.show.pad = RUN;
  if (phase === "vote" && !mine) {
    const face = (p) => (show.kind === "write" ? show.texts[p] : nameOf(p));
    v.show.two = show.order.map(face);
    v.show.vote = show.order.indexOf(show.votes[id]);
    v.show.others = show.others.map((p) => (p === id ? null : show.texts[p])); // null: their own
    v.show.fav = show.others.indexOf(show.favs[id]);
  }
  if (phase === "shown") {
    v.show.res = { win: show.res.win ? nameOf(show.res.win) : "", me: mine ? (show.res.win === id ? "won" : show.res.win ? "lost" : "") : "",
      n: duelists().map((p) => [nameOf(p), show.res.n[p]]), favs: Object.values(show.favs).filter((p) => p === id).length };
  }
}

function finish() {
  enter("end", 0);
  sounds.end();
}

const NEXT = { spin: afterSpin, pick: autoChoose, predict: startReady, ready: startDuel, make: afterMake, vote: afterVote, shown: afterShown, recap: nextChallenge };

function togglePause() {
  if (st.phase === "duel") {
    if (st.paused) {
      st.paused = 0;
      st.since = now();
      if (st.song && st.song.until) st.song.until = now() + SONG_SHOW / 2;
    } else {
      st.clocks[st.turn] = clockOf(st.turn);
      st.paused = 1;
      if (st.song) st.song.on = false; // the judge's phone stops the song, and says when it plays again
    }
  } else if (TIMED.includes(st.phase)) {
    if (st.paused) { const ms = st.paused; st.paused = 0; st.ends = now() + ms; }
    else st.paused = Math.max(1000, st.ends - now());
  } else return;
  api.refresh();
}

// ---------- the clock ----------

let timer = null, lastSec = -1, lastSave = 0;

function tick() {
  if (!st || !api.root || !api.root.isConnected) { clearInterval(timer); timer = null; return; }
  if (st.phase === "duel" && !st.paused) {
    if (st.song && st.song.until && now() >= st.song.until) { afterSong(); api.refresh(); return; }
    if (clockOf(st.turn) <= 0) { st.clocks[st.turn] = 0; endDuel(st.turn, "time"); api.refresh(); return; }
    // The judge left: another one takes over.
    if (!st.duo && (!st.judge || !isOn(st.judge))) {
      const was = st.judge;
      chooseJudge();
      if (st.judge !== was) {
        if (st.song && !st.song.until) hear(false); // the song starts again on another phone
        api.refresh();
        return;
      }
    }
    if (now() - lastSave > 1000) { lastSave = now(); api.refresh(); return; } // keeps the saved clocks fresh
  } else if (TIMED.includes(st.phase) && !st.paused) {
    if (st.phase === "pick" && !isOn(st.challenger) && st.ends - now() > 3000) st.ends = now() + 3000; // gone: a random pick soon
    if (st.ends && now() >= st.ends) { st.ends = 0; NEXT[st.phase](); api.refresh(); return; }
    if (st.phase === "ready") { draw(); return; } // the 3, 2, 1 (draw only redraws when the number changes)
  }
  showTime();
}

// ---------- the game, for the engine ----------

const game = {
  id: "arena",
  minPlayers: 2,
  settings: loadSettings(),
  get state() { return st; },

  onStart(players, settings) {
    if (players.length > MAX) return S.tooMany;
    if (!bank) return S.notReady;
    const kind = (k) => { const { type } = bank.cats[k].items[0]; return SHOWS.includes(type) ? type : ""; };
    const keys = Object.keys(bank.cats).filter((k) => players.length > 2 || !kind(k)); // with two there is nobody to vote
    if (!keys.some((k) => !kind(k))) return S.noQuestions;
    const n = players.length, ids = players.map((p) => p.id);
    const board = n >= 4 ? readLayout(n) : null;
    // Each tile gets its own category; only when there are more tiles than categories do some repeat.
    let catList = [];
    const take = (from, count) => { for (let bag = []; count > 0; count--) { if (!bag.length) bag = shuffle(from); catList.push(bag.pop()); } };
    if (board) {
      const shows = keys.filter(kind), count = shows.length ? Math.round(board.tiles.length * CREATIVE) : 0;
      take(shows, count);
      take(keys.filter((k) => !kind(k)), board.tiles.length - count);
      catList = shuffle(catList);
    }
    const owners = {};
    if (board) shuffle([...new Set(board.tiles.map((t) => t.letter))]).forEach((letter, i) => { owners[letter] = ids[i]; });
    const decks = {}, next = {};
    for (const k of keys) {
      // Easy: easy clues first, in a random order within each level.
      // Hard: levels 2 and 3 mixed, and the easy ones only when those run out.
      const byLevel = {};
      bank.cats[k].items.forEach((it, i) => {
        const level = settings.level === "easy" ? it.level : it.level === 1 ? 2 : 1;
        (byLevel[level] = byLevel[level] || []).push(i);
      });
      decks[k] = Object.keys(byLevel).map(Number).sort((a, b) => a - b).flatMap((l) => shuffle(byLevel[l]));
      next[k] = 0;
    }
    st = {
      id: now().toString(36), mode: board ? "board" : "duel", order: ids,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      colors: Object.fromEntries(ids.map((id, i) => [id, COLORS[i % COLORS.length]])),
      alive: Object.fromEntries(ids.map((id) => [id, true])),
      rows: board ? board.rows : 0, cols: board ? board.cols : 0,
      tiles: board ? board.tiles.map((t, i) => ({ r: t.r, c: t.c, o: owners[t.letter], cat: catList[i] })) : [],
      cats: Object.fromEntries(keys.map((k) => [k, { name: bank.cats[k].name, icon: bank.cats[k].icon, song: bank.cats[k].items[0].type === "song", show: kind(k) }])),
      decks, next, challenged: {}, guesses: {}, pred: {}, wins: {}, duelNo: 0, judgeTurn: Math.floor(Math.random() * n),
      clockMs: settings.clock * 1000, seq: 0, clocks: {}, log: [], paused: 0, comebacks: 0,
    };
    sounds.start();
    nextChallenge();
    return undefined;
  },

  /** A tap from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(id, msg) {
    if (msg.id !== st.id || !st.order.includes(id)) return false;
    if (msg.t === "ink") { receiveInk(id, msg); return false; } // drawn at once; nothing for the phones to know
    if (["text", "acted", "vote"].includes(msg.t)) return onShow(id, msg);
    if (msg.t === "pick" && st.phase === "pick" && id === st.challenger && !st.paused) {
      if (st.mode === "board") {
        if (!Number.isInteger(msg.tile) || !targets().includes(msg.tile)) return false;
        choose(msg.tile);
      } else {
        const opp = st.opps.length === 1 ? st.opps[0] : msg.opp;
        if (!st.opps.includes(opp) || !st.options.includes(msg.cat)) return false;
        choose({ opp, cat: msg.cat });
      }
      return true;
    }
    if (msg.t === "guess" && st.phase === "predict") {
      if (duelists().includes(id) || id === st.judge || !duelists().includes(msg.p)) return false;
      st.guesses[id] = msg.p; // they may change their mind until the time is up
      return true;
    }
    if (msg.t === "judge" && st.phase === "duel" && id === judgeOf() && st.clue && msg.s === st.clue.s && typeof msg.ok === "boolean") {
      if (st.song) return false;
      decide(msg.ok);
      return true;
    }
    if (msg.t === "crowd" && st.phase === "duel" && st.clue && st.crowd && msg.s === st.clue.s && !st.paused) {
      const { crowd } = st;
      if (!crowdOf().includes(id) || id in crowd.picks || (st.song && !st.song.heard)) return false; // one try
      if (!Number.isInteger(msg.i) || msg.i < 0 || msg.i >= crowd.c.length) return false;
      if (isList() && st.clue.n >= LIST_BETS) return false; // too late to bet
      crowd.picks[id] = msg.i;
      return true;
    }
    if (st.phase === "duel" && st.song && st.clue && msg.s === st.clue.s && !st.paused) {
      const { song } = st;
      if (msg.t === "place" && id === st.turn && song.heard && !song.until) {
        if (!Number.isInteger(msg.slot) || msg.slot < 0 || msg.slot > st.lines[id].length) return false;
        place(msg.slot);
        return true;
      }
      if (id !== judgeOf()) return false;
      if (msg.t === "named" && song.heard && !song.named) {
        song.named = true;
        st.clocks[st.turn] += SONG_NAMED; // the clock counts down from here, so this also works while it runs
        sounds.ok();
        return true;
      }
      if (song.until) return false; // the song's name is on the screen
      if (msg.t === "song" && (msg.ev === "play" || msg.ev === "wait") && song.on !== (msg.ev === "play")) { hear(msg.ev === "play"); return true; }
      if (msg.t === "song" && msg.ev === "bad") { badSong(); return true; }
    }
    return false;
  },

  /** Everything this phone may know now. The answer only goes to the judge. */
  viewFor(id) {
    const { phase } = st;
    const v = {
      id: st.id, me: id, phase, mode: st.mode, c: st.colors[id], paused: !!st.paused,
      out: st.mode === "board" && !st.alive[id], land: landOf(id).length, wins: st.wins[id] || 0, pts: st.pred[id] || 0,
    };
    if (TIMED.includes(phase)) { if (st.paused) v.left = st.paused; else v.ends = st.ends; }
    const face = (p) => ({ p, name: nameOf(p), c: st.colors[p] });
    const cat = (k) => ({ k, ...st.cats[k] });
    if (phase !== "spin" && phase !== "end") v.ch = face(st.challenger);
    if (phase === "pick" && id === st.challenger) {
      if (st.mode === "board") {
        const can = targets();
        v.board = { rows: st.rows, cols: st.cols, t: st.tiles.map((t, i) => [t.r, t.c, st.colors[t.o], st.cats[t.cat].icon,
          can.includes(i) ? 2 : t.o === id ? 1 : 0, st.cats[t.cat].name]) };
      } else {
        v.opts = st.options.map(cat);
        if (st.opps.length > 1) v.opps = st.opps.map(face);
      }
    }
    if (["predict", "ready", "duel", "make", "vote", "shown"].includes(phase)) Object.assign(v, { a: face(st.challenger), b: face(st.defender), cat: cat(st.cat) });
    if (phase === "predict" && !duelists().includes(id)) {
      if (id === st.judge) v.judgeNext = true; // judges this duel, so no prediction
      else { v.guess = st.guesses[id] || null; v.can = true; }
    }
    if (["make", "vote", "shown"].includes(phase)) showView(v, id);
    if (phase === "duel") {
      if (st.clue && isList()) v.list = { shut: st.clue.n >= LIST_BETS };
      v.turn = face(st.turn);
      v.clk = duelists().map((p) => [p, st.clocks[p], p === st.turn && running() ? st.since : 0]);
      if (crowdOf().includes(id)) {
        v.fan = (st.fans[id] || { n: 0 }).n;
        if (st.crowd && st.clue && !(st.song && !st.song.heard)) v.crowd = { s: st.clue.s, c: st.crowd.c, mine: id in st.crowd.picks ? st.crowd.picks[id] : -1 };
        if (st.was) v.was = { answer: st.was.answer, right: id in st.was.picks ? st.was.picks[id] : null };
      }
      if (st.song && st.clue) songView(v, id);
      else if (id === judgeOf() && st.clue) {
        const it = item(st.clue);
        v.judge = { s: st.clue.s, type: it.type, clue: it.clue, img: it.image ? imageUrl(it.image) : "", answer: it.answer, alts: it.alts };
      }
    }
    if (phase === "recap") {
      const r = st.result;
      v.res = { winner: nameOf(r.winner), loser: nameOf(r.loser), me: id === r.winner ? "won" : id === r.loser ? "lost" : "",
        star: r.star && r.star.id === id ? r.star.prize : "",
        guess: id in st.guesses ? (st.guesses[id] === r.winner ? "right" : "wrong") : "" };
    }
    if (phase === "end") {
      const ranked = ranking();
      v.rank = ranked.indexOf(id) + 1;
      v.champ = nameOf(ranked[0]);
    }
    return v;
  },

  // After a refresh of the big screen the game waits, paused, for someone to press ▶.
  save: () => (st ? { ...st, savedAt: now() } : st),
  restore(data, hostSide) {
    if (!data || !Array.isArray(data.order) || !data.cats) return false;
    st = data;
    api = hostSide;
    if (st.phase === "duel" && !st.paused) {
      st.clocks[st.turn] = Math.max(1000, st.clocks[st.turn] - ((st.savedAt || st.since) - st.since));
      st.paused = 1;
    } else if (TIMED.includes(st.phase) && !st.paused) st.paused = Math.max(3000, st.ends - (st.savedAt || now()));
    delete st.savedAt;
    return true;
  },

  settingsView(settings, hostSide) {
    api = hostSide;
    const save = () => store.set(SETTINGS, settings);
    const status = el("div.arBank");
    const show = () => {
      if (!bank) { status.replaceChildren(el("p.note", S.loading)); return; }
      const cats = Object.values(bank.cats);
      const items = cats.reduce((n, c) => n + c.items.length, 0);
      status.replaceChildren(
        el("p.note", S.bank(cats.length, items)),
        el("div.arCats", cats.map((c) => el("span", c.icon, " ", c.name, " ", el("small", String(c.items.length))))),
        cats.length < biggest && el("p.note", S.fewCats(cats.length, biggest)),
        bank.problems.length > 0 && el("p.note", S.badLines, " ", el("bdi", bank.problems.join("، "))));
    };
    show();
    loading.then(show);
    return el("div",
      el("div.arHow", S.how.map(([icon, text]) => el("div", el("b", icon), text))),
      el("label.field", S.clockTime,
        el("select", { value: String(settings.clock), onchange: (e) => { settings.clock = Number(e.target.value); save(); } },
          CLOCKS.map((s) => el("option", { value: String(s) }, S.seconds(s))))),
      el("label.field", S.levelLabel,
        el("select", { value: settings.level, onchange: (e) => { settings.level = e.target.value; save(); } },
          LEVELS.map((l) => el("option", { value: l }, S.levels[l])))),
      status);
  },

  hostView(state, hostSide) {
    api = hostSide;
    draw();
    if (!timer) timer = setInterval(tick, 100);
  },
};

/** A song duel on a phone: the judge gets the video and the answer, the player their row of songs. */
function songView(v, id) {
  const it = item(st.clue), { song } = st, s = st.clue.s;
  v.song = { s, on: song.on, shown: song.until ? { ok: song.ok, year: it.year, artist: it.artist, title: it.answer } : null };
  if (id === judgeOf()) {
    v.dj = { s, ids: it.ids, start: it.start, artist: it.artist, title: it.answer, alts: it.alts, year: it.year, heard: song.heard, named: song.named };
  } else if (id === st.turn) {
    v.line = { heard: song.heard, cards: st.lines[id].map((i) => { const c = bank.cats[st.cat].items[i]; return [c.year, c.answer, c.artist]; }) };
  }
}

function loadSettings() {
  const saved = store.get(SETTINGS) || {};
  return { clock: CLOCKS.includes(saved.clock) ? saved.clock : 30, level: LEVELS.includes(saved.level) ? saved.level : "hard" };
}

/** Best first: on a board by land, then by duels won; then by prediction points. */
function ranking() {
  const score = (id) => (st.mode === "board" ? landOf(id).length * 1000 : (st.wins[id] || 0) * 1000) + (st.pred[id] || 0);
  return [...st.order].sort((a, b) => score(b) - score(a));
}

// ---------- big screen ----------

let ui = null; // {root, stage, info, clock, pauseButton, key, clocks: {id: el}, spin}

const dot = (id) => el("i.arDot", { style: `--c:${st.colors[id]}` });
const tag = (id) => el("span.arTag", { style: `--c:${st.colors[id]}` }, el("bdi", nameOf(id)));
const catBadge = (k) => el("span.arCat", st.cats[k].icon, " ", st.cats[k].name);
const secs = (ms) => (ms >= 10000 ? String(Math.ceil(ms / 1000)) : (Math.ceil(ms / 100) / 10).toFixed(1));

function clue(c, big) {
  const it = item(c);
  if (it.type === "song") return el("span.arMini", String(it.year));
  if (it.type === "image" && it.image) return el(big ? "div.arClue.img" : "span.arMini.img", el("img", { src: imageUrl(it.image), alt: "" }));
  const size = [...it.clue].length;
  const short = size <= 4 ? ".short" : size > 45 ? ".tiny" : size > 22 ? ".long" : "";
  return el(big ? `div.arClue${short}` : "span.arMini", { dir: "auto" }, it.clue);
}

/** The middle of the big screen in a song duel: the notes while it plays, then the answer, and the player's row. */
function songStage() {
  const it = item(st.clue), { song } = st;
  const placed = song.until && song.ok ? st.clue.i : -1;
  return el("div.arSong", { style: `--c:${st.colors[st.turn]}` },
    song.until
      ? el(`div.arSongCard.shown${song.ok ? ".ok" : ".no"}`, el("b", String(it.year)), el("span", it.answer), el("small", it.artist))
      : el(`div.arSongCard${song.on ? ".on" : ""}`, el("div.arNotes", el("i", "🎵"), el("i", "🎶"), el("i", "🎵")),
        el("span", song.on ? S.songWhere : S.songSoon)),
    el("p", el("bdi", S.songRow(nameOf(st.turn)))),
    el("div.arLine", st.lines[st.turn].map((i) => { const c = bank.cats[st.cat].items[i];
      return el(`div${i === placed ? ".new" : ""}`, el("b", String(c.year)), el("small", c.answer)); })));
}

/** The board: each tile in its owner's colour, with its category; a thick line where two lands meet. */
function boardView(opts = {}) {
  const at = (r, c) => st.tiles.find((t) => t.r === r && t.c === c);
  const can = st.phase === "pick" ? targets() : [];
  const first = {}; // where each name is written: the first tile of each land
  st.tiles.forEach((t, i) => { if (!(t.o in first)) first[t.o] = i; });
  return el("div.arBoard", { style: `--cols:${st.cols};--rows:${st.rows}` }, st.tiles.map((t, i) => {
    const edge = (r, c) => { const n = at(r, c); return !n || n.o !== t.o; };
    const cls = [
      edge(t.r - 1, t.c) ? "et" : "", edge(t.r + 1, t.c) ? "eb" : "", edge(t.r, t.c + 1) ? "er" : "", edge(t.r, t.c - 1) ? "el" : "",
      t.o === st.challenger && ["pick", "predict", "ready"].includes(st.phase) ? "ch" : "",
      can.includes(i) ? "can" : "", i === st.tile && ["predict", "ready"].includes(st.phase) ? "hit" : "",
      opts.spin === t.o ? "lit" : "",
    ].filter(Boolean).map((c) => "." + c).join("");
    return el(`div.arTile${cls}`, { style: `--c:${st.colors[t.o]};grid-row:${t.r + 1};grid-column:${t.c + 1}` },
      el("b", st.cats[t.cat].icon), el("small", st.cats[t.cat].name),
      first[t.o] === i && el("em", el("bdi", nameOf(t.o))));
  }));
}

/** The players at the side: land or wins, and prediction points. */
function sideList(spinOn) {
  return el("div.arSide", ranking().map((id) => el(`div.arRow${st.alive[id] ? "" : ".out"}${spinOn === id ? ".lit" : ""}${id === st.challenger && st.phase !== "spin" && st.phase !== "end" ? ".ch" : ""}`,
    { style: `--c:${st.colors[id]}` }, dot(id), el("bdi", nameOf(id)),
    el("span", st.mode === "board" ? (st.alive[id] ? S.tilesOf(landOf(id).length) : "✖") : "★".repeat(st.wins[id] || 0) + "☆".repeat(WINS - (st.wins[id] || 0))),
    el("small", S.pointsOf(st.pred[id] || 0)))));
}

const centre = () => (st.mode === "board" ? boardView({ spin: st.phase === "spin" && ui && ui.spin }) : el("div.arDuelBoard", el("h2", S.firstToTwo),
  el("div.arStars", st.order.map((id) => el("div", { style: `--c:${st.colors[id]}` }, el("bdi", nameOf(id)),
    el("b", "★".repeat(st.wins[id] || 0) + "☆".repeat(WINS - (st.wins[id] || 0))), el("small", S.pointsOf(st.pred[id] || 0)))))));

/** The board (or the duel score) with the players beside it. */
function mapView(spinOn) {
  return st.mode === "board" ? el("div.arMap", centre(), sideList(spinOn)) : el("div.arMap.solo", centre());
}

function versus() {
  return el("div.arVs", tag(st.challenger), el("b", "⚔️"), tag(st.defender));
}

const STAGES = {
  spin: () => [mapView(ui.spin), el("div.arBanner", el("h2", S.spinning), el("h1.arSpin", el("bdi", ui.spin ? nameOf(ui.spin) : "…")))],
  pick: () => [mapView(),
    el("div.arBanner.low", el("h2", el("bdi", st.mode === "board" ? S.picksTile(nameOf(st.challenger)) : S.picksDuel(nameOf(st.challenger)))),
      st.mode === "duel" && el("div.arOptions", st.options.map((k) => catBadge(k))))],
  predict: () => [mapView(),
    el("div.arBanner", versus(), catBadge(st.cat), el("h2", S.predictNow), el("p", S.predicted(Object.keys(st.guesses).length)),
      st.judge && el("p", el("bdi", S.judgeIs(nameOf(st.judge)))))],
  ready: () => [mapView(),
    el("div.arBanner", versus(), catBadge(st.cat), el("h1.arCount", String(Math.max(1, Math.ceil(left() / 1000)))))],
  duel: () => {
    ui.clocks = {};
    const side = (id) => {
      const time = el("b");
      ui.clocks[id] = time;
      return el(`div.arClock${id === st.turn ? ".on" : ""}`, { style: `--c:${st.colors[id]}` },
        el("bdi.arWho", nameOf(id)), time,
        st.flash && st.flash.p === id && now() - st.flash.at < 1500 && el(`span.arFlash${st.flash.ok ? ".ok" : ".no"}`, st.flash.ok ? "✓ +0.5" : "−3"));
    };
    const judge = judgeOf();
    ui.crowd = el("span.arCrowd");
    return [el("div.arDuel",
      el("div.arDuelTop", el("span.arNo", S.duelNo(st.duelNo)), catBadge(st.cat), st.swapped && el("small", S.swapped(st.cats[st.cat].name)),
        st.was && !st.song && el("small.arWas", S.was, " ", el("bdi", st.was.answer))),
      el("div.arArena", side(st.challenger), st.clue && st.song ? songStage() : st.clue ? clue(st.clue, true) : el("div.arClue", "…"), side(st.defender)),
      el("div.arDuelBottom", el("span", judge ? (st.song ? S.djIs : S.judgeIs)(nameOf(judge)) : S.judgeHere), ui.crowd,
        st.song
          ? !st.song.until && el("button", { onclick: () => { if (st.song && !st.song.until && !st.paused) { badSong(); api.refresh(); } } }, S.songOther)
          : [el("button", { onclick: () => { decide(true); api.refresh(); } }, S.correct),
            el("button", { onclick: () => { decide(false); api.refresh(); } }, S.pass)]))];
  },
  make: () => {
    const { show } = st, wrote = writers();
    if (show.kind === "draw") return [showFrame(show.order.map((p) => sheet(p)))];
    if (show.kind === "act") return [showFrame([showClue(), el("h1.arActor", { style: `--c:${st.colors[show.actor]}` }, "🎭 ", el("bdi", nameOf(show.actor)))])];
    return [showFrame([showClue(), el("div.arWrote", duelists().map((p) => el(`span.arTag${show.texts[p] ? "" : ".wait"}`, { style: `--c:${st.colors[p]}` }, show.texts[p] ? "✓ " : "✍️ ", el("bdi", nameOf(p)))),
      el("p", S.wrote(wrote.filter((id) => show.texts[id]).length, wrote.length)))])];
  },
  vote: () => [showFrame(showCards(), S.voted(Object.keys(st.show.votes).length, voters().length))],
  shown: () => [showFrame(showCards(), el("bdi", st.show.res.win ? S.roundTo(nameOf(st.show.res.win)) : S.roundTie))],
  recap: () => {
    const r = st.result;
    return [el("div.arRecap",
      el("h1", el("bdi", S.beats(nameOf(r.winner), nameOf(r.loser)))),
      el("p", r.reason === "clues" ? S.outOfClues : r.reason === "votes" ? S.byVotes(...[r.winner, r.loser].map((p) => st.show.sum[p])) : "",
        st.mode === "board" ? [" ", el("bdi", S.takesLand(nameOf(r.winner), r.taken)), " ", el("bdi", S.isOut(nameOf(r.loser)))] : ""),
      el("div.arLog", st.log.slice(-24).map((e) => el(`div${e.ok ? ".ok" : ".no"}`, { style: `--c:${st.colors[e.p]}` },
        clue(e, false), el("bdi", item(e).artist ? `${item(e).answer} - ${item(e).artist}` : item(e).answer), el("b", e.ok ? "✓" : "⏭"))),
        r.reason === "votes" && st.show.done.map((d) => el("div.arRound", { style: `--c:${d.win ? st.colors[d.win] : "#888"}` },
          el("small", el("bdi", bank.cats[st.cat].items[d.i].clue)), el("bdi", d.text || (d.win ? `🏅 ${nameOf(d.win)}` : S.roundTie))))),
      r.star && el("p.arStar", el("bdi", (r.reason === "votes" ? S.starHearts : S.star)(nameOf(r.star.id), r.star.n)), " ", S.prizes[r.star.prize]),
      r.reason !== "votes" && el("p.arGuess", r.right.length ? [S.rightGuess, " ", ...r.right.map(tag)] : S.noRightGuess))];
  },
  end: () => {
    const ranked = ranking();
    const best = [...st.order].sort((a, b) => (st.pred[b] || 0) - (st.pred[a] || 0))[0];
    return [el("div.arEnd",
      el("div.arCrown", "👑"),
      el("h1", el("bdi", S.champion(nameOf(ranked[0])))),
      st.pred[best] ? el("h3", el("bdi", S.bestGuesser(nameOf(best), st.pred[best]))) : null,
      sideList(),
      el("div.row", el("button.go.huge", { onclick: api.start }, S.newGame), el("button.huge", { onclick: api.toLobby }, strings.common.toLobby)))];
  },
};

// The big screen of a creative duel.
const showClue = () => el(`div.arClue${[...bank.cats[st.cat].items[st.show.i].clue].length > 45 ? ".tiny" : ".long"}`, { dir: "auto" }, bank.cats[st.cat].items[st.show.i].clue);
const sheet = (id, extra) => el("div.arSheet", { style: `--c:${st.colors[id]}` }, el("div.paper", inkOf(id).canvas), el("b", el("bdi", nameOf(id)), extra));
const showFrame = (middle, foot) => el(`div.arShow.${st.show.kind}`,
  el("div.arDuelTop", el("span.arNo", S.round(st.show.round)), catBadge(st.cat), st.swapped && el("small", S.swapped(st.cats[st.cat].name)),
    (st.phase !== "make" || st.show.kind === "draw") && el("b.arAsk", { dir: "auto" }, bank.cats[st.cat].items[st.show.i].clue)),
  el("div.arShowMid", middle), el("p.arShowFoot", foot || S.showHow[st.show.kind]));

/** What the two made, and what the crowd wrote. Names and votes only after the vote. */
function showCards() {
  const { show } = st, { res } = show;
  const votes = (p) => res && el("span.arVotes", ` ${"❤️".repeat(Math.min(5, res.n[p]))} ${res.n[p]}`);
  const win = (p) => (res && res.win === p ? ".win" : "");
  if (show.kind === "draw") return show.order.map((p) => { const s = sheet(p, votes(p)); if (win(p)) s.classList.add("win"); return s; });
  const two = el("div.arTwoCards", show.order.map((p) => el(`div.arMade${win(p)}`, { style: `--c:${res || show.kind === "act" ? st.colors[p] : "var(--sand)"}` },
    show.kind === "act" ? el("h1", el("bdi", nameOf(p))) : el("h2", { dir: "auto" }, show.texts[p] || "…"),
    res && el("small", show.kind === "write" && el("bdi", nameOf(p)), votes(p)))));
  if (!show.others.length) return [two];
  const hearts = (p) => Object.values(show.favs).filter((x) => x === p).length;
  return [two, el("p.arCrowd", S.fromCrowd), el("div.arOthers", show.others.map((p) => el("div", { dir: "auto" }, show.texts[p],
    res && el("small", " ", el("bdi", nameOf(p)), hearts(p) ? ` ❤️ ${hearts(p)}` : ""))))];
}

function draw() {
  if (!ui || ui.root !== api.root || !api.root.contains(ui.stage)) {
    ui = { root: api.root, stage: el("div.arStage"), info: el("span.arInfo"), clock: el("div.arTimer"), spin: null };
    const end = el("button", { title: S.end, "aria-label": S.end, onclick: () => {
      if (end.dataset.sure) { api.toLobby(); return; }
      end.dataset.sure = "1";
      end.title = S.endSure;
      setTimeout(() => { delete end.dataset.sure; end.title = S.end; }, 2500);
    } }, "✕");
    ui.pauseButton = el("button", { onclick: togglePause });
    ui.skipButton = el("button", { title: S.skip, "aria-label": S.skip, onclick: () => {
      if (TIMED.includes(st.phase)) { st.paused = 0; st.ends = 0; NEXT[st.phase](); api.refresh(); }
    } }, "⏭");
    const controls = el("div.arControls", ui.pauseButton, ui.skipButton,
      el("button", { title: S.fullscreen, "aria-label": S.fullscreen, onclick: () => {
        try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } catch (e) { /* not allowed here */ }
      } }, "⛶"), end);
    api.root.replaceChildren(el("div.arGame", el("div.arTop", ui.info, ui.clock, controls), ui.stage));
  }
  const timed = TIMED.includes(st.phase);
  ui.info.textContent = st.phase === "end" ? "" : S.duelNo(st.duelNo + (["spin", "pick", "predict", "ready"].includes(st.phase) ? 1 : 0));
  ui.clock.hidden = !timed || st.phase === "spin" || st.phase === "ready";
  ui.pauseButton.textContent = st.paused ? "▶" : "⏸";
  ui.pauseButton.title = st.paused ? S.resume : S.pause;
  ui.pauseButton.hidden = !(timed || st.phase === "duel");
  ui.skipButton.hidden = !timed;
  if (st.phase === "spin") spinAnimation();
  const key = JSON.stringify([st.id, st.phase, st.duelNo, !!st.paused, st.turn, st.clue && st.clue.s, st.song, st.show, st.guesses, st.judge, ui.spin,
    st.phase === "ready" ? Math.ceil(left() / 1000) : 0, st.flash && st.flash.at,
    api.players().map((p) => [p.name, p.online])]);
  if (key !== ui.key) {
    ui.key = key;
    ui.stage.replaceChildren(...STAGES[st.phase]().flat().filter(Boolean), ...(st.paused ? [el("div.arPaused", S.paused)] : []));
    document.documentElement.dataset.arPhase = st.phase;
  }
  showTime();
}

/** The randomizer: the light jumps from player to player, slows down, and stops on the challenger. */
function spinAnimation() {
  if (ui.spinFor === st.challenger + st.duelNo) return;
  ui.spinFor = st.challenger + st.duelNo;
  const alive = st.order.filter((id) => st.alive[id]);
  const steps = [];
  for (let t = 0, gap = 70; t < SPIN - 400; t += gap, gap *= 1.13) steps.push(t);
  const start = alive.indexOf(st.challenger) - steps.length + 1;
  steps.forEach((t, i) => setTimeout(() => {
    if (!st || st.phase !== "spin") return;
    ui.spin = alive[(((start + i) % alive.length) + alive.length) % alive.length];
    sounds.tick();
    draw();
  }, t));
}

function showTime() {
  if (!ui) return;
  if (!ui.clock.hidden) ui.clock.textContent = Math.ceil(left() / 1000);
  if (st.phase === "duel" && ui.clocks) {
    for (const [id, node] of Object.entries(ui.clocks)) {
      const ms = clockOf(id);
      node.textContent = secs(ms);
      node.parentNode.classList.toggle("low", ms <= 5000);
    }
    const watching = crowdOf().filter(isOn).length;
    if (ui.crowd) ui.crowd.textContent = st.crowd && watching ? S.crowdCount(Object.keys(st.crowd.picks).length, watching) : "";
    const sec = Math.ceil(clockOf(st.turn) / 1000);
    if (sec !== lastSec && sec <= 5 && sec > 0 && running()) sounds.tick();
    lastSec = sec;
  }
}

// ---------- keyboard: space pauses ----------

document.addEventListener("click", wake);
document.addEventListener("keydown", (e) => {
  wake();
  if (!st || !api.root || !api.root.isConnected) return;
  if (e.target.closest && e.target.closest("button, a, input, select, textarea")) return;
  if (e.code === "Space") { e.preventDefault(); if (!e.repeat) togglePause(); }
});

export default game;
