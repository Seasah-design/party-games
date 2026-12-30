// مولّد الحارة - the rules. Runs on the big screen only and draws nothing.
//
// Everyone holds a bundle of the generator's wires, sorted from low to high. Two
// or three players hold two bundles each, each sorted by itself: with one, two
// players would know each other's wires exactly.
// Every number is on four wires. On your turn you name a number you hold and
// point at the wire of a teammate that you think has it: if so, both are cut.
// If not, the generator heats up a degree and everyone sees what that wire was.
// If you hold all that is left of a number, you may cut those wires alone.
// Yellow wires work like a number of their own. A red wire must never be cut.
// The team wins when only red wires are left.
//
// st (plain JSON, so that it survives a refresh) = {
//   id, step (goes up with every phase, so that a late tap can't count),
//   phase: hint (everyone shows one wire) > play > aim (the pliers are on the wire) > shown > play ... > over,
//   level, heat, max (the heat at which it blows),
//   gaps: {y: [n], r: [n]}  where yellow and red wires may be: between n and n + 1,
//   players: [{id, name, color, left, says: [values they named and still hold], hand: [{v, at, b, cut, seen}]}],
//     v is a number, "y" or "r"; `at` is its place in the order, `b` its bundle; `seen` means that everyone knows it
//   turn: id, move: {from, to, at: [the wires at `to`], v, solo, ok}, won, why }

export const COPIES = 4;
export const MIN = 2, MAX = 5;

/** top: the highest number. maybe: how many places are shown for the wires of that colour. */
export const LEVELS = [
  { top: 7, yellow: 0, red: 1, maybeYellow: 0, maybeRed: 1 },
  { top: 9, yellow: 2, red: 1, maybeYellow: 2, maybeRed: 2 },
  { top: 11, yellow: 2, red: 2, maybeYellow: 3, maybeRed: 3 },
];
export const BUNDLES = (players) => (players < 4 ? 2 : 1);
/** The mistakes that blow it up, for 2, 3, 4 and 5 players. Tuned with simulated games: careful teams
    win about 8 in 10 on the first level, 6 in 10 on the second and 4 in 10 on the third. */
const LIMITS = [[3, 5, 4, 5], [3, 5, 4, 5], [2, 5, 5, 6]];

export const player = (st, id) => st.players.find((p) => p.id === id);
export const uncut = (p) => p.hand.filter((w) => !w.cut);
const toCut = (p) => uncut(p).filter((w) => w.v !== "r");
const left = (st, v) => st.players.reduce((sum, p) => sum + uncut(p).filter((w) => w.v === v).length, 0);

function enter(st, phase) {
  st.phase = phase;
  st.step++;
}

export function newGame(players, colors, level, shuffle) {
  const { top, yellow, red, maybeYellow, maybeRed } = LEVELS[level];
  const gaps = shuffle(Array.from({ length: top - 1 }, (_, i) => i + 1));
  const y = gaps.slice(0, maybeYellow), r = gaps.slice(maybeYellow, maybeYellow + maybeRed);
  const wires = [];
  for (let n = 1; n <= top; n++) for (let i = 0; i < COPIES; i++) wires.push({ v: n, at: n });
  y.slice(0, yellow).forEach((n) => wires.push({ v: "y", at: n + 0.5 }));
  r.slice(0, red).forEach((n) => wires.push({ v: "r", at: n + 0.5 }));
  const deck = shuffle(wires), bundles = BUNDLES(players.length), first = Math.floor(Math.random() * players.length);
  const low = (a, b) => a - b;
  return {
    id: Date.now().toString(36), step: 1, phase: "hint", level, heat: 0, max: LIMITS[level][players.length - MIN],
    gaps: { y: y.sort(low), r: r.sort(low) },
    players: players.map((p, i) => ({
      id: p.id, name: p.name, color: colors[i % colors.length], left: false, says: [],
      // The first player gets the odd wires, if the deck does not divide evenly.
      hand: deck.filter((_, d) => d % players.length === (i - first + players.length) % players.length)
        .map((w, d) => ({ ...w, b: d % bundles, cut: false, seen: false })).sort((a, b) => a.b - b.b || a.at - b.at),
    })),
    turn: players[first].id, move: null, won: false, why: null,
  };
}

/** The numbers and colours this player can cut alone: they hold all that is left of them. */
export function alone(st, p) {
  const mine = toCut(p).map((w) => w.v);
  return [...new Set(mine)].filter((v) => mine.filter((x) => x === v).length === left(st, v));
}

const hinted = (p) => p.hand.some((w) => w.seen);
export const needsHint = (p) => !p.left && !hinted(p) && p.hand.some((w) => typeof w.v === "number");
const hintsDone = (st) => { if (!st.players.some(needsHint)) enter(st, "play"); };

