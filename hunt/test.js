import * as evenings from "../engine/evening.js";
import strings from "../strings.js";
import games from "../games/index.js";
import test from "node:test";
import assert from "node:assert/strict";
import { CHALLENGES, isSeen, timesOf } from "./src/challenges.js";
import { MAX, act, begin, count, deleteAt, isNight, join, newHunt, nextEvent, phoneView, screenView, setPlan, tick } from "./src/rules.js";
import { cleanPlan, schedule } from "./src/time.js";

const party = (n) => { const h = newHunt(0); for (let i = 0; i < n; i++) join(h, `k${i}`, `P${i}`, i); return h; };
/** Counts until the catch may be claimed. */
const fill = (h, p) => { while (p.done < timesOf(p.challenge)) act(h, p.key, "plus", 0); };
const byId = (h, id) => h.players.find((p) => p.id === id);
const sound = (h) => { // one circle of everybody alive, and nobody hunts their own hunter
  if (h.ended || !h.dealt) return;
  const living = h.players.filter((x) => x.in), seen = new Set();
  for (let p = living[0]; !seen.has(p); p = byId(h, p.target)) {
    assert.ok(p && p.in && p.challenge, "someone has no living target or no challenge");
    seen.add(p);
  }
  assert.equal(seen.size, living.length);
  if (living.length > 2) for (const p of living) assert.notEqual(byId(h, p.target).target, p.id);
};

test("the phone knows what is to be heard and what is to be seen", () => {
  assert.ok(isSeen("رسم قطة") && isSeen("تبديل المكان 3 مرات") && !isSeen("كلمة «بطيخ» 3 مرات") && !isSeen("حزّورة"));
});
test("no challenge is there twice", () => assert.equal(new Set(CHALLENGES).size, CHALLENGES.length));

test("secrets go out when four are here, in one ring", () => {
  const h = party(3);
  assert.equal(phoneView(h, "k0").need, 1);
  join(h, "k3", "P3", 9);
  sound(h);
  assert.equal(new Set(h.players.map((p) => p.target)).size, 4);
});

test("a catch needs both, in any order, and hands over the target, with a new challenge", () => {
  for (const first of ["got", "caught"]) {
    const h = party(6);
    const a = h.players[0], b = byId(h, a.target);
    const { target, challenge } = b, before = a.challenge;
    fill(h, a);
    const press = { got: a.key, caught: b.key };
    act(h, press[first], first, 1);
    assert.equal(h.log.length, 0);
    const second = first === "got" ? "caught" : "got";
    act(h, press[second], second, 2);
    assert.equal(count(h, a.id), 1);
    assert.deepEqual([a.target, b.in], [target, false]);
    assert.ok(a.challenge && a.challenge !== challenge && a.challenge !== before);
    assert.equal(phoneView(h, b.key).s, "out");
    sound(h);
  }
});

test("a challenge that must happen three times is counted first", () => {
  const h = party(5), a = h.players[0], b = byId(h, a.target);
  a.challenge = CHALLENGES.find((c) => timesOf(c) === 3);
  assert.equal(act(h, a.key, "got", 1), false);
  act(h, a.key, "plus", 1); act(h, a.key, "plus", 1); act(h, a.key, "minus", 1);
  assert.deepEqual([phoneView(h, a.key).done, phoneView(h, a.key).ready], [1, false]);
  assert.ok(!("done" in phoneView(h, b.key)) || phoneView(h, b.key).done === 0); // the target can't see it
  act(h, a.key, "plus", 1); act(h, a.key, "plus", 1);
  assert.equal(act(h, a.key, "plus", 1), false);
  act(h, a.key, "got", 2); act(h, b.key, "caught", 3);
  assert.equal(count(h, a.id), 1);
  assert.equal(a.done, 0);
});

test("a target who admits it early can be caught before the count is full", () => {
  const h = party(5), a = h.players[0], b = byId(h, a.target);
  a.challenge = CHALLENGES.find((c) => timesOf(c) === 3);
  act(h, b.key, "caught", 1); act(h, a.key, "got", 2);
  assert.equal(count(h, a.id), 1);
});

