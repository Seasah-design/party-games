// أغلق الصندوق (Shut the Box) - the rules. Runs on the big screen only and draws nothing.
//
// Everyone has their own side of the box, with nine flaps. On your turn you roll
// and shut any flaps that add up to exactly the roll, again and again until
// nothing fits. Then the next player goes. What you shut stays shut, also on your
// next turn. With only flaps of 6 and lower standing, you roll one die. The
// first to shut all nine wins.
//
// st (plain JSON, so that it survives a refresh) = {
//   id, step (goes up with every phase, so that a late tap can't count),
//   phase: roll > rolling > choose > shutting > roll ...
//          rolling > stuck (nothing fits) > the next player
//          shutting > boxed (all nine shut) > result,
//   players: [{id, name, color, open: [flaps standing], left}],
//   current: id, dice: [values, empty before the first roll of a turn], winner: id }

export const TILES = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export const sum = (list) => list.reduce((a, b) => a + b, 0);

/** Whether some of these flaps add up to exactly this total. */
export function canShut(open, total) {
  if (total === 0) return true;
  if (total < 0 || !open.length) return false;
  const [first, ...rest] = open;
  return canShut(rest, total - first) || canShut(rest, total);
}

/** Two dice, or one when only flaps of 6 and lower still stand. */
export const diceCount = (open) => (open.some((n) => n > 6) ? 2 : 1);

export const player = (st, id) => st.players.find((p) => p.id === id);
export const active = (st) => st.players.filter((p) => !p.left);
const now = (st) => player(st, st.current);

/** Whether the current player may shut these flaps. `tiles` can come from a phone: never trust it. */
export const fits = (st, tiles) => Array.isArray(tiles) && tiles.length > 0 && tiles.length <= TILES.length
  && new Set(tiles).size === tiles.length && tiles.every((n) => now(st).open.includes(n)) && sum(tiles) === sum(st.dice);

function enter(st, phase) {
  st.phase = phase;
  st.step++;
}

export const newGame = (players, colors, first) => ({
  id: Date.now().toString(36), step: 1, phase: "roll",
  players: players.map((p, i) => ({ id: p.id, name: p.name, color: colors[i % colors.length], open: [...TILES], left: false })),
  current: players[first].id, dice: [], winner: null,
});

/** The id of the next player around the box who is connected. */
export function nextUp(st, isOnline) {
  const at = st.players.findIndex((p) => p.id === st.current);
  const after = [...st.players.slice(at + 1), ...st.players.slice(0, at + 1)].filter((p) => !p.left);
  return (after.find((p) => isOnline(p.id)) || after[0]).id;
}

export function nextTurn(st, isOnline) {
  st.current = nextUp(st, isOnline);
  st.dice = [];
  enter(st, "roll");
}

export function roll(st, rollDie) {
  if (st.phase !== "roll") return false;
  st.dice = Array.from({ length: diceCount(now(st).open) }, rollDie);
  enter(st, "rolling");
  return true;
}

/** The dice lie still. */
export const settle = (st) => enter(st, canShut(now(st).open, sum(st.dice)) ? "choose" : "stuck");

export function shut(st, tiles) {
  if (st.phase !== "choose" || !fits(st, tiles)) return false;
  now(st).open = now(st).open.filter((n) => !tiles.includes(n));
  enter(st, "shutting");
  return true;
}

export const afterShut = (st) => enter(st, now(st).open.length ? "roll" : "boxed");

export function finish(st) {
  st.winner = st.current;
  enter(st, "result");
}

/** Best first: the fewest flaps standing, then the lowest sum. */
export const ranking = (st) => [...st.players].sort((a, b) =>
  a.left - b.left || a.open.length - b.open.length || sum(a.open) - sum(b.open));

/** The host passes the turn on. */
export function skip(st, isOnline) {
  if (!["roll", "choose"].includes(st.phase)) return false;
  nextTurn(st, isOnline);
  return true;
}

/** People who left the room are out of the game. Returns true if something changed. */
export function dropLeavers(st, hasLeft, isOnline) {
  if (["boxed", "result"].includes(st.phase)) return false;
  const leavers = st.players.filter((p) => !p.left && hasLeft(p.id));
  if (!leavers.length) return false;
  for (const p of leavers) p.left = true;
  const rest = active(st);
  if (rest.length <= 1) {
    if (rest.length) st.current = rest[0].id;
    finish(st);
  } else if (now(st).left) nextTurn(st, isOnline);
  return true;
}
