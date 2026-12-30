// ارسم وخمّن (Draw and Guess) - the big screen. The rules are in rules.js.
//
// The secret word lives on this computer, but this screen only shows it while
// someone opens it with the "peek" button, and only the drawer's phone is ever sent it.
import strings from "../../strings.js";
import { ask, el, nameTag, shuffle } from "../../engine/ui.js";
import { drawBoard, ICONS } from "./board.js";
import { COLORS, ORDER, resetWords, saveWords, wordsText } from "./deck.js";
import { TWISTS } from "./fun.js";
import { hintFor, isHidden, loadHints, pictures, toggleHidden } from "./hints.js";
import { Ink, Pad } from "./ink.js";
import { cleanText } from "../letters/content.js";
import { category, dice, dot, ring, saidNames, twistCard } from "./parts.js";
import * as rules from "./rules.js";
import { play, sound } from "./sound.js";

const S = strings.draw;
const MAX_TEAMS = 6;

let api = null;
let manual = false;  // the host wants to judge from this screen
let frame = null;    // what is on the screen: {root, parts: {name: {node, key}}}
let sheet = null;    // the running drawing: {key, ink, pad, n: how many changes were passed on to players far away}
let said = { key: "", list: [], at: {} }; // the wrong guesses that players far away typed in this turn: [[name, guess]]
const saidLine = el("p.said", { hidden: true, role: "status" });

// Alone, the piece and the drawer are the same person, except at the end of playing together.
const namesDrawer = (st) => !st.solo || rules.player(st.drawer).team !== st.turn;
const allNames = (st) => st.teams.map((t) => t.name).join(" + ");
const score = (st) => `${S.turns(st.no)}${st.record ? ` · ${S.record}` : st.best ? ` · ${S.best(st.best)}` : ""}`;
const turnKey = (st) => `${st.id}.${st.no}`;
const limits = (st) => { const { oneColor, noEraser } = TWISTS[st.twist] || {}; return { oneColor, noEraser }; };
const twistText = (st) => (st.twist == null ? null : TWISTS[st.twist].text);

