// من أول ثانية - choosing the songs, on the big screen: a Telegram bot or a folder, and a list to correct the names.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { ownSongs, practising } from "./bank.js";
import { canRemember, lastFolder, openFolder, pickFolder, useFiles } from "./files.js";
import { editSong } from "./names.js";
import { botName, connect, dropSong, forget, look, savedSongs, tooBig } from "./telegram.js";

const S = strings.songs;
const ROWS = 60;       // more at once is slow; the search finds the others
const LISTEN = 4000;
const LOOK = 4000;     // so often the bot is asked for new songs while the settings are open

let offline = false;   // the bot can't be reached
let busy = false, note = "", box = null, last = null, looked = false;

/** The part of the settings about songs. `changed` is called when the songs are others. */
export function library(changed = () => {}) {
  box = el("div.soLibrary", { "data-tv": true });
  const mine = box;
  const fill = () => { if (box === mine) mine.replaceChildren(...view(take, fill, changed).flat().filter(Boolean)); };
  async function take(files) {
    if (!files) { note = S.notOpened; fill(); return; }
    busy = true;
    note = S.reading(0);
    fill();
    const n = await useFiles(files, (done) => { note = S.reading(done); fill(); });
    busy = false;
    note = n ? "" : S.noneFound;
    fill();
    changed();
  }
  fill();
  savedSongs.then(fill);
  const again = async () => {
    if (box !== mine || !mine.isConnected) return;
    if (botName()) {
      let n = 0;
      try { n = await look(); if (offline) { offline = false; fill(); } } catch (e) { if (!offline) { offline = true; fill(); } }
      if (n) { fill(); changed(); }
    }
    setTimeout(again, LOOK);
  };
  setTimeout(again, 500);
  if (!looked) {
    looked = true;
    lastFolder().then(async (folder) => {
      last = folder;
      if (folder && folder.ready) take(await openFolder(folder)); else fill();
    });
  }
  return mine;
}

function view(take, fill, changed) {
  const songs = ownSongs(), noYear = songs.filter((s) => !s.year).length;
  const input = (attributes) => {
    const node = el("input", { type: "file", multiple: true, hidden: true, ...attributes });
    node.addEventListener("change", () => { if (node.files.length) take([...node.files]); });
    return node;
  };
  const folder = input({ webkitdirectory: true }), files = input({ accept: "audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac" });
  const choose = async () => { if (!canRemember()) { folder.click(); return; } const list = await pickFolder(); if (list) take(list); };
  return [
    telegram(fill, changed),
    last && !last.ready && !songs.length && el("button.go", { disabled: busy, onclick: async () => take(await openFolder(last)) }, S.sameFolder(last.name)),
    el("div.row", el(`button${last && !last.ready && !songs.length ? "" : ".go"}`, { disabled: busy, onclick: choose }, S.folder), el("button", { disabled: busy, onclick: () => files.click() }, S.files), folder, files),
    el("p.note", { role: "status" }, note || (songs.length ? S.bank(songs.length) : practising ? S.practice : S.howFiles)),
    !busy && songs.length > 0 && noYear > 0 && el("p.note", S.noYear(noYear)),
    !busy && songs.length > 0 && editor(songs),
  ];
}

/** Connecting the host's bot, and what it has. */
function telegram(fill, changed) {
  if (botName()) {
    const leave = el("button", { onclick: async () => {
      if (!leave.dataset.sure) { leave.dataset.sure = "1"; leave.textContent = S.botForgetSure; return; }
      await forget();
      fill();
      changed();
    } }, S.botForget);
    return el("div.soBot", el("b", "✈️ ", el("bdi", botName())), el("p.note", offline ? S.botOffline : S.botSend), tooBig() > 0 && el("p.note", S.botBig(tooBig())), leave);
  }
  const key = el("input", { type: "password", autocomplete: "off", placeholder: S.botKey, "aria-label": S.botKey, dir: "ltr" });
  const said = el("p.note", { role: "status" }, S.botKeyStays);
  const go = el("button", { onclick: async () => {
    go.disabled = true;
    said.textContent = S.botWait;
    const result = await connect(key.value);
    go.disabled = false;
    if (result !== "ok") { said.textContent = result === "key" ? S.botWrong : S.botOffline; return; }
    key.value = "";
    fill();
    changed();
  } }, S.botConnect);
  return el("details.soBot", el("summary", S.botTitle), el("ol", S.botSteps.map((s) => el("li", s))), el("div.row", key, go), said);
}

