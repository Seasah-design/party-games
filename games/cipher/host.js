// فك الشيفرة - the big screen. The rules are in rules.js.
//
// This browser is the server, so it holds the key. It is never drawn here before
// the game is over, and viewFor() gives it to the leaders' phones only.
import strings from "../../strings.js";
import { ask, countdown, el, nameTag } from "../../engine/ui.js";
import { ownWords, parseWords, saveOwnWords, SIZE } from "./deck.js";
import { cards, clueText, numberText, outcome, newsBox, newsLine, outcomeColour, overText, popup, scoreBar, showHelp, turnBar, voteText, WAIT, WAIT_AWAY } from "./parts.js";
import * as rules from "./rules.js";

const S = strings.cipher;
const AUTO_SECONDS = 5; // between the last leader sitting down and the start
const MODES = ["normal", "solo", "duet"];

let api = { players: () => [] };
let timer = 0;       // opens the card that the whole team agreed on
let counting = null; // the countdown to the start, once everyone has a team
let drawn = "";      // what is on the screen, so that a phone can't swallow a tap

/** Who sits there. Someone who left the room gave up the seat; a lost connection keeps it. */
function holder(st, side) {
  const p = st.seats[side] && api.players().find((x) => x.id === st.seats[side]);
  return p && !p.left ? p : null;
}
const sideOf = (st, id) => st.seats.findIndex((_, i) => { const p = holder(st, i); return p && p.id === id; });
/** The players of a team without its leader: they vote. */
const members = (st, side) => api.players().filter((p) => !p.left && st.teams[p.id] === side && sideOf(st, p.id) < 0);
/** Whose votes count now. A phone that lost its connection doesn't hold up the others. */
const team = (st) => (st.phase !== "guessing" ? []
  : st.mode === "duet" ? [holder(st, 1 - st.turn)] : members(st, st.turn)).filter(Boolean);
const voters = (st) => team(st).filter((p) => p.online);
const ready = (st) => st.seats.every((_, i) => {
  const p = holder(st, i);
  return p && p.online && (st.mode === "duet" || members(st, i).some((m) => m.online));
});
const seatName = (st, side) => (st.mode === "duet" ? S.duetSeats : st.mode === "solo" ? S.soloSeats : S.seats)[side];
const teamName = (st, side) => (st.mode === "solo" ? S.soloTeam : S.teams[side]);
const seatColour = (st, side) => (st.mode === "duet" ? "green" : rules.TEAMS[side]);

/** What everyone may know. */
function open(st) {
  const { id, n, mode, phase, turn, clue, left, guesses, last } = st;
  const giver = holder(st, turn);
  const counts = mode === "duet" ? [rules.greensLeft(st), st.turns] : [rules.remaining(st, 0), rules.remaining(st, 1)];
  const view = { id, n, mode, phase, turn, clue, left, guesses, last, counts, giver: giver && giver.name };
  if (mode === "duet") view.sides = st.seats.map((_, i) => { const p = holder(st, i); return p ? p.name : S.duetSeats[i]; });
  if (phase === "over") return { ...view, winner: st.winner, why: st.why, shown: st.shown };
  if (phase !== "guessing") return view;
  const votes = voters(st).map((p) => ({ name: p.name, choice: p.id in st.votes ? st.votes[p.id] : null }));
  return { ...view, votes, agreed: st.agreed, away: team(st).filter((p) => !p.online).map((p) => p.name) };
}
const board = (st) => st.words.map((word, i) => ({
  word, shown: st.revealed[i], just: !!st.last && st.last.word === word, marks: st.mode === "duet" && !st.revealed[i] ? [0, 1].filter((s) => st.marks[s].includes(i)) : [],
}));
/** After the game. In a duet a card is green if it was green for either player. */
const finalKey = (st) => st.keys.map((k) => (st.mode !== "duet" ? k : ["green", "black", "neutral"].find((c) => k.includes(c))));

/** When the whole team wants the same, it happens after a moment: time to change a wrong tap. */
function settle(st) {
  clearTimeout(timer);
  const { choice, all } = rules.tally(st, voters(st).map((p) => p.id));
  if (!all) { st.agreed = null; return; }
  // A phone that just lost its connection gets a little time to come back and disagree.
  const wait = team(st).some((p) => !p.online) ? WAIT_AWAY : WAIT;
  if (!st.agreed || st.agreed.choice !== choice || st.agreed.wait !== wait) st.agreed = { choice, wait, at: Date.now() + wait };
  timer = setTimeout(() => {
    if (game.state === st && st.agreed && api.root.isConnected && rules.play(st, st.agreed.choice)) api.refresh();
  }, st.agreed.at - Date.now());
}