const game = {
  id: "draw",
  minPlayers: 2,
  settings: {
    solo: false,
    together: true, // only when two people play
    teams: [0, 1].map((i) => ({ name: S.teamNames[i], color: rules.TEAM_COLORS[i] })),
    length: 40,
    seconds: 60,
  },
  get state() { return rules.current(); },

  onStart(players, settings) {
    loadHints();
    rules.newGame(players, settings, hostApi);
    sheet = null;
    return undefined;
  },

  onJoin: rules.addPlayer,
  spot: (st) => (["pick", "award", "won"].includes(st.phase) ? [] : st.phase === "result" && st.ok ? [(st.players.find((p) => p.name === st.guesser) || {}).id] : [st.drawer]),

  /** A message from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(playerId, msg) {
    const st = rules.current();
    if (msg.key !== turnKey(st) || typeof msg.t !== "string") return false;
    if (msg.t === "ink") {
      if (playerId === st.drawer && st.phase === "draw" && st.pad === "phone") receiveInk(st, msg);
      return false;
    }
    if (msg.t === "sheet") { sendSheet(st, playerId); return false; }
    if (msg.t === "say") return typed(st, playerId, msg.w);
    return rules.act(msg, playerId);
  },

  /** Everything this phone may know right now, and nothing more. */
  viewFor(playerId) {
    const st = rules.current();
    const me = rules.player(playerId);
    const far = rules.isFar(playerId);
    const view = { phase: st.phase, key: turnKey(st), solo: st.solo, ...(far && { far }) };
    if (st.phase === "pick") {
      if (st.solo) return { ...view, color: me.color, colors: rules.TEAM_COLORS.map((c) => ({ c, taken: rules.colorTaken(c, playerId) })) };
      return { ...view, team: me.team, teams: st.teams.map((t, i) => ({ name: t.name, color: t.color, names: rules.members(i).map((p) => p.name) })) };
    }
    if (st.phase === "award") {
      const { title, name, line, player } = st.awards[st.shown];
      return { ...view, title, name, line, mine: player === playerId, shown: st.shown };
    }
    if (st.phase === "won") {
      const t = st.teams[st.winner];
      if (st.together) return { ...view, together: true, name: allNames(st), color: t.color, mine: true, score: score(st) };
      return { ...view, name: t.name, color: t.color, mine: me.team === st.winner };
    }
    const isDrawer = playerId === st.drawer;
    const team = st.teams[st.turn];
    Object.assign(view, {
      isDrawer, mine: me.team === st.turn, named: namesDrawer(st), team: { name: team.name, color: team.color }, drawer: rules.player(st.drawer).name,
    });
    if (far && !onPaper(st)) view.board = { teams: st.teams.map(({ name, color, pos }) => ({ name, color, pos })), turn: st.turn, length: st.length };
    if (far) Object.assign(view, { paper: onPaper(st), type: rules.mayType(playerId) });
    if (far && st.phase === "moving") view.roll = st.roll;
    if (["roll", "rolling", "moving"].includes(st.phase)) return view;
    Object.assign(view, { cat: st.cat, level: st.level, twist: twistText(st) });
    if (st.phase === "draw") Object.assign(view, { end: st.end, time: st.time, over: st.over });
    if (st.phase === "result") return { ...view, word: st.word, ok: st.ok, text: st.text, guesser: st.guesser, lost: st.lost, moved: moved(st), next: rules.nextName() };
    if (isDrawer) {
      view.word = st.word;
      view.pad = st.pad === "phone";
      view.limits = limits(st);
      view.mustPad = st.players.some((p) => rules.isFar(p.id));
      if (st.asked) view.hint = { note: st.note, ...hintFor(st.word) };
      if (st.phase === "who") view.guessers = rules.guessers().map(({ id, name }) => ({ id, name }));
    }
    return view;
  },

  /** For the ranking of the evening: how far each piece came. Playing together has no winner. */
  result(stopped) {
    const st = rules.current();
    if (!st || (st.phase !== "won" && !stopped)) return null;
    return places(st);
  },

  stop: () => rules.stop(),

  settingsView,

  hostView(st, hostSide) {
    api = hostSide;
    if (!frame || !api.root.contains(frame.root)) {
      frame = { root: el("div.drawGame"), parts: {} };
      api.root.replaceChildren(frame.root);
    }
    const names = LAYOUTS[st.phase] || ["table", "side", "tools"];
    frame.root.dataset.layout = names.join(" ");
    showSaid(st);
    const nodes = names.map((name) => {
      // A part is only drawn again when something in it changed, so that a phone
      // can't swallow a click, or interrupt someone who is peeking.
      const key = JSON.stringify(PARTS[name].key(st));
      const old = frame.parts[name];
      return old && old.key === key ? old : { name, key, node: PARTS[name].draw(st) };
    });
    if (nodes.length !== Object.keys(frame.parts).length || nodes.some((n) => frame.parts[n.name] !== n)) {
      frame.parts = Object.fromEntries(nodes.map((n) => [n.name, n]));
      frame.root.replaceChildren(...nodes.map((n) => n.node));
      if (sheet && sheet.pad) sheet.pad.locked = st.phase !== "draw" || st.over;
      if (sheet && sheet.pad && sheet.fresh) { sheet.fresh = false; sheet.pad.fit(); }
    }
  },
};

const hostApi = { players: () => api.players(), refresh: () => api.refresh() }; // for the rules
export const restore = (saved) => rules.restore(saved, hostApi);

const places = (st) => ({ id: st.id, sides: st.together ? [] : st.teams.map((t, i) => ({ ids: rules.members(i).map((p) => p.id), score: t.pos })) });
const leave = () => api.toLobby();
const press = (msg) => { if (rules.act(msg, null)) api.refresh(); };
setInterval(rules.tick, 200);
let lastSecond = 0;
setInterval(() => { // the last five seconds
  const st = rules.current();
  if (!st || st.phase !== "draw") return;
  const second = Math.ceil((st.end - Date.now()) / 1000);
  if (second !== lastSecond && second > 0 && second <= 5) play.last();
  lastSecond = second;
}, 100);

// ---------- the drawing ----------

function sheetFor(st) {
  const key = turnKey(st);
  if (!sheet || sheet.key !== key) {
    if (sheet && sheet.pad) sheet.pad.close();
    const pad = st.pad === "here" ? new Pad(key, (msg) => { passOn(st, msg.ops); return true; }, limits(st)) : null;
    sheet = { key, pad, n: 0, fresh: !!pad, ink: pad ? pad.ink : new Ink() };
  }
  return sheet;
}

