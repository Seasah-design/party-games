// The Wi-Fi relay of the party games. Some phones can't reach the big screen directly
// (engine/net.js explains when), so their messages go through here instead. One Relay
// object per room; it only passes messages on, and keeps nothing.
//
// The first letter says what a message is, <id> is 8 characters:
//   big screen -> relay   ><id><message>   -<id> (close that phone)   hb
//   relay -> big screen   ><id><message>   +<id> (phone came)   -<id> (phone went)   hb
//   phone <-> relay       the bare message; "ok" from the relay once the line is open
// Close codes: 4404 no big screen here, 4409 the room belongs to another screen,
// 4429 too many phones or messages, 4000 closed by the other side.
import { DurableObject } from "cloudflare:workers";

export const ROOM_RE = /^[a-z0-9-]{4,40}-[A-HJ-NP-Z]{4}$/;
const KEY_RE = /^[a-f0-9]{24}$/;
const MAX_PHONES = 60;
const MAX_UP = 2000;       // characters, phone -> big screen, like in engine/net.js
const MAX_DOWN = 300000;   // big screen -> phone
const MAX_PER_SECOND = 80; // messages from one phone; the big screen itself ignores more than 40

const close = (ws, code, why) => { try { ws.close(code, why); } catch (e) { /* closed already */ } };
const send = (ws, text) => { try { ws.send(text); } catch (e) { /* it is closing */ } };

export class Relay extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.counts = new Map(); // phone id -> {from, n}
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("hb", "hb"));
  }

  lines(tag) { return this.ctx.getWebSockets(tag).filter((ws) => ws.readyState === 1); }
  host() { return this.lines("host")[0]; }

  async fetch(request) {
    const key = new URL(request.url).searchParams.get("host");
    const [client, server] = Object.values(new WebSocketPair());
    const host = this.host();
    const refuse = (code, why) => {
      server.accept();
      server.close(code, why);
      return new Response(null, { status: 101, webSocket: client });
    };

    if (key !== null) {
      if (!KEY_RE.test(key)) return refuse(4409, "bad key");
      if (host && host.deserializeAttachment().key !== key) return refuse(4409, "taken");
      if (host) { this.hangUp(); host.serializeAttachment({ key, old: true }); close(host, 4000, "replaced"); }
      this.ctx.acceptWebSocket(server, ["host"]);
      server.serializeAttachment({ key });
      return new Response(null, { status: 101, webSocket: client });
    }

    if (!host) return refuse(4404, "no room");
    if (this.lines("phone").length >= MAX_PHONES) return refuse(4429, "full");
    const id = crypto.randomUUID().slice(0, 8);
    this.ctx.acceptWebSocket(server, ["phone", id]);
    server.serializeAttachment({ id });
    send(host, `+${id}`);
    send(server, "ok");
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, raw) {
    if (typeof raw !== "string") return;
    const { id, old } = ws.deserializeAttachment();
    if (id) {
      if (raw.length > MAX_UP) return;
      const now = Date.now();
      let c = this.counts.get(id);
      if (!c || now - c.from > 1000) this.counts.set(id, c = { from: now, n: 0 });
      if (++c.n > MAX_PER_SECOND) { close(ws, 4429, "too fast"); this.gone(id); return; }
      const host = this.host();
      if (host) send(host, `>${id}${raw}`);
      return;
    }
    if (old || raw.length > MAX_DOWN) return;
    const phone = this.lines(raw.slice(1, 9))[0];
    if (!phone || !phone.deserializeAttachment().id) return;
    if (raw[0] === ">") send(phone, raw.slice(9));
    if (raw[0] === "-") close(phone, 4000, "closed");
  }

  webSocketClose(ws) {
    const { id, old } = ws.deserializeAttachment();
    close(ws, 1000, "");
    if (id) this.gone(id); else if (!old) this.hangUp();
  }

  webSocketError(ws) { this.webSocketClose(ws); }

  gone(id) {
    this.counts.delete(id);
    const host = this.host();
    if (host) send(host, `-${id}`);
  }

  hangUp() { for (const phone of this.lines("phone")) close(phone, 4000, "the big screen went"); }
}
