// The evening: points across all games, and which games the wheel still offers.
// Only counting, no screen and no storage. A person is known by the secret key of their phone (see
// lobby.js), so points survive a lost connection. Never send these keys to a phone.
//
// evening = {at (last change), games (finished), people: {key: {name, p}}, last: null | {id, game, give: {key: points}},
//   tried: [game ids], played: [those that are off the wheel], skipped: [the same], turn: the key of who spun last}

const POINTS = [3, 2, 1];
export const STALE = 6 * 60 * 60 * 1000; // after this long without a game, a new evening begins

export const newEvening = (now) => ({ at: now, games: 0, people: {}, last: null, tried: [], played: [], skipped: [], turn: null });

/** The saved evening, or a new one if there is none or it is long over. */
export function openEvening(saved, now) {
  const fine = saved && saved.people && [saved.tried, saved.played, saved.skipped].every(Array.isArray) && Number.isFinite(saved.at);
  return fine && now - saved.at < STALE ? saved : newEvening(now);
}

/**
 * What a finished game gives: {player id: points}. A game says who did how well with `sides`: [{ids, score}],
 * the highest score is the best; a side is one player or a team. Or it gives points itself, in `give`.
 * Neither: nobody could win.
 */
export function pointsOf({ sides = [], give }) {
  if (give) return give;
  const list = sides.filter((s) => s.ids.length), result = {};
  const worst = Math.min(...list.map((s) => s.score));
  for (const { ids, score } of list) {
    const place = list.filter((s) => s.score > score).length;
    for (const id of ids) result[id] = score === worst ? 0 : POINTS[place] || 0;
  }
  return result;
}

/** Takes back what the last game gave: its result was undone, or is counted again. */
export function uncount(e) {
  if (!e.last) return;
  for (const [key, n] of Object.entries(e.last.give)) e.people[key].p -= n;
  e.last = null;
  e.games--;
}

/** Counts a finished game. `give` is by key, `names` too. The same id again replaces what was counted. */
export function count(e, { id, game, give, names }, now) {
  if (e.last && e.last.id === id) uncount(e);
  for (const [key, n] of Object.entries(give)) {
    if (!e.people[key]) e.people[key] = { name: names[key], p: 0 };
    e.people[key].p += n;
  }
  e.last = { id, game, give };
  e.games++;
  e.at = now;
}

/** Everyone in the room and everyone with points, the best first: [{key, name, p, gain, place, here}]. */
export function board(e, present) {
  const here = new Map(present.map((p) => [p.key, p.name]));
  const keys = new Set([...here.keys(), ...Object.keys(e.people).filter((k) => e.people[k].p)]);
  const list = [...keys].map((key) => ({
    key, name: here.get(key) || e.people[key].name, p: e.people[key] ? e.people[key].p : 0,
    gain: (e.last && e.last.give[key]) || 0, here: here.has(key),
  })).sort((a, b) => b.p - a.p);
  return list.map((x) => ({ ...x, place: list.filter((y) => y.p > x.p).length + 1 }));
}

/** A game has started: it comes off the wheel. */
export function markPlayed(e, id, now) {
  e.played = [...e.played.filter((x) => x !== id), id];
  e.skipped = e.skipped.filter((x) => x !== id);
  if (!e.tried.includes(id)) e.tried.push(id);
  e.at = now;
}

export function markSkipped(e, id) {
  if (!e.skipped.includes(id)) e.skipped.push(id);
}

/**
 * What is on the wheel, of the games that fit the group. When nothing is left the skipped games come back,
 * and once those are played too, everything. What was played or skipped a moment ago waits, if there is something else.
 */
export function onWheel(e, fitting) {
  const without = (list, id) => (list.length > 1 ? list.filter((x) => x !== id) : list);
  const fresh = fitting.filter((id) => !e.played.includes(id) && !e.skipped.includes(id));
  if (fresh.length) return fresh;
  const back = without(fitting.filter((id) => e.skipped.includes(id)), e.skipped[e.skipped.length - 1]);
  if (back.length) { e.skipped = e.skipped.filter((id) => !back.includes(id)); return back; }
  const all = without(fitting, e.played[e.played.length - 1]);
  e.played = e.played.filter((id) => !all.includes(id));
  return all;
}

/** Whose turn it is to spin: the next after the last one, in the order they joined. */
export function nextSpinner(e, online, players) {
  if (!online.length) return null;
  const at = players.findIndex((p) => p.key === e.turn);
  const order = [...players.slice(at + 1), ...players.slice(0, at + 1)];
  const who = order.find((p) => online.includes(p));
  e.turn = who.key;
  return who;
}