const game = {
  id: "cipher",
  minPlayers: 0, // the leaders join on this game's own first screen
  settings: { mode: "normal" },
  state: null,

  onStart(players, settings) {
    const ids = new Set(players.map((p) => p.id));
    const before = game.state ? game.state.seats.map((id) => (ids.has(id) ? id : null)) : [];
    const teams = game.state ? Object.entries(game.state.teams).filter(([id]) => ids.has(id)) : [];
    game.state = rules.newGame(settings.mode, before, Object.fromEntries(teams));
    return undefined;
  },

  onJoin() { /* a viewer, until they choose a team or a free seat */ },

  /** Before the wheel starts this game: a way to play that is only for a few people doesn't fit a bigger group. */
  fit(count) {
    if (count > (game.settings.mode === "duet" ? 2 : 5)) game.settings.mode = "normal";
  },

  /** For the ranking of the evening. Only two teams can win against each other. */
  result() {
    const st = game.state;
    if (st.phase !== "over") return null;
    return { id: st.id, sides: st.mode !== "normal" ? [] : [0, 1].map((side) => ({
      ids: [...new Set([st.seats[side], ...Object.keys(st.teams).filter((id) => st.teams[id] === side && !st.seats.includes(id))])].filter(Boolean),
      score: side === st.winner ? 1 : 0,
    })) };
  },

  /** A message from a phone. Never trust it. Returns false if nothing changed. */
  onMessage(playerId, msg) {
    const st = game.state;
    if (msg.id !== st.id) return false;
    const mine = sideOf(st, playerId);
    if (msg.t === "seat") {
      if (st.phase === "over" || !Number.isInteger(msg.side) || msg.side < 0 || msg.side >= st.seats.length) return false;
      if (mine === msg.side && st.phase === "seats") { st.seats[mine] = null; return true; }
      if (holder(st, msg.side)) return false;
      if (st.phase !== "seats") { // in the middle of a game: only for one's own team
        if (mine >= 0 || (playerId in st.teams && st.teams[playerId] !== msg.side)) return false;
        st.knows.push(playerId);
      }
      if (mine >= 0) st.seats[mine] = null;
      delete st.teams[playerId];
      delete st.votes[playerId];
      st.seats[msg.side] = playerId;
      return true;
    }
    if (msg.t === "team") {
      if (st.phase === "over" || st.mode === "duet" || !Number.isInteger(msg.side) || msg.side < 0 || msg.side >= st.seats.length) return false;
      if (st.phase === "seats") {
        if (mine >= 0) st.seats[mine] = null;
        if (st.teams[playerId] === msg.side) delete st.teams[playerId]; else st.teams[playerId] = msg.side;
        return true;
      }
      if (mine >= 0 || playerId in st.teams || st.knows.includes(playerId)) return false;
      st.teams[playerId] = msg.side;
      return true;
    }
    if (msg.t === "begin") return mine >= 0 && begin(st);
    if (msg.t === "vote" || msg.t === "confirm") {
      const ids = voters(st).map((p) => p.id);
      if (msg.n !== st.n || !ids.includes(playerId)) return false;
      if (msg.t === "vote") return rules.vote(st, playerId, msg.choice);
      const { choice } = rules.tally(st, ids); // most of the team is enough, if one of them confirms
      return choice !== null && msg.choice === choice && st.votes[playerId] === choice && rules.play(st, choice);
    }
    if (st.phase === "over" && mine >= 0) {
      if (msg.t === "show" && !st.shown) { st.shown = true; return true; }
      if (msg.t === "again") { api.start(); return false; } // start() has already drawn and sent everything
    }
    if (msg.t === "clue") return mine >= 0 && msg.n === st.n && rules.giveClue(st, mine, msg.word, msg.number);
    return false;
  },

  /** Everything this phone may know right now, and nothing more. */
  viewFor(playerId) {
    const st = game.state;
    const side = sideOf(st, playerId);
    const view = { ...open(st), side: side < 0 ? null : side };
    const seats = st.seats.map((_, i) => { const p = holder(st, i); return { label: seatName(st, i), name: p ? p.name : null }; });
    const team = side < 0 && playerId in st.teams ? st.teams[playerId] : null;
    if (st.phase === "seats") {
      const teams = st.mode === "duet" ? null : st.seats.map((_, i) => ({ label: teamName(st, i), names: members(st, i).map((p) => p.name) }));
      return { ...view, seats, team, teams, ready: ready(st) };
    }
    view.team = team;
    view.board = board(st);
    if (st.shown) view.key = finalKey(st); // the game is over and the big screen shows it too
    else if (side >= 0) view.key = rules.keyFor(st, side);
    if (st.phase === "guessing" && voters(st).some((p) => p.id === playerId)) {
      const mine = playerId in st.votes ? st.votes[playerId] : null;
      view.vote = { mine, name: api.players().find((p) => p.id === playerId).name, canStop: rules.canStop(st), open: st.words.map((_, i) => rules.canGuess(st, i)),
        most: mine !== null && rules.tally(st, voters(st).map((p) => p.id)).choice === mine };
    }
    if (side < 0 && st.phase !== "over") {
      // free places: a member may only become the leader of their own team
      const free = seats.map((s, i) => ({ ...s, i })).filter((s) => !s.name && (team === null || (team === s.i && st.phase === "clue")));
      if (free.length) view.free = free;
      if (team === null && st.mode !== "duet" && !st.knows.includes(playerId)) view.joins = st.seats.map((_, i) => teamName(st, i));
    }
    return view;
  },

  settingsView(settings) {
    const root = el("div.cipherSettings");
    const draw = () => {
      const own = ownWords();
      root.replaceChildren(
        el("div.modes", { role: "group", "aria-label": S.mode }, MODES.map((m) => el(settings.mode === m ? "button.go" : "button", {
          "aria-pressed": String(settings.mode === m), onclick: () => { settings.mode = m; draw(); },
        }, el("span", S.modes[m]), el("small", S.modePlayers[m])))),
        el("p.note", S.modeText[settings.mode], settings.mode === "normal" && ` ${S.fewPlayers}`),
        el("div.row",
          el("button", { "data-tv": true, onclick: () => showWords(draw) }, own.words.length ? S.ownCount(own.words.length) : S.ownWords),
          el("button", { onclick: () => showHelp(settings.mode) }, S.help)));
    };
    draw();
    return root;
  },

  hostView(st, hostSide) {
    api = hostSide;
    settle(st);
    const seats = st.seats.map((_, i) => holder(st, i));
    const people = api.players().filter((p) => !p.left);
    const key = JSON.stringify([st.id, st.n, st.phase, st.shown, seats, st.phase === "seats" && [people, st.teams], open(st)]);
    if (key === drawn && api.root.firstChild) return;
    drawn = key;
    if (counting) counting.stop();
    counting = null;
    api.root.replaceChildren(st.phase === "seats" ? seatsScreen(st, people) : playScreen(st));
  },
};

