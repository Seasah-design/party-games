// The rules of the hunt. No network and no storage in here: see index.js.
// Everybody alive always has one living target. When someone is caught, the
// hunter takes over that person's target, with a new challenge.
// A target who spots the hunter gets a point too, and the hunter goes on with another target.
import { CHALLENGES, timesOf } from "./challenges.js";

export const MIN = 4;          // the first secrets go out when this many are here
export const MAX = 40;
export const SWAPS = 2;        // for the whole hunt, not for each target
export const GUESSES = 2;      // wrong ones, for the whole hunt

export const newHunt = (now, used = []) => ({ start: now, last: now, dealt: false, ended: false, next: 1, players: [], log: [], spots: [], used });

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

/** After every change: whoever has no living target gets one, first of all somebody nobody is hunting. */
function repair(h) {
  const list = alive(h);
  if (!h.dealt) {
    if (list.length < MIN) return;
    h.dealt = true;
    const ring = shuffle(list);
    ring.forEach((p, i) => { p.target = ring[(i + 1) % ring.length].id; p.challenge = draw(h, p); });
    return;
  }
  if (list.length < 2) { h.ended = true; return; }
  for (const p of shuffle(list)) {
    const target = byId(h, p.target);
    if (target && target.in && target !== p) continue;
    const others = list.filter((o) => o !== p);
    const hunters = (o) => list.filter((x) => x !== p && x.target === o.id).length;
    const least = Math.min(...others.map(hunters));
    p.target = any(others.filter((o) => hunters(o) === least)).id;
    startOver(p);
    p.news = { k: "moved" };
    p.challenge = p.challenge || draw(h, p);
  }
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
    if (!h.ended && !hunter.challenge) hunter.challenge = draw(h, hunter);
    hunter.news = null;
    return;
  }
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
 * `target` has spotted `hunter`: a point, and the hunter goes on with a new challenge and,
 * by trading with somebody else, a new target. That way everybody is still hunted by someone.
 * The last three or two have nobody to trade with, so there the target stays.
 */
function spot(h, target, hunter, now) {
  spots(h).push({ by: target.id, hunter: hunter.id, challenge: hunter.challenge, at: now });
  const again = (x, y) => (spotted(h, byId(h, y), x) ? 1 : 0); // x would hunt someone who has already spotted x
  const cost = (o) => (o.done || 0) + 10 * (again(hunter, o.target) + again(o, target.id));
  const others = shuffle(alive(h)).filter((o) => o !== hunter && o !== target && o.target !== hunter.id && o.target !== target.id
    && !o.claim && !byId(h, o.target).caught).sort((a, b) => cost(a) - cost(b));
  const other = others[0];
  if (other) {
    hunter.target = other.target;
    other.target = target.id;
    startOver(other);
    other.news = { k: "moved" };
  }
  hunter.challenge = draw(h, hunter);
  startOver(hunter);
  hunter.news = { k: other ? "spotted" : "spottedSame" };
  target.news = { k: other ? "won" : "wonSame", n: hunter.name };
}

const done = (p) => p.done || 0;
/** The count is full, or the target has already pressed "I was caught". */
const mayClaim = (h, p) => timesOf(p.challenge) === 1 || done(p) >= timesOf(p.challenge) || !!byId(h, p.target).caught;

/** What a phone pressed. Returns whether anything changed. */
export function act(h, key, what, now, id = 0) {
  const p = h.players.find((x) => x.key === key);
  if (!p || h.ended) return false;
  const claimed = () => alive(h).filter((x) => x.target === p.id && x.claim);
  if (what === "leave") {
    if (p.left) return false;
    if (p.in) {
      p.in = false;
      const heirs = alive(h).filter((x) => x.target === p.id);
      if (h.dealt && heirs.length) takeOver(heirs[0], p);
    }
    Object.assign(p, { left: true, target: 0, challenge: "", claim: 0, caught: 0 });
    if (h.dealt) repair(h);
  } else if (!p.in || !h.dealt) return false;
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

function results(h) {
  const name = (id) => byId(h, id).name;
  const most = Math.max(0, ...h.players.map((p) => count(h, p.id)));
  return {
    winners: most ? h.players.filter((p) => count(h, p.id) === most).map((p) => p.name) : [],
    most,
    log: h.log.map((l) => ({ hunter: name(l.hunter), victim: name(l.victim), challenge: l.challenge })),
    spots: spots(h).map((s) => ({ by: name(s.by), hunter: name(s.hunter), challenge: s.challenge })),
  };
}

/** Everything one phone may know. Nothing else is ever sent to it. */
export function phoneView(h, key) {
  const p = h && h.players.find((x) => x.key === key);
  if (!p || p.left) return { s: "new" };
  if (h.ended) return { s: "end", name: p.name, ...results(h) };
  const me = { name: p.name, count: count(h, p.id) };
  if (!p.in) return { s: "out", ...me };
  if (!h.dealt) return { s: "wait", ...me, need: MIN - alive(h).length };
  const target = byId(h, p.target);
  const claim = alive(h).filter((x) => x.target === p.id && x.claim).sort((a, b) => a.claim - b.claim)[0];
  return {
    s: "hunt", ...me, target: target.name, challenge: p.challenge, swaps: swapsLeft(h, p),
    times: timesOf(p.challenge), done: done(p), ready: mayClaim(h, p),
    guesses: p.guesses ?? GUESSES, suspects: suspects(h, p).map((x) => ({ id: x.id, name: x.name })), // the living, never who it is
    mayAdmit: mayAdmit(h, p), news: p.news || null,
    claim: !!p.claim, caught: !!p.caught, no: p.said === "no",
    asked: claim ? claim.challenge : null, // a hunter says that this phone's owner did this
    admits: !!target.caught,               // the target pressed "I was caught"
  };
}

/** The big screen: no secrets, and no names of hunters and victims, until the end. */
export function screenView(h) {
  if (!h) return { s: "empty", players: [] };
  const players = h.players.filter((p) => !p.left).map((p) => ({ id: p.id, name: p.name }));
  if (h.ended) return { s: "end", players, ...results(h) };
  return { s: h.dealt ? "hunt" : "wait", players, need: Math.max(0, MIN - alive(h).length), caught: h.log.length };
}
