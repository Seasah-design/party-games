// The online service. One House object per printed code keeps that house's hunt,
// and holds an open line (WebSocket) to every phone and screen that is looking at it.
//
//   page -> house   {t: "phone", k: phone's key}   {t: "join", n: name}   {t: "do", a: what, id: whom}
//                   {t: "screen", o: owner's key, r: room of the other games, b: 1 if it has a start button}  {t: "plan", p: how long} {t: "start"} {t: "scores", start: of which hunt, list: see board in rules.js} {t: "end"} {t: "new"} {t: "kick", id}   (a phone may send "new" too, after the end)
//   house -> page   {t: "view", v: {...}}   {t: "no", r: reason}
import { DurableObject } from "cloudflare:workers";
import { accountCall } from "./accounts.js";
import { ROOM_RE as RELAY_ROOM_RE } from "./relay.js";
import { act, begin, deleteAt, join, newHunt, nextEvent, phoneView, screenView, setPlan, tick } from "./rules.js";
import { CHOICES, cleanPlan } from "./time.js";

export { Account } from "./accounts.js";
export { Relay } from "./relay.js";

const HOUSE_RE = /^[a-z2-9]{20}$/;
const KEY_RE = /^[a-f0-9]{24}$/;
const ACTIONS = ["got", "ungot", "caught", "uncaught", "deny", "plus", "minus", "swap", "spot", "exposed", "ok", "leave"];
const ROOM_RE = /^[A-Z]{4}$/;
const MAX_LINES = 100;
const JUNK = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

const cleanName = (n) => (typeof n !== "string" ? "" : Array.from(n.slice(0, 200).replace(JUNK, "").replace(/\s+/g, " ").trim()).slice(0, 16).join("").trim());

