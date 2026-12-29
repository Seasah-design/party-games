// Puts the other games next to the secret one, in site/party: a copy of the site with the few
// changes below. Runs before every deploy, see wrangler.jsonc.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const from = new URL("../", import.meta.url), to = new URL("site/party/", import.meta.url);
rmSync(to, { recursive: true, force: true });
for (const name of ["engine", "games", "index.html", "host.html", "play.html", "icon.svg", "strings.js", "style.css", "sw.js"]) {
  cpSync(new URL(name, from), new URL(name, to), { recursive: true });
}
cpSync(new URL("eyes.js", import.meta.url), new URL("engine/eyes.js", to));
cpSync(new URL("site/words.js", import.meta.url), new URL("engine/hunt-words.js", to));
cpSync(new URL("site/send.js", import.meta.url), new URL("engine/hunt-send.js", to));
for (const file of ["style.css", "engine/qr.js"]) cpSync(new URL(file, from), new URL(`site/${file.replace("engine/", "")}`, import.meta.url)); // one look for both

function change(file, ...pairs) {
  const path = new URL(file, to);
  let text = readFileSync(path, "utf8");
  for (const [before, after] of pairs) {
    if (text.split(before).length !== 2) throw new Error(`${file} is not as expected any more, look at party.js: ${before}`);
    text = text.replace(before, () => after);
  }
  writeFileSync(path, text);
}

// The phone: the eyes button in the top row, in every game and between them.
change("engine/phone.js",
  ['import { leadControls }', 'import { eyesButton, huntIs } from "./eyes.js";\nimport { leadControls }'],
  ["title, lead.button, ", "title, lead.button, eyesButton(), "],
  ["        if (msg.t === \"view\") {", "        if (msg.t === \"hunt\") huntIs(msg.id, (id) => net.send({ t: \"hunter\", id }));\n        if (msg.t === \"view\") {"],
  ["        lead.close();\n", "        lead.close();\n        huntIs(\"\");\n"]);
// The leader's phone has one more button there, so its label shrinks to the crown.
change("engine/lead.js", ['el("button", { hidden: true, onclick', 'el("button", { hidden: true, "aria-label": S.lead.button, onclick'], ['"👑 ", S.lead.button)', '"👑", el("span.crownWord", " ", S.lead.button))'],
  ['import { shareButton }', 'import { huntPanel } from "./eyes.js";\nimport { shareButton }'],
  ['  const end = el(', '  const useHunt = (m) => send({ a: "hunt", m });\n  const hunts = [huntPanel(useHunt), huntPanel(useHunt)];\n  const end = el('],
  ['el("div", wheel, ', 'el("div", wheel, hunts[0], '],
  ['people, shareButton(', 'people, hunts[1], shareButton('],
  ['    button.hidden = false;\n', '    button.hidden = false;\n    for (const h of hunts) h.set(now.hunt);\n']);