test("two switches for the whole hunt, and nothing switched away comes back", () => {
  for (let e = 0; e < 200; e++) {
    const h = party(5), a = h.players[0], b = byId(h, a.target), first = a.challenge;
    act(h, a.key, "plus", 1);
    assert.equal(act(h, a.key, "swap", 1), true);
    assert.deepEqual([a.target, a.done], [b.id, 0]);
    h.used = CHALLENGES.filter((c) => c !== first); // nearly all used up: the next draw would be the first one
    act(h, a.key, "swap", 1);
    assert.ok(a.challenge !== first && a.challenge);
    act(h, b.key, "caught", 2); act(h, a.key, "got", 2);
    assert.equal(count(h, a.id), 1);
    assert.ok(a.challenge !== first && a.challenge);
    assert.equal(act(h, a.key, "swap", 3), false);
  }
});

test("nobody gets a challenge that another person has had, up to the biggest party", () => {
  for (const n of [4, 12, 23, MAX]) for (const used of [[], CHALLENGES.slice(0, 80)]) { // 80: this house has had most of them on other days
    const h = newHunt(0, [...used]);
    for (let i = 0; i < n; i++) join(h, `k${i}`, `P${i}`, i);
    let switched = 0;
    for (const p of h.players) for (let i = 0; i < 2; i++) switched += act(h, p.key, "swap", 1);
    if (n <= 23) assert.equal(switched, n * 2); // enough for everybody to switch twice
    while (!h.ended) {
      const a = h.players.find((p) => p.in);
      fill(h, a);
      act(h, a.key, "got", 1); act(h, byId(h, a.target).key, "caught", 2);
      sound(h);
    }
    assert.equal(h.log.length, n - 1);
    assert.equal(new Set(h.given).size, h.given.length);
  }
});

test("even with no new challenge left, a late guest gets one", () => {
  const h = party(5);
  h.given = [...CHALLENGES];
  join(h, "late", "Late", 9);
  sound(h);
  assert.equal(phoneView(h, "k0").swaps, 0);
});

const one = (h) => { const a = h.players[0]; return [a, byId(h, a.target)]; };

test("spotting the hunter, by naming or by admitting: a point, and everybody is still hunted once", () => {
  for (const n of [4, 5, 9]) for (const how of ["spot", "exposed"]) for (let e = 0; e < 50; e++) {
    const h = party(n), [a, b] = one(h), old = a.challenge;
    if (how === "spot") act(h, b.key, "spot", 1, a.id); else act(h, a.key, "exposed", 1);
    assert.deepEqual([count(h, b.id), count(h, a.id), a.in, b.in], [1, 0, true, true]);
    assert.ok(a.target !== b.id && a.challenge !== old);
    assert.deepEqual([a.swaps, b.guesses], [2, 2]);
    assert.equal(phoneView(h, b.key).news.k, "won");
    sound(h);
  }
});

test("two wrong guesses and no more; the phone is never told who it is", () => {
  const h = party(6), [a, b] = one(h);
  const wrong = h.players.filter((p) => p !== a && p !== b);
  assert.equal(phoneView(h, b.key).suspects.length, 5);
  act(h, b.key, "spot", 1, wrong[0].id); act(h, b.key, "spot", 1, wrong[1].id);
  assert.equal(phoneView(h, b.key).news.left, 0);
  assert.equal(act(h, b.key, "spot", 1, a.id), false);
  assert.equal(count(h, b.id), 0);
  assert.equal(act(h, a.key, "exposed", 1), true); // the hunter can still admit it
});

test("the last three keep their target and can't collect points for ever", () => {
  const h = party(4);
  h.players[3].in = false; h.players[3].target = 0;
  h.players.slice(0, 3).forEach((p, i, l) => { p.target = l[(i + 1) % 3].id; });
  const [a, b] = one(h), old = a.challenge;
  act(h, b.key, "spot", 1, a.id);
  assert.ok(a.target === b.id && a.challenge !== old);
  assert.equal(act(h, b.key, "spot", 2, a.id), false);
  assert.equal(act(h, a.key, "exposed", 2), false);
  assert.equal(count(h, b.id), 1);
});

test("nobody is accused while a catch is being settled", () => {
  const h = party(5), [a, b] = one(h);
  fill(h, a); act(h, a.key, "got", 1);
  assert.equal(act(h, b.key, "spot", 2, a.id), false);
  assert.equal(act(h, a.key, "exposed", 2), false);
});