function begin(st) {
  if (!ready(st) || !rules.begin(st)) return false;
  st.knows = [...st.seats];
  return true;
}

// ---------- choosing teams ----------

const person = (p) => el("span", p.online ? "✓ " : "… ", el("bdi", p.name));

function seatsScreen(st, people) {
  const others = people.filter((p) => sideOf(st, p.id) < 0 && !(p.id in st.teams));
  const start = () => { if (begin(st)) api.refresh(); };
  const swap = () => { st.seats.reverse(); api.refresh(); };
  // Once everyone here has a team, the game starts by itself. A duet has no teams: the rest only watch.
  const all = ready(st) && (st.mode === "duet" || !others.some((p) => p.online));
  const soon = el("p.lead", { role: "status" });
  if (all) counting = countdown(AUTO_SECONDS, (left) => { soon.textContent = strings.host.autoSoon(left); }, () => { if (soon.isConnected) start(); });
  return el("div.lobby.cipherSeats",
    el("section", api.joinInfo(), el("p.note", st.mode === "duet" ? S.joinDuet : S.joinAll)),
    el("section",
      el("h2", S.modes[st.mode]),
      all ? soon : ready(st) ? null : el("p.lead", st.mode === "duet" ? S.waitDuet : st.mode === "solo" ? S.waitSolo : S.waitLeaders),
      el("div.seatList", st.seats.map((_, i) => {
        const p = holder(st, i);
        const team = members(st, i);
        return el(`div.seat.${seatColour(st, i)}`,
          el("div", el("b", seatName(st, i)), p ? person(p) : el("span.empty", S.waiting)),
          st.mode !== "duet" && el("div.members", el("b", S.voters), team.length ? team.map(person) : el("span.empty", S.waiting)));
      })),
      others.length > 0 && el("p.note", S.noTeam, " ", others.map((p, i) => [i > 0 && "، ", el("bdi", p.name)])),
      el("div.row.actions",
        el("button.go.huge", { disabled: !ready(st), onclick: start }, strings.host.start),
        st.seats.length > 1 && st.seats.some(Boolean) && el("button", { onclick: swap }, S.swap),
        el("button", { onclick: () => showHelp(st.mode) }, S.help),
        el("button", { onclick: api.toLobby }, strings.common.back))));
}

// ---------- playing ----------

