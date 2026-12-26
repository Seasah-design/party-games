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
  ['import { leadControls }', 'import { eyesButton } from "./eyes.js";\nimport { leadControls }'],
  ["title, lead.button, ", "title, lead.button, eyesButton(), "]);
// The leader's phone has one more button there, so its label shrinks to the crown.
change("engine/lead.js", ['el("button", { hidden: true, onclick', 'el("button", { hidden: true, "aria-label": S.lead.button, onclick'], ['"👑 ", S.lead.button)', '"👑", el("span.word", " ", S.lead.button))']);
change("style.css", ["/* On the phone. */", `.eyes { position: relative; min-width: 56px; padding-inline: 0; }
.eyes svg { width: 38px; height: 22px; }
.eyes.news::after { content: ""; position: absolute; top: -7px; inset-inline-start: -7px; width: 16px; height: 16px; border: 2px solid #1c1020; border-radius: 50%; background: #ff4d5e; }
.top:has(> .eyes:not([hidden])) { gap: 8px; }
.top:has(> .eyes:not([hidden])) .word { display: none; }
.eyesSheet { position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, .6); }
.eyesSheet iframe { position: absolute; bottom: 0; width: 100%; height: 88%; border: 0; border-top: 3px solid #c08fb4; border-radius: 24px 24px 0 0; background: #43254f; }
.eyesSheet:not(.open) { visibility: hidden; pointer-events: none; }
/* On the phone. */`]);
// The big screen: tells the secret game which room is open, so that the printed code leads there.
change("engine/lobby.js",
  ['import S from "../strings.js";', 'import S from "../strings.js";\nimport { tellRoom } from "./eyes.js";'],
  ["  // Anything that changes on this screen may change what the leader can press.\n", "  if (!testNet) tellRoom(room.code);\n  // Anything that changes on this screen may change what the leader can press.\n"]);
change("sw.js", ['"engine/phone.js"', '"engine/eyes.js", "engine/phone.js"']);