test("a hunt saved with people hunting each other is put right", () => {
  for (let e = 0; e < 200; e++) {
    const h = party(6), id = h.players.map((p) => p.id);
    [1, 0, 3, 2, 5, 4].forEach((t, i) => { h.players[i].target = id[t]; });
    join(h, "late", "Late", 9);
    sound(h);
  }
});

test("a late guest is hunted too, and the furthest hunters keep their target", () => {
  const h = party(5), [a, b] = [h.players[0], byId(h, h.players[0].target)];
  a.challenge = CHALLENGES.find((c) => timesOf(c) === 3);
  act(h, a.key, "plus", 1);
  for (let i = 0; i < 10; i++) { join(h, `late${i}`, "Late", 9); sound(h); }
  assert.deepEqual([a.target, a.done], [b.id, 1]);
});

test("the victim can say no", () => {
  const h = party(5), a = h.players[0], b = byId(h, a.target);
  fill(h, a);
  act(h, a.key, "got", 1);
  assert.equal(phoneView(h, b.key).asked, a.challenge);
  act(h, b.key, "deny", 2);
  assert.equal(phoneView(h, a.key).no, true);
  assert.equal(h.log.length, 0);
});

test("the last one left ends it, and secrets never leak", () => {
  const h = party(5);
  while (!h.ended) {
    const a = h.players.find((p) => p.in);
    const tv = JSON.stringify(screenView(h));
    for (const p of h.players.filter((x) => x.in)) assert.ok(!tv.includes(p.challenge));
    fill(h, a);
    act(h, a.key, "got", 1);
    act(h, byId(h, a.target).key, "caught", 2);
    sound(h);
  }
  assert.equal(h.log.length, 4);
  assert.equal(screenView(h).winners.length, 1);
});

test("2000 messy evenings: late guests, people leaving and returning", () => {
  for (let e = 0; e < 2000; e++) {
    const h = party(2 + (e % 11));
    for (let i = 0; i < 80 && !h.ended; i++) {
      const p = h.players[Math.floor(Math.random() * h.players.length)];
      const r = Math.random();
      if (r < .08) join(h, `n${i}`, "Late", i);
      else if (r < .12) act(h, p.key, "leave", i);
      else if (r < .2 && p.left) join(h, p.key, p.name, i);
      else act(h, p.key, ["got", "caught", "swap", "ungot", "uncaught", "deny", "plus", "plus", "minus", "exposed", "spot", "ok"][i % 12], i, 1 + Math.floor(Math.random() * h.players.length));
      if (h.dealt) sound(h);
      for (const x of h.players) phoneView(h, x.key);
    }
  }
});

const HOUR = 3600 * 1000;
const at = (text) => Date.parse(text); // the tests' host lives in Berlin
const EVENING = cleanPlan({ days: 1, end: "01:00", tz: "Europe/Berlin" });
const TWO = cleanPlan({ days: 2, end: "22:00", from: "02:00", to: "09:00", tz: "Europe/Berlin" });

test("when it ends, by the host's clock", () => {
  assert.equal(schedule(EVENING, at("2026-12-26T19:00+01:00")).end, at("2026-12-27T01:00+01:00"));
  assert.equal(schedule(EVENING, at("2026-12-27T00:40+01:00")).end, at("2026-12-27T02:40+01:00")); // too late for one o'clock
  assert.equal(schedule({ ...EVENING, end: "23:00" }, at("2026-07-01T19:00+02:00")).end, at("2026-07-01T23:00+02:00"));
  for (const start of ["2026-12-26T10:00+01:00", "2026-12-26T19:00+01:00", "2026-12-27T00:30+01:00"]) {
    assert.deepEqual(schedule(TWO, at(start)), { end: at("2026-12-27T22:00+01:00"), night: { from: at("2026-12-27T02:00+01:00"), to: at("2026-12-27T09:00+01:00") } });
  }
  assert.equal(schedule({ ...TWO, end: "01:00" }, at("2026-12-26T19:00+01:00")).end, at("2026-12-28T01:00+01:00"));
  assert.equal(schedule(TWO, at("2026-12-27T03:30+01:00")).night.from, at("2026-12-27T04:30+01:00")); // an hour to play first
  assert.equal(schedule(TWO, at("2027-03-27T19:00+01:00")).night.to, at("2027-03-28T09:00+02:00")); // the clocks change that night
  assert.equal(cleanPlan({ days: 1, end: "12:34", tz: "Europe/Berlin" }), null);
  assert.equal(cleanPlan({ days: 1, end: "01:00", tz: "Nowhere/None" }), null);
});

