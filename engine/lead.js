// The leader's phone as the remote control of the big screen. This half runs on the phone:
// it draws what remote.js listed, and sends back what the leader presses.
import S from "../strings.js";
import { art, cardLook, cardName, findGame, playersMark, showSteps, stepsList } from "./theme.js";
import { shareButton } from "./share.js";
import { ask, choices as choose, el } from "./ui.js";

/** Draws a list of items into `root`. Items that stayed the same keep their element, so no tap gets lost. */
function drawer(root, send) {
  let drawn = new Map(); // key -> {json, node, item}

  function build(item) {
    const id = { a: "do", id: item.id };
    if (item.k === "gap") return el("span.leadGap");
    if (item.k === "h") return el("h3", item.l);
    if (item.k === "p") return el("p.note", item.l);
    if (item.k === "e") return el("p.err", item.l);
    if (item.k === "s") {
      return el("label.field", item.l, el("select", { value: item.v, disabled: item.off, onchange: (e) => send({ ...id, v: e.target.value }) },
        item.o.map(([value, text]) => el("option", { value }, text))));
    }
    if (item.k === "n") { // the big screen counts, so quick presses don't get lost
      return el("div.field.leadNumber", item.l, el("div.numbers",
        el("button", { "aria-label": item.w[0], onclick: () => send({ ...id, v: "-" }) }, "−"),
        el("input", { type: "number", inputMode: "numeric", min: item.min, max: item.max, value: item.v, placeholder: "؟", "aria-label": item.l, onchange: (e) => send({ ...id, v: e.target.value }) }),
        el("button", { "aria-label": item.w[1], onclick: () => send({ ...id, v: "+" }) }, "+")));
    }
    if (item.k === "c") {
      return el("label.leadCheck", el("input", { type: "checkbox", checked: item.on, disabled: item.off, onchange: (e) => send({ ...id, v: e.target.checked }) }), " ", item.l);
    }
    if (item.k === "i") {
      return el("input.leadText", {
        value: item.v, maxLength: item.max, placeholder: item.ph || item.l, "aria-label": item.l, disabled: item.off, autocomplete: "off", enterKeyHint: "done",
        onchange: (e) => send({ ...id, v: e.target.value }),
        onkeydown: (e) => { if (e.key === "Enter") e.target.blur(); },
      });
    }
    const spec = `button${item.main || item.on ? ".go" : ""}${item.main ? ".leadMain" : ""}${item.c ? ".swatch" : ""}`;
    return el(spec, {
      disabled: item.off, "aria-pressed": "on" in item ? String(item.on) : null, "aria-label": item.l,
      style: item.c ? `background:${item.c}` : null, onclick: () => send(id),
    }, item.c ? "" : item.l);
  }

  return (items) => {
    const list = [];
    items.forEach((item, i) => {
      if (i && item.g !== items[i - 1].g) list.push({ k: "gap", id: `g${item.id}` });
      list.push(item);
    });
    const next = new Map();
    list.forEach((item, i) => {
      const { g, ...rest } = item;
      const json = JSON.stringify(rest), old = drawn.get(item.id);
      let node = old && old.json === json ? old.node : null;
      if (!node && old && ["p", "e"].includes(item.k) && old.k === item.k) { node = old.node; node.textContent = item.l; }
      if (!node && old && item.k === "n" && old.k === "n") node = old.node; // the same buttons, only the number changes below
      if (!node) {
        node = build(item);
        if (old) old.node.replaceWith(node);
      }
      // What the big screen says counts, also when it did not take over what the leader typed or chose.
      const field = node.matches("input, select") ? node : node.querySelector("input, select");
      if (field && field !== document.activeElement) { if (item.k === "c") field.checked = item.on; else field.value = item.v; }
      next.set(item.id, { json, node, k: item.k });
      if (root.children[i] !== node) root.insertBefore(node, root.children[i] || null);
    });
    while (root.children.length > list.length) root.lastChild.remove();
    drawn = next;
  };
}

/**
 * The controls of one phone. `send` takes a command for the big screen, `code` is the room, `more` stands in the window with everything else. Returns:
 *   bar        goes between the header and the game: the button to go on
 *   button     goes in the header: opens everything else
 *   lobby      what the leader sees instead of the waiting screen
 *   show(msg)  a new "lead" message from the big screen. Returns whether this phone leads.
 *   exit(alone) the exit button: during a game the leader may mean the game, not the room. alone() leaves the room.
 *   close()    leaves nothing open
 */
