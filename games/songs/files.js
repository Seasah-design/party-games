// من أول ثانية - the host's own song files, from a folder on the host's computer.
//
// The files are only read where they are: nothing is copied or uploaded. The browser remembers which
// folder it was (Chrome and Edge; it asks again after a restart) and the names the host corrected.
import { store } from "../../engine/ui.js";
import { parseCsv } from "../arena/questions.js";
import { setSongs } from "./bank.js";

const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i;
const EDITS = "songs-edits";  // {id: {title, artist, year, start}}
const TAG_BYTES = 300000;     // the tags are at the start of the file, sometimes after a picture
const AT_ONCE = 8;
const MAX_DEPTH = 5;

let known = [];               // songs.csv: famous songs, to fill in years and proper names
const loadKnown = fetch(new URL("./songs.csv", import.meta.url)).then((r) => r.text()).then((text) => {
  known = parseCsv(text).map((r) => {
    const [artists, titles] = r.latin.split("/");
    return {
      title: r.title, artist: r.artist, alts: r.alternatives.split("|").filter(Boolean), year: Number(r.year),
      artists: [plain(r.artist), ...artists.split("|").map(bones)].filter(Boolean), titles: [r.title, ...r.alternatives.split("|")].map(plain).concat(titles.split("|").map(bones)).filter(Boolean),
    };
  });
}).catch(() => { /* only the years are missing then */ });

// ---------- the folder ----------

export const canRemember = () => !!window.showDirectoryPicker && window.top === window;

function memory(mode, run) {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open("party-songs", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("folder");
      open.onerror = () => resolve(null);
      open.onsuccess = () => {
        const request = run(open.result.transaction("folder", mode).objectStore("folder"));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      };
    } catch (e) { resolve(null); }
  });
}

/** The folder of last time, or null. `ready`: it can be read without asking. */
export async function lastFolder() {
  if (!canRemember()) return null;
  const handle = await memory("readonly", (s) => s.get("last"));
  if (!handle) return null;
  try { return { handle, name: handle.name, ready: (await handle.queryPermission({ mode: "read" })) === "granted" }; } catch (e) { return null; }
}

/** Asks for a folder. Call it from a click. Resolves to its files, or null when the host changed their mind. */
export async function pickFolder() {
  let handle;
  try { handle = await window.showDirectoryPicker({ id: "party-songs", mode: "read", startIn: "music" }); } catch (e) { return null; }
  await memory("readwrite", (s) => s.put(handle, "last"));
  return filesIn(handle);
}

/** Opens the folder of last time again. Call it from a click when it wasn't ready. */
export async function openFolder({ handle, ready }) {
  try {
    if (!ready && (await handle.requestPermission({ mode: "read" })) !== "granted") return null;
    return await filesIn(handle);
  } catch (e) { return null; } // moved or deleted
}

async function filesIn(folder, depth = 0) {
  const files = [];
  for await (const entry of folder.values()) {
    if (entry.kind === "file") { if (AUDIO.test(entry.name)) files.push(await entry.getFile()); }
    else if (depth < MAX_DEPTH) files.push(...await filesIn(entry, depth + 1));
  }
  return files;
}

// ---------- files to songs ----------

let list = [];

/** Makes these files the songs of the game. Resolves to how many there are. */
export async function useFiles(files, progress = () => {}) {
  await loadKnown;
  const edits = store.get(EDITS) || {}, found = new Map(), queue = [...files].filter((f) => f.size && AUDIO.test(f.name));
  let done = 0;
  const work = async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      const id = `${file.name}/${file.size}`;
      found.set(id, { id, alts: [], start: 0, ...describe(file.name, await readTags(file)), ...edits[id], file, attach: (audio) => attach(file, audio) });
      if (++done % 20 === 0) progress(done);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  list = [...found.values()].sort((a, b) => a.artist.localeCompare(b.artist, "ar") || a.title.localeCompare(b.title, "ar"));
  setSongs(list);
  return list.length;
}

export const fileSongs = () => list;

function attach(file, audio) {
  const url = URL.createObjectURL(file);
  audio.src = url;
  return () => URL.revokeObjectURL(url);
}

/** Changes what the host corrected, and remembers it for the next time. */
export function editSong(song, change) {
  Object.assign(song, change);
  const edits = store.get(EDITS) || {};
  edits[song.id] = { ...edits[song.id], ...change };
  store.set(EDITS, edits);
}

// ---------- names ----------

