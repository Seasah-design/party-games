// A stand-in for PeerJS that works inside one page, without a network: see test.js.
// It only has what net.js uses. Messages take 15 to 45 ms, like on a home network.
const delay = () => 15 + Math.random() * 30;

class Emitter {
  constructor() { this.handlers = []; }
  on(event, run) { this.handlers.push({ event, run }); }
  off(event, run) { this.handlers = this.handlers.filter((h) => h.event !== event || h.run !== run); }
  emit(event, value) { for (const h of [...this.handlers]) if (h.event === event) h.run(value); }
}

class Connection extends Emitter {
  constructor() { super(); this.open = false; this.other = null; this.queue = []; }
  // Messages arrive in the order they were sent, like on a real connection:
  // one timer at a time, so two timers can never fire the wrong way round.
  send(data) {
    this.queue.push({ data, at: performance.now() + delay() });
    if (this.queue.length === 1) this.deliver();
  }
  deliver() {
    const first = this.queue[0];
    if (!first) return;
    setTimeout(() => {
      this.queue.shift();
      if (this.other.open) this.other.emit("data", first.data);
      this.deliver();
    }, Math.max(0, first.at - performance.now()));
  }
  close() {
    if (!this.open) return;
    const { other } = this;
    this.open = other.open = false;
    setTimeout(() => { this.emit("close"); other.emit("close"); });
  }
}

/**
 * Returns a function that gives a window its own Peer class. All of them find
 * each other here. onOpen(id) is called when a peer is ready.
 */
export function makeLocalNet(onOpen) {
  const peers = new Map();

  return function peerFor(win) {
    const mine = new Set();
    win.addEventListener("pagehide", () => mine.forEach((p) => p.destroy())); // closed or refreshed

    return class LocalPeer extends Emitter {
      constructor(id) {
        super();
        this.id = id;
        this.destroyed = this.disconnected = false;
        this.links = [];
        mine.add(this);
        setTimeout(() => {
          if (this.destroyed) return;
          if (peers.has(id)) { this.emit("error", { type: "unavailable-id" }); return; }
          peers.set(id, this);
          this.emit("open", id);
          onOpen(id);
        }, delay());
      }
      connect(id) {
        const here = new Connection(), there = new Connection();
        here.other = there;
        there.other = here;
        setTimeout(() => {
          const target = peers.get(id);
          if (this.destroyed) return;
          if (!target) { this.emit("error", { type: "peer-unavailable" }); return; }
          here.open = there.open = true;
          this.links.push(here);
          target.links.push(there);
          target.emit("connection", there);
          there.emit("open");
          here.emit("open");
        }, delay());
        return here;
      }
      reconnect() { /* never disconnected */ }
      destroy() {
        this.destroyed = true;
        mine.delete(this);
        if (peers.get(this.id) === this) peers.delete(this.id);
        this.links.forEach((c) => c.close());
      }
    };
  };
}
