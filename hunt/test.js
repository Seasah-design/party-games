import test from "node:test";
import assert from "node:assert/strict";
import { CHALLENGES, timesOf } from "./src/challenges.js";
import { MAX, act, count, join, newHunt, phoneView, screenView } from "./src/rules.js";

const party = (n) => { const h = newHunt(0); for (let i = 0; i < n; i++) join(h, `k${i}`, `P${i}`, i); return h; };
/** Counts until the catch may be claimed. */
const fill = (h, p) => { while (p.done < timesOf(p.challenge)) act(h, p.key, "plus", 0); };
const byId = (h, id) => h.players.find((p) => p.id === id);
const sound = (h) => { // everybody alive has a living target other than themselves
  if (h.ended) return;
  for (const p of h.players.filter((x) => x.in)) {
    const t = byId(h, p.target);
    assert.ok(t && t.in && t !== p && p.challenge, `${p.name} has no target`);
  }
};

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

test("1000 messy evenings: late guests, people leaving and returning", () => {
  for (let e = 0; e < 1000; e++) {
    const h = party(2 + (e % 6));
    for (let i = 0; i < 80 && !h.ended; i++) {
      const p = h.players[Math.floor(Math.random() * h.players.length)];
      const r = Math.random();
      if (r < .08) join(h, `n${i}`, "Late", i);
      else if (r < .12) act(h, p.key, "leave", i);
      else if (r < .2 && p.left) join(h, p.key, p.name, i);
      else act(h, p.key, ["got", "caught", "swap", "ungot", "uncaught", "deny", "plus", "plus", "minus"][i % 9], i);
      if (h.dealt) sound(h);
      for (const x of h.players) phoneView(h, x.key);
    }
  }
});