function playScreen(st) {
  const view = open(st);
  const final = st.shown && finalKey(st);
  const list = board(st).map((c, i) => (final ? { ...c, key: final[i] }
    : { ...c, votes: (view.votes || []).filter((v) => v.choice === i).map((v) => v.name) }));
  return el("div.cipherPlay",
    scoreBar(view, null, el("button.helpButton", { "aria-label": S.help, title: S.help, onclick: () => showMenu(st) }, "؟")),
    el("div.clueLine", clueLine(st, view)),
    el("div.boardBox", cards(list), newsBox(view, Date.now()), st.phase === "over" && !final && overBox(st, view)),
    el("div.foot", foot(st, view)));
}

function clueLine(st, view) {
  if (st.phase === "over") return turnBar(view, null);
  if (st.phase === "guessing") return turnBar(view, null, clueText(view));
  const p = holder(st, st.turn);
  if (!p) return el("p.clue.wait", S.needLeader(seatName(st, st.turn)));
  if (p.online) return turnBar(view, null);
  return el("p.clue.wait", S.offline, " ", nameTag(p.name),
    el("button", { onclick: () => { st.seats[st.turn] = null; api.refresh(); } }, S.freeSeat));
}

function foot(st, view) {
  if (st.shown) return [el("button.go.grow", { onclick: api.start }, S.newGame), el("button", { onclick: api.toLobby }, strings.common.toLobby)];
  const stops = (view.votes || []).filter((v) => v.choice === rules.STOP);
  return [
    el("button", { disabled: !rules.canUndo(st), onclick: () => { if (rules.undo(st)) api.refresh(); } }, S.undo),
    el("div.voting.grow", { role: "status" },
      view.votes ? [
        view.votes.some((v) => v.choice !== null) ? null : newsLine(view),
        voteText({ ...view, words: st.words }, Date.now()),
      ] : st.phase === "clue" && newsLine(view),
      stops.length > 0 && !view.agreed && el("p.voteText", S.stop, ": ", stops.map((v, i) => [i > 0 && "، ", el("bdi", v.name)]))),
  ];
}

const overBox = (st, view) => el("div.overBox", el(`div.panel.${outcomeColour(view)}`,
  el("h2", outcome(view)), overText(view) && el("p.lead", overText(view)),
  el("button.go", { onclick: api.start }, S.newGame),
  el("button", { onclick: () => { st.shown = true; api.refresh(); } }, S.showKey)));

function showMenu(st) {
  const clues = st.log.filter((e) => e.t === "clue");
  const teams = st.seats.flatMap((_, i) => members(st, i).map((p) => ({ p, i })));
  const out = async (p, chip) => { if (await ask(S.confirmOut(p.name))) { delete st.teams[p.id]; delete st.votes[p.id]; chip.remove(); api.refresh(); } };
  const box = showHelp(st.mode,
    el("details", el("summary", S.connect), api.joinInfo()),
    teams.length > 0 && el("details", el("summary", S.whoVotes), el("p.note", S.outHelp), el("div.chips", teams.map(({ p, i }) => {
      const chip = el(`button.chip.${seatColour(st, i)}`, { onclick: () => out(p, chip) }, el("bdi", p.name), " ×");
      return chip;
    }))),
    clues.length > 0 && el("details", el("summary", S.clues), el("div.chips", clues.map((c) =>
      el(`span.chip.${seatColour(st, c.side)}`, el("bdi", c.word), ` ${numberText(c.number)}`)))),
    el("button", { onclick: async () => { if (await ask(S.confirmEnd)) { box.close(); api.toLobby(); } } }, S.endGame));
}

// ---------- the group's own words ----------

function showWords(done) {
  const own = ownWords();
  const area = el("textarea", { value: own.words.join("\n"), rows: 8, spellcheck: false, placeholder: S.wordsExample, "aria-label": S.ownWords });
  const mix = el("input", { type: "radio", name: "cipherWords", checked: !own.only });
  const only = el("input", { type: "radio", name: "cipherWords", checked: own.only });
  const note = el("p.lead", { role: "status" });
  const save = () => {
    const { words, tooLong } = parseWords(area.value);
    if (only.checked && words.length < SIZE) { note.textContent = S.tooFew(words.length); return; }
    saveOwnWords(words, only.checked);
    area.value = words.join("\n");
    note.textContent = (words.length ? S.saved(words.length) : S.savedNone) + (tooLong ? ` ${S.tooLong(tooLong)}` : "");
    done();
  };
  popup(S.ownWords, el("p.note", S.wordsHelp), area,
    el("label.row.choice", mix, S.mix), el("label.row.choice", only, S.only),
    el("button.go", { onclick: save }, S.save), note).dataset.tv = "";
}

export default game;