export class House extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("hb", "hb"));
    ctx.blockConcurrencyWhile(async () => {
      this.owner = await ctx.storage.get("owner");
      this.used = (await ctx.storage.get("used")) || [];
      this.plan = (await ctx.storage.get("plan")) || null;
      this.scores = (await ctx.storage.get("scores")) || null;
      this.manual = !!(await ctx.storage.get("manual"));
      this.hunt = (await ctx.storage.get("hunt")) || null;
    });
  }

  async create(owner) {
    if (this.owner) return this.owner === owner;
    this.owner = owner;
    await this.ctx.storage.put("owner", owner);
    return true;
  }

  async fetch() {
    if (!this.owner) return new Response("no such house", { status: 404 });
    if (this.ctx.getWebSockets().length >= MAX_LINES) return new Response("full", { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > 6000) return;
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== "object") return;
    const now = Date.now();
    const who = ws.deserializeAttachment() || {};
    if (m.t === "phone" && KEY_RE.test(m.k)) { ws.serializeAttachment({ k: m.k }); this.show(ws); return; }
    if (m.t === "screen") {
      if (m.o !== this.owner) { ws.send(JSON.stringify({ t: "no", r: "owner" })); return; }
      const room = ROOM_RE.test(m.r) ? m.r : "";
      ws.serializeAttachment({ o: true, room, at: now });
      if (m.b && !this.manual) { // this page has a start button; one from before would leave everybody waiting
        this.manual = true;
        await this.ctx.storage.put("manual", true);
        if (this.hunt && !this.hunt.dealt) { this.hunt.manual = true; await this.save(now); }
      }
      if (room) this.showAll(); else this.show(ws);
      return;
    }
    if (raw.length > 500 && !(who.o && m.t === "scores")) return;
    let changed = !!this.hunt && tick(this.hunt, now);
    if (who.o && m.t === "scores" && this.hunt && m.start === this.hunt.start && Array.isArray(m.list)) {
      const list = m.list.slice(0, 60).filter((x) => x && Number.isInteger(x.p) && x.p >= 0 && x.p < 10000)
        .map((x) => ({ ...(Number.isInteger(x.i) ? { i: x.i } : { n: cleanName(x.n) }), p: x.p, k: String(x.k || "").slice(0, 30) })).filter((x) => x.i || x.n);
      this.scores = { start: m.start, list };
      await this.ctx.storage.put("scores", this.scores);
      changed = true;
    }
    const plan = who.o && m.t === "plan" && cleanPlan(m.p);
    if (plan) {
      this.plan = plan;
      await this.ctx.storage.put("plan", plan);
      if (this.hunt) setPlan(this.hunt, plan, now);
      changed = true;
    }
    if (who.k && m.t === "join") {
      const name = cleanName(m.n);
      if (!name) return;
      if (!this.hunt) {
        this.hunt = newHunt(now, this.used);
        this.hunt.manual = this.manual;
        if (this.plan) setPlan(this.hunt, this.plan, now);
      }
      const joined = !!join(this.hunt, who.k, name, now);
      changed = joined || changed;
      if (!joined) ws.send(JSON.stringify({ t: "no", r: this.hunt.ended ? "ended" : "full" }));
    } else if (who.k && m.t === "do" && ACTIONS.includes(m.a)) {
      changed = (!!this.hunt && act(this.hunt, who.k, m.a, now, m.id)) || changed;
    } else if (who.k && m.t === "new" && this.hunt && this.hunt.ended && this.hunt.players.some((p) => p.key === who.k)) {
      this.hunt = null; // a phone may start the next hunt, but only once this one is over
      changed = true;
    } else if (who.o && this.hunt) {
      if (m.t === "start") changed = begin(this.hunt, this.plan, now) || changed;
      if (m.t === "end" && this.hunt.dealt && !this.hunt.ended) { this.hunt.ended = true; this.hunt.last = now; changed = true; }
      if (m.t === "new") { this.hunt = null; changed = true; }
      if (m.t === "kick") {
        const p = this.hunt && this.hunt.players.find((x) => x.id === m.id);
        changed = (!!p && act(this.hunt, p.key, "leave", now)) || changed;
      }
    }
    if (!changed) { if (who.k) this.show(ws); return; } // the page may show something old
    await this.save(now);
    this.showAll();
  }

  /** The room of the other games, as long as the big screen has one open. */
  room() {
    const open = this.ctx.getWebSockets().filter((ws) => ws.readyState === 1).map((ws) => ws.deserializeAttachment()).filter((a) => a && a.room);
    return open.length ? open.reduce((a, b) => (b.at > a.at ? b : a)).room : "";
  }

  showAll() { for (const line of this.ctx.getWebSockets()) this.show(line); }

  async save(now) {
    if (this.hunt) {
      this.used = this.hunt.used;
      await this.ctx.storage.put({ hunt: this.hunt, used: this.used });
      await this.ctx.storage.setAlarm(nextEvent(this.hunt, now));
    } else {
      await this.ctx.storage.delete("hunt");
      await this.ctx.storage.deleteAlarm();
    }
  }

  async alarm() {
    const now = Date.now();
    if (!this.hunt) return;
    if (now >= deleteAt(this.hunt)) this.hunt = null; else tick(this.hunt, now);
    await this.save(now);
    this.showAll();
  }

  show(ws) {
    const who = ws.deserializeAttachment();
    if (!who) return;
    const now = Date.now();
    const v = who.o ? { ...screenView(this.hunt, now, this.scores), plan: this.plan, choices: CHOICES } : { ...phoneView(this.hunt, who.k, now, this.scores), room: this.room() };
    try { ws.send(JSON.stringify({ t: "view", v })); } catch (e) { /* it is closing */ }
  }

  webSocketClose(ws) {
    const { room } = ws.deserializeAttachment() || {};
    try { ws.close(); } catch (e) { /* closed already */ }
    if (room) this.showAll(); // the other games are over
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const [, api, id, what] = url.pathname.split("/");
    if (api !== "api") return env.ASSETS.fetch(request);
    if (id === "ok") return Response.json({ ok: true });
    if (id === "account") return accountCall(request, env); // hosts, for all games
    // Other sites may use this one: the live games are at another address.
    if (id === "relay" && request.headers.get("Upgrade") === "websocket") {
      if (!RELAY_ROOM_RE.test(what || "")) return new Response("bad room", { status: 400 });
      return env.RELAY.get(env.RELAY.idFromName(what)).fetch(request);
    }
    if (!HOUSE_RE.test(id || "")) return new Response("not found", { status: 404 });
    const house = env.HOUSE.get(env.HOUSE.idFromName(id));
    if (what === "create" && request.method === "POST") {
      const owner = (await request.text()).slice(0, 100);
      if (!KEY_RE.test(owner)) return new Response("bad key", { status: 400 });
      return Response.json({ ok: await house.create(owner) });
    }
    if (what === "line" && request.headers.get("Upgrade") === "websocket") {
      if (request.headers.get("Origin") !== url.origin) return new Response("other site", { status: 403 });
      return house.fetch(request);
    }
    return new Response("not found", { status: 404 });
  },
};
