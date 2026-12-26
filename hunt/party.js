// Puts the other games next to the secret one, in site/party, for the trial: a copy of ../try
// (the version with the leader's phone) with the few changes below. Runs before every deploy,
// see wrangler.jsonc. When the games are published for real, these changes belong in ../engine.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const from = new URL("../try/", import.meta.url), to = new URL("site/party/", import.meta.url);
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
cpSync(new URL("eyes.js", import.meta.url), new URL("engine/eyes.js", to));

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
  ["        if (msg.t === \"view\") {", "        if (msg.t === \"hunt\") huntIs(msg.id);\n        if (msg.t === \"view\") {"],
  ["        lead.close();\n", "        lead.close();\n        huntIs(\"\");\n"]);
// The leader's phone has one more button there, so its label shrinks to the crown.
change("engine/lead.js", ['el("button", { hidden: true, onclick', 'el("button", { hidden: true, "aria-label": S.lead.button, onclick'], ['"👑 ", S.lead.button)', '"👑", el("span.word", " ", S.lead.button))'],
  ['import { shareButton }', 'import { huntSwitch } from "./eyes.js";\nimport { shareButton }'],
  ['  const end = el(', '  const turn = (v) => send({ a: "hunt", v });\n  const switches = [huntSwitch(turn), huntSwitch(turn)];\n  const end = el('],
  ['cards, shareButton(', 'cards, switches[0], shareButton('],
  ['people, shareButton(', 'people, switches[1], shareButton('],
  ['    button.hidden = false;\n', '    button.hidden = false;\n    for (const s of switches) s.set(now.hunt);\n']);
change("style.css", ["/* On the phone. */", `.eyes { position: relative; min-width: 56px; padding-inline: 0; }
.eyes svg { width: 38px; height: 22px; }
.eyes.news::after { content: ""; position: absolute; top: -7px; inset-inline-start: -7px; width: 16px; height: 16px; border: 2px solid #1c1020; border-radius: 50%; background: #ff4d5e; }
.top:has(> .eyes:not([hidden])) { gap: 8px; }
.top:has(> .eyes:not([hidden])) .word { display: none; }
.eyesSheet { position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, .6); }
.eyesSheet iframe { position: absolute; bottom: 0; width: 100%; height: 88%; border: 0; border-top: 3px solid #c08fb4; border-radius: 24px 24px 0 0; background: #43254f; }
.eyesSheet:not(.open) { visibility: hidden; pointer-events: none; }
.huntSwitch { display: flex; align-items: center; gap: 10px; width: 100%; margin: 14px 0; text-align: start; }
.huntSwitch svg { width: 38px; height: 22px; flex: none; }
.huntSwitch b { flex: 1; }
.huntSwitch i { flex: none; box-sizing: border-box; width: 48px; height: 28px; padding: 3px; border-radius: 14px; background: #0006; }
.huntSwitch i::before { content: ""; display: block; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: transform .15s; }
.huntSwitch[aria-checked="true"] i { background: #2fae6b; }
.huntSwitch[aria-checked="true"] i::before { transform: translateX(-20px); }
/* On the phone. */`]);
// The big screen: has the switch, and tells the phones in the room about it.
change("engine/lobby.js",
  ['import S from "../strings.js";', 'import S from "../strings.js";\nimport { tellRoom } from "./eyes.js";'],
  ["  let looking = null; ", "  let hunt = null;        // the switch of the secret game\n  let looking = null; "],
  ["    if (isOnline) lastView.delete(id);", "    if (isOnline && hunt) room.send(id, { t: \"hunt\", id: hunt.id() });\n    if (isOnline) lastView.delete(id);"],
  ["      box: remote.openBox(),\n", "      box: remote.openBox(),\n      hunt: hunt ? hunt.on() : null,\n"],
  ["    if (msg.a === \"close\") closeRoom();", "    if (msg.a === \"hunt\" && hunt) hunt.turn(!!msg.v);\n    if (msg.a === \"close\") closeRoom();"],
  ["        playersTitle, chips),", "        playersTitle, chips, !entry && hunt && hunt.button),"],
  ["  // Anything that changes on this screen may change what the leader can press.\n", "  if (!testNet) hunt = tellRoom(room.code, (id) => { room.broadcast({ t: \"hunt\", id }); leadChanged(); }, showError);\n  // Anything that changes on this screen may change what the leader can press.\n"]);
change("sw.js", ['"engine/phone.js"', '"engine/eyes.js", "engine/phone.js"']);