change("style.css", ["/* On the phone. */", `.eyes { position: relative; min-width: 56px; padding-inline: 0; }
.eyes svg { width: 38px; height: 22px; }
.eyes.news::after { content: ""; position: absolute; top: -7px; inset-inline-start: -7px; width: 16px; height: 16px; border: 2px solid #1c1020; border-radius: 50%; background: #ff4d5e; }
.top:has(> .eyes:not([hidden])) { gap: 8px; }
.crownWord { display: none; }
.eyesSheet { position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, .6); }
.eyesSheet iframe { position: absolute; bottom: 0; width: 100%; height: 95%; border: 0; border-top: 3px solid #9a7290; border-radius: 24px 24px 0 0; background: #2c1834; }
.eyesSheet:not(.open) { visibility: hidden; pointer-events: none; }
.huntPanel { margin: 14px 0; }
.huntSwitch { display: flex; align-items: center; gap: 10px; width: 100%; text-align: start; }
.huntPanel summary { cursor: pointer; padding: 10px 4px; font-weight: 800; }
.huntPanel .wide { margin-top: 10px; }
.huntGo { display: flex; gap: 8px; margin-top: 10px; }
.huntGo > * { flex: 1 1 0; padding-inline: 4px; font-size: var(--t2); text-align: center; }
.huntGo:not(:has(> :not([hidden]))) { display: none; }
.huntLine { position: relative; }
.huntLine .huntBoard { position: absolute; top: 2px; inset-inline-end: 0; min-height: 2.2rem; padding: 2px 12px; font-size: var(--t2); }
.huntMore { display: grid; gap: 10px; padding-bottom: 6px; }
.huntMore .note { margin: 0; }
.huntMore select { width: auto; }
/* On the big screen the options open as a card beside the switch, so that the window keeps its size. */
@media (min-width: 900px) {
  /* The first four are enough here: the button above them shows everybody. */
  .lobby.choosing:has(.huntBoard:not([hidden])) .board { grid-template-columns: 1fr 1fr; }
  .lobby.choosing:has(.huntBoard:not([hidden])) .board > :nth-child(n+5) { display: none; }
  .lobby.choosing:has(.huntBoard:not([hidden])) .board .nick { display: none; } /* the list behind the button has them */
  .lobby.choosing .gameCard .art { flex-basis: 3.3rem; } /* a few pixels less at least, for 1280 x 720 with everything on */
  .choosing .huntMore { position: fixed; z-index: 5; bottom: 16px; right: calc(30vw + 2vw); box-sizing: border-box; width: 34rem; max-height: calc(100vh - 32px); overflow: auto; padding: 1rem; background: #1d1026; border: 3px solid var(--accent); border-radius: 18px; }
  .choosing .huntMore .row { margin: 0; }
  .choosing .codes .code { font-size: 2.6rem; letter-spacing: .04em; padding-inline: .2em .16em; } /* wide letters like WM fit too */
}
/* The big screen on an upright phone: the options open as a card over the page. */
@media (max-width: 599px) and (orientation: portrait) {
  .host .huntPanel { margin: 4px 0; }
  .host .huntSwitch { min-height: 44px; padding-block: 2px; }
  .host .huntGo { margin-top: 5px; }
  .host .huntGo > * { min-height: 42px; padding-block: 2px; }
  .host .huntPanel summary { padding: 3px 4px; font-size: var(--t2); }
  .host .huntMore { position: fixed; z-index: 5; inset: auto 8px 8px; max-height: calc(100dvh - 16px); overflow: auto; padding: 12px; background: #1d1026; border: 3px solid var(--accent); border-radius: 18px; }
  .choosing:has(.huntPanel:not([hidden])) :is(.leadLine, .elsewhere) { display: none; }
}
.huntSwitch svg { width: 38px; height: 22px; flex: none; }
.huntSwitch b { flex: 1; }
.huntSwitch i { flex: none; box-sizing: border-box; width: 48px; height: 28px; padding: 3px; border-radius: 14px; background: #0006; }
.huntSwitch i::before { content: ""; display: block; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: transform .15s; }
.huntSwitch[aria-checked="true"] i { background: #2fae6b; }
.huntSwitch[aria-checked="true"] i::before { transform: translateX(-20px); }
/* On the phone. */`]);
// The big screen: has the switch, and tells the phones in the room about it.
change("engine/lobby.js",
  ['    if (msg.t === "far")', '    if (msg.t === "hunter") { if (hunt) hunt.hunter(players.get(id).key, msg.id); return; }\n    if (msg.t === "far")'],
  ["  const keepEvening = () => { if (!testNet && !bots) store.set(EVENING, evening); };", "  const keepEvening = () => { if (!testNet && !bots) store.set(EVENING, evening); if (hunt) hunt.sync(); };\n  const anyPoints = () => evening.games > 0 || Object.values(evening.people).some((p) => p.p > 0); // the secret game gives some too\n  const drawRanking = () => { if (!round && !entry && !finale && !offer) drawPlayers(); };"],
  ["const mine = evening.games ? list", "const mine = anyPoints() ? list"],
  ["const ranked = !entry && evening.games > 0;", "const ranked = !entry && anyPoints();"],
  ['import S from "../strings.js";', 'import S from "../strings.js";\nimport { tellRoom } from "./eyes.js";'],
  ["  let looking = null; ", "  let hunt = null;        // the switch of the secret game\n  let looking = null; "],
  ["    if (isOnline) lastView.delete(id);", "    if (isOnline && hunt) room.send(id, { t: \"hunt\", id: hunt.id() });\n    if (isOnline) lastView.delete(id);"],
  ["      box: remote.openBox(),\n", "      box: remote.openBox(),\n      hunt: hunt ? hunt.state() : null,\n"],
  ["    if (msg.a === \"close\") closeRoom();", "    if (msg.a === \"hunt\" && hunt) msg.m && hunt.use(msg.m);\n    if (msg.a === \"close\") closeRoom();"],
  ["        playersTitle, chips),", "        !entry && hunt && hunt.panel, playersTitle, chips),"],
  ["  // Anything that changes on this screen may change what the leader can press.\n", "  if (!testNet) hunt = tellRoom(room.code, (id) => { room.broadcast({ t: \"hunt\", id }); leadChanged(); }, showError,\n    { evening: tonight, people: present, ranking: () => ranking().map((x) => ({ ...x, nick: S.evening.nicks[x.nick] })), keep: () => { keepEvening(); refresh(); drawRanking(); } });\n  // Anything that changes on this screen may change what the leader can press.\n"]);
change("sw.js", ['"engine/phone.js"', '"engine/eyes.js", "engine/hunt-words.js", "engine/hunt-send.js", "engine/phone.js"']);
