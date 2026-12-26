// The online service. One House object per printed code keeps that house's hunt,
// and holds an open line (WebSocket) to every phone and screen that is looking at it.
//
//   page -> house   {t: "phone", k: phone's key}   {t: "join", n: name}   {t: "do", a: what, id: whom}
//                   {t: "screen", o: owner's key}  {t: "end"} {t: "new"} {t: "kick", id}   (a phone may send "new" too, after the end)
//   house -> page   {t: "view", v: {...}}   {t: "no", r: reason}
import { DurableObject } from "cloudflare:workers";
import { act, join, newHunt, phoneView, screenView } from "./rules.js";

const HOUSE_RE = /^[a-z2-9]{20}$/;
const KEY_RE = /^[a-f0-9]{24}$/;
const ACTIONS = ["got", "ungot", "caught", "uncaught", "deny", "plus", "minus", "swap", "spot", "exposed", "ok", "leave"];
const QUIET = 12 * 3600 * 1000; // a gathering is deleted this long after the last press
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
    if (typeof raw !== "string" || raw.length > 500) return;
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== "object") return;
    const now = Date.now();
    const who = ws.deserializeAttachment() || {};
    if (m.t === "phone" && KEY_RE.test(m.k)) { ws.serializeAttachment({ k: m.k }); this.show(ws); return; }
    if (m.t === "screen") {
      if (m.o !== this.owner) { ws.send(JSON.stringify({ t: "no", r: "owner" })); return; }
      ws.serializeAttachment({ o: true });
      this.show(ws);
      return;
    }
    let changed = false;
    if (who.k && m.t === "join") {
      const name = cleanName(m.n);
      if (!name) return;
      if (!this.hunt) this.hunt = newHunt(now, this.used);
      changed = !!join(this.hunt, who.k, name, now);
      if (!changed) ws.send(JSON.stringify({ t: "no", r: this.hunt.ended ? "ended" : "full" }));
    } else if (who.k && m.t === "do" && ACTIONS.includes(m.a)) {
      changed = !!this.hunt && act(this.hunt, who.k, m.a, now, m.id);
    } else if (who.k && m.t === "new" && this.hunt && this.hunt.ended && this.hunt.players.some((p) => p.key === who.k)) {
      this.hunt = null; // a phone may start the next hunt, but only once this one is over
      changed = true;
    } else if (who.o && this.hunt) {
      if (m.t === "end" && this.hunt.dealt && !this.hunt.ended) { this.hunt.ended = true; this.hunt.last = now; changed = true; }
      if (m.t === "new") { this.hunt = null; changed = true; }
      if (m.t === "kick") {
        const p = this.hunt && this.hunt.players.find((x) => x.id === m.id);
        changed = !!p && act(this.hunt, p.key, "leave", now);
      }
    }
    if (!changed) { if (who.k) this.show(ws); return; } // the page may show something old
    await this.save();
    for (const line of this.ctx.getWebSockets()) this.show(line);
  }

  async save() {
    if (this.hunt) {
      this.used = this.hunt.used;
      await this.ctx.storage.put({ hunt: this.hunt, used: this.used });
      await this.ctx.storage.setAlarm(this.hunt.last + QUIET);
    } else {
      await this.ctx.storage.delete("hunt");
      await this.ctx.storage.deleteAlarm();
    }
  }

  async alarm() {
    this.hunt = null;
    await this.ctx.storage.delete("hunt");
    for (const line of this.ctx.getWebSockets()) this.show(line);
  }

  show(ws) {
    const who = ws.deserializeAttachment();
    if (!who) return;
    const v = who.o ? screenView(this.hunt) : phoneView(this.hunt, who.k);
    try { ws.send(JSON.stringify({ t: "view", v })); } catch (e) { /* it is closing */ }
  }

  webSocketClose(ws) { try { ws.close(); } catch (e) { /* closed already */ } }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const [, api, id, what] = url.pathname.split("/");
    if (api !== "api") return env.ASSETS.fetch(request);
    if (id === "ok") return Response.json({ ok: true });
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
