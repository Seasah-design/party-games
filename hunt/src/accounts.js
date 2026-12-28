// Accounts for hosts. Guests never need one. Signing in is by fingerprint, face or screen lock
// (a "passkey"), or with Google, always on the host's phone: /account. A big screen, often a TV
// without a keyboard, shows a QR code instead, and the phone lets it in.
//
// Everything is under /api/account/ and off until ACCOUNTS is "on" in wrangler.jsonc. Google appears
// once GOOGLE_CLIENT_ID is there too (that is a public number, not a secret). Kept for each account:
// a name, the public half of the passkey, and Google's number for the person. No email, no password.
//
//   the phone, on our own pages, with a cookie
//     POST passkey/new {name}   passkey/made {id, response}   passkey/ask   passkey/use {id, response}
//     POST nonce   google {credential, nonce}   allow {link}   delete      GET number?link=
//   a big screen, also from the live site's address, with a key in the Authorization header
//     POST screen -> {link, secret, number}   wait {secret} -> {state: "wait" | "gone" | "in", key, name}
//   both
//     GET me   POST out
import { DurableObject } from "cloudflare:workers";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import { createRemoteJWKSet } from "jose";
import { googlePerson } from "./google.js";

const MINUTE = 60 * 1000, DAY = 24 * 60 * MINUTE;
const TRY = 5 * MINUTE;       // to finish signing in
const SCREEN = 10 * MINUTE;   // a QR code on a big screen
const PHONE_STAYS = 90 * DAY, SCREEN_STAYS = 365 * DAY;
const MAX_BODY = 20000;
const MAX_TRIES = 60;         // requests in a minute from one address
const COOKIE = "__Host-account";
const LIVE = "https://seasah-design.github.io"; // the site's other address
const SCREEN_CALLS = new Set(["config", "screen", "wait", "me", "out"]); // what a big screen there may use
const APP = "ألعاب السهرة";
const JUNK = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const random = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
/** Only this is stored of a key, so that nobody could sign in with what is in the database. */
const hashOf = async (key) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))));
const cleanName = (n) => (typeof n !== "string" ? "" : Array.from(n.slice(0, 200).replace(JUNK, "").replace(/\s+/g, " ").trim()).slice(0, 30).join("").trim());

class Refusal extends Error { constructor(status, why) { super(why); this.status = status; } }
const refuse = (status, why) => { throw new Refusal(status, why); };

/** The Worker's part: who may ask, before anything reaches the database. */
export async function accountCall(request, env) {
  const url = new URL(request.url), call = url.pathname.slice("/api/account/".length);
  const origin = request.headers.get("Origin"), other = origin && origin !== url.origin;
  const headers = { "Cache-Control": "no-store", Vary: "Origin" };
  if (other) {
    if (origin !== LIVE || !SCREEN_CALLS.has(call)) return new Response("other site", { status: 403 });
    Object.assign(headers, { "Access-Control-Allow-Origin": LIVE, "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400" });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  }
  if (request.method === "POST" && !origin) return new Response("no origin", { status: 403 }); // every browser says it
  const on = env.ACCOUNTS === "on";
  if (call === "config") return Response.json({ on, google: on ? env.GOOGLE_CLIENT_ID || "" : "" }, { headers });
  if (!on) return new Response("off", { status: 404, headers });
  const answer = await env.ACCOUNT.get(env.ACCOUNT.idFromName("all")).fetch(request);
  const result = new Response(answer.body, answer);
  for (const [k, v] of Object.entries(headers)) result.headers.set(k, v);
  return result;
}