export function leadControls(send, code, more = null) {
  let now = null, menuKey = "";

  // ---------- choosing a game ----------
  const cards = el("div.leadGames");
  function drawMenu() {
    const key = now.games.join();
    if (key === menuKey) return;
    menuKey = key;
    cards.replaceChildren(...now.games.map(findGame).filter(Boolean).map((g) => el("button.gameCard", { ...cardLook(g), onclick: () => send({ a: "pick", id: g.id }) },
      art(g), el("span.cardTitle", cardName(g)), playersMark(g))));
  }
  const wheel = el("button.go.leadWheel", { onclick: () => send({ a: "wheel" }) }, S.wheel.menu);
  const end = el("button", { onclick: () => send({ a: "end" }) }, S.evening.end);
  const menu = el("div", wheel, el("p.lead", S.lead.menu), cards, el("div.leadEnd", shareButton(code, "button"), end));

  // ---------- the end of the evening, or whether to continue the last one ----------
  const choices = el("div.leadChoices"), drawChoices = drawer(choices, send);
  const asked = el("h3"), note = el("p.note", S.offer.note), finale = el("div.panel", asked, choices, note);

  // ---------- settings and start ----------
  const top = el("div.leadTop"), items = el("div.leadItems"), start = el("div.leadStart");
  const drawItems = drawer(items, send), drawStart = drawer(start, send);
  const settings = el("div.leadItems"), drawSettings = drawer(settings, send);
  const options = el("details.leadMore", el("summary", S.wheel.settings), settings); // closed: a game is ready to start as it is
  const setup = el("div", top, items, options, start);
  const lobby = el("div.lead");

  // ---------- during a game ----------
  const bar = el("div.leadBar", { hidden: true });
  const drawBar = drawer(bar, send);
  const rest = el("div.leadItems"), people = el("div.leadPeople"), message = el("p.err");
  const drawRest = drawer(rest, send);
  const how = el("button.wide", { onclick: () => { sheet.close(); showSteps(findGame(now.game)); } }, S.common.how);
  const stop = () => send({ a: "stop" });
  const other = el("button.wide", { onclick: async () => { if (await ask(S.host.confirmStop)) { sheet.close(); stop(); } } }, S.host.stopGame);
  const sheet = el("dialog.leadSheet",
    el("header.top", el("h3", "👑 ", S.lead.title), el("button", { onclick: () => sheet.close() }, S.lead.done)),
    message, how, other, rest, el("h3", S.lead.people), people, shareButton(code, "button.wide"), more,
    el("button.wide", { onclick: async () => { if (await ask(S.host.confirmExit)) { sheet.close(); send({ a: "close" }); } } }, S.lead.close));
  const button = el("button", { hidden: true, onclick: () => { if (!sheet.isConnected) document.body.append(sheet); open(sheet); } }, "👑 ", S.lead.button);
  let peopleKey = "";
  function drawPeople() {
    const key = JSON.stringify(now.people);
    if (key === peopleKey) return;
    peopleKey = key;
    people.replaceChildren(...now.people.map(({ id, name, on }) => el(on ? "div" : "div.off", el("bdi", name),
      on && el("button", { onclick: async () => { if (await ask(S.lead.confirmPass(name))) { sheet.close(); send({ a: "pass", id }); } } }, S.lead.pass),
      el("button", { onclick: async () => { if (await ask(S.host.confirmKick(name))) send({ a: "kick", id }); } }, S.lead.kick))));
    if (!now.people.length) people.append(el("p.note", S.lead.alone));
  }

  // ---------- a question or window on the big screen ----------
  const boxText = el("p"), boxItems = el("div.leadItems");
  const drawBox = drawer(boxItems, send);
  const box = el("dialog.leadBox", { oncancel: (e) => e.preventDefault() }, boxText, boxItems);

  function open(dialog) {
    if (dialog.open) return;
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute("open", "");
  }
  function shut(dialog) { if (dialog.open) dialog.close(); }

  function close() {
    now = null;
    menuKey = "";
    bar.hidden = button.hidden = true;
    for (const d of [box, sheet]) { shut(d); d.remove(); }
  }

  function show(msg) {
    if (!msg.on) { close(); return false; }
    const before = now && now.stage;
    now = msg;
    button.hidden = false;
    if (before !== now.stage) { shut(sheet); scrollTo(0, 0); }
    const main = now.items.filter((x) => x.main), others = now.items.filter((x) => !x.main);
    const playing = now.stage === "game" || now.stage === "wheel"; // the phone shows the game, or whose turn it is to spin
    if (now.stage === "finale" || now.stage === "offer") {
      note.hidden = now.stage !== "offer";
      asked.textContent = now.stage === "offer" ? S.offer.title : S.evening.over;
      drawChoices(now.items.map((x) => ({ ...x, g: 0 })));
      if (finale.parentNode !== lobby) lobby.replaceChildren(finale);
    }
    if (now.stage === "menu") {
      wheel.disabled = !now.wheel;
      end.hidden = !now.end;
      drawMenu();
      if (menu.parentNode !== lobby) lobby.replaceChildren(menu);
    }
    if (now.stage === "setup") {
      const entry = findGame(now.game);
      if (entry && top.dataset.game !== entry.id) { top.dataset.game = entry.id; options.open = false; top.replaceChildren(art(entry), el("h2", entry.name), stepsList(entry)); }
      const beside = (x) => !x.set && x.k === "b"; // "another game" stands beside "start"
      drawItems(others.filter((x) => !x.set && !beside(x)));
      drawSettings(others.filter((x) => x.set));
      options.hidden = !others.some((x) => x.set && x.k !== "p");
      drawStart([...main, ...others.filter(beside)].map((x) => ({ ...x, g: 0 })));
      if (setup.parentNode !== lobby) lobby.replaceChildren(setup);
    }
    bar.hidden = !playing || !main.length;
    drawBar(playing ? main : []);
    drawRest(playing ? others : []);
    how.hidden = other.hidden = now.stage !== "game";
    message.textContent = now.err;
    drawPeople();
    if (now.box) {
      boxText.textContent = now.box.look ? `${now.box.l}: ${S.lead.look}` : now.box.l;
      drawBox(now.box.items);
      if (!box.isConnected) document.body.append(box);
      open(box);
    } else shut(box);
    return true;
  }

  function exit(alone) {
    if (now && now.stage === "game") choose(S.lead.exitTitle, [[S.host.stopGame, stop], [S.lead.alonePlease, alone]]);
    else alone();
  }

  return { bar, button, lobby, show, exit, close };
}