/** Before the first turn everyone shows one numbered wire. `at` can come from a phone: never trust it. */
export function hint(st, id, at) {
  const p = player(st, id);
  if (st.phase !== "hint" || !needsHint(p) || !Number.isInteger(at)) return false;
  const wire = p.hand[at];
  if (!wire || typeof wire.v !== "number") return false;
  wire.seen = true;
  hintsDone(st);
  return true;
}

/** Name a value and point at a teammate's wire. */
export function point(st, id, v, to, at) {
  if (st.phase !== "play" || id !== st.turn || to === id || !Number.isInteger(at)) return false;
  const me = player(st, id), mate = st.players.find((p) => p.id === to);
  const wire = mate && mate.hand[at];
  if (!wire || wire.cut || !toCut(me).some((w) => w.v === v)) return false;
  st.move = { from: id, to, at: [at], v, solo: false, ok: null };
  enter(st, "aim");
  return true;
}

/** Cut everything that is left of a value, all in this player's hand. */
export function cutAlone(st, id, v) {
  if (st.phase !== "play" || id !== st.turn) return false;
  const me = player(st, id);
  if (!alone(st, me).includes(v)) return false;
  const at = me.hand.flatMap((w, i) => (!w.cut && w.v === v ? [i] : []));
  st.move = { from: id, to: id, at, v, solo: true, ok: null };
  enter(st, "aim");
  return true;
}

const cut = (wire) => { wire.cut = wire.seen = true; };
/** They may not hold it any more, and that is not for everyone to know. */
const forget = (p, v) => { p.says = p.says.filter((x) => x !== v); };

/** The pliers close. */
export function settle(st) {
  const { move } = st, me = player(st, move.from), mate = player(st, move.to);
  const wires = move.at.map((i) => mate.hand[i]);
  move.ok = wires.every((w) => w.v === move.v);
  if (move.ok) {
    wires.forEach(cut);
    if (!move.solo) {
      // One that nobody knew yet, if there is one: a wire everyone knows still helps the others.
      const mine = me.hand.flatMap((w, i) => (!w.cut && w.v === move.v ? [i] : []));
      move.mine = mine.find((i) => !me.hand[i].seen);
      if (move.mine === undefined) [move.mine] = mine;
      cut(me.hand[move.mine]);
    }
    forget(me, move.v);
    forget(mate, move.v);
  } else {
    wires[0].seen = true;
    if (!me.says.includes(move.v)) me.says.push(move.v);
    if (wires[0].v !== "r") st.heat++;
  }
  enter(st, "shown");
}

function finish(st, why) {
  st.won = why === "won";
  st.why = why;
  enter(st, "over");
}

/** After a cut: blown up, all done, or the next player who still has something to cut. */
export function next(st, isOnline) {
  const why = lost(st);
  if (why) return finish(st, why);
  return pass(st, isOnline);
}

/** Whose turn comes after this one, or undefined when nobody has anything left to cut. */
export function nextUp(st, isOnline) {
  const at = st.players.findIndex((p) => p.id === st.turn);
  const after = [...st.players.slice(at + 1), ...st.players.slice(0, at + 1)].filter((p) => !p.left && toCut(p).length);
  return (after.find((p) => isOnline(p.id)) || after[0] || {}).id;
}

/** After a cut: whether the game ends here, with a red wire or too much heat. */
export const lost = (st) => (st.move && !st.move.ok && player(st, st.move.to).hand[st.move.at[0]].v === "r" ? "red" : st.heat >= st.max ? "heat" : "");

function pass(st, isOnline) {
  tidy(st);
  const next = nextUp(st, isOnline);
  if (!next) return finish(st, "won");
  st.turn = next;
  return enter(st, "play");
}

/** Whoever has only red wires left puts them down safely. What only people who left still hold is cut for them. */
function tidy(st) {
  for (const p of st.players) {
    if (p.left) toCut(p).filter((w) => !st.players.some((x) => !x.left && uncut(x).some((y) => y.v === w.v))).forEach(cut);
    if (!toCut(p).length) uncut(p).forEach((w) => { w.seen = true; });
  }
}

/** The host passes the turn on, when that phone is gone. */
export function skip(st, isOnline) {
  if (st.phase !== "play" || isOnline(st.turn)) return false;
  pass(st, isOnline);
  return true;
}

/** Whoever leaves the room lays their wires open, so that the team can go on. If they come back, they play again. */
export function dropLeavers(st, hasLeft, isOnline) {
  if (st.phase === "over") return;
  for (const p of st.players) {
    p.left = hasLeft(p.id);
    if (p.left) p.hand.forEach((w) => { w.seen = true; });
  }
  if (st.players.filter((p) => !p.left).length < MIN) { finish(st, "alone"); return; }
  if (st.phase === "hint") hintsDone(st);
  if (st.phase === "play" && player(st, st.turn).left) pass(st, isOnline);
}
