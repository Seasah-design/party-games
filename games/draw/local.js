// ارسم وخمّن without phones: the backup for when the Wi-Fi fails. Either one
// screen, where the drawer holds a button to see the word, or two windows on one
// computer: the game on the TV and the drawer's window on the laptop.
// The same rules and screens as with phones; only the connection is different.
import strings from "../../strings.js";
import { cleanName, el, store } from "../../engine/ui.js";
import game, { restore } from "./host.js";
import player from "./player.js";

const S = strings.draw;
const SAVED = "party-draw-game"; // {names, state}, to continue after a reload
const MIN = 2, MAX = 20;

const line = "BroadcastChannel" in window ? new BroadcastChannel("party-draw") : null;
const say = (msg) => { if (line) line.postMessage(msg); };

export function runLocal(root, part) {
  if (part === "drawer") drawerScreen(root); else bigScreen(root);
}

// ---------- the drawer's window ----------

function drawerScreen(root) {
  root.className = "phone";
  const api = { root, now: Date.now, send: (m) => { say({ t: "g", m }); return true; } };
  player.playerView({ phase: "idle" }, api);
  if (!line) return;
  line.onmessage = ({ data }) => {
    if (data.t === "view") player.playerView(data.v, api);
    if (data.t === "here") say({ t: "hello" }); // the other window was opened later
  };
  window.addEventListener("pagehide", () => say({ t: "bye" }));
  say({ t: "hello" });
}

// ---------- the game's window ----------

function bigScreen(root) {
  let names = []; // [{id, name}]
  let nextId = 1;
  let running = false, drawerWindow = false;
  const errorLine = el("p.err", { role: "alert" });

  const api = {
    root,
    players: () => names.map((p) => ({ ...p, online: true, left: false })),
    hasDrawerWindow: () => drawerWindow,
    refresh,
    start,
    toLobby() { running = false; store.set(SAVED, null); setup(); refresh(); },
    error: (text) => { errorLine.textContent = text; },
  };

  function refresh() {
    if (running) {
      game.hostView(game.state, api);
      store.set(SAVED, game.state.phase === "won" ? null : { names, state: game.state });
    }
    if (drawerWindow) {
      const st = running && game.state;
      say({ t: "view", v: st && st.drawer ? game.viewFor(st.drawer) : { phase: "idle" } });
    }
  }

  function start() {
    game.onStart(names, game.settings);
    running = true;
    refresh();
  }

  function setup(focus) {
    const saved = store.get(SAVED);
    const input = el("input", { maxLength: 16, placeholder: S.playerName, "aria-label": S.playerName, autocomplete: "off", enterKeyHint: "done" });
    root.replaceChildren(el("div.lobby",
      el("section",
        el("p.lead", S.addNames),
        el("form.row.add", {
          onsubmit: (e) => {
            e.preventDefault();
            const name = cleanName(input.value);
            if (name && names.length < MAX && !names.some((p) => p.name === name)) names.push({ id: `n${nextId++}`, name });
            setup(true);
          },
        }, input, el("button", S.add)),
        el("div.chips", names.map((p) => el("button.chip", {
          "aria-label": S.removeName(p.name), onclick: () => { names = names.filter((n) => n !== p); setup(); },
        }, el("bdi", p.name), " ×"))),
        el("div.row.actions",
          el("button.go.huge", { disabled: names.length < MIN, onclick: start }, S.toTeams),
          saved && saved.state && el("button.huge", {
            onclick: () => {
              names = saved.names;
              nextId = 1 + Math.max(...names.map((p) => Number(p.id.slice(1))));
              restore(saved.state);
              running = true;
              refresh();
            },
          }, S.resume)),
        errorLine),
      el("section.panel",
        game.settingsView(game.settings, api),
        line && el("button.wide", { onclick: () => window.open("#local-draw/drawer", "party-draw-drawer", "popup,width=900,height=700") }, S.drawerWindow))));
    if (focus) input.focus();
  }

  if (line) {
    line.onmessage = ({ data }) => {
      if (data.t === "hello") drawerWindow = true;
      else if (data.t === "bye") drawerWindow = false;
      else if (data.t === "g" && running && data.m && game.onMessage(game.state.drawer, data.m) === false) return;
      refresh();
    };
    say({ t: "here" });
  }
  setup();
}