/** Arabic is written in many ways: one spelling to compare. */
function plain(text) {
  return text.toLowerCase().replace(/[\u064b-\u0652\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Arabic in Latin letters has no fixed spelling: "Tamally Ma3ak" and "Tamaly Maak" have the same consonants. */
function bones(text) {
  return plain(text.normalize("NFD").replace(/[\u0300-\u036f'’`]/g, "")).split(" ").filter((w) => !/^(el|al|il|w|we|wa|wi)$/.test(w)).join("")
    .replace(/[23]/g, "").replace(/7/g, "h").replace(/5/g, "kh").replace(/ch/g, "sh").replace(/ou/g, "u").replace(/[qc]/g, "k").replace(/j/g, "g").replace(/z|dh/g, "d")
    .replace(/[aeiouyw]/g, "").replace(/(.)\1+/g, "$1");
}

const JUNK = /@\w+|(https?:\/\/|www\.|t\.me\/)\S+|\b(official|video|music|audio|lyrics?|hd|hq|4k|320|kbps|clip|exclusive|with)\b|حصريا|حصري|فيديو كليب|كلمات|النسخة الأصلية/gi;
const tidy = (text) => text.replace(/_/g, " ").replace(JUNK, " ").replace(/[([{][\s\d\-–|.]*[)\]}]/g, " ").replace(/\s+/g, " ").replace(/^[\s\-–—|.,]+|[\s\-–—|.,]+$/g, "");

/** What a file is, from its tags, its name ("singer - song (1996).mp3") and the list of famous songs. */
export function describe(name, tags = {}) {
  const base = name.replace(/\.\w+$/, "").replace(/_/g, " ");
  const inName = /(?:^|\D)(19[2-9]\d|20[0-4]\d)(?!\d)/.exec(base);
  const clean = tidy(base.replace(/^\s*\d{1,3}\s*[-.]\s*/, "").replace(/[([](19|20)\d\d[)\]]/g, " "));
  const parts = clean.split(/\s+[-–—|]\s+/);
  const guess = parts.length > 1 ? { artist: parts[0], title: parts.slice(1).join(" - ") } : { artist: "", title: clean };
  let title = tidy(tags.title || ""), artist = tidy(tags.artist || "");
  const both = /^(.+?)\s+[-–—|]\s+(.+)$/.exec(title); // "singer - song" as the title
  if (both && (!artist || plain(both[1]) === plain(artist))) [, artist, title] = both;
  title = title || guess.title || base;
  artist = artist || (plain(guess.artist) === plain(title) ? "" : guess.artist);
  const match = famous(title, artist) || famous(guess.title, guess.artist) || famous(guess.artist, guess.title); // some write the song first
  if (match) return match;
  return { title, artist, alts: [], year: (inName ? Number(inName[1]) : 0) || tags.year || 0 };
}

function famous(title, artist) {
  if (!title) return null;
  const same = (names, text) => { const a = plain(text), b = bones(text); return names.some((n) => n === a || (b.length > 1 && n === b)); };
  const near = (names, text) => { const a = plain(text), b = bones(text); return names.some((n) => a.includes(n) || (n.length > 2 && b.includes(n))); };
  const hits = known.filter((k) => same(k.titles, title));
  const hit = artist ? hits.find((k) => !k.artists.length || near(k.artists, artist)) : /[\u0600-\u06ff]/.test(title) && hits.length === 1 ? hits[0] : null;
  return hit ? { title: hit.title, artist: hit.artist, alts: hit.alts, year: hit.year } : null;
}

/** The title, singer and year from an MP3's ID3 tags. Anything unexpected gives {}. */
async function readTags(file) {
  try {
    const b = new Uint8Array(await file.slice(0, TAG_BYTES).arrayBuffer());
    if (String.fromCharCode(...b.slice(0, 3)) !== "ID3" || b[3] < 3) return {};
    const seven = (i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
    const size = (i) => (b[3] === 4 ? seven(i) : ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0);
    const end = Math.min(b.length, 10 + seven(6)), found = {};
    for (let i = b[5] & 0x40 ? 10 + size(10) + (b[3] === 3 ? 4 : 0) : 10; i + 10 < end;) {
      const name = String.fromCharCode(...b.slice(i, i + 4)), length = size(i + 4);
      if (!/^[A-Z0-9]{4}$/.test(name) || !length) break;
      if (["TIT2", "TPE1", "TYER", "TDRC", "TDOR", "TORY"].includes(name) && i + 10 + length <= b.length) found[name] = decode(b.slice(i + 10, i + 10 + length));
      i += 10 + length;
    }
    const year = Number((/(19|20)\d\d/.exec(found.TDOR || found.TORY || found.TDRC || found.TYER || "") || [0])[0]);
    return { title: found.TIT2 || "", artist: found.TPE1 || "", year };
  } catch (e) { return {}; }
}

function decode([kind, ...rest]) {
  // Kind 0 should be Latin letters, but old Arabic files have Windows-1256 there.
  const name = ["windows-1256", rest[0] === 0xfe ? "utf-16be" : "utf-16le", "utf-16be", "utf-8"][kind] || "utf-8";
  return new TextDecoder(name).decode(new Uint8Array(rest)).replace(/^\ufeff/, "").split("\0")[0].trim();
}
