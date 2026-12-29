// The rules of the hunt. No network and no storage in here: see index.js.
// Everybody alive is in one circle, each hunting the next. When someone is caught, the
// hunter takes over that person's target, with a new challenge.
// A target who spots the hunter gets a point too, and the hunter goes on with another target.
import { schedule } from "./time.js";
import { CHALLENGES, isSeen, timesOf } from "./challenges.js";

export const MIN = 4;          // the secrets can go out when this many are here
export const MAX = 40;
export const SWAPS = 2;        // for the whole hunt, not for each target
export const GUESSES = 2;      // wrong ones, for the whole hunt
const KEEP = 12 * 3600 * 1000; // a hunt is deleted this long after its end, or after the last press

export const newHunt = (now, used = []) => ({ start: now, last: now, dealt: false, ended: false, next: 1, players: [], log: [], spots: [], used, end: 0, night: null, woke: false });

/** People gather, and nothing counts or runs out until the host presses "start". Without `manual` it begins by itself at MIN. */
const gathering = (h) => !!h.manual && !h.dealt && !h.ended;

const alive = (h) => h.players.filter((p) => p.in);
const byId = (h, id) => h.players.find((p) => p.id === id);
const any = (list) => list[Math.floor(Math.random() * list.length)];

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const refused = (p) => p.refused || [];

/** What nobody has been given in this hunt, not even someone who switched it away. */
const fresh = (h) => {
  const given = h.given || alive(h).map((p) => p.challenge); // a hunt from before "given" was kept
  return CHALLENGES.filter((c) => !given.includes(c));
};

/** A challenge that nobody else gets in this hunt, and that this house has not had for as long as possible. */
function draw(h, p) {
  const left = fresh(h);
  h.given = h.given || CHALLENGES.filter((c) => !left.includes(c));
  let free = left.filter((c) => !h.used.includes(c));
  if (!free.length) { // the house has had them all: start over, but not with those of this hunt
    h.used = [...h.given];
    free = left;
  }
  if (!free.length) { // a very big party has had them all today
    const held = alive(h).map((x) => x.challenge);
    free = CHALLENGES.filter((c) => !held.includes(c) && !refused(p).includes(c));
  }
  const challenge = any(free);
  h.used.push(challenge);
  h.given.push(challenge);
  return challenge;
}

/** In a very big party, switching stops early: every catch still to come needs a new challenge. */
const swapsLeft = (h, p) => (fresh(h).length >= alive(h).length ? p.swaps : 0);

/** Whatever was going on with the last target or challenge is over. */
const startOver = (p) => Object.assign(p, { done: 0, claim: 0, said: "" });

/** Is everybody alive in one circle, each hunting the next? */
function inOneRing(h, list) {
  const seen = new Set();
  for (let p = list[0]; p && p.in && !seen.has(p); p = byId(h, p.target)) seen.add(p);
  return seen.size === list.length && list.every((p) => list.some((x) => x.target === p.id));
}

/** Gives p another target. The challenge stays, but the count starts again. */
function send(h, p, target) {
  if (p.target === target.id) return;
  p.news = p.target ? { k: "moved" } : p.news;
  p.target = target.id;
  startOver(p);
  p.challenge = p.challenge || draw(h, p);
}

/** How much would be lost if p got another target now. */
const busy = (h, p) => (p.done || 0) + (p.claim || (byId(h, p.target) || {}).caught ? 100 : 0);

/**
 * After every change: everybody alive is in one circle. So everybody is hunted by exactly one person,
 * and nobody hunts their own hunter, except when only two are left.
 * Whoever has got furthest keeps their target; the pieces of the circle are then joined up.
 */
function repair(h) {
  const list = shuffle(alive(h));
  if (!h.dealt) {
    if (h.manual || list.length < MIN) return;
    h.dealt = true;
  } else if (list.length < 2) {
    if (h.night && !h.woke) list.forEach((p) => { p.target = 0; p.challenge = ""; startOver(p); }); // the others come back in the morning
    else h.ended = true;
    return;
  }
  if (inOneRing(h, list)) return;
  const next = new Map(), hunted = new Set();
  const endOf = (p) => { while (next.has(p)) p = next.get(p); return p; };
  for (const p of [...list].sort((a, b) => busy(h, b) - busy(h, a))) {
    const target = byId(h, p.target);
    if (!target || !target.in || hunted.has(target) || endOf(target) === p) continue;
    next.set(p, target);
    hunted.add(target);
  }
  const starts = list.filter((p) => !hunted.has(p));
  starts.forEach((p, i) => send(h, endOf(p), starts[(i + 1) % starts.length]));
}

