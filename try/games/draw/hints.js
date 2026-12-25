// ارسم وخمّن - what "شو يعني؟" shows: a picture and a short text for each word.
//
// hints.json holds them for the words in words.js, from Arabic Wikipedia, checked
// by hand. Words added in the editor are looked up once, before the game, and
// remembered. Nothing is fetched during a round.
import { allWords } from "./deck.js";
import { store } from "../../engine/ui.js";

const FOUND = "party-draw-found";   // {word: hint or null} for added words
const HIDDEN = "party-draw-hidden"; // words whose picture the host doesn't want
const API = "https://ar.wikipedia.org/w/api.php?origin=*&action=query&format=json&formatversion=2&redirects=1"
  + "&prop=extracts|pageimages|pageprops&ppprop=disambiguation&exintro=1&explaintext=1&exlimit=20&piprop=thumbnail&pithumbsize=250&titles=";
const MAX_NEW = 100;       // added words to look up
const PAUSE = 2500;        // ms between questions: Wikipedia refuses impatient visitors
const MAX_TEXT = 150;      // characters

let shipped = null;        // {word: {t: title, d: text, i: picture, by: credit} or null}
let loading = null;

/** Loads everything. Safe to call again, for example after the words changed. */
export function loadHints() {
  loading = loading || run().catch(() => {}).then(() => { loading = null; });
  return loading;
}

async function run() {
  if (!shipped) shipped = await (await fetch(new URL("hints.json", import.meta.url))).json();
  const found = store.get(FOUND) || {};
  const added = allWords().filter((w) => !(w in shipped) && !(w in found)).slice(0, MAX_NEW);
  for (let i = 0; i < added.length; i += 20) {
    if (i) await new Promise((r) => setTimeout(r, PAUSE));
    Object.assign(found, await lookUp(added.slice(i, i + 20)));
    store.set(FOUND, found);
  }
}

async function lookUp(words) {
  const response = await fetch(API + encodeURIComponent(words.join("|")));
  if (!response.ok) throw new Error(String(response.status)); // try again next time
  const { query } = await response.json();
  const names = new Map([...(query.normalized || []), ...(query.redirects || [])].map((r) => [r.from, r.to]));
  const result = {};
  for (const word of words) {
    let title = word;
    for (let i = 0; i < 3 && names.has(title); i++) title = names.get(title);
    const page = query.pages.find((p) => p.title === title);
    const usable = page && !page.missing && !page.invalid && !page.pageprops && page.extract;
    result[word] = usable ? { t: page.title, d: shorten(page.extract), i: page.thumbnail ? await shrink(page.thumbnail.source) : undefined } : null;
  }
  return result;
}

function shorten(text) {
  const clean = text.replace(/\([^()]*\)/g, "").replace(/\s+/g, " ").replace(/ ([،.])/g, "$1").trim();
  const sentence = clean.split(/\.\s/)[0];
  return sentence.length <= MAX_TEXT ? sentence : `${sentence.slice(0, MAX_TEXT).replace(/\s\S*$/, "")}…`;
}

/** The picture itself, small, so that it still works without internet. */
async function shrink(url) {
  try {
    const bitmap = await createImageBitmap(await (await fetch(url)).blob());
    const scale = Math.min(1, 240 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const g = canvas.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.7).split(",")[1];
  } catch (e) {
    return undefined;
  }
}

const hidden = () => store.get(HIDDEN) || [];
export const isHidden = (word) => hidden().includes(word);
export function toggleHidden(word) {
  store.set(HIDDEN, isHidden(word) ? hidden().filter((w) => w !== word) : [...hidden(), word]);
}

const raw = (word) => (shipped && shipped[word]) || (store.get(FOUND) || {})[word] || null;

/** {title, text, picture, credit}, or null when there is nothing. */
export function hintFor(word) {
  const h = raw(word);
  if (!h) return null;
  const showPicture = h.i && !isHidden(word);
  return { title: h.t, text: h.d, picture: showPicture ? h.i : null, credit: showPicture ? h.by || "" : "" };
}

/** Everything with a picture, for the host to look through. */
export const pictures = () => allWords().map((word) => ({ word, picture: (raw(word) || {}).i })).filter((p) => p.picture);