function receiveInk(st, msg) {
  if (!Array.isArray(msg.ops) || msg.ops.length > 400) return;
  const { ink } = sheetFor(st);
  if (Number.isFinite(msg.ratio) && Math.abs(msg.ratio - ink.ratio) > 0.01 && msg.ratio >= 0.5 && msg.ratio <= 3) ink.setRatio(msg.ratio);
  passOn(st, msg.ops.filter((op) => ink.apply(op)));
}

// Players far away see the drawing on their own phone. They get every change, numbered; a phone that
// missed one, or has just come in, asks for the whole drawing ("sheet").
function passOn(st, ops) {
  if (!ops.length || !sheet) return;
  sheet.n++;
  tell(st, { n: sheet.n, ratio: sheet.ink.ratio, ops });
}
const tell = (st, m, all) => { for (const p of st.players) if (rules.isFar(p.id) || all) if (api.live) api.live(p.id, { ...m, key: turnKey(st) }); };

const PART = 400; // changes in one message: a connection doesn't take messages of any size
function sendSheet(st, id) {
  if (!api.live || !rules.isFar(id) || !onPaper(st)) return;
  const { ink, n, asked = {} } = sheetFor(st);
  if (Date.now() - (asked[id] || 0) < 900) return; // it asks again by itself
  sheet.asked = { ...asked, [id]: Date.now() };
  const ops = [["c"]];
  for (const { c, p } of ink.lines) {
    ops.push(["n", c, p[0], p[1]]);
    for (let i = 2; i < p.length; i += 80) ops.push(["p", ...p.slice(i, i + 80)]);
  }
  for (let i = 0; i < ops.length; i += PART) api.live(id, { key: turnKey(st), n, ratio: ink.ratio, ops: ops.slice(i, i + PART), whole: i ? "more" : "first" });
  if (said.key === turnKey(st)) api.live(id, { key: turnKey(st), said: said.list });
}

// ---------- guesses from far away ----------

function typed(st, id, text) {
  if (typeof text !== "string" || !rules.mayType(id)) return false;
  const guess = cleanText(text, 40);
  if (said.key !== turnKey(st)) said = { key: turnKey(st), list: [], at: {} };
  if (!guess || Date.now() - (said.at[id] || 0) < 500) return false;
  said.at[id] = Date.now();
  if (rules.isRight(guess)) { rules.typedRight(id); return true; }
  said.list = [...said.list, [rules.player(id).name, guess]].slice(-3);
  showSaid(st);
  tell(st, { said: said.list }, true); // not in the view: that would interrupt whoever draws or types
  return false;
}

/** On the big screen, so that everyone there hears from them. */
function showSaid(st) {
  const list = said.key === turnKey(st) && st.phase === "draw" ? said.list : [];
  saidLine.hidden = !list.length;
  saidLine.replaceChildren(...saidNames(list));
}

// ---------- the parts of the screen ----------

const LAYOUTS = { pick: ["pick", "tools"], award: ["award"], won: ["won"] };

const online = (id) => (api.hasDrawerWindow ? api.hasDrawerWindow() : rules.isOnline(id));
/** Whether this screen shows the drawer's buttons. */
const controls = (st) => manual || !online(st.drawer);
const onPaper = (st) => !!st.pad && ["draw", "who", "result"].includes(st.phase);