function uniqueName(h, name) {
  const taken = new Set(h.players.map((p) => p.name));
  let result = name;
  for (let n = 2; taken.has(result); n++) result = `${name} ${n}`;
  return result;
}

/** Someone scanned the code. The key is the phone's own secret. */
export function join(h, key, name, now) {
  let p = h.players.find((x) => x.key === key);
  if (h.ended || (p && !p.left)) return p || null;
  if (!p) {
    if (h.players.length >= MAX) return null;
    p = { id: h.next++, key, name: uniqueName(h, name), in: true, left: false, target: 0, challenge: "", swaps: SWAPS, guesses: GUESSES, done: 0, claim: 0, caught: 0, said: "", by: 0, news: null };
    h.players.push(p);
  } else { // went home and came back
    p.left = false;
    p.in = !p.by;
  }
  h.last = now;
  repair(h);
  return p;
}

/** `heir` goes on to the target of someone who is out, and counts from zero. */
function takeOver(heir, gone) {
  heir.target = gone.target;
  startOver(heir);
}

/** A catch counts when the hunter and the victim have both pressed. */
function settle(h, now) {
  for (const victim of alive(h)) {
    if (!victim.caught) continue;
    const hunter = alive(h).filter((p) => p.target === victim.id && p.claim).sort((a, b) => a.claim - b.claim)[0];
    if (!hunter) continue;
    h.log.push({ hunter: hunter.id, victim: victim.id, challenge: hunter.challenge, at: now });
    victim.in = false;
    victim.by = hunter.id;
    takeOver(hunter, victim);
    hunter.challenge = "";
    Object.assign(victim, { target: 0, challenge: "", claim: 0, caught: 0 });
    repair(h);
    if (!h.ended && hunter.target && !hunter.challenge) hunter.challenge = draw(h, hunter);
    hunter.news = null;
    return;
  }
}

/** The truce of a two-day hunt: people may look and join, but nothing counts. */
export const isNight = (h, now) => !!h.night && now >= h.night.from && now < h.night.to;

/** The host chose how long the hunt runs. That may still change while it is running. */
export function setPlan(h, plan, now) {
  if (h.ended) return;
  const { end, night } = schedule(plan, h.start);
  if (end <= now) return; // that time is over: the old end stays
  h.end = end;
  h.night = night;
  h.woke = !!night && now >= night.to;
  if (h.dealt) repair(h);
}

/** The host pressed "start": everybody here gets a target now, and the time runs from here. Later guests just join. */
export function begin(h, plan, now) {
  if (h.ended || h.dealt || alive(h).length < MIN) return false;
  Object.assign(h, { manual: false, start: now, last: now, end: 0, night: null, woke: false });
  if (plan) setPlan(h, plan, now);
  repair(h);
  return true;
}

/** What happens by itself as time goes by. Returns whether anything did. */
export function tick(h, now) {
  if (h.ended || gathering(h)) return false;
  let changed = false;
  if (h.night && !h.woke && now >= h.night.to) { // a fresh start: whoever was caught is back, and keeps their points
    h.woke = changed = true;
    for (const p of h.players) {
      if (p.by && !p.left) Object.assign(p, { in: true, back: true });
      p.by = 0;
    }
    if (h.dealt) repair(h);
    for (const p of h.players) if (p.back) { delete p.back; p.news = { k: "morning" }; }
  }
  if (h.end && now >= h.end) h.ended = changed = true;
  return changed;
}

/** When to look again, and when to delete it. */
const GATHER = 3 * 24 * 3600 * 1000; // the link may go out days before
export const deleteAt = (h) => gathering(h) ? h.last + GATHER : Math.max(h.last, h.ended && h.end > h.last + KEEP ? 0 : h.end || 0) + KEEP;
export function nextEvent(h, now) {
  const times = h.ended || gathering(h) ? [] : [h.end, ...(h.night ? [h.night.from, h.night.to] : [])];
  return Math.min(deleteAt(h), ...times.filter((t) => t > now));
}

