// مكتوب عالجبين with one phone for everyone, passed from team to team. No room and no network needed.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { about, deal, offer, remember } from "./deck.js";
import { chooser, forehead, wordList } from "./parts.js";
import * as sound from "./sound.js";

const S = strings.forehead;
const PUT = 5000, TIMES = [30, 60, 90], TURNS = [2, 3, 5];

export function runLocal(root) {
  const set = { teams: 2, time: 60, turns: 3 };
  let scores = [], turn = 0, recent = [];
  const show = (...nodes) => { root.replaceChildren(el("div.hbPhone", ...nodes.flat())); scrollTo(0, 0); };
  const team = () => S.teams[turn % set.teams];
  const title = () => el("p.hbTeam", { style: `--team:${team().colour}` }, team().name);

  function setup() {
    const choice = (label, key, values, text) => el("label.field", label,
      el("select", { value: String(set[key]), onchange: (e) => { set[key] = Number(e.target.value); } },
        values.map((n) => el("option", { value: String(n) }, text(n)))));
    show(el("p.lead", S.oneText), choice(S.howMany, "teams", [2, 3, 4], String), choice(S.time, "time", TIMES, S.seconds), choice(S.turns, "turns", TURNS, String),
      el("button.go.huge.wide", { onclick: () => { scores = Array(set.teams).fill(0); turn = 0; ready(); } }, S.start));
  }

  function ready() {
    show(title(), el("h2.center", S.passPhone), chooser(offer(recent).map(about), begin));
  }

  function begin(cat) {
    recent.push(cat);
    const words = deal(cat), starts = Date.now() + PUT, ends = starts + set.time * 1000;
    const play = forehead({ words, cat: about(cat), marks: [], starts, ends, now: Date.now, onMark() {} });
    show(play.node);
    const timer = setInterval(() => {
      if (Date.now() < ends + 1200) return;
      clearInterval(timer);
      play.stop();
      const marks = [...play.done];
      if (marks.length < words.length) marks.push(false); // the word that was still there
      remember(cat, words.slice(0, marks.length));
      review(words, marks);
    }, 200);
  }

  function review(words, marks) {
    const right = marks.filter(Boolean).length;
    show(title(), el("h2.center", S.got(right)), el("p.center", S.fixIt),
      wordList(words, marks, (i) => { marks[i] = !marks[i]; review(words, marks); }),
      el("button.go.huge.wide", { onclick: () => { scores[turn % set.teams] += right; turn++; if (turn < set.teams * set.turns) ready(); else end(); } }, S.done));
  }

  function end() {
    sound.win();
    const best = Math.max(...scores), winners = S.teams.filter((_, i) => scores[i] === best);
    show(el("h2.center", winners.length > 1 ? S.tie : S.winner(winners[0].name)),
      el("div.hbScores", scores.map((n, i) => el("div", { style: `--team:${S.teams[i].colour}` }, el("span", S.teams[i].name), el("b", String(n))))),
      el("button.go.huge.wide", { onclick: setup }, S.again));
  }

  setup();
}