export class Account extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.tries = { from: 0, by: new Map() };
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, name TEXT NOT NULL, google TEXT UNIQUE, made INTEGER NOT NULL, plan TEXT NOT NULL DEFAULT 'free');
      CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, person TEXT NOT NULL, key BLOB NOT NULL, count INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS keys (hash TEXT PRIMARY KEY, person TEXT NOT NULL, kind TEXT NOT NULL, until INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tries (id TEXT PRIMARY KEY, kind TEXT NOT NULL, value TEXT NOT NULL, person TEXT, name TEXT, until INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS screens (link TEXT PRIMARY KEY, secret TEXT NOT NULL UNIQUE, number INTEGER NOT NULL, person TEXT, until INTEGER NOT NULL);
    `);
  }

  all(sql, ...values) { return this.ctx.storage.sql.exec(sql, ...values).toArray(); }
  one(sql, ...values) { return this.all(sql, ...values)[0] || null; }

  async fetch(request) {
    try {
      this.limit(request.headers.get("CF-Connecting-IP") || "");
      const url = new URL(request.url), call = url.pathname.slice("/api/account/".length);
      let body = {};
      if (request.method === "POST") {
        const text = await request.text();
        if (text.length > MAX_BODY) refuse(413, "too long");
        try { body = JSON.parse(text || "{}"); } catch (e) { refuse(400, "bad"); }
        if (!body || typeof body !== "object") refuse(400, "bad");
      }
      const run = { GET: { me: this.me, number: this.number }, POST: {
        "passkey/new": this.passkeyNew, "passkey/made": this.passkeyMade, "passkey/ask": this.passkeyAsk, "passkey/use": this.passkeyUse,
        nonce: this.nonce, google: this.google, allow: this.allow, delete: this.delete, screen: this.screen, wait: this.wait, out: this.out,
      } }[request.method]?.[call];
      if (!run) refuse(404, "not found");
      return await run.call(this, { url, body, now: Date.now(), key: keyOf(request), who: await this.whoIs(keyOf(request)) });
    } catch (e) {
      if (e instanceof Refusal) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      return Response.json({ error: "failed" }, { status: 500 });
    }
  }

  limit(address) {
    const now = Date.now();
    if (now - this.tries.from > MINUTE) this.tries = { from: now, by: new Map() };
    const n = (this.tries.by.get(address) || 0) + 1;
    this.tries.by.set(address, n);
    if (n > MAX_TRIES) refuse(429, "too fast");
  }

  // ---------- who is signed in ----------
  async whoIs(key) {
    if (!key) return null;
    return this.one("SELECT people.* FROM keys JOIN people ON people.id = keys.person WHERE hash = ? AND until > ?", await hashOf(key), Date.now());
  }

  async newKey(person, kind, until) {
    const key = random(32);
    this.ctx.storage.sql.exec("INSERT INTO keys VALUES (?, ?, ?, ?)", await hashOf(key), person, kind, until);
    return key;
  }

  /** The phone is in: a cookie that no script can read, only for this address. */
  async enter(id, now) {
    const key = await this.newKey(id, "phone", now + PHONE_STAYS);
    return Response.json(this.about(this.person(id)), { headers: { "Set-Cookie": cookie(key, PHONE_STAYS / 1000) } });
  }

  person(id) { return this.one("SELECT * FROM people WHERE id = ?", id); }
  about(p) {
    return { name: p.name, plan: p.plan, google: !!p.google, passkey: !!this.one("SELECT id FROM passkeys WHERE person = ?", p.id) };
  }

  me({ who }) { return who ? Response.json(this.about(who)) : refuse(401, "out"); }

  async out({ key }) {
    if (key) this.ctx.storage.sql.exec("DELETE FROM keys WHERE hash = ?", await hashOf(key));
    return Response.json({}, { headers: { "Set-Cookie": cookie("", 0) } });
  }

  delete({ who }) {
    if (!who) refuse(401, "out");
    this.ctx.storage.transactionSync(() => {
      for (const table of ["keys", "passkeys", "screens", "tries"]) this.ctx.storage.sql.exec(`DELETE FROM ${table} WHERE person = ?`, who.id);
      this.ctx.storage.sql.exec("DELETE FROM people WHERE id = ?", who.id);
    });
    return Response.json({}, { headers: { "Set-Cookie": cookie("", 0) } });
  }

  // ---------- one try to sign in ----------
  keepTry(kind, value, now, person = null, name = null) {
    for (const table of ["tries", "screens", "keys"]) this.ctx.storage.sql.exec(`DELETE FROM ${table} WHERE until < ?`, now);
    const id = random(16);
    this.ctx.storage.sql.exec("INSERT INTO tries VALUES (?, ?, ?, ?, ?, ?)", id, kind, value, person, name, now + TRY);
    return id;
  }
  /** Every try works once. */
  takeTry(kind, id, now) {
    const found = typeof id === "string" && this.one("DELETE FROM tries WHERE id = ? AND kind = ? RETURNING *", id, kind);
    return found && found.until > now ? found : refuse(400, "again");
  }

  // ---------- passkeys ----------
  async passkeyNew({ url, body, who, now }) {
    const name = who ? who.name : cleanName(body.name) || refuse(400, "name");
    const person = who ? who.id : random(16);
    const options = await generateRegistrationOptions({
      rpName: APP, rpID: url.hostname, userName: name, userDisplayName: name, userID: new TextEncoder().encode(person),
      excludeCredentials: this.all("SELECT id FROM passkeys WHERE person = ?", person),
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
    });
    return Response.json({ id: this.keepTry("new", options.challenge, now, person, name), options });
  }

  async passkeyMade({ url, body, who, now }) {
    const t = this.takeTry("new", body.id, now);
    const known = this.person(t.person);
    if (known && (!who || who.id !== known.id)) refuse(403, "out"); // adding to an account needs that account
    if (!known && who) refuse(403, "again");
    const { verified, registrationInfo } = await check(() => verifyRegistrationResponse({
      response: body.response, expectedChallenge: t.value, expectedOrigin: url.origin, expectedRPID: url.hostname,
    }));
    if (!verified) refuse(400, "again");
    const { id, publicKey, counter } = registrationInfo.credential;
    if (this.one("SELECT id FROM passkeys WHERE id = ?", id)) refuse(400, "again");
    this.ctx.storage.transactionSync(() => {
      if (!this.person(t.person)) this.ctx.storage.sql.exec("INSERT INTO people (id, name, made) VALUES (?, ?, ?)", t.person, t.name, now);
      this.ctx.storage.sql.exec("INSERT INTO passkeys VALUES (?, ?, ?, ?)", id, t.person, publicKey, counter);
    });
    return who ? Response.json(this.about(who)) : this.enter(t.person, now);
  }

  async passkeyAsk({ url, now }) {
    const options = await generateAuthenticationOptions({ rpID: url.hostname, userVerification: "required" });
    return Response.json({ id: this.keepTry("use", options.challenge, now), options });
  }

  async passkeyUse({ url, body, now }) {
    const t = this.takeTry("use", body.id, now);
    const known = typeof body.response?.id === "string" && this.one("SELECT * FROM passkeys WHERE id = ?", body.response.id);
    if (!known) refuse(404, "unknown");
    const { verified, authenticationInfo } = await check(() => verifyAuthenticationResponse({
      response: body.response, expectedChallenge: t.value, expectedOrigin: url.origin, expectedRPID: url.hostname,
      credential: { id: known.id, publicKey: new Uint8Array(known.key), counter: known.count },
    }));
    if (!verified) refuse(400, "again");
    this.ctx.storage.sql.exec("UPDATE passkeys SET count = ? WHERE id = ?", authenticationInfo.newCounter, known.id);
    return this.enter(known.person, now);
  }

  // ---------- Google ----------
  nonce({ now }) {
    const value = random(16);
    return Response.json({ id: this.keepTry("google", value, now), nonce: value });
  }

  async google({ body, who, now }) {
    const t = this.takeTry("google", body.id, now);
    const found = await check(() => googlePerson(body.credential, this.env.GOOGLE_CLIENT_ID, t.value, googleKeys));
    const known = this.one("SELECT * FROM people WHERE google = ?", found.id);
    if (who) { // adds Google to the account that is open
      if (known && known.id !== who.id) refuse(409, "taken");
      this.ctx.storage.sql.exec("UPDATE people SET google = ? WHERE id = ?", found.id, who.id);
      return Response.json(this.about(this.person(who.id)));
    }
    if (known) return this.enter(known.id, now);
    const id = random(16);
    this.ctx.storage.sql.exec("INSERT INTO people (id, name, google, made) VALUES (?, ?, ?, ?)", id, cleanName(found.name) || APP, found.id, now);
    return this.enter(id, now);
  }

  // ---------- a big screen ----------
  screen({ now }) {
    this.ctx.storage.sql.exec("DELETE FROM screens WHERE until < ?", now);
    const link = random(12), secret = random(24), number = 10 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90);
    this.ctx.storage.sql.exec("INSERT INTO screens VALUES (?, ?, ?, NULL, ?)", link, secret, number, now + SCREEN);
    return Response.json({ link, secret, number });
  }

  /** The number that is on the screen: the phone shows it, so that nobody lets in someone else's. */
  number({ url, now }) {
    const found = this.one("SELECT number FROM screens WHERE link = ? AND until > ? AND person IS NULL", url.searchParams.get("link") || "", now);
    return found ? Response.json(found) : refuse(404, "gone");
  }

  allow({ body, who, now }) {
    if (!who) refuse(401, "out");
    const found = typeof body.link === "string" && this.one("UPDATE screens SET person = ? WHERE link = ? AND until > ? AND person IS NULL RETURNING link", who.id, body.link, now);
    return found ? Response.json({}) : refuse(404, "gone");
  }

  async wait({ body, now }) {
    const found = typeof body.secret === "string" && this.one("SELECT * FROM screens WHERE secret = ? AND until > ?", body.secret, now);
    if (!found) return Response.json({ state: "gone" });
    if (!found.person) return Response.json({ state: "wait" });
    this.ctx.storage.sql.exec("DELETE FROM screens WHERE link = ?", found.link); // before the key is made: it is given out once
    return Response.json({ state: "in", key: await this.newKey(found.person, "screen", now + SCREEN_STAYS), name: this.person(found.person).name });
  }
}

/** Whatever is wrong with an answer from outside, it only counts as wrong. */
async function check(run) {
  try { return await run(); } catch (e) { console.log("refused:", e.message); return refuse(400, "again"); }
}

const cookie = (key, seconds) => `${COOKIE}=${key}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
function keyOf(request) {
  const given = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get("Authorization") || "") || new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]{64})(?:;|$)`).exec(request.headers.get("Cookie") || "");
  return given ? given[1] : "";
}
