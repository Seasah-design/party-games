// The big screen: players, names, kicking, choosing a game, and passing
// messages between the phones and the running game. No game rules in here.
import S from "../strings.js";
import games from "../games/index.js";
import { createFaces, wanted as facesWanted } from "./faces.js";
import { accountButton } from "./account.js";
import * as evenings from "./evening.js";
import * as botPlayers from "./bots.js";
import { createRoom } from "./net.js";
import { firstPress, fullButton, phoneFrame } from "./full.js";
import { qrCode } from "./qr.js";
import { roomLink, shareButton } from "./share.js";
import * as remote from "./remote.js";
import { boardView, createWheel, finaleView, triedView } from "./wheel.js";
import { art, cardFace, cardLook, findGame, nightButton, playersMark, setTheme, stepsList } from "./theme.js";
import { ask, choices, claim, cleanName, countdown, el, framed, keepAwake, keepCopy, session, store, testNet } from "./ui.js";

const MAX_PLAYERS = 20;
const AUTO_SECONDS = 5; // between the last player joining and the start
const MAX_RECORDS = 60; // including people who left in the middle of a round
const SAVED = "party-host";   // in this tab for when the page is refreshed, and in this browser for when it was closed
const LEAD_WAIT = 20000;      // a leader who is offline (noticed after some 10 seconds) has this long to come back
const EMPTY_WAIT = 10 * 60;   // seconds with every phone offline (locked, or closed) before the game ends
const EVENING = "party-evening"; // the points of the evening, also for when the computer was closed in between
// Between two games, in seconds: the result, someone's turn to spin, the rules of the next game.
const RESULT = 10, SPIN = 15, RULES = 15;
const TURNING = 4000; // ms
const KEY_RE = /^[a-z0-9]{16,40}$/;

