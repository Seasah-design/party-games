// When a hunt ends, and when its night is. Times are wall clock times where the host is.

const HOUR = 3600 * 1000, DAY = 24 * HOUR;
const EARLY = 5; // until five in the morning it is still the same evening

/** What the host can choose. Anything else that arrives is refused. */
export const CHOICES = {
  1: { end: ["21:00", "22:00", "23:00", "00:00", "01:00", "02:00", "03:00", "04:00"] },
  2: { end: ["15:00", "18:00", "20:00", "21:00", "22:00", "23:00", "00:00", "01:00", "02:00"], from: ["23:00", "00:00", "01:00", "02:00", "03:00", "04:00"], to: ["07:00", "08:00", "09:00", "10:00", "11:00"] },
};

export function cleanPlan(p) {
  if (!p || typeof p !== "object" || typeof p.tz !== "string") return null;
  const choices = CHOICES[p.days];
  if (!choices || Object.keys(choices).some((k) => !choices[k].includes(p[k]))) return null;
  try { new Intl.DateTimeFormat("en", { timeZone: p.tz }); } catch (e) { return null; }
  return { days: Number(p.days), end: p.end, from: p.from || "", to: p.to || "", tz: p.tz.slice(0, 60) };
}

/** How far the clocks there are ahead of UTC at that moment. */
function ahead(t, tz) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(t);
  const at = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
  return Date.UTC(at.year, at.month - 1, at.day, at.hour, at.minute, at.second) - Math.floor(t / 1000) * 1000;
}

/** The moment of "HH:MM" on the evening that `start` belongs to, or `days` later. Hours before five count as that evening's night. */
function moment(start, days, clock, tz) {
  const [hour, minute] = clock.split(":").map(Number);
  const local = start + ahead(start, tz);
  const evening = Math.floor((local - EARLY * HOUR) / DAY) * DAY;
  const wall = evening + (days + (hour < EARLY ? 1 : 0)) * DAY + hour * HOUR + minute * 60000;
  const guess = wall - ahead(wall, tz);
  return wall - ahead(guess, tz); // right also when the clocks change that night
}

/** {end, night} for a hunt that began at `start`. */
export function schedule(plan, start) {
  if (plan.days === 1) {
    const end = moment(start, 0, plan.end, plan.tz);
    return { end: end - start < HOUR ? start + 2 * HOUR : end, night: null }; // begun just before or after that time
  }
  const to = moment(start, 1, plan.to, plan.tz);
  const from = Math.min(to, Math.max(moment(start, 0, plan.from, plan.tz), start + HOUR));
  return { end: moment(start, 1, plan.end, plan.tz), night: { from, to } };
}