const PARTS = {
  pick: {
    key: (st) => [st.solo, st.together, st.teams, st.players.map((p) => [p.name, p.team, p.color, rules.isOnline(p.id)]), rules.here().length],
    draw(st) {
      const problem = rules.notReady(), pair = rules.isPair();
      const way = (label, on) => el(st.together === on ? "button.chip.on" : "button.chip", {
        "aria-pressed": String(st.together === on), onclick: () => { game.settings.together = on; press({ t: "together", on }); },
      }, label);
      const chip = (p) => el(rules.isOnline(p.id) ? "button.chip" : "button.chip.off",
        { onclick: () => { rules.moveOn(p.id); api.refresh(); } }, st.solo && dot(p.color), el("bdi", p.name));
      return el("div.pick",
        el("div.stage", api.hasDrawerWindow ? S.tapNames : st.solo ? S.pickColor : S.pickTeam),
        st.solo ? el("div.chips", rules.here().map(chip))
          : el("div.teamCards", st.teams.map((t, i) => el("section.teamCard", { style: `--team:${t.color}` },
            el("h3", el("bdi", t.name)),
            el("div.chips", rules.here().filter((p) => p.team === i).map(chip))))),
        pair && el("div.chips", way(S.together, true), way(S.rivals, false)),
        pair && el("p.lead.center", st.together ? S.togetherHelp : S.rivalsHelp),
        el("div.row",
          el("button.go.huge.primary", { disabled: !!problem, onclick: () => press({ t: "begin" }) }, S.begin),
          el("button.huge", { onclick: leave }, strings.common.back),
          el("span.note", problem || (st.few && !pair ? S.fewPeople : api.hasDrawerWindow ? "" : S.tapNames))));
    },
  },

  table: {
    key: (st) => (onPaper(st) ? ["paper", turnKey(st), st.pad] : [st.teams, st.turn, st.length]),
    draw(st) {
      if (!onPaper(st)) return el("div.arena", drawBoard(st), legend());
      const { ink, pad } = sheetFor(st);
      return pad ? el("div.arena.pad", { "data-tv": true }, pad.box, pad.tools) : el("div.arena", el("div.paper", ink.canvas));
    },
  },

  side: {
    key: (st) => [st.phase, turnKey(st), st.teams[st.turn].name, st.drawer, st.roll, st.slip, st.word, st.over, st.end, controls(st), st.text,
      rules.isOnline(st.drawer), st.phase === "who" && rules.guessers(), st.phase === "result" && rules.nextName()],
    draw: (st) => el("section.panel.side", title(st), SIDES[st.phase](st)),
  },

  tools: {
    key: () => [manual],
    draw: () => el("nav.mini",
      el("button", { onclick: showConnect }, el("i", "ⓘ"), S.connect),
      el("button", { onclick: showRules }, el("i", "?"), S.rulesTitle),
      el("button", { onclick: showMore }, el("i", "⋯"), S.more)),
  },

  award: {
    key: (st) => [st.shown],
    draw(st) {
      const a = st.awards[st.shown];
      return el("div.award",
        el("div.awardTitle", a.title),
        el("div.awardName", el("bdi", a.name)),
        el("p.awardLine", `«${a.line}»`),
        el("button.primary", { onclick: () => press({ t: "next" }) }, S.next));
    },
  },

  won: {
    key: (st) => [st.id],
    draw(st) {
      confetti(120);
      const t = st.teams[st.winner];
      return el("div.award",
        el("div.awardTitle", st.together ? S.arrivedTogether : S.congrats),
        el("div.awardName", st.together ? el("bdi", allNames(st)) : [dot(t.color), " ", el("bdi", t.name)]),
        st.together && el("p.lead", score(st)),
        el("div.row",
          el("button.go.huge.primary", { onclick: () => api.start() }, S.again),
          el("button.huge", { onclick: leave }, strings.common.toLobby)));
    },
  },
};

function title(st) {
  const t = st.teams[st.turn];
  return el("header.turnOf",
    el("h2", dot(t.color), " ", S.turnOf, " ", el("bdi", t.name)),
    namesDrawer(st) && el("p.note", "✎ ", S.draws, " ", nameTag(rules.player(st.drawer).name)));
}

/** What the result does to the pieces, in one line. */
const moved = (st) => (!st.ok && st.lost ? S.bothLose : [(st.ok ? S.stays : S.goesBack)(st.teams[st.turn].name), st.extra && S.extra, st.up && S.guesserUp].filter(Boolean).join(" · "));

const button = (spec, label, msg) => el(`button${spec}`, { onclick: () => press(msg) }, label);

function peekButton(st) {
  const face = el("span", S.peek);
  const node = el("button.peek", face);
  let open = false;
  const show = (on) => {
    open = on;
    node.classList.toggle("on", on);
    face.replaceChildren(...(on ? [el("b", st.word), el("small", st.note)] : [S.peek]));
  };
  node.addEventListener("click", () => show(!open));
  node.peek = show;
  return node;
}

