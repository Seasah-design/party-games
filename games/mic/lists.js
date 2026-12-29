// التقط المايك - the word lists: kept in this browser, changed in a window on the host,
// and taken to another computer in a file.
import strings from "../../strings.js";
import { wanted as botsPlay } from "../../engine/bots.js";
import { el, shuffle, store, testNet } from "../../engine/ui.js";
import WORDS, { FIRST, LATEST, VERSION } from "./words.js";

const S = strings.mic.words;
export const LISTS = ["mine", "ar", "en", "nl"];
const SAVED = "catchmic-words-v1"; // {mine: [], ar: [], en: [], nl: [], version: the batches of words.js it knows}
const SUNG = "catchmic-sung-v1";   // the words that came up in this browser, the oldest first
const SMALL = 20;                  // a list with fewer words waits for the others before it starts again
const MAX_LENGTH = 40;
const MAX_WORDS = 2000;

const original = (k) => [...(WORDS[k] || [])];
const tidy = (text) => Array.from(text.normalize("NFC").replace(/\s+/g, " ").replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, "").trim())
  .slice(0, MAX_LENGTH).join("").trim();
const split = (text) => text.split(/[,،\n]+/).map(tidy).filter(Boolean);
const clean = (list) => [...new Set(list.filter((w) => typeof w === "string").map(tidy).filter(Boolean))].slice(0, MAX_WORDS);

const saved = store.get(SAVED) || {};
export const words = Object.fromEntries(LISTS.map((k) => [k, Array.isArray(saved[k]) ? clean(saved[k]) : original(k)]));
const save = () => store.set(SAVED, { ...words, version: VERSION });

// Someone who changed the lists gets the new words too, but nothing they deleted.
if ((saved.version || 1) < VERSION && LISTS.some((k) => Array.isArray(saved[k]))) {
  for (const k of LISTS) words[k] = clean([...words[k], ...(LATEST[k] || [])]);
  save();
}

// ---------- which word comes next ----------

// A word does not come back until its list has run out, also on another evening. At first,
// the oldest words of the game count as sung: people have seen them.
const before = store.get(SUNG);
let sung = new Set(Array.isArray(before) ? before : shuffle(Object.values(FIRST).flat()));
let had = []; // the lists that had their turn

/** A new word from the chosen lists. They take turns in a random order: a long list must not crowd out a short one. */
export function drawWord(lists, last) {
  const fresh = (k) => words[k].filter((w) => !sung.has(w));
  const again = (list) => { // the half that was sung longest ago may come back
    const seen = [...sung].filter((w) => list.includes(w));
    seen.slice(0, Math.ceil(seen.length / 2)).forEach((w) => sung.delete(w));
  };
  const filled = lists.filter((k) => words[k].length);
  if (!filled.length) return last;
  for (const k of filled) if (words[k].length >= SMALL && !fresh(k).length) again(words[k]);
  if (!filled.some((k) => fresh(k).length)) filled.forEach((k) => again(words[k]));
  const able = filled.filter((k) => fresh(k).length);
  let next = able.filter((k) => !had.includes(k));
  if (!next.length) { had = []; next = able; }
  const [list] = shuffle(next);
  had.push(list);
  const options = fresh(list);
  const [word] = shuffle(options.length > 1 ? options.filter((w) => w !== last) : options);
  sung.delete(word);
  sung.add(word);
  if (!testNet && !botsPlay()) store.set(SUNG, [...sung]); // a trial does not use up words
  return word;
}

/** Adds the words that are new. Returns {added: number, known: [words that were there already]}. */
function add(k, list) {
  const fresh = [], known = [];
  for (const w of list) (words[k].includes(w) || fresh.includes(w) ? known : fresh).push(w);
  fresh.splice(Math.max(0, MAX_WORDS - words[k].length));
  words[k].unshift(...fresh);
  save();
  return { added: fresh.length, known };
}

/** A file made by "save to a file", or any text file with words. Only adds, never removes. */
function readFile(text, k) {
  let data = null;
  try { data = JSON.parse(text.replace(/^\ufeff/, "")); } catch (e) { /* plain text */ }
  if (data && typeof data === "object" && !Array.isArray(data)) {
    return LISTS.reduce((n, x) => n + (Array.isArray(data[x]) ? add(x, clean(data[x])).added : 0), 0);
  }
  return add(k, Array.isArray(data) ? clean(data) : split(text)).added;
}

function download() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(words, null, 1)], { type: "application/json" }));
  const link = el("a", { href: url, download: S.fileName });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

let tab = "mine";

