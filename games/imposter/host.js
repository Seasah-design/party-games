// من المندسّ؟ - the rules, and the big screen.
import strings from "../../strings.js";
import { ask, el, nameTag, pick, shuffle } from "../../engine/ui.js";
import { CATEGORIES, draw } from "./deck.js";

const S = strings.imposter;
const TWO_IMPOSTERS_FROM = 6;

const game = {
  id: "imposter",
  minPlayers: 3,
  settings: { categories: new Set(CATEGORIES), hint: true, imposters: 1 },

  // The current round. Only this computer ever has all of it:
  // {round, phase, category, word, hint, names: Map(id -> name),
  //  imposters: Set(id), first: id, votes: Map(voter id -> id), result}
  state: null,

  // ---------- rules ----------

  /** Starts a round. Returns a text if it can't. */
  onStart(players, settings) {
    if (!settings.categories.size) return S.needCategory;
    const ids = players.map((p) => p.id);
    const count = settings.imposters === 2 && ids.length >= TWO_IMPOSTERS_FROM ? 2 : 1;
    const { category, word, hint } = draw([...settings.categories]);
    game.state = {
      round: Date.now().toString(36),
      phase: "reveal",
      category,
      word,
      hint: settings.hint ? hint : null,
      names: new Map(players.map((p) => [p.id, p.name])),
      imposters: new Set(shuffle(ids).slice(0, count)),
      first: pick(ids),
      votes: new Map(),
      result: null,
    };
    return undefined;
  },

  /** A message from a phone. Never trust it. */
  onMessage(playerId, msg) {
    const st = game.state;
    if (msg.t !== "vote" || st.phase !== "vote" || msg.round !== st.round) return;
    if (!st.names.has(playerId) || !st.names.has(msg.to) || msg.to === playerId) return;
    st.votes.set(playerId, msg.to);
  },

  /** Everything this phone may know right now, and nothing more. */
  viewFor(playerId) {
    const st = game.state;
    const imposter = st.imposters.has(playerId);
    const view = { phase: st.phase, round: st.round };
    if (st.phase === "reveal") {
      Object.assign(view, { category: st.category, first: st.names.get(st.first), imposter, ...turnOf(st, playerId) });
      if (imposter) view.hint = st.hint;
      else view.word = st.word;
    } else if (st.phase === "vote") {
      view.choices = [...st.names].filter(([id]) => id !== playerId).map(([id, name]) => ({ id, name }));
      view.mine = st.votes.get(playerId) || null;
      view.waiting = missing(st);
    } else {
      const { caught } = st.result;
      Object.assign(view, { imposter, caught, won: imposter ? !caught : caught, word: st.word, who: [...st.imposters].map((id) => st.names.get(id)), why: why(st), points: pointsFor(st, playerId) });
    }
    return view;
  },

  /** For the ranking of the evening. A caught imposter may still guess the word, so this result stays longer. */
  result() {
    const st = game.state;
    if (st.phase !== "result") return null;
    return { id: st.round, stay: 20, give: Object.fromEntries([...st.names.keys()].map((id) => [id, pointsFor(st, id)])) };
  },

  // ---------- big screen ----------

  settingsView(settings, api) {
    return [
      el("fieldset", el("legend", S.categories),
        el("div.cats", CATEGORIES.map((c) => el("label",
          el("input", {
            type: "checkbox",
            checked: settings.categories.has(c),
            onchange: (e) => { settings.categories[e.target.checked ? "add" : "delete"](c); api.error(""); },
          }), c)))),
      el("label.field", S.knows,
        el("select", { value: settings.hint ? "hint" : "category", onchange: (e) => { settings.hint = e.target.value === "hint"; } },
          el("option", { value: "hint" }, S.knowsHint),
          el("option", { value: "category" }, S.knowsCategory))),
      el("label.field", S.count,
        el("select", { value: String(settings.imposters), onchange: (e) => { settings.imposters = Number(e.target.value); } },
          el("option", { value: "1" }, S.one),
          el("option", { value: "2" }, S.two))),
    ];
  },

  /** Called after every change. Buttons are kept, so a vote can't swallow a click. */
  hostView(state, api) {
    const key = `${state.round} ${state.phase}`;
    if (!shown || shown.key !== key || !api.root.contains(shown.content)) {
      shown = { key, content: el("div"), actions: el("div.row.actions", SCREENS[state.phase].actions(state, api)) };
      api.root.replaceChildren(shown.content, shown.actions);
    }
    shown.content.replaceChildren(...SCREENS[state.phase].content(state, api).filter(Boolean));
  },
};