const spots = (h) => h.spots || (h.spots = []);
/** Each pair counts once. Otherwise the last few, who keep the same hunter, could collect points for ever. */
const spotted = (h, by, hunter) => spots(h).some((s) => s.by === by.id && s.hunter === hunter.id);
const huntersOf = (h, p) => alive(h).filter((x) => x.target === p.id);

/** Whom p may accuse. Nobody while a catch is being settled, or when only one other person is left. */
function suspects(h, p) {
  const list = alive(h);
  if (list.length < 3 || p.caught || !(p.guesses ?? GUESSES) || huntersOf(h, p).some((x) => x.claim)) return [];
  return list.filter((x) => x !== p && !spotted(h, p, x));
}

const mayAdmit = (h, p) => !p.claim && !byId(h, p.target).caught && !spotted(h, byId(h, p.target), p);

/**
 * `target` has spotted `hunter`: a point, and the hunter goes on with a new challenge and a new target.
 * For that the hunter moves to another place in the circle. Two others get a new target by that:
 * whoever was hunting the hunter, and whoever is now in front of the hunter.
 * With three or two people left, the target stays.
 */
function spot(h, target, hunter, now) {
  spots(h).push({ by: target.id, hunter: hunter.id, challenge: hunter.challenge, at: now });
  const behind = huntersOf(h, hunter)[0];
  const again = (x, y) => (spotted(h, y, x) ? 1 : 0); // x would hunt someone who has already spotted x
  const cost = (o) => busy(h, o) + 10 * (again(hunter, byId(h, o.target)) + again(o, hunter));
  const before = behind && busy(h, behind) < 100 ? shuffle(alive(h))
    .filter((o) => ![hunter, target, behind].includes(o) && busy(h, o) < 100).sort((a, b) => cost(a) - cost(b))[0] : null;
  if (before) {
    const after = byId(h, before.target);
    send(h, behind, target);
    send(h, before, hunter);
    send(h, hunter, after);
  }
  hunter.challenge = draw(h, hunter);
  startOver(hunter);
  hunter.news = { k: before ? "spotted" : "spottedSame" };
  target.news = { k: before ? "won" : "wonSame", n: hunter.name };
}

const done = (p) => p.done || 0;
/** The count is full, or the target has already pressed "I was caught". */
const mayClaim = (h, p) => timesOf(p.challenge) === 1 || done(p) >= timesOf(p.challenge) || !!byId(h, p.target).caught;

/** What a phone pressed. Returns whether anything changed. */
export function act(h, key, what, now, id = 0) {
  const p = h.players.find((x) => x.key === key);
  if (!p || h.ended || (what !== "leave" && isNight(h, now))) return false;
  const claimed = () => alive(h).filter((x) => x.target === p.id && x.claim);
  if (what === "leave") {
    if (p.left) return false;
    if (p.in) {
      p.in = false;
      const heir = huntersOf(h, p)[0];
      if (h.dealt && heir && p.target !== heir.id) send(h, heir, byId(h, p.target));
    }
    Object.assign(p, { left: true, target: 0, challenge: "", claim: 0, caught: 0 });
    if (h.dealt) repair(h);
  } else if (!p.in || !h.dealt || !p.target) return false;
  else if (what === "got" && !p.claim && mayClaim(h, p)) { p.claim = now; p.said = ""; settle(h, now); }
  else if (what === "plus" && !p.claim && done(p) < timesOf(p.challenge)) p.done = done(p) + 1;
  else if (what === "minus" && !p.claim && done(p)) p.done--;
  else if (what === "ungot" && p.claim) p.claim = 0;
  else if (what === "caught" && !p.caught) { p.caught = now; settle(h, now); }
  else if (what === "uncaught" && p.caught) p.caught = 0;
  else if (what === "deny" && claimed().length) claimed().forEach((x) => { x.claim = 0; x.said = "no"; });
  else if (what === "spot") {
    const x = suspects(h, p).find((s) => s.id === id);
    if (!x) return false;
    if (x.target === p.id) spot(h, p, x, now);
    else { p.guesses = (p.guesses ?? GUESSES) - 1; p.news = { k: "wrong", n: x.name, left: p.guesses }; }
  } else if (what === "exposed" && mayAdmit(h, p)) spot(h, byId(h, p.target), p, now);
  else if (what === "ok" && p.news) p.news = null;
  else if (what === "swap" && swapsLeft(h, p) && !p.claim) { p.swaps--; p.refused = [...refused(p), p.challenge]; p.challenge = draw(h, p); p.done = 0; p.said = ""; }
  else return false;
  h.last = now;
  return true;
}