export async function runHost(app) {
  if (phoneFrame()) return;
  const page = framed ? window.parent : window; // for leaving, and to know whether it was refreshed
  // `id` is public: other phones see it in the voting list. `key` is the secret
  // that lets a phone come back as the same player, so it never leaves the host.
  const players = new Map(); // id -> {id, key, typed, name, online, left}
  const lastView = new Map(); // id -> JSON of the last view we sent
  let nextId = 1;
  let room = null;
  let entry = null;       // the chosen game, as listed in games/index.js
  let game = null;        // and its module, once loaded
  let round = null;       // Set of player ids while a game is running
  let leaving = false;
  let expected = null;    // how many players the host is waiting for; then the game starts by itself
  let counting = null;    // the countdown to that start
  let leader = null;      // the player whose phone controls this screen: the first to join
  let leadTimer = 0;
  let emptyTimer = 0;     // runs while nobody is online, see checkEmpty()
  let lastLead = "";      // JSON of the controls we sent to the leader
  let leadSoon = 0;
  let looking = null;     // the game the leader is looking at in the menu
  let evening = evenings.openEvening(testNet || botPlayers.wanted() ? null : store.get(EVENING), Date.now());
  let wheel = null;       // the wheel is on the screen, see openWheel()
  let finale = false;     // or the winners of the evening
  let offer = null;       // or the question whether to continue: {room: what was saved of the room, or null}
  let mine = false;       // no other tab has a room open, so this one may keep its room in the browser
  let after = null;       // the countdown from a finished game to the wheel
  let counted = false;    // the game on the screen has given its points

  const bots = botPlayers.wanted() ? botPlayers.createBots((id, msg) => { if (players.has(id)) onMessage(id, msg); }) : null;

  const present = () => [...players.values()].filter((p) => !p.left);
  const online = () => present().filter((p) => p.online);
  const person = () => online().find((p) => !p.bot);
  const faces = facesWanted() ? createFaces() : null; // of players far away
  let spot = "";          // whose turn it was, for the faces
  const show = (p, view) => (p.bot ? bots.see(p.id, view) : room.send(p.id, view));

  // ---------- screen ----------
  const title = el("h2", S.host.title);
  const badge = el("span.badge", { hidden: true });
  const errorLine = el("p.err", { role: "alert" });
  const brokerLine = el("p.err", { role: "status" });
  const body = el("main", el("p.stage", S.host.creating));
  app.replaceChildren(
    el("header.top", title, faces && faces.node, badge, nightButton(night.set, true), !testNet && fullButton(S.common.full, true), el("button.exit", { "data-tv": true, onclick: exit }, S.common.exit)),
    body, errorLine, brokerLine,
  );
  const showError = (text) => { errorLine.textContent = text || ""; };

  function exit() {
    if (round) choices(S.host.exitTitle, [[S.host.stopGame, backToMenu], [S.lead.close, closeRoom]]);
    else if (present().length) choices(S.host.confirmExit, [[S.lead.close, closeRoom]]);
    else closeRoom();
  }
  function closeRoom() {
    leaving = true;
    store.set(SAVED, null, session());
    if (mine) store.set(SAVED, null);
    if (room) room.close();
    setTimeout(() => { page.location.href = framed ? "index.html#menu" : "./"; }, room ? 450 : 0);
  }
  window.addEventListener("beforeunload", (e) => {
    if (!leaving && !testNet && present().length) { e.preventDefault(); e.returnValue = ""; }
  });
  window.addEventListener("night", () => { if (room) room.broadcast({ t: "night", on: night.on() }); });
  window.addEventListener("pagehide", () => { if (room && !leaving) room.broadcast({ t: "brb" }); });

  // ---------- surviving a refresh ----------
  // The room, its players and the chosen game always come back. A running game
  // does too if it has save() and restore(); otherwise everyone is in the lobby.
  // When the page was closed, all this only comes back if the host wants it: see the offer below.
  let savedJson = "";
  function save() {
    if (leaving || testNet || bots || offer) return; // until the offer is answered, the old room stays saved
    const running = round && game.save;
    const data = {
      code: room.code, nextId, leader, game: entry && entry.id,
      players: present().map(({ id, key, typed, name, far }) => ({ id, key, typed, name, far })),
      round: running ? [...round] : null, state: running ? game.save() : null,
    };
    const json = JSON.stringify(data);
    if (json === savedJson) return;
    savedJson = json;
    store.set(SAVED, data, session());
    if (mine) store.set(SAVED, { ...data, at: Date.now() });
  }
  function loadSaved() {
    const [visit] = page.performance.getEntriesByType("navigation");
    const data = visit && visit.type !== "navigate" && !testNet ? store.get(SAVED, session()) : null;
    return takeBack(data) ? data : null;
  }
  /** What was saved in this browser of a room that was closed not long ago, with someone in it. */
  function loadClosed() {
    const data = store.get(SAVED);
    const recent = data && Date.now() - data.at < evenings.STALE && Array.isArray(data.players) && data.players.length > 0;
    return recent && takeBack(data) ? data : null;
  }
  function takeBack(data) {
    if (!data || !Array.isArray(data.players)) return false;
    for (const p of data.players) players.set(p.id, { ...p, online: false, left: false });
    nextId = data.nextId;
    if (players.has(data.leader)) { leader = data.leader; checkLeader(); }
    return true;
  }

  // ---------- players ----------
  function uniqueName(name, me) {
    const taken = new Set(present().filter((p) => p !== me).map((p) => p.name));
    let result = name;
    for (let n = 2; taken.has(result); n++) {
      const tail = ` ${n}`;
      result = Array.from(name).slice(0, 16 - tail.length).join("").trim() + tail;
    }
    return result;
  }

  function onHello(msg) {
    const typed = cleanName(msg.n);
    if (!typed || typeof msg.k !== "string" || !KEY_RE.test(msg.k)) return { deny: "name" };
    let p = [...players.values()].find((x) => x.key === msg.k);
    if ((!p || p.left) && present().length >= MAX_PLAYERS) return { deny: "full" };
    if (!p) {
      if (players.size >= MAX_RECORDS) return { deny: "full" };
      p = { id: `p${nextId++}`, key: msg.k, left: true };
      players.set(p.id, p);
    }
    if (p.left || p.typed !== typed) {
      p.typed = typed;
      p.name = uniqueName(typed, p);
    }
    p.left = false;
    return { id: p.id, hi: { name: p.name, now: Date.now(), ...(faces && { faces: true }) } };
  }

  function onPresence(id, isOnline) {
    const p = players.get(id);
    if (!p) return;
    p.online = isOnline;
    if (bots && isOnline && ![...players.values()].some((x) => x.bot)) for (const b of bots.players()) players.set(b.id, b);
    if (isOnline) room.send(id, { t: "night", on: night.on() });
    if (isOnline) lastView.delete(id); // a new connection needs its view again
    checkLeader(id);
    checkEmpty();
    if (!isOnline && wheel && wheel.phase === "spin" && wheel.who === id) passOn();
    if (isOnline && round && !round.has(id) && game.onJoin) { // some games let people in halfway
      game.onJoin({ id, name: p.name });
      round.add(id);
    }
    refresh();
  }

  function remove(id, msg) {
    const p = players.get(id);
    if (!p) return;
    p.left = true;
    p.online = false;
    // Someone in the round keeps their place, in case they come back.
    if (!round || !round.has(id)) players.delete(id);
    lastView.delete(id);
    room.drop(id, msg);
    checkLeader();
    if (wheel && wheel.who === id) { if (wheel.phase === "spin") passOn(); else wheel.who = null; }
    checkEmpty();
    refresh();
  }

  /**
   * When everyone has left, the big screen goes back to the games. A phone that is only offline may come back, so
   * then it waits. It counts the seconds that this page is awake: phones need a moment after a laptop was closed.
   */
  function checkEmpty() {
    const people = present().filter((p) => !p.bot);
    if (!people.length) { stopEmpty(); backToMenu(); return; }
    if (person()) { stopEmpty(); return; }
    if (emptyTimer) return;
    let left = EMPTY_WAIT;
    emptyTimer = setInterval(() => { if (--left <= 0) { stopEmpty(); backToMenu(); } }, 1000);
  }
  function stopEmpty() { clearInterval(emptyTimer); emptyTimer = 0; }

  function onMessage(id, msg) {
    if (msg.t === "leave") { remove(id); return; }
    if (msg.t === "l") { if (id === leader) onLead(msg); return; }
    if (msg.t === "w") { onWheel(id, msg); return; }
    if (msg.t === "far") { players.get(id).far = msg.on === true; refresh(); return; } // whether they can't see this screen
    if (msg.t === "face") { const p = players.get(id); if (faces && p.far) faces.take(id, p.name, msg, (m) => room.send(id, m)); return; }
    if (msg.t !== "g" || !round || !round.has(id)) return;
    if (!msg.m || typeof msg.m !== "object" || Array.isArray(msg.m)) return;
    if (game.onMessage(id, msg.m) !== false) refresh(); // false: nothing changed
  }

  // ---------- the leader ----------
  // The first to join leads: their phone gets the buttons of this screen, see remote.js.
  // Whoever leaves, or stays away too long, passes it on to the next who joined.
  function checkLeader(changed) {
    const now = players.get(leader);
    if (now && now.online) {
      clearTimeout(leadTimer);
      leadTimer = 0;
      if (changed === leader) lastLead = ""; // a new connection needs the controls again
    } else if (now && !now.left) {
      if (!leadTimer) leadTimer = setTimeout(() => { leadTimer = 0; setLeader(person()); refresh(); }, LEAD_WAIT);
    } else setLeader(person());
    document.documentElement.classList.toggle("led", !!leader);
  }

  function setLeader(p) {
    const id = p ? p.id : null;
    clearTimeout(leadTimer);
    leadTimer = 0;
    if (id !== leader) {
      if (room && leader) room.send(leader, { t: "lead", on: false });
      leader = id;
      lastLead = "";
      looking = null;
      drawLooking();
    }
    document.documentElement.classList.toggle("led", !!leader);
  }

  /** Sends the leader what can be pressed on this screen now. */
  function sendLead() {
    clearTimeout(leadSoon);
    leadSoon = 0;
    if (!room || !leader || leaving) return;
    remote.clear();
    const stage = round ? "game" : offer ? "offer" : finale ? "finale" : wheel ? "wheel" : entry ? "setup" : "menu";
    const msg = {
      t: "lead", on: true, stage, game: entry && entry.id,
      games: stage === "menu" ? games.map((g) => g.id) : [], wheel: canSpin(), end: evening.games > 0,
      items: stage === "menu" ? [] : remote.list([body], stage === "setup"),
      box: remote.openBox(),
      err: errorLine.textContent,
      people: present().filter((p) => p.id !== leader).map((p) => ({ id: p.id, name: p.name, on: p.online })),
    };
    const json = JSON.stringify(msg);
    if (json !== lastLead && room.send(leader, msg)) lastLead = json;
  }
  const inMenu = () => !entry && !round && !wheel && !finale && !offer;
  const leadChanged = () => { if (!leadSoon) leadSoon = setTimeout(sendLead, 40); };

  function onLead(msg) {
    const other = players.get(msg.id);
    if (msg.a === "do") { touched(); remote.use(msg.id, msg.v); lastLead = ""; leadChanged(); } // always answer: the phone may show something else
    if (msg.a === "wheel" && inMenu()) openWheel();
    if (msg.a === "end" && inMenu()) openFinale();
    if (msg.a === "at" && inMenu() && games.includes(findGame(msg.id))) { looking = findGame(msg.id); drawLooking(); }
    if (msg.a === "pick" && inMenu() && games.includes(findGame(msg.id))) choose(findGame(msg.id));
    if (msg.a === "kick" && other && other.id !== leader) remove(other.id, { t: "kick" });
    if (msg.a === "pass" && other && other.online && !other.left && !other.bot) { setLeader(other); refresh(); }
    if (msg.a === "night") night.set(!!msg.on);
    if (msg.a === "stop" && round) backToMenu();
    if (msg.a === "close") closeRoom();
  }

  // ---------- game ----------
  const gameRoot = el("div");

  const api = {
    root: gameRoot,
    players: () => [...players.values()].map(({ id, name, online: on, left, far }) => ({ id, name, online: !!on && !left, left: !!left, leader: id === leader, far: !!far })),
    live: (id, m) => { if (round && round.has(id) && !players.get(id).bot) room.send(id, { t: "live", m }); }, // to one phone at once, without a new view
    refresh,
    start,
    toLobby: () => { endRound(); toLobby(); },
    error: showError,
    joinInfo,
  };

  function start() {
    expect(null);
    stopAfter();
    showError("");
    const list = online().map(({ id, name }) => ({ id, name }));
    if (list.length < game.minPlayers) { showError(S.host.needPlayers(game.minPlayers)); refresh(); return; }
    const problem = game.onStart(list, game.settings);
    if (problem) { showError(problem); refresh(); return; }
    round = new Set(list.map((p) => p.id));
    forgetLeavers();
    evenings.markPlayed(tonight(), entry.id, Date.now());
    keepEvening();
    body.replaceChildren(gameRoot, afterBar);
    badge.hidden = false;
    refresh();
    scrollTo(0, 0);
  }

  function forgetLeavers() {
    for (const p of [...players.values()]) if (p.left) players.delete(p.id);
  }

  function toLobby() {
    round = null;
    stopAfter();
    expect(null);
    forgetLeavers();
    badge.hidden = true;
    showError("");
    drawLobby();
    refresh();
    scrollTo(0, 0);
  }

  /** The game on the screen is over, finished or not. */
  function endRound() {
    countStopped();
    if (round && game.stop) game.stop();
    round = null;
  }

  /** From anywhere back to choosing a game, with the same room, players and points. */
  function backToMenu() {
    if (!room || leaving || offer || inMenu()) return;
    endRound();
    for (const box of document.querySelectorAll("dialog[open]")) box.close(); // they belong to what was on the screen
    stopAfter();
    forgetLeavers();
    badge.hidden = true;
    choose(null);
  }

  // What one phone may see right now. Nothing else is ever sent to it.
  function viewFor(id) {
    const pick = entry ? entry.id : null; // so that phones wear the same theme
    if (!round) return { t: "view", g: null, pick, ...(expected && { here: online().length, need: expected }), ...(wheel && { w: wheelFor(id) }), ...(finale && { over: true }), me: placeOf(id) };
    if (!round.has(id)) return { t: "view", g: null, pick, wait: true };
    return { t: "view", g: entry.id, v: game.viewFor(id) };
  }

  function refresh() {
    if (!room) return;
    if (round) { game.hostView(game.state, api); checkResult(); }
    else drawPlayers();
    leadChanged();
    if (faces) followFaces();
    for (const p of online()) {
      const view = viewFor(p.id);
      const json = JSON.stringify(view);
      if (lastView.get(p.id) !== json && show(p, view)) lastView.set(p.id, json);
    }
    save();
  }

  /** A face is big for a moment when it is that person's turn, and all of them at the end of a game. */
  function followFaces() {
    faces.keep(online().filter((p) => p.far).map((p) => p.id));
    const ids = round && !counted && game.spot ? game.spot(game.state).filter(Boolean) : [];
    const now = counted ? "end" : ids.join();
    if (now !== spot && now) faces.grow(counted ? null : ids);
    spot = now;
  }

  // ---------- the evening: points across the games ----------

  /** The evening that is going on. After hours without a game it is a new one. */
  function tonight() {
    return (evening = evenings.openEvening(evening, Date.now()));
  }
  const keepEvening = () => { if (!testNet && !bots) store.set(EVENING, evening); };
  const ranking = () => evenings.board(evening, present());

  /** What someone's own phone shows of it. The keys in the ranking stay here. */
  function placeOf(id) {
    const list = ranking(), { key } = players.get(id);
    const mine = evening.games ? list.find((x) => x.key === key) : null;
    return mine && { all: list.map((x) => ({ name: x.name, p: x.p, gain: x.gain, place: x.place, here: x.here, nick: x.nick, mine: x.key === key })), nick: mine.nick, place: mine.place, p: mine.p, gain: mine.gain, game: evening.last && evening.last.game };
  }

  function addPoints(result) {
    const give = {}, names = {};
    for (const [id, n] of Object.entries(evenings.pointsOf(result))) {
      const p = players.get(id);
      if (p) { give[p.key] = n; names[p.key] = p.name; }
    }
    const { last } = tonight();
    if (!last || last.id !== result.id || JSON.stringify(last.give) !== JSON.stringify(give)) {
      evenings.count(evening, { id: result.id, game: entry.id, give, names }, Date.now());
      keepEvening();
    }
  }

  /** The leader stopped a game before its end: the points so far count, in games that have any. */
  function countStopped() {
    if (!round || counted || !game.result) return;
    const result = game.result(true);
    if (result && Object.values(evenings.pointsOf(result)).some((n) => n > 0)) addPoints(result);
  }

  /** A game that has just finished gives points, and then the wheel comes by itself. */
  function checkResult() {
    const result = game.result ? game.result() : null;
    if (!result) {
      if (counted) { // the end was undone
        counted = false;
        evenings.uncount(evening);
        keepEvening();
        stopAfter();
      }
      return;
    }
    addPoints(result);
    if (!counted) { counted = true; startAfter(result.stay || RESULT); }
  }

  const afterLine = el("b", { role: "status" });
  const afterStop = el("button.go", { onclick: () => { after.stop(); afterStop.hidden = afterLine.hidden = true; } }, S.wheel.wait);
  const afterBar = el("aside.afterBar", { hidden: true }, afterLine,
    el("button.go", { onclick: () => openWheel() }, S.wheel.now), afterStop);

  function startAfter(seconds) {
    if (!canSpin()) return;
    afterBar.hidden = afterStop.hidden = afterLine.hidden = false;
    after = countdown(seconds, (left) => { afterLine.textContent = S.wheel.nextIn(left); }, () => openWheel());
  }
  function stopAfter() {
    if (after) after.stop();
    after = null;
    counted = false;
    afterBar.hidden = true;
  }

  // ---------- the wheel ----------
  // wheel = {n: goes up with every step, so that a late tap does nothing, phase: "spin" (someone's turn) > "turn" > "rules",
  //   who: the player whose turn it is, passed: someone let their turn go by, games: [on the wheel], game: the one it chose,
  //   key: stays the same as long as this wheel is there, view: see wheel.js, clock: the countdown of this step, held: the leader wants to wait}

  const fitting = () => games.filter((g) => g.wheel && online().length >= g.wheel.from && online().length <= g.wheel.to);
  const canSpin = () => fitting().length > 0;

  /** Closes the wheel or the winners, whichever is there. */
  function closeWheel() {
    if (wheel) { wheel.clock.stop(); clearTimeout(wheel.timer); }
    wheel = null;
    finale = false;
  }

  function openWheel() {
    closeWheel();
    round = entry = game = null;
    stopAfter();
    if (!canSpin()) { toLobby(); return; }
    expect(null);
    forgetLeavers();
    badge.hidden = true;
    showError("");
    setTheme(null);
    title.textContent = S.host.title;
    const ids = evenings.onWheel(tonight(), fitting().map((g) => g.id));
    const chosen = games.filter((g) => ids.includes(g.id));
    wheel = { n: Date.now(), key: Date.now(), phase: "spin", who: spinner(), passed: false, games: chosen, game: null, view: createWheel(chosen), clock: { stop() {} }, held: false };
    keepEvening();
    drawWheel();
    clock();
    refresh();
    scrollTo(0, 0);
  }

  const spinner = () => { const p = evenings.nextSpinner(evening, online(), present()); return p && p.id; };

  /** The countdown of this step. When it is over, things go on by themselves. */
  function clock() {
    const [seconds, text, next] = wheel.phase === "spin" ? [SPIN, S.wheel.spinsIn, wheel.passed ? spin : passOn] : [RULES, S.wheel.startsIn, launch];
    wheel.clock.stop();
    wheel.clock = countdown(seconds, (left) => { wheelLine.textContent = text(left); }, next);
  }

  function hold() {
    wheel.held = !wheel.held;
    if (wheel.held) { wheel.clock.stop(); wheelLine.textContent = S.wheel.waiting; } else clock();
    drawWheel();
    refresh();
  }

  /** Whose turn it was did not spin: the next one may. After that the wheel turns by itself. */
  function passOn() {
    wheel.passed = true;
    wheel.who = spinner();
    wheel.n++;
    drawWheel();
    if (!wheel.held) clock();
    refresh();
  }

  function spin() {
    if (wheel.phase !== "spin") return;
    const here = wheel, index = Math.floor(Math.random() * wheel.games.length);
    wheel.clock.stop();
    Object.assign(wheel, { phase: "turn", n: wheel.n + 1, game: wheel.games[index], held: false });
    drawWheel();
    wheel.view.spin(index, TURNING); // after drawing: putting the wheel on the page again would stop it
    refresh();
    wheel.timer = setTimeout(() => {
      if (wheel !== here) return;
      Object.assign(wheel, { phase: "rules", n: wheel.n + 1 });
      drawWheel();
      clock();
      refresh();
    }, TURNING + 300);
  }

  function skip() {
    if (wheel.phase !== "rules") return;
    evenings.markSkipped(evening, wheel.game.id);
    openWheel();
  }

  async function launch() {
    const { game: next } = wheel;
    if (!fitting().includes(next)) { openWheel(); return; } // someone came or left in the meantime
    await choose(next);
    if (entry !== next || round) return;
    if (game.fit) game.fit(online().length);
    start();
  }

  /** A tap on the phone of the one whose turn it is. */
  function onWheel(id, msg) {
    if (!wheel || msg.n !== wheel.n || id !== wheel.who) return;
    if (msg.a === "spin") spin();
    if (msg.a === "skip") skip();
    if (msg.a === "go" && wheel.phase === "rules") launch();
  }

  function wheelFor(id) {
    const { n, phase, who, game: chosen } = wheel;
    return { n, phase, k: wheel.key, ids: wheel.games.map((g) => g.id), ...(phase === "turn" && { i: wheel.games.indexOf(chosen), ms: TURNING }), mine: who === id, name: who ? players.get(who).name : "", game: phase === "rules" ? chosen.id : null };
  }

  const wheelLine = el("p.wheelLine", { role: "status" });
  const side = el("section"); // beside the wheel: how to get in, and the ranking

  function drawWheel() {
    const { phase, who, game: chosen, held, view } = wheel;
    const name = who && players.get(who).name, all = games.filter((g) => g.wheel);
    wheelLine.hidden = phase === "turn";
    side.replaceChildren(joinInfo(), leadLine, playersTitle, chips);
    body.replaceChildren(el("div.lobby.spinning", side, el("section",
      el("h2.center", phase === "turn" ? S.wheel.turning : phase === "rules" ? [S.wheel.landed, " ", chosen.name] : [S.wheel.turnOf, " ", el("bdi", name || "…")]),
      el("div.wheelRow", view.node, el("div.wheelSide",
        wheelLine,
        phase === "rules" ? stepsList(chosen) : triedView(all.filter((g) => evening.tried.includes(g.id)), all.length))),
      el("div.row.actions",
        phase === "spin" && !who && el("button", { onclick: spin }, S.wheel.spinNow),
        phase === "rules" && el("button", { onclick: launch }, S.wheel.start),
        phase === "rules" && el("button", { onclick: skip }, S.wheel.skip),
        phase !== "turn" && el("button", { onclick: hold }, held ? S.wheel.goOn : S.wheel.wait),
        phase === "rules" && el("button", { onclick: () => choose(chosen) }, S.wheel.settings),
        phase !== "turn" && el("button", { onclick: () => choose(null) }, S.wheel.list),
        phase !== "turn" && evening.games > 0 && el("button", { onclick: openFinale }, S.evening.end)))));
    if (phase === "rules") view.node.classList.add("landed");
  }

  // ---------- the end of the evening ----------
  function openFinale() {
    closeWheel();
    finale = true;
    body.replaceChildren(finaleView(ranking(), evening.games), el("div.row.actions.center",
      el("button.go", { onclick: () => { evening = evenings.newEvening(Date.now()); keepEvening(); choose(null); } }, S.evening.fresh),
      el("button", { onclick: () => choose(null) }, S.evening.goOn)));
    refresh();
    scrollTo(0, 0);
  }

  // ---------- continue, or start new ----------
  // The page was closed and opened again. The old room is open already, so that its phones find it by
  // themselves; what was going on in it waits for the answer, here or on the leader's phone.
  function openOffer(room) {
    offer = { room };
    const { games: n } = evening, last = room && findGame(room.game);
    title.textContent = S.host.title;
    body.replaceChildren(el("div.lobby.offered",
      el("section", joinInfo(), leadLine, playersTitle, chips),
      el("section.panel",
        el("h2", S.offer.title),
        room && el("p.lead", S.offer.players(room.players.length)),
        n > 0 && el("p.lead", S.evening.played(n)),
        last && el("p.lead.offerGame", art(last), S.offer.stopped(last.name)),
        el("div.offerButtons",
          el("button.go.huge.both", { onclick: resume }, S.offer.go),
          el("button.huge.both", { onclick: startFresh }, S.offer.fresh)),
        el("p.note", S.offer.note))));
    refresh();
    body.querySelector("button.go").focus(); // for a TV's remote
  }

  async function resume() {
    if (!offer) return;
    const { room: before } = offer;
    offer = null;
    await bringBack(before, before && before.game);
  }

  async function startFresh() {
    if (!offer) return;
    offer = null;
    evening = evenings.newEvening(Date.now());
    keepEvening();
    for (const p of present()) if (!p.online) p.left = true;
    forgetLeavers();
    checkLeader();
    await bringBack(null, location.hash.slice(1));
  }

  /** Opens the game, and in it the round that was going on. */
  async function bringBack(before, id) {
    await choose(findGame(id) || null);
    if (!before || !before.round || !game || !game.restore || round || !game.restore(before.state, api)) return;
    round = new Set(before.round);
    body.replaceChildren(gameRoot, afterBar);
    badge.hidden = false;
    refresh();
  }

  // ---------- lobby screen ----------
  const playersTitle = el("h3");
  const chips = el("div.chips", { "data-tv": true });
  const leadLine = el("p.leadLine");
  const peek = el("div.panel.peek", { hidden: true }); // the rules of the game the leader is looking at
  const startNote = el("span.note");
  const startButton = el("button.go", { onclick: start }, S.host.start);

  // How many will join: when that many are here, the game starts by itself.
  const auto = el("div.auto");
  let cards = null; // the menu
  const leave = framed ? { target: "_top" } : {}; // links go out of the frame
  const chooseTitle = el("h2", S.host.chooseGame);
  const account = accountButton(); // hidden while accounts are switched off
  const wheelButton = el("button.go", { onclick: () => openWheel() }, S.wheel.menu); // the leader has it on their phone

  function expect(number) {
    expected = number;
    if (counting) counting.stop();
    counting = null;
  }

  function numbers() {
    const from = Math.max(1, game.minPlayers), to = Math.min(MAX_PLAYERS, game.maxPlayers || MAX_PLAYERS);
    const line = el("span", { role: "status" });
    const stop = el("button", { onclick: () => { expect(null); refresh(); } }, S.host.autoStop);
    const pick = (n) => { showError(""); expect(n ? Math.min(to, Math.max(from, n)) : null); field.value = expected || ""; refresh(); };
    // The first press starts at the players who are here already. Every press starts the countdown over.
    const step = (by) => pick(expected ? (expected + by < from ? null : expected + by) : by > 0 ? Math.max(from, online().length) : null);
    const field = el("input", { type: "number", inputMode: "numeric", min: from, max: to, placeholder: "؟", "aria-label": S.host.howMany, onchange: () => pick(Math.round(Number(field.value))) });
    const stepper = el("div.numbers", { role: "group", "aria-label": S.host.howMany },
      el("button", { "aria-label": S.host.fewer, onclick: () => step(-1) }, "−"), field, el("button", { "aria-label": S.host.more, onclick: () => step(1) }, "+"));
    auto.replaceChildren(el("h3", S.host.howMany),
      stepper,
      el("p.note", line, stop));
    auto.show = (text, canStop) => {
      line.textContent = text;
      stop.hidden = !canStop;
      auto.classList.toggle("soon", canStop);
    };
  }

  function drawAuto() {
    if (!game) return;
    const here = online().length;
    if (expected && here >= expected) {
      if (!counting) counting = countdown(AUTO_SECONDS, (left) => auto.show(S.host.autoSoon(left), true), autoStart);
      return;
    }
    if (counting) counting.stop();
    counting = null;
    auto.show(expected ? S.host.autoWait(here, expected) : S.host.autoHow, false);
  }

  function autoStart() {
    if (body.contains(document.activeElement)) document.activeElement.blur(); // a text field keeps what was typed
    start();
  }

  function drawPlayers() {
    const list = present();
    const ranked = !entry && evening.games > 0;
    playersTitle.textContent = ranked ? S.evening.title : S.host.players(list.length);
    chips.classList.toggle("chips", !ranked);
    if (ranked) chips.replaceChildren(boardView(ranking()));
    else chips.replaceChildren(...(list.length
      ? list.map((p) => el(p.online ? "button.chip" : "button.chip.off", {
        title: S.host.kick(p.name),
        "aria-label": S.host.kick(p.name),
        onclick: async () => { if (await ask(S.host.confirmKick(p.name))) remove(p.id, { t: "kick" }); },
      }, p.id === leader && "👑 ", el("bdi", p.name), p.far && el("small", ` (${S.far.mark})`), el("span.x", " ×")))
      : [el("span.note", S.host.nobody)]));
    const boss = players.get(leader);
    chips.classList.toggle("crowd", list.length > 9);
    leadLine.classList.toggle("known", !!boss); // the crown beside a name says it too
    leadLine.replaceChildren(...(boss ? ["👑 ", S.host.leader, " ", el("bdi", boss.name)] : [S.host.firstLeads]));
    const missing = !game || online().length < game.minPlayers;
    startButton.disabled = missing;
    wheelButton.disabled = !canSpin();
    const away = entry && !entry.far ? list.filter((p) => p.far).map((p) => p.name) : [];
    startNote.textContent = game && missing ? S.host.needPlayers(game.minPlayers) : away.length ? S.far.cantSee(away.join("، ")) : "";
    drawAuto();
  }

  /** How to get in: the address, the QR code and the letters. */
  function joinInfo() {
    const address = (location.host + location.pathname).replace(/\/host(\.html)?$/, "");
    return el("div.joinInfo",
      el("p.lead", S.host.howToJoin),
      el("p.address", { style: `--len:${address.length}` }, el("bdi", { dir: "ltr" }, address)) /* always one line */,
      el("div.codes", el("div.codeSide", el("div.code", { dir: "ltr" }, room.code), shareButton(room.code)), qrCode(roomLink(room.code), S.host.qr)));
  }

  function drawLobby() {
    title.textContent = entry ? entry.name : S.host.title;
    if (game) numbers();
    body.replaceChildren(el(entry ? "div.lobby.ready" : "div.lobby.choosing",
      el("section",
        joinInfo(),
        leadLine,
        entry && auto,
        playersTitle, chips),
      entry ? el("section", setup(), el("div.row.actions", startButton, game.settingsView && setupMore(),
        el("button", { onclick: () => choose(null) }, S.host.otherGame), startNote)) : el("section",
        el("div.chooseTop", chooseTitle, wheelButton), peek,
        cards = el("div.games.actions", { "data-tv": true }, games.map((g) =>
          el("button.gameCard", { ...cardLook(g), onclick: () => choose(g) }, cardFace(g)))),
        el("p.note.elsewhere", el("a", { href: "index.html#menu", ...leave }, S.host.toMenu), " · ", el("a", { href: "test.html", ...leave }, S.host.toTest), account))));
    drawLooking();
    drawPlayers();
  }

  /** The leader goes through the games on their phone; everyone sees here which one, and its rules. */
  function drawLooking() {
    if (!cards) return;
    for (const c of cards.children) c.classList.toggle("at", !!looking && c.dataset.theme === looking.id);
    peek.hidden = !looking;
    chooseTitle.hidden = !!looking;
    if (looking) peek.replaceChildren(art(looking), el("div", el("h3", looking.name, " ", playersMark(looking)), el("p", looking.rules)));
  }

  // A game that also has a version without a room (one phone, or no phones) offers it here, not on the home page.
  // Touching the settings starts the countdown over.
  const touched = () => { if (counting) counting.restart(); };
  // An upright phone has no room for the settings: there this button shows them instead of the rest (style.css).
  const setupMore = () => {
    const button = el("button.setupMore", { "data-tv": true, "aria-expanded": "false", onclick: () => {
      const open = button.closest(".lobby").classList.toggle("settingUp");
      button.setAttribute("aria-expanded", String(open));
      button.textContent = open ? S.lead.done : S.wheel.settings;
    } }, S.wheel.settings);
    return button;
  };
  const setup = () => el("section.panel", { onpointerdown: touched, onkeydown: touched, oninput: touched },
    el("div.setupTop", art(entry), el("div", el("h3", entry.name), stepsList(entry),
      entry.local && el("p.noRoom", { "data-tv": true }, S.host.noRoom, " ",
        el("a.button", { href: `index.html#local-${entry.id}`, ...leave }, entry.localName || S.home.local)))),
    game.settingsView && game.settingsView(game.settings, api));

  /** Picks a game, or goes back to the cards with null. */
  async function choose(next) {
    const loaded = next && (await next.host()).default;
    if (bots) await bots.load(next);
    if (round) return; // started in the meantime
    closeWheel();
    entry = next;
    game = loaded;
    looking = null;
    expect(null);
    showError("");
    setTheme(entry);
    drawLobby();
    refresh();
    scrollTo(0, 0);
  }

  // ---------- go ----------
  keepAwake();
  keepCopy();
  const refreshed = loadSaved();
  mine = !testNet && !bots && await claim(SAVED, !!refreshed);
  const closed = mine && !refreshed ? loadClosed() : null;
  const before = refreshed || closed;
  try {
    room = await createRoom({
      onHello, onPresence, onMessage,
      onBroker: (ok) => { brokerLine.textContent = ok ? "" : S.host.brokerLost; },
    }, before && before.code);
  } catch (e) {
    body.replaceChildren(
      el("p.lead", e.type === "browser-incompatible" ? S.errors.browser : S.host.failed),
      el("button.go", { onclick: () => location.reload() }, S.common.retry),
    );
    return;
  }
  // Anything that changes on this screen may change what the leader can press.
  new MutationObserver(leadChanged).observe(document.body, {
    subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["disabled", "hidden", "open", "aria-pressed", "aria-label", "title"],
  });
  document.addEventListener("change", leadChanged);
  if (!testNet) firstPress(S.host.firstPress, S.host.firstTouch, S.host.soundHint);
  badge.append(S.host.code, " ", el("bdi", { dir: "ltr" }, room.code));
  if (closed || (mine && !refreshed && evening.games > 0)) openOffer(closed);
  else await bringBack(refreshed, refreshed ? refreshed.game : location.hash.slice(1)); // host.html#shutbox opens that game
}