const twoDays = (n) => {
  const h = newHunt(at("2026-12-26T19:00+01:00"));
  setPlan(h, TWO, h.start);
  for (let i = 0; i < n; i++) join(h, `k${i}`, `P${i}`, h.start);
  return h;
};
const catchOne = (h, now) => { const a = h.players.find((p) => p.in && p.target); act(h, byId(h, a.target).key, "caught", now); return act(h, a.key, "got", now); };

test("two days: nothing counts at night, and in the morning everybody caught is back with their points", () => {
  const h = twoDays(6), late = h.start + 2 * HOUR;
  for (let i = 0; i < 3; i++) catchOne(h, late);
  const points = h.players.map((p) => count(h, p.id));
  assert.equal(phoneView(h, h.players.find((p) => !p.in).key, late).back, true);
  const night = h.night.from + HOUR;
  assert.equal(nextEvent(h, late), h.night.from);
  assert.ok(isNight(h, night));
  assert.equal(catchOne(h, night), false);
  assert.equal(tick(h, night), false);
  assert.equal(nextEvent(h, night), h.night.to);
  assert.ok(deleteAt(h) > h.end); // it survives the night
  assert.equal(tick(h, h.night.to), true);
  assert.equal(h.players.filter((p) => p.in).length, 6);
  sound(h);
  assert.deepEqual(h.players.map((p) => count(h, p.id)), points);
  assert.equal(h.players.filter((p) => p.news && p.news.k === "morning").length, 3);
  assert.equal(new Set(h.given).size, h.given.length);
  assert.equal(tick(h, h.night.to + 1), false);
  assert.equal(tick(h, h.end), true);
  const v = screenView(h);
  assert.deepEqual([v.s, v.open.length], ["end", 6]);
});

test("two days: the last one left on the first evening waits for the morning", () => {
  const h = twoDays(4), now = h.start + HOUR;
  for (let i = 0; i < 3; i++) catchOne(h, now);
  assert.equal(h.ended, false);
  const last = h.players.find((p) => p.in);
  assert.equal(phoneView(h, last.key, now).s, "alone");
  for (const what of ["got", "caught", "exposed", "swap", "spot", "plus"]) assert.equal(act(h, last.key, what, now, 1), false);
  join(h, "late", "Late", now);
  sound(h);
  catchOne(h, now);
  tick(h, h.night.to);
  assert.equal(h.players.filter((p) => p.in).length, 5);
  sound(h);
  for (let i = 0; i < 4; i++) catchOne(h, h.night.to + HOUR);
  assert.equal(h.ended, true);
});

test("an evening becomes two days while it runs, and a time that is over changes nothing", () => {
  const h = newHunt(at("2026-12-26T19:00+01:00"));
  setPlan(h, EVENING, h.start);
  for (let i = 0; i < 5; i++) join(h, `k${i}`, `P${i}`, h.start);
  const now = h.start + 5 * HOUR;
  setPlan(h, TWO, now);
  assert.equal(h.end, at("2026-12-27T22:00+01:00"));
  tick(h, h.night.to);
  setPlan(h, EVENING, h.night.to + 1);
  assert.equal(h.end, at("2026-12-27T22:00+01:00"));
});

test("500 messy two-day hunts", () => {
  for (let e = 0; e < 500; e++) {
    const h = twoDays(4 + (e % 8));
    for (let now = h.start, i = 0; !h.ended && i < 120; i++, now += 14 * 60000) {
      tick(h, now);
      const p = h.players[Math.floor(Math.random() * h.players.length)], r = Math.random();
      if (r < .04) join(h, `n${i}`, "Late", now);
      else if (r < .07) act(h, p.key, "leave", now);
      else if (r < .15 && p.left) join(h, p.key, p.name, now);
      else act(h, p.key, ["got", "caught", "exposed", "spot", "plus"][i % 5], now, 1 + Math.floor(Math.random() * h.players.length));
      if (h.players.filter((x) => x.in).length > 1) sound(h);
      for (const x of h.players) phoneView(h, x.key, now);
      screenView(h, now);
    }
    assert.ok(h.ended);
  }
});