const SIDES = {
  roll: (st) => [dice(st.roll), button(".go.huge.primary", S.roll, { t: "roll" }), st.together && el("p.note", score(st))],
  rolling: (st) => [dice(st.roll, true)],
  moving: (st) => [dice(st.roll), st.slip && el("div.stage.slip", S.stepBack)],
  card: (st) => [
    category(st.cat, st.level),
    twistCard(twistText(st)),
    controls(st) ? [
      peekButton(st),
      el("div.row",
        button(".go.primary", S.startTime, { t: "start" }),
        el("button", { "data-tv": true, onclick: () => press({ t: "start", here: true }) }, S.drawHere),
        button("", S.skip, { t: "skip" }),
        rules.guessers().length > 0 && button("", S.otherDrawer, { t: "other" })),
    ] : el("p.lead", S.wordWith, " ", nameTag(rules.player(st.drawer).name)),
  ],
  draw: (st) => [
    st.over ? el("div.stage", S.timeUp) : ring(st.end, st.time, st.cat, Date.now),
    el("p.lead", S.categories[st.cat], " ", "★".repeat(st.level)),
    twistCard(twistText(st)),
    saidLine,
    controls(st) && [
      peekButton(st),
      el("div.row", button(".go", `✓ ${S.guessed}`, { t: "yes" }), button("", `✗ ${S.nobody}`, { t: "no" })),
    ],
  ],
  who: (st) => [
    el("div.stage", S.whoGuessed),
    controls(st) && el("div.row",
      rules.guessers().map((p) => button("", el("bdi", p.name), { t: "guess", id: p.id })),
      button("", S.back, { t: "back" })),
  ],
  result: (st) => [
    el("p.note", S.wordWas),
    el("div.word", st.word),
    el(st.ok ? "p.cheer" : "p.cheer.sad", st.text),
    st.ok ? el("p.lead", S.guessedBy, " ", nameTag(st.guesser)) : null,
    el("p.lead", moved(st)),
    st.ok && st.together && st.teams[st.turn].pos === st.length - 1 && st.teams.some((t) => t.pos < st.length - 1) && el("p.lead", S.oneArrived),
    rules.nextName() && el("p.lead", S.nextTurn, " ", nameTag(rules.nextName())),
    button(".go.huge.primary", S.next, { t: "next" }),
  ].flat().filter(Boolean),
};

// ---------- the board ----------

const legend = () => [
  el("div.legend", ORDER.map((c) => el("span", dot(COLORS[c]), S.categories[c]))),
  el("div.legend", ["challenge", "back", "hard"].map((k) => el("span", el("i.mark", ICONS[k]), S.obstacles[k]))),
];

function confetti(count) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const i of shuffle(Array.from({ length: count }, (_, n) => n))) {
    const bit = el("i.confetti", { style: `left:${Math.random() * 100}vw;background:${COLORS[ORDER[i % 5]]};animation-duration:${1.6 + Math.random() * 1.8}s;animation-delay:${Math.random() * 0.6}s` });
    document.body.append(bit);
    setTimeout(() => bit.remove(), 4500);
  }
}

// ---------- behind the small buttons ----------

function popup(heading, ...kids) {
  const box = el("dialog.popup", { onclose: () => box.remove() },
    el("header.top", el("h3", heading), el("button", { onclick: () => box.close() }, "✕ ", S.close)), kids);
  document.body.append(box);
  if (box.showModal) box.showModal(); else box.setAttribute("open", "");
  return box;
}

/** One that needs a keyboard and a mouse: it stays off the leader's phone. */
function editor(...parts) { popup(...parts).dataset.tv = ""; }

function showConnect() {
  popup(S.connect,
    api.joinInfo && api.joinInfo(),
    el("h3", S.hdmiTitle),
    el("ol", S.hdmi.map((line) => el("li", line))));
}

function showRules() {
  popup(S.rulesTitle, el("ol", S.rules.map((line) => el("li", line))), legend());
}

function showMore() {
  const st = rules.current();
  const toggle = (label, value, change) => el("label.row.toggle",
    el("input", { type: "checkbox", checked: value, onchange: (e) => change(e.target.checked) }), label);
  const box = popup(S.more,
    toggle(S.sound, sound.on, (on) => { sound.on = on; }),
    toggle(S.manual, manual, (on) => { manual = on; api.refresh(); }),
    timeField(st),
    el("div.row.actions",
      el("button", { "data-tv": true, onclick: showWords }, S.words),
      el("button", { "data-tv": true, onclick: showPictures }, S.pictures),
      el("button", { onclick: async () => { if (await ask(S.confirmEnd)) { box.close(); leave(); } } }, S.endGame)));
}

const timeField = (target) => el("label.field", S.time,
  el("select", { value: String(target.seconds), onchange: (e) => { target.seconds = Number(e.target.value); } },
    [45, 60, 90, 120].map((n) => el("option", { value: String(n) }, S.seconds(n)))));

