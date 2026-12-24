// PeerJS wrapper. The host's browser is the server; phones connect to it.
// This file knows about connections only. It does not know about names,
// lobbies or games: see lobby.js (host) and phone.js (player) for those.
//
// Every message is a JSON string: {t: "type", ...}
//
//   phone -> host   hello {k: secret key, n: name}   hb   leave   g {m: game message}
//   host -> phone   hi {name, now: host's clock}   no {r: reason}   hb   view {...}   kick   bye   old   brb (refreshing)
import { TEST_CODE, testNet } from "./ui.js";

// Change PREFIX if you copy this site, so that your rooms never mix with ours.
const PREFIX = "ahlan-party-7q3k";

// Pinned version. The hash makes the browser refuse a file that was changed.
const PEERJS_HASH = "sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu";
const PEERJS_URLS = [
  "https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js",
  "https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js",
];

// STUN servers help two devices find each other. They replace PeerJS's defaults,
// whose TURN (relay) servers no longer exist (checked December 2026).
const STUN = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];

// A relay (TURN) server carries the messages when a network blocks devices from
// reaching each other directly (some Wi-Fi routers, offices, hotels). Ours comes
// from a free Metered account (metered.ca, Open Relay). This address holds its
// front-end key, which is meant to be public: it can only fetch relay servers.
// Leave it empty to use STUN only. If the relay can't be reached in time, the
// page carries on with STUN only.
const RELAY_URL = "";
const RELAY_WAIT = 3000;
// play.html?relay or host.html?relay sends everything through the relay: for testing it.
const RELAY_ONLY = new URLSearchParams(location.search).has("relay");

let peerOptions = null;
function getPeerOptions() {
  if (peerOptions) return peerOptions;
  if (testNet) return Promise.resolve({});
  const relays = !RELAY_URL ? Promise.resolve([]) : Promise.race([
    fetch(RELAY_URL, { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])),
    new Promise((resolve) => { setTimeout(() => resolve([]), RELAY_WAIT); }),
  ]).then((list) => (Array.isArray(list) ? list.filter((s) => s && s.urls) : []), () => []);
  peerOptions = relays.then((list) => {
    if (!list.length) peerOptions = null; // try the relay again next time
    const config = { iceServers: [...STUN, ...list] };
    if (RELAY_ONLY && list.length) config.iceTransportPolicy = "relay";
    return { debug: 0, config };
  });
  return peerOptions;
}

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I and no O
const CODE_RE = /^[A-HJ-NP-Z]{4}$/;

const HEARTBEAT = 2000;       // host sends one this often
const PHONE_SILENCE = 7000;   // phone reconnects after this long without one
const HOST_SILENCE = 9000;    // host shows a phone as offline after this long
const HOST_DROP = 40000;      // host closes a dead connection after this long
const JOIN_TIMEOUT = 15000;
const RECLAIM = 12;           // after a refresh, tries to get the same code back
const GIVE_UP = 90000;        // phone stops looking for a room that is gone
const MAX_MESSAGE = 2000;     // characters, phone -> host
const MAX_PER_SECOND = 40;    // messages, phone -> host (a drawing sends about 22)
const MAX_CONNECTIONS = 60;

export const isCode = (code) => CODE_RE.test(code);
const peerId = (code) => `${PREFIX}-${code}`;

export function randomKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function randomCode() {
  if (testNet) return TEST_CODE;
  return Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
}

// ---------- shared helpers ----------

let library = null;
function loadPeerJS() {
  if (testNet) return library || (library = Promise.resolve(testNet(window)));
  if (window.Peer) return Promise.resolve(window.Peer);
  library = library || PEERJS_URLS.reduce(
    (before, url) => before.catch(() => loadScript(url)),
    Promise.reject(),
  ).then(() => window.Peer);
  library.catch(() => { library = null; }); // allow another try later
  return library;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.integrity = PEERJS_HASH;
    s.crossOrigin = "anonymous";
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(Object.assign(new Error("cdn"), { type: "network" })); };
    document.head.append(s);
  });
}

function decode(raw) {
  if (typeof raw !== "string" || raw.length > MAX_MESSAGE) return null;
  try {
    const m = JSON.parse(raw);
    return m && typeof m === "object" && !Array.isArray(m) && typeof m.t === "string" ? m : null;
  } catch (e) {
    return null;
  }
}

function transmit(conn, message) {
  if (!conn || !conn.open) return false;
  try {
    conn.send(JSON.stringify(message));
    return true;
  } catch (e) {
    return false;
  }
}

const closeSoon = (conn) => setTimeout(() => conn.close(), 400); // let the last message out

// ---------- host ----------