test("with a start button nothing begins or runs out until the host presses it", () => {
  const plan = { days: 1, end: "01:00", from: "", to: "", tz: "Europe/Amsterdam" };
  const noon = at("2026-12-27T12:00+01:00"), evening = at("2026-12-28T20:00+01:00");
  const h = { ...newHunt(noon), manual: true };
  setPlan(h, plan, noon);
  for (let i = 0; i < 3; i++) join(h, `k${i}`, `P${i}`, noon);
  assert.equal(begin(h, plan, noon), false); // too few
  for (let i = 3; i < 6; i++) join(h, `k${i}`, `P${i}`, noon);
  assert.equal(h.dealt, false);
  assert.equal(tick(h, evening), false);
  assert.ok(deleteAt(h) > evening && !h.ended);
  assert.deepEqual([phoneView(h, "k0", evening).s, phoneView(h, "k0", evening).need, screenView(h, evening).need], ["wait", 0, 0]);
  assert.equal(begin(h, plan, evening), true);
  assert.equal(h.end, at("2026-12-29T01:00+01:00"));
  sound(h);
  join(h, "late", "Late", evening + HOUR);
  sound(h);
  assert.equal(phoneView(h, "late", evening).s, "hunt");
  assert.equal(begin(h, plan, evening), false);
});

test("the leaderboard shows who is still in and the points, never who hunts whom", () => {
  const h = party(5), a = h.players[0], victim = h.players.find((p) => p.id === a.target);
  fill(h, a);
  act(h, a.key, "got", 1);
  act(h, victim.key, "caught", 2);
  const { board } = phoneView(h, "k3", 3);
  assert.deepEqual(board[0], { id: a.id, name: a.name, in: true, n: 1, p: 1 });
  assert.deepEqual(board.at(-1), { id: victim.id, name: victim.name, in: false, n: 0, p: 0 });
  assert.deepEqual(screenView(h, 3).board, board);
  assert.ok(board.every((p) => Object.keys(p).join() === "id,name,in,n,p"));
  const scores = { start: h.start, list: [{ i: victim.id, p: 5 }, { n: "Guest", p: 3 }] };
  assert.deepEqual(phoneView(h, "k3", 3, scores).board.slice(0, 3).map((p) => [p.name, p.in, p.p]), [[victim.name, false, 5], ["Guest", null, 3], [a.name, true, 1]]);
  assert.deepEqual(phoneView(h, "k3", 3, { ...scores, start: 77 }).board, board); // of another hunt
});

test("nicknames of the evening: everybody who played has one, nobody the same", () => {
  const e = evenings.newEvening(0), keys = ["a", "b", "c", "d", "e"], names = Object.fromEntries(keys.map((k) => [k, k]));
  const play = (id, game, ...p) => evenings.count(e, { id, game, names, give: Object.fromEntries(keys.slice(0, 4).map((k, i) => [k, p[i]])) }, 0);
  const nicks = () => evenings.board(e, keys.map((key) => ({ key, name: key }))).reduce((all, x) => ({ ...all, [x.key]: x.nick }), {});
  assert.ok(Object.values(nicks()).every((n) => n === null)); // nobody has played
  play(1, "mic", 3, 2, 1, 0);
  assert.deepEqual([nicks().a, nicks().e], ["mic", null]);
  play(2, "draw", 0, 3, 2, 0);
  assert.deepEqual([nicks().a, nicks().b, nicks().d], ["mic", "draw", "unlucky"]);
  const before = nicks();
  play(3, "imposter", 0, 0, 0, 2);
  assert.equal(nicks().d, "comeback");
  evenings.uncount(e);
  assert.deepEqual(nicks(), before); // the result was undone
  e.hunt = { start: 1, give: { e: 3 }, out: ["c"] };
  assert.equal(nicks().e, "hunter");
  const all = Object.values(nicks());
  assert.ok(all.every(Boolean) && new Set(all).size === all.length);
  delete e.log; // saved by an older page
  assert.equal(nicks().e, "hunter");
  const known = strings.evening.nicks, src = evenings.nicknames.toString();
  for (const id of [...games.map((g) => g.id).filter((id) => id !== "wires"), ...[...src.matchAll(/"([a-z]+)"/g)].map((m) => m[1]).filter((n) => n !== "key")]) assert.ok(known[id], id);
  assert.equal(new Set(Object.values(known)).size, Object.keys(known).length);
});
