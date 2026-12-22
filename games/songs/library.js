// من أول ثانية - choosing the songs, on the big screen: the folder, and a list to correct the names.
import strings from "../../strings.js";
import { el } from "../../engine/ui.js";
import { practising } from "./bank.js";
import { canRemember, editSong, fileSongs, lastFolder, openFolder, pickFolder, useFiles } from "./files.js";

const S = strings.songs;
const ROWS = 60;       // more at once is slow; the search finds the others
const LISTEN = 4000;

let busy = false, note = "", box = null, last = null, looked = false;

/** The part of the settings about songs. `changed` is called when the songs are others. */
export function library(changed = () => {}) {
  box = el("div.soLibrary");
  const mine = box;
  const fill = () => { if (box === mine) mine.replaceChildren(...view(take).flat().filter(Boolean)); };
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
  if (!looked) {
    looked = true;
    lastFolder().then(async (folder) => {
      last = folder;
      if (folder && folder.ready && !fileSongs().length) take(await openFolder(folder)); else fill();
    });
  }
  return mine;
}

function view(take) {
  const songs = fileSongs(), noYear = songs.filter((s) => !s.year).length;
  const input = (attributes) => {
    const node = el("input", { type: "file", multiple: true, hidden: true, ...attributes });
    node.addEventListener("change", () => { if (node.files.length) take([...node.files]); });
    return node;
  };
  const folder = input({ webkitdirectory: true }), files = input({ accept: "audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac" });
  const choose = async () => { if (!canRemember()) { folder.click(); return; } const list = await pickFolder(); if (list) take(list); };
  return [
    last && !last.ready && !songs.length && el("button.go", { disabled: busy, onclick: async () => take(await openFolder(last)) }, S.sameFolder(last.name)),
    el("div.row", el(`button${last && !last.ready && !songs.length ? "" : ".go"}`, { disabled: busy, onclick: choose }, S.folder), el("button", { disabled: busy, onclick: () => files.click() }, S.files), folder, files),
    el("p.note", { role: "status" }, note || (songs.length ? S.bank(songs.length) : practising ? S.practice : S.howFiles)),
    !busy && songs.length > 0 && noYear > 0 && el("p.note", S.noYear(noYear)),
    !busy && songs.length > 0 && editor(songs),
  ];
}

/** The names stay closed until asked for: whoever sets up may want to play too. */
function editor(songs) {
  const rows = el("div.soList"), more = el("p.note"), search = el("input", { type: "search", placeholder: S.search, "aria-label": S.search });
  const only = el("input", { type: "checkbox" });
  const show = () => {
    const text = search.value.trim().toLowerCase();
    const found = songs.filter((s) => (!only.checked || !s.year) && `${s.title} ${s.artist} ${s.file.name}`.toLowerCase().includes(text));
    rows.replaceChildren(...found.slice(0, ROWS).map(row));
    more.textContent = found.length > ROWS ? S.more(found.length - ROWS) : "";
  };
  search.addEventListener("input", show);
  only.addEventListener("change", show);
  const details = el("details", el("summary", S.showSongs), el("div.row", search, el("label", only, " ", S.onlyNoYear)), rows, more);
  details.addEventListener("toggle", () => { if (details.open) show(); else quiet(); });
  return details;
}

function row(song) {
  const field = (name, label, read = (t) => t) => el("input", {
    value: String(song[name] || ""), title: song.file.name, "aria-label": label, placeholder: label, inputMode: typeof song[name] === "number" ? "numeric" : "text",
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
    field("start", S.start, seconds), listen);
}

/** "75" and "1:15" are both 75 seconds. */
function seconds(text) {
  const m = /^(?:(\d{1,2}):)?(\d{1,4})$/.exec(text);
  return m ? Number(m[1] || 0) * 60 + Number(m[2]) : 0;
}

let audio = null, clean = null, timer = null, button = null;
export function quiet() {
  clearTimeout(timer);
  if (audio) audio.pause();
  if (clean) clean();
  clean = null;
  if (button) button.textContent = "▶";
  button = null;
}
function play(song, by) {
  const again = button === by;
  quiet();
  if (again) return;
  button = by;
  by.textContent = "■";
  audio = audio || new Audio();
  clean = song.attach(audio);
  audio.currentTime = song.start || 0;
  audio.play().catch(quiet);
  timer = setTimeout(quiet, LISTEN);
}