function openPeer(Peer, id, options) {
  return new Promise((resolve, reject) => {
    const peer = new Peer(id, options);
    const fail = (e) => { clearTimeout(timer); peer.destroy(); reject(e); };
    const timer = setTimeout(() => fail(Object.assign(new Error("timeout"), { type: "network" })), JOIN_TIMEOUT);
    peer.on("error", fail);
    peer.on("open", () => { clearTimeout(timer); peer.off("error", fail); resolve(peer); });
  });
}

/**
 * Opens a room. Handlers:
 *   onHello(msg)            return {id, hi} to accept the phone, or {deny: reason}
 *   onPresence(id, online)  a phone came or went
 *   onMessage(id, msg)      anything else a phone sent (untrusted!)
 *   onBroker(ok)            whether new phones can currently find this room
 * `wanted` is the code this room had before the page was refreshed.
 */
export async function createRoom({ onHello, onPresence, onMessage, onBroker }, wanted) {
  const Peer = await loadPeerJS();
  let peer, code;
  for (let tries = 0; !peer; tries++) {
    const again = wanted && tries < RECLAIM;
    code = again ? wanted : randomCode();
    try {
      peer = await openPeer(Peer, peerId(code), await getPeerOptions());
    } catch (e) {
      if (e.type !== "unavailable-id" || tries >= (wanted ? RECLAIM : 0) + 7) throw e; // code taken: try another
      if (again) await new Promise((r) => { setTimeout(r, 1000); }); // the broker still remembers the old page
    }
  }

  const links = new Map(); // player id -> {conn, last, up}
  const open = new Set();  // every connection, including ones that said nothing yet

  peer.on("connection", (conn) => {
    if (open.size >= MAX_CONNECTIONS) { conn.on("open", () => conn.close()); return; }
    open.add(conn);
    let link = null, id = null, windowStart = 0, count = 0;
    const silent = setTimeout(() => { if (!link) conn.close(); }, JOIN_TIMEOUT);

    conn.on("data", (raw) => {
      const now = Date.now();
      if (now - windowStart > 1000) { windowStart = now; count = 0; }
      if (++count > MAX_PER_SECOND) return;
      const msg = decode(raw);
      if (!msg) return;

      if (!link) {
        if (msg.t !== "hello") return;
        const answer = onHello(msg);
        if (answer.deny) { transmit(conn, { t: "no", r: answer.deny }); closeSoon(conn); return; }
        id = answer.id;
        link = { conn, last: now, up: true };
        const old = links.get(id);
        links.set(id, link);
        if (old) { transmit(old.conn, { t: "old" }); closeSoon(old.conn); }
        transmit(conn, { t: "hi", ...answer.hi });
        onPresence(id, true);
        return;
      }

      if (links.get(id) !== link) return; // replaced by a newer connection, or kicked
      link.last = now;
      if (!link.up) { link.up = true; onPresence(id, true); }
      if (msg.t !== "hb") onMessage(id, msg);
    });

    conn.on("close", () => {
      clearTimeout(silent);
      open.delete(conn);
      if (link && links.get(id) === link) { links.delete(id); onPresence(id, false); }
    });
    conn.on("error", () => {});
  });

  // PeerJS errors after opening are about the broker. Phones already connected
  // are not affected, but new or returning phones need it, so keep trying.
  let brokerOk = true, lastTry = 0;
  const broker = (ok) => { if (ok !== brokerOk) { brokerOk = ok; onBroker(ok); } };
  peer.on("error", () => {});
  peer.on("open", () => broker(true));
  peer.on("disconnected", () => broker(false));

  let lastTick = Date.now();
  const heart = setInterval(() => {
    const now = Date.now();
    // After this computer was asleep or the tab frozen, silence proves nothing.
    if (now - lastTick > HEARTBEAT * 3) links.forEach((l) => { l.last = now; });
    lastTick = now;
    for (const [id, link] of [...links]) {
      transmit(link.conn, { t: "hb" });
      if (link.up && now - link.last > HOST_SILENCE) { link.up = false; onPresence(id, false); }
      if (now - link.last > HOST_DROP) { links.delete(id); link.conn.close(); }
    }
    if (peer.disconnected && !peer.destroyed && now - lastTry > 4000) {
      lastTry = now;
      try { peer.reconnect(); } catch (e) { /* next tick */ }
    }
  }, HEARTBEAT);

  const room = {
    code,
    send: (id, msg) => { const l = links.get(id); return !!l && transmit(l.conn, msg); },
    broadcast: (msg) => links.forEach((l) => transmit(l.conn, msg)),
    drop(id, msg) {
      const l = links.get(id);
      if (!l) return;
      links.delete(id);
      if (msg) transmit(l.conn, msg);
      closeSoon(l.conn);
    },
    close() {
      clearInterval(heart);
      room.broadcast({ t: "bye" });
      setTimeout(() => peer.destroy(), 400);
    },
  };
  return room;
}