export function openEditor(onClose) {
  let undo = null; // the last deleted word: {k, i, w}
  let query = "";
  const tabs = el("div.micTabs");
  const note = el("p.micNote", { role: "status" });
  const list = el("div.micWords");
  const foot = el("div.row");
  const input = el("input", { placeholder: S.newWord, "aria-label": S.newWord, autocomplete: "off" });
  // A pasted list has lines, but this field would glue them together.
  input.addEventListener("paste", (e) => {
    const text = e.clipboardData && e.clipboardData.getData("text");
    if (!text || !/[\r\n]/.test(text)) return;
    e.preventDefault();
    input.setRangeText(split(text.replace(/\r/g, "\n")).join("، "), input.selectionStart, input.selectionEnd, "end");
  });
  const search = el("input", { type: "search", placeholder: S.search, "aria-label": S.search, oninput: () => { query = search.value.trim(); filter(); } });
  const file = el("input", {
    type: "file", accept: ".json,.txt,.csv", hidden: true,
    onchange: async () => {
      const [chosen] = file.files;
      file.value = "";
      if (!chosen) return;
      try { draw(S.added(readFile(chosen.size < 2e6 ? await chosen.text() : "", tab))); } catch (e) { draw(S.badFile); }
    },
  });

  function filter() {
    for (const row of list.querySelectorAll(".micWord")) row.hidden = !!query && !row.dataset.word.includes(query);
  }

  function draw(message = "") {
    tabs.replaceChildren(...LISTS.map((k) => el(k === tab ? "button.go" : "button", {
      "aria-pressed": String(k === tab), onclick: () => { tab = k; draw(); },
    }, S.names[k], " ", el("small", String(words[k].length)))));
    note.replaceChildren(message);
    if (undo && undo.k === tab) {
      note.append(S.deleted(undo.w), " ", el("button.micLink", { onclick: () => {
        words[undo.k].splice(undo.i, 0, undo.w);
        undo = null;
        save();
        draw();
      } }, S.undo));
    }
    list.replaceChildren(...(words[tab].length ? words[tab].map(row) : [el("p.note", S.empty)]));
    foot.replaceChildren(
      el("button", { onclick: download }, S.saveFile),
      el("button", { onclick: () => file.click() }, S.openFile),
      ...(WORDS[tab] ? [el("button.micLink", { onclick: reset }, S.reset)] : []));
    filter();
  }

  function row(w, i) {
    const text = el("button.micWordText", { title: S.edit, onclick: () => edit(text, i) }, el("bdi", w));
    return el("span.micWord", { "data-word": w }, text,
      el("button", { title: S.remove, "aria-label": `${S.remove} ${w}`, onclick: () => {
        undo = { k: tab, i, w };
        words[tab].splice(i, 1);
        save();
        draw();
      } }, "×"));
  }

  function edit(text, i) {
    const k = tab, before = words[k][i];
    let done = false;
    const finish = (keep) => {
      if (done) return;
      done = true;
      const w = tidy(field.value.replace(/[,،]/g, " "));
      if (!keep || !w || w === before || words[k][i] !== before) { draw(); return; }
      if (words[k].includes(w)) { draw(S.known([w])); return; }
      words[k][i] = w;
      save();
      draw(S.changed);
    };
    const field = el("input", { value: before, maxLength: MAX_LENGTH, "aria-label": S.edit, onblur: () => finish(true), onkeydown: (e) => {
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }
    } });
    text.replaceWith(field);
    field.focus();
    field.select();
  }

  function reset(e) {
    const button = e.currentTarget;
    if (!button.dataset.sure) { button.dataset.sure = "1"; button.textContent = S.sure; return; }
    words[tab] = original(tab);
    undo = null;
    save();
    draw(S.isReset);
  }

  const onsubmit = (e) => {
    e.preventDefault();
    const { added, known } = add(tab, split(input.value));
    input.value = "";
    undo = null;
    draw([added > 0 && S.added(added), known.length > 0 && S.known(known)].filter(Boolean).join(" "));
    input.focus();
  };
  const box = el("dialog.micEditor", { "data-tv": true, onclose: () => { box.remove(); onClose(); }, onkeydown: (e) => {
    if (e.key === "Escape" && e.target.tagName === "INPUT" && e.target.value) { e.preventDefault(); e.target.value = ""; query = search.value.trim(); filter(); }
  } },
  el("header.top", el("h3", S.title), el("button.go", { onclick: () => box.close() }, S.done)),
  tabs,
  el("form.micAdd", { onsubmit }, input, el("button.go", S.add)),
  note, search, list, foot, file, el("p.note", S.kept));
  document.body.append(box);
  draw();
  if (box.showModal) box.showModal(); else box.setAttribute("open", "");
  input.focus();
}
