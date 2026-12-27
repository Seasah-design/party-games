// Players made by the computer, to try a game with one real phone: host.html?bots#forehead.
// They join after the first phone, so that a person leads. They only see what their own phone would show.
// A game says what they do in its bot.js (`bot` in games/index.js); in other games they just sit there.
const NAMES = ["روبوت سعيد", "روبوت ليلى", "روبوت كمال"];

export const wanted = () => new URLSearchParams(location.search).has("bots");

/** act(id, msg) is called as if a phone had sent msg. */
export function createBots(act) {
  const timers = new Map(); // bot -> what it is about to do
  let step = null;
  return {
    players: () => NAMES.map((name, i) => ({ id: `bot${i + 1}`, key: `bot${i + 1}`.padEnd(16, "0"), typed: name, name, online: true, left: false, bot: true })),
    async load(entry) { step = null; if (entry && entry.bot) step = (await entry.bot()).default; },
    /** What this bot's phone would show now. */
    see(id, view) {
      (timers.get(id) || []).forEach(clearTimeout);
      const next = (step && view.g && step(view.v)) || []; // [ms, message], or a list of these
      const plan = Array.isArray(next[0]) || !next.length ? next : [next];
      timers.set(id, plan.map(([ms, m]) => setTimeout(() => act(id, { t: "g", m }), Math.max(0, ms))));
      return true;
    },
  };
}
