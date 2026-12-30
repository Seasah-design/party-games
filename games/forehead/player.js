// مكتوب عالجبين - the phone in a room. Whoever guesses holds it on the forehead; no rules here.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { catName, chooser, forehead, wordList } from "./parts.js";

const S = strings.forehead;
let play = null; // {key, node, sync, stop}: stays while the big screen sends news

const who = (v) => el("bdi", v.name);
const say = (title, ...more) => el("div.panel.hbSay", el("h2", title), more.filter(Boolean).map((m) => el("p.lead", m)));
const teamLine = (t) => t && el("p.hbTeam", { style: `--team:${t.colour}` }, t.name);

const VIEWS = {
  teams: (v, send) => [el("div.hbSides", v.teams.map((t, i) => el("div.panel", { class: `panel hbSide${v.side === i ? " mine" : ""}`, style: `--team:${t.colour}` },
    el("h3", t.name), el("p", t.who.map((n, j) => [j ? "، " : "", el("bdi", n)])),
    v.side !== i && el("button", { onclick: () => send({ t: "side", i }) }, S.joinTeam)))),
  v.ready ? el("p.lead.center", S.waitOthers) : el("button.go.huge.wide", { "data-main": true, onclick: () => send({ t: "ready" }) }, S.ready)],
  ready: (v, send) => (v.me ? [el("h2.center", S.yourTurn), chooser(v.offer, (cat) => send({ t: "go", cat }))]
    : [say([S.turnOf, " ", who(v)], v.help ? S.getReady : S.otherTeam, v.next && S.youNext)]),
  play: (v) => [v.help ? say([S.help, " ", who(v)], catName(v.cat), v.cat.act ? S.lookAct : S.look) : say([S.turnOf, " ", who(v)], S.otherTeam),
    el("p.hbCount", `✓ ${v.right}`)],
  review: (v, send) => [say(S.got(v.right), v.next && (v.nextMe ? S.nextYou : [S.nextIs, " ", el("bdi", v.next)]), v.me && S.fixIt), wordList(v.words, v.marks, v.me && ((n) => send({ t: "fix", n }))),
    v.me && el("button.go.huge.wide", { "data-main": true, onclick: () => send({ t: "next" }) }, S.done)],
  end: (v) => [say(v.place === 1 ? S.won : S.over, S.place(v.place), S.points(v.score))],
};

export default {
  playerView(v, api) {
    const send = (msg) => api.send({ ...msg, id: v.id, turn: v.turn });
    if (v.phase === "play" && v.me) {
      const key = `${v.id} ${v.turn}`;
      if (play && play.key === key && play.node.isConnected) { play.sync(v.marks); return; }
      if (play) play.stop();
      // After a reload, or when the page was drawn again: go on after the words that are already done.
      const marks = play && play.key === key && play.done.length > v.marks.length ? play.done : v.marks;
      play = { key, ...forehead({ ...v, marks, now: api.now, onMark: (n, ok) => send({ t: "mark", n, ok }) }) };
      api.root.replaceChildren(play.node);
      return;
    }
    if (play) { play.stop(); play = null; }
    api.root.replaceChildren(el("div.hbPhone", ...[teamLine(v.team), VIEWS[v.phase](v, send)].flat().filter(Boolean)));
  },
};
