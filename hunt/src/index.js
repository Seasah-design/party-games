import { DurableObject } from "cloudflare:workers";

export class House extends DurableObject {}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === "/api/ok") return Response.json({ ok: true });
    return env.ASSETS.fetch(request);
  },
};
