// أغلق الصندوق (Shut the Box) - the rules. Runs on the big screen only and draws nothing.
//
// One box, passed around. On your turn all flaps stand up, and you keep going:
// roll, shut any flaps that add up to exactly the roll, roll again. With only
// flaps of 6 and lower standing, you roll one die. When nothing fits, the turn
// is over and the flaps still standing are your penalty points.
// At 45 points you are out, and the last one left wins. Or, in a short game,
// the fewest points after a number of rounds.
//
// st (plain JSON, so that it survives a refresh) = {
//   id, step (goes up with every phase, so that a late tap can't count),
//   phase: roll > rolling > choose > shutting > roll ...
//          rolling > stuck (nothing fits)   shutting > boxed (all shut)
//          stuck or boxed > the next player, or roundEnd > ... > result,
//   rounds: 0 (until 45) or a number, round,
//   players: [{id, name, color, total, last: points of the last turn or null, out: round or 0, left}],
//   order: [ids still to play this round], current: id,
//   open: [flaps standing], dice: [values], points: of this turn, gone: [ids out after this round], winner: id }

export const TILES = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const LIMIT = 45;

export const sum = (list) => list.reduce((a, b) => a + b, 0);

/** Whether some of these flaps add up to exactly this total. */
export function canShut(open, total) {
  if (total === 0) return true;
  if (total < 0 || !open.length) return false;
  const [first, ...rest] = open;
  return canShut(rest, total - first) || canShut(rest, total);
}

/** Whether these flaps may be shut now. `tiles` can come from a phone: never trust it. */
export const fits = (st, tiles) => Array.isArray(tiles) && tiles.length > 0 && tiles.length <= TILES.length
  && new Set(tiles).size === tiles.length && tiles.every((n) => st.open.includes(n)) && sum(tiles) === sum(st.dice);

/** Two dice, or one when only flaps of 6 and lower still stand. */
export const diceCount = (open) => (open.some((n) => n > 6) ? 2 : 1);

export const player = (st, id) => st.players.find((p) => p.id === id);
export const active = (st) => st.players.filter((p) => !p.out && !p.left);

function enter(st, phase) {
  st.phase = phase;
  st.step++;
}

// ---------- the game ----------

export function newGame(players, colors, rounds) {
  const st = {
    id: Date.now().toString(36), step: 0, phase: "roll", rounds, round: 0,
    players: players.map((p, i) => ({ id: p.id, name: p.name, color: colors[i % colors.length], total: 0, last: null, out: 0, left: false })),
    order: [], current: null, open: [...TILES], dice: [], points: 0, gone: [], winner: null,
  };
  return st;
}

export function startRound(st, isOnline) {
  st.round++;
  st.gone = [];
  st.order = active(st).map((p) => p.id);
  nextTurn(st, isOnline);
}

/** The next player of this round. Someone without a connection waits until the others have played. */
function nextTurn(st, isOnline) {
  const id = st.order.find(isOnline) || st.order[0];
  st.order = st.order.filter((x) => x !== id);
  Object.assign(st, { current: id, open: [...TILES], dice: [], points: 0 });
  enter(st, "roll");
}

export function roll(st, rollDie) {
  if (st.phase !== "roll") return false;
  st.dice = Array.from({ length: diceCount(st.open) }, rollDie);
  enter(st, "rolling");
  return true;
}

/** The dice lie still. */
export function settle(st) {
  if (canShut(st.open, sum(st.dice))) enter(st, "choose");
  else score(st, "stuck");
}

export function shut(st, tiles) {
  if (st.phase !== "choose" || !fits(st, tiles)) return false;
  st.open = st.open.filter((n) => !tiles.includes(n));
  enter(st, "shutting");
  return true;
}

export function afterShut(st) {
  if (st.open.length) enter(st, "roll");
  else score(st, "boxed");
}

function score(st, phase) {
  const p = player(st, st.current);
  st.points = sum(st.open);
  p.last = st.points;
  p.total += st.points;
  enter(st, phase);
}

export function afterTurn(st, isOnline) {
  if (st.order.length) nextTurn(st, isOnline);
  else endRound(st);
}

const lowest = (list) => { const min = Math.min(...list.map((p) => p.total)); return list.filter((p) => p.total === min); };

/** Everyone had the same number of turns: who is out, and is there a winner? */
function endRound(st) {
  const playing = active(st);
  let stay = playing;
  if (!st.rounds) {
    stay = playing.filter((p) => p.total < LIMIT);
    if (!stay.length) stay = lowest(playing); // everyone reached 45 together
  } else if (st.round >= st.rounds) stay = lowest(playing); // equal: they play on
  const gone = playing.filter((p) => !stay.includes(p));
  for (const p of gone) p.out = st.round;
  st.gone = gone.map((p) => p.id);
  if (stay.length <= 1) finish(st);
  else enter(st, "roundEnd");
}

function finish(st) {
  st.winner = ranking(st)[0].id;
  enter(st, "result");
}

/** Best first: those still in, then the ones who lasted longest. */
export function ranking(st) {
  const place = (p) => (p.left ? -1 : p.out || Infinity);
  return [...st.players].sort((a, b) => (place(b) === place(a) ? 0 : place(b) - place(a)) || a.total - b.total);
}

/** The host's button. Before the first roll the player only moves to the end of the round, if others still have to play. */
export const canPostpone = (st) => st.phase === "roll" && !st.dice.length && st.order.length > 0;
export function skip(st, isOnline) {
  if (!["roll", "choose"].includes(st.phase)) return false;
  if (canPostpone(st)) {
    const [next, ...rest] = [st.order.find(isOnline) || st.order[0]];
    st.order = [next, ...rest, ...st.order.filter((id) => id !== next), st.current];
    nextTurn(st, (id) => id === next);
  } else score(st, "stuck");
  return true;
}

/** People who left the room are out of the game. Returns true if something changed. */
export function dropLeavers(st, hasLeft) {
  if (st.phase === "result") return false;
  const leavers = st.players.filter((p) => !p.left && hasLeft(p.id));
  if (!leavers.length) return false;
  for (const p of leavers) p.left = true;
  st.order = st.order.filter((id) => !player(st, id).left);
  if (active(st).length <= 1) finish(st);
  else if (player(st, st.current).left && !["stuck", "boxed", "roundEnd"].includes(st.phase)) afterTurn(st, (id) => !hasLeft(id));
  return true;
}