const pointsFor = (st, id) => (st.imposters.has(id) ? (st.result.caught ? 0 : 2) : st.result.caught ? 1 : 0);

/** Everyone in the order they speak, from whoever starts. */
function order(st) {
  const ids = [...st.names.keys()], at = ids.indexOf(st.first);
  return [...ids.slice(at), ...ids.slice(0, at)];
}
function turnOf(st, id) {
  const ids = order(st), at = ids.indexOf(id);
  return { turn: at + 1, after: at > 0 ? st.names.get(ids[at - 1]) : "" };
}
const missing = (st) => [...st.names].filter(([id]) => !st.votes.has(id)).map(([, name]) => name);

/** Why the vote ended like this. */
function why(st) {
  const { caught, top } = st.result;
  if (!top.length) return S.whyNone;
  if (top.length > 1) return S.whyTie;
  return (caught ? S.whyCaught : S.whyWrong)(st.names.get(top[0]));
}

let shown = null; // what is on the big screen: {key, content, actions}

const endButton = (api) => el("button.huge", { onclick: async () => { if (await ask(S.confirmEnd)) api.toLobby(); } }, S.end);

const SCREENS = {
  reveal: {
    content(st, api) {
      const online = new Set(api.players().filter((p) => p.online).map((p) => p.id));
      const absent = [...st.names.keys()].filter((id) => !online.has(id)).length;
      return [
        el("p.note", S.category),
        el("div.stage", st.category),
        el("div.panel",
          el("h3", S.lookAtPhones),
          el("p.lead", S.starts, " ", nameTag(st.names.get(st.first)), "، ", S.thenTurns),
          el("div.chips.imOrder", el("span.note", S.order), order(st).map((id, i) => el(i ? "span.chip" : "span.chip.on", `${i + 1}. `, el("bdi", st.names.get(id))))),
          el("p.note", S.twoRounds),
          absent > 0 && el("p.note", S.absent(absent))),
      ];
    },
    actions: (st, api) => [
      el("button.go.huge", { onclick: () => { st.phase = "vote"; api.refresh(); } }, S.toVote),
      el("button.huge", { onclick: api.start }, S.changeWord),
      endButton(api),
    ],
  },

  vote: {
    content: (st) => [
      el("div.stage", S.who),
      el("p.lead", S.voteOnPhones, " ", el("b", S.voted(st.votes.size, st.names.size))),
      el("div.chips", [...st.names].map(([id, name]) =>
        el(st.votes.has(id) ? "span.chip.on" : "span.chip", el("bdi", name), st.votes.has(id) && " ✓"))),
      el("p.lead", missing(st).length ? [S.waitVotes, " ", el("bdi", missing(st).join("، "))] : S.allVoted),
    ],
    actions: (st, api) => [
      el("button.go.huge", { onclick: () => { st.result = count(st); st.phase = "result"; api.refresh(); } }, S.reveal),
      endButton(api),
    ],
  },

  result: {
    content(st) {
      const { caught, tally } = st.result;
      const most = Math.max(1, ...tally.values());
      const names = [...st.imposters].map((id) => nameTag(st.names.get(id)));
      return [
        el("div.stage.verdict", caught ? S.caught : S.escaped),
        el("p.answer", names.length > 1 ? S.impostersAre : S.imposterIs, " ",
          names.flatMap((n, i) => (i ? [S.and, n] : [n])), " · ", S.wordIs, " ", el("b", st.word)),
        el("p.lead", el("bdi", why(st)), " ", el("b", caught ? S.pointsCaught : S.pointsEscaped)),
        caught && el("p.lead", S.lastGuess),
        el("div.panel", el("h3", S.votes),
          el("div.bars", [...st.names].map(([id, name]) => {
            const n = tally.get(id) || 0;
            return el(st.imposters.has(id) ? "div.bar.imp" : "div.bar",
              el("bdi", name),
              el("span.track", el("i", { style: `width:${(n / most) * 100}%` })),
              el("b", String(n)));
          }))),
      ];
    },
    actions: (st, api) => [
      el("button.go.huge", { onclick: api.start }, strings.common.newRound),
      el("button.huge", { onclick: api.toLobby }, strings.common.toLobby),
    ],
  },
};

/** Most votes wins. A tie, or nobody voting, means the imposter got away. */
function count(st) {
  const tally = new Map();
  for (const to of st.votes.values()) tally.set(to, (tally.get(to) || 0) + 1);
  const most = Math.max(0, ...tally.values());
  const top = [...tally.keys()].filter((id) => tally.get(id) === most);
  return { tally, top, caught: top.length === 1 && st.imposters.has(top[0]) };
}

export default game;