/** Points: one for each catch, and one for each hunter spotted. */
export const count = (h, id) => h.log.filter((l) => l.hunter === id).length + spots(h).filter((s) => s.by === id).length;

/**
 * The ranking of the evening, for everybody to see: who is here, who is still in, the points of the hunt (n),
 * all points together (p), and a nickname (k). Never who hunts whom. `scores` = {start, list}: what the other games gave, from
 * the big screen, for a hunter ({i: id, p, k}) or for someone who only plays those ({n: name, p, k}).
 */
function board(h, scores) {
  const list = scores && scores.start === h.start ? scores.list : [];
  const more = (id) => list.find((x) => x.i === id) || { p: 0 };
  return h.players.map((p) => ({ id: p.id, name: p.name, in: p.in, n: count(h, p.id), p: count(h, p.id) + more(p.id).p, ...(more(p.id).k && { k: more(p.id).k }) }))
    .filter((x) => x.p || !byId(h, x.id).left)
    .concat(list.filter((x) => x.n).map((x) => ({ name: x.n, in: null, n: 0, p: x.p, ...(x.k && { k: x.k }) })))
    .sort((a, b) => b.p - a.p || (b.in === true) - (a.in === true));
}

function results(h, scores) {
  const name = (id) => byId(h, id).name;
  const most = Math.max(0, ...h.players.map((p) => count(h, p.id)));
  return {
    winners: most ? h.players.filter((p) => count(h, p.id) === most).map((p) => p.name) : [],
    most,
    board: board(h, scores),
    log: h.log.map((l) => ({ hunter: name(l.hunter), victim: name(l.victim), challenge: l.challenge })),
    spots: spots(h).map((s) => ({ by: name(s.by), hunter: name(s.hunter), challenge: s.challenge })),
    open: alive(h).filter((p) => p.target && p.target !== p.id).map((p) => ({ hunter: p.name, victim: name(p.target), challenge: p.challenge })),
  };
}

/** When it ends, how long the truce still is, and whether people come back in the morning. */
const clock = (h, now) => gathering(h) ? { now, end: 0, night: 0, back: false } : ({ now, end: h.end || 0, night: isNight(h, now) ? h.night.to : 0, back: !!h.night && !h.woke });

/** Everything one phone may know. Nothing else is ever sent to it. */
export function phoneView(h, key, now = 0, scores = null) {
  const p = h && h.players.find((x) => x.key === key);
  if (!p || p.left) return { s: "new" };
  if (h.ended) return { s: "end", id: p.id, name: p.name, ...results(h, scores) };
  const me = { id: p.id, name: p.name, board: board(h, scores), count: count(h, p.id), ...clock(h, now) };
  if (!p.in) return { s: "out", ...me };
  if (!h.dealt) return { s: "wait", ...me, need: Math.max(0, MIN - alive(h).length) };
  if (!p.target) return { s: "alone", ...me };
  const target = byId(h, p.target);
  const claim = alive(h).filter((x) => x.target === p.id && x.claim).sort((a, b) => a.claim - b.claim)[0];
  return {
    s: "hunt", ...me, target: target.name, challenge: p.challenge, see: isSeen(p.challenge), swaps: swapsLeft(h, p),
    times: timesOf(p.challenge), done: done(p), ready: mayClaim(h, p),
    guesses: p.guesses ?? GUESSES, suspects: suspects(h, p).map((x) => ({ id: x.id, name: x.name })), // the living, never who it is
    mayAdmit: mayAdmit(h, p), news: p.news || null,
    claim: !!p.claim, caught: !!p.caught, no: p.said === "no",
    asked: claim ? claim.challenge : null, // a hunter says that this phone's owner did this
    admits: !!target.caught,               // the target pressed "I was caught"
  };
}

/** The big screen: no secrets, and no names of hunters and victims, until the end. */
export function screenView(h, now = 0, scores = null) {
  if (!h) return { s: "empty", players: [], need: MIN };
  const players = h.players.filter((p) => !p.left).map((p) => ({ id: p.id, name: p.name }));
  if (h.ended) return { s: "end", start: h.start, players, ...results(h, scores) };
  return { ...clock(h, now), start: h.start, board: board(h, scores), s: h.dealt ? "hunt" : "wait", players, need: Math.max(0, MIN - alive(h).length), caught: h.log.length };
}
