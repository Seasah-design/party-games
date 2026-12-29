// The evening: points across all games, and which games the wheel still offers.
// Only counting, no screen and no storage. A person is known by the secret key of their phone (see
// lobby.js), so points survive a lost connection. Never send these keys to a phone.
//
// evening = {at (last change), games (finished), people: {key: {name, p}}, last: null | {id, game, give: {key: points}},
//   log: [{game, give}] (all that gave points, for the nicknames), tried: [game ids], played: [those that are off the wheel], skipped: [the same], turn: the key of who spun last}

const POINTS = [3, 2, 1];
export const STALE = 6 * 60 * 60 * 1000; // after this long without a game, a new evening begins

export const newEvening = (now) => ({ at: now, games: 0, people: {}, last: null, log: [], tried: [], played: [], skipped: [], turn: null });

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
  if (e.log) e.log.pop();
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
  (e.log = e.log || []).push({ game, give }); // an evening saved by an older page has none
  e.games++;
  e.at = now;
}

/** Everyone in the room and everyone with points, the best first: [{key, name, p, gain, place, here, nick}]. */
export function board(e, present) {
  const here = new Map(present.map((p) => [p.key, p.name]));
  const keys = new Set([...here.keys(), ...Object.keys(e.people).filter((k) => e.people[k].p)]);
  const list = [...keys].map((key) => ({
    key, name: here.get(key) || e.people[key].name, p: e.people[key] ? e.people[key].p : 0,
    gain: (e.last && e.last.give[key]) || 0, here: here.has(key),
  })).sort((a, b) => b.p - a.p);
  const nicks = nicknames(e, list.map((x) => x.key));
  return list.map((x) => ({ ...x, nick: nicks.get(x.key) || null, place: list.filter((y) => y.p > x.p).length + 1 }));
}

const LUCK = 12; // so many nicknames for those whom nothing stands out for: "luck0", "luck1", ...

/**
 * A nickname for everybody who has played, from how they have played: the game they are best at, or a habit
 * such as winning three times in a row. No two people have the same one. Returns Map(key -> id in strings.js).
 */
export function nicknames(e, keys) {
  const wishes = [], active = new Set(), { log = [], hunt = null } = e;
  const wish = (key, nick, weight) => wishes.push({ key, nick, weight });
  for (const key of keys) {
    const mine = log.filter((g) => key in g.give && Object.values(g.give).some((n) => n > 0));
    const got = mine.map((g) => g.give[key]), wins = mine.map((g) => g.give[key] === Math.max(...Object.values(g.give)));
    const caught = (hunt && hunt.give[key]) || 0, out = !!hunt && !!hunt.out && hunt.out.includes(key);
    if (mine.length || caught || out) active.add(key);
    const best = new Map(); // game -> how good, a later one counts a little more
    mine.forEach(({ game }, i) => {
      if (game === "imposter") { // 2 is an imposter who got away, 1 is everybody who caught one
        if (got[i] === 2) best.set("escaped", (best.get("escaped") || 0) + 13);
        else if (got[i]) best.set(game, (best.get(game) || 0) + 2);
      } else if (got[i]) best.set(game, (best.get(game) || 0) + (wins[i] ? 10 : 3 * got[i]) + i / 100);
    });
    for (const [nick, weight] of best) wish(key, nick, weight);
    if (wins.length > 2 && wins.slice(-3).every(Boolean)) wish(key, "streak", 35);
    if (wins.length > 2 && wins[wins.length - 1] && got.slice(-3, -1).every((n) => !n)) wish(key, "comeback", 25);
    if (got.length > 3 && got.every(Boolean)) wish(key, "steady", 14);
    const seconds = mine.filter((g, i) => got[i] === 2 && !wins[i]).length;
    if (seconds > 1) wish(key, "second", 8 * seconds);
    if (got.length > 1 && !got.some(Boolean)) wish(key, "unlucky", 5 * got.length);
    if (caught > 1) wish(key, "net", 11 * caught); // for the next best
    if (caught) wish(key, caught > 1 ? "hunter" : "quiet", caught > 1 ? 12 * caught : 11);
    else if (out) wish(key, "prey", 9);
  }
  const result = new Map(), taken = new Set();
  const give = (key, nick) => { result.set(key, nick); taken.add(nick); };
  for (const { key, nick } of wishes.sort((a, b) => b.weight - a.weight)) if (!result.has(key) && !taken.has(nick)) give(key, nick);
  const order = [...new Set([...Object.keys(e.people), ...keys])]; // it doesn't change, so a nickname stays the same
  for (const key of keys) {
    if (result.has(key) || !active.has(key)) continue;
    for (let i = 0, at = order.indexOf(key); i < LUCK; i++) {
      const nick = `luck${(at + i) % LUCK}`;
      if (!taken.has(nick)) { give(key, nick); break; }
    }
  }
  return result;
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