function showWords() {
  const areas = el("div.wordLists");
  const fill = () => areas.replaceChildren(...ORDER.map((c) => el("label", dot(COLORS[c]), " ", S.categories[c],
    el("textarea", { value: wordsText(c), spellcheck: false, onchange: (e) => { saveWords(c, e.target.value); loadHints(); } }))));
  fill();
  editor(S.words, el("p.note", S.wordsHelp), areas,
    el("button.actions", { onclick: () => { resetWords(); fill(); } }, S.resetWords));
}

async function showPictures() {
  const grid = el("div.pictures");
  editor(S.pictures, el("p.note", S.picturesHelp), grid);
  await loadHints();
  const all = pictures();
  if (!all.length) { grid.append(S.noPictures); return; }
  grid.append(...all.map(({ word, picture }) => {
    const label = el("span");
    const node = el("button", { onclick: () => { toggleHidden(word); show(); } },
      el("img", { src: `data:image/jpeg;base64,${picture}`, alt: "" }), label);
    const show = () => {
      node.classList.toggle("hiddenPicture", isHidden(word));
      label.textContent = isHidden(word) ? S.hidden : word;
    };
    show();
    return node;
  }));
}

// ---------- settings in the lobby ----------

function settingsView(settings, hostSide) {
  api = hostSide;
  loadHints();
  const root = el("div.drawSettings");
  const choice = (label, on, change) => el(on ? "button.chip.on" : "button.chip",
    { "aria-pressed": String(on), onclick: () => { change(); draw(); } }, label);
  const nextColor = (team) => {
    const from = rules.TEAM_COLORS.indexOf(team.color);
    for (let i = 1; i <= rules.TEAM_COLORS.length; i++) {
      const c = rules.TEAM_COLORS[(from + i) % rules.TEAM_COLORS.length];
      if (!settings.teams.some((t) => t.color === c)) return c;
    }
    return team.color;
  };
  const teamRow = (team, i) => el("div.row.teamRow",
    el("button.swatch", { style: `background:${team.color}`, "aria-label": S.teamColor, title: S.teamColor, onclick: () => { team.color = nextColor(team); draw(); } }),
    el("input", { value: team.name, maxLength: 20, "aria-label": S.teamName, onchange: (e) => { team.name = e.target.value.trim() || S.teamNames[i]; } }),
    settings.teams.length > 2 && el("button", { "aria-label": S.removeTeam, onclick: () => { settings.teams.splice(i, 1); draw(); } }, "✕"));
  const addTeam = () => settings.teams.push({
    name: S.teamNames.find((n) => !settings.teams.some((t) => t.name === n)) || S.teamName, color: nextColor({ color: rules.TEAM_COLORS[0] }),
  });
  function draw() {
    root.replaceChildren(
      el("div.chips",
        choice(S.teams, !settings.solo, () => { settings.solo = false; }),
        choice(S.solo, settings.solo, () => { settings.solo = true; })),
      ...(settings.solo ? [] : [el("div.teamRows", settings.teams.map(teamRow),
        settings.teams.length < MAX_TEAMS && el("button", { onclick: () => { addTeam(); draw(); } }, S.addTeam))]),
      el("div.pair", timeField(settings),
        el("label.field", S.boardLength,
          el("select", { value: String(settings.length), onchange: (e) => { settings.length = Number(e.target.value); } },
            [30, 40, 50].map((n) => el("option", { value: String(n) }, S.lengths[n]))))),
      el("div.row.actions",
        el("button", { "data-tv": true, onclick: showWords }, S.words),
        el("button", { "data-tv": true, onclick: showPictures }, S.pictures)));
  }
  draw();
  return root;
}

// ---------- keyboard: space for the main button, hold W to peek ----------

const playing = () => frame && frame.root.isConnected && !document.querySelector("dialog");
document.addEventListener("keydown", (e) => {
  if (!playing() || e.repeat || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName)) return;
  if (e.code === "Space") {
    const main = frame.root.querySelector(".primary");
    if (main && !main.disabled) { e.preventDefault(); main.click(); }
  }
  if (e.code === "KeyW") { const b = frame.root.querySelector(".peek"); if (b) b.peek(true); }
});
const unpeek = () => { const b = frame && frame.root.querySelector(".peek"); if (b) b.peek(false); };
document.addEventListener("keyup", (e) => { if (e.code === "KeyW") unpeek(); });
window.addEventListener("blur", unpeek);

export default game;