/** The names stay closed until asked for: whoever sets up may want to play too. */
function editor(songs) {
  const rows = el("div.soList"), more = el("p.note"), search = el("input", { type: "search", placeholder: S.search, "aria-label": S.search });
  const only = el("input", { type: "checkbox" });
  const show = () => {
    const text = search.value.trim().toLowerCase();
    const found = songs.filter((s) => (!only.checked || !s.year) && `${s.title} ${s.artist} ${s.from}`.toLowerCase().includes(text));
    rows.replaceChildren(...found.slice(0, ROWS).map(row));
    more.textContent = found.length > ROWS ? S.more(found.length - ROWS) : "";
  };
  search.addEventListener("input", show);
  only.addEventListener("change", show);
  rows.addEventListener("gone", (e) => { songs = songs.filter((s) => s !== e.detail); show(); });
  const details = el("details", el("summary", S.showSongs), el("div.row", search, el("label", only, " ", S.onlyNoYear)), rows, more);
  details.addEventListener("toggle", () => { if (details.open) show(); else quiet(); });
  return details;
}

function row(song) {
  const field = (name, label, read = (t) => t) => el("input", {
    value: String(song[name] || ""), title: song.from, "aria-label": label, placeholder: label, inputMode: typeof song[name] === "number" ? "numeric" : "text",
    onchange: (e) => {
      const value = read(e.target.value.trim());
      if (name === "title" && !value) { e.target.value = song.title; return; }
      editSong(song, { [name]: value });
      e.target.value = String(value || "");
    },
  });
  const listen = el("button", { title: S.listenTo, "aria-label": S.listenTo, onclick: () => play(song, listen) }, "▶");
  return el("div", field("title", S.title), field("artist", S.artist),
    field("year", S.year, (t) => (/^(1[89]|20)\d\d$/.test(t) ? Number(t) : 0)),
    field("start", S.start, seconds), listen,
    song.id.startsWith("tg/") && el("button", { title: S.remove, "aria-label": S.remove, onclick: async (e) => {
      const list = e.currentTarget.closest(".soList");
      quiet();
      await dropSong(song.id);
      list.dispatchEvent(new CustomEvent("gone", { detail: song }));
    } }, "✕"));
}

/** "75" and "1:15" are both 75 seconds. */
function seconds(text) {
  const m = /^(?:(\d{1,2}):)?(\d{1,4})$/.exec(text);
  return m ? Number(m[1] || 0) * 60 + Number(m[2]) : 0;
}

let audio = null, url = "", timer = null, button = null;
export function quiet() {
  clearTimeout(timer);
  if (audio) audio.pause();
  if (url) URL.revokeObjectURL(url);
  url = "";
  if (button) button.textContent = "▶";
  button = null;
}
async function play(song, by) {
  const again = button === by;
  quiet();
  if (again) return;
  button = by;
  by.textContent = "■";
  audio = audio || new Audio();
  let sound = null;
  try { sound = await song.open(); } catch (e) { /* shown below */ }
  if (button !== by) return;
  if (!sound) { quiet(); by.textContent = "⚠"; return; }
  if (sound.blob) url = URL.createObjectURL(sound.blob);
  audio.src = url || sound.url;
  audio.currentTime = song.start || 0;
  audio.play().catch(quiet);
  timer = setTimeout(quiet, LISTEN);
}