// ---------- phone ----------

/**
 * Joins a room and stays in it, reconnecting by itself.
 *   resume             true when the page was reloaded in the middle of a game:
 *                      keep retrying instead of failing at the first problem
 *   onStatus(status)   "online" or "retry"
 *   onMessage(msg)     a message from the host
 *   onEnd(reason)      over for good: notfound, network, blocked, full, name,
 *                      kick, bye, old, gone
 */
export function joinRoom(code, { key, name, resume, onStatus, onMessage, onEnd }) {
  let attemptNo = 0;       // events from older attempts are ignored
  let peer = null, conn = null;
  let joined = !!resume, online = false, done = false;
  let last = 0, fails = 0, lostAt = Date.now();
  let retryTimer = null, joinTimer = null;
  let triedAgain = false;

  function teardown() {
    clearTimeout(joinTimer);
    clearTimeout(retryTimer);
    retryTimer = null;
    if (peer) peer.destroy();
    peer = conn = null;
  }

  function end(reason) {
    if (done) return;
    done = true;
    online = false;
    attemptNo++;
    clearInterval(watchdog);
    document.removeEventListener("visibilitychange", hurry);
    window.removeEventListener("online", hurry);
    teardown();
    onEnd(reason);
  }

  function fail(no, why) {
    if (done || no !== attemptNo) return;
    attemptNo++;
    if (online) { online = false; lostAt = Date.now(); fails = 0; }
    teardown();
    if (!joined) {
      const blocked = why === "timeout" || why === "webrtc";
      // The relay's address didn't arrive in time: ask for it once more before giving up.
      if (blocked && RELAY_URL && !peerOptions && !triedAgain) { triedAgain = true; attempt(); return; }
      end(why === "peer-unavailable" ? "notfound" : blocked ? "blocked" : "network");
      return;
    }
    if (why === "peer-unavailable" && Date.now() - lostAt > GIVE_UP) { end("gone"); return; }
    onStatus("retry");
    retryTimer = setTimeout(attempt, Math.min(500 + 1000 * fails++, 5000));
  }

  async function attempt() {
    const no = ++attemptNo;
    teardown();
    let Peer;
    try { Peer = await loadPeerJS(); } catch (e) { fail(no, "network"); return; }
    const options = await getPeerOptions();
    if (done || no !== attemptNo) return;

    joinTimer = setTimeout(() => fail(no, "timeout"), JOIN_TIMEOUT);
    const mine = new Peer(`${PREFIX}-phone-${randomKey()}`, options);
    peer = mine;
    // Once connected, the broker is no longer needed, so its errors don't matter.
    mine.on("error", (e) => { if (!online) fail(no, e.type); });
    mine.on("open", () => {
      if (no !== attemptNo || conn) return;
      conn = mine.connect(peerId(code), { reliable: true, serialization: "raw" });
      conn.on("open", () => transmit(conn, { t: "hello", k: key, n: name }));
      conn.on("data", (raw) => receive(no, raw));
      conn.on("close", () => fail(no, "closed"));
      conn.on("error", () => fail(no, "webrtc"));
    });
  }

  function receive(no, raw) {
    if (done || no !== attemptNo || typeof raw !== "string") return;
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (!msg || typeof msg.t !== "string") return;
    last = Date.now();
    switch (msg.t) {
      case "hi":
        clearTimeout(joinTimer);
        joined = online = true;
        fails = 0;
        onStatus("online");
        onMessage(msg);
        break;
      case "hb": transmit(conn, { t: "hb" }); break;
      case "brb": fail(no, "closed"); break;
      case "no": end(msg.r === "full" ? "full" : "name"); break;
      case "kick": case "bye": case "old": end(msg.t); break;
      default: onMessage(msg);
    }
  }

  // Back from a locked screen or a dead network: don't wait for the retry timer.
  function hurry() {
    if (!done && retryTimer && document.visibilityState === "visible") attempt();
  }
  document.addEventListener("visibilitychange", hurry);
  window.addEventListener("online", hurry);

  let lastTick = Date.now();
  const watchdog = setInterval(() => {
    const now = Date.now();
    // The phone was asleep: give the host a moment to be heard before giving up.
    if (now - lastTick > 3000) last = Math.max(last, now - PHONE_SILENCE + 3000);
    lastTick = now;
    if (online && now - last > PHONE_SILENCE) fail(attemptNo, "silence");
  }, 1000);

  attempt();

  return {
    send: (msg) => online && transmit(conn, msg),
    leave() {
      if (done) return;
      transmit(conn, { t: "leave" });
      const old = peer;
      peer = null; // end() must not destroy it before the message is out
      setTimeout(() => old && old.destroy(), 400);
      end("leave");
    },
  };
}
