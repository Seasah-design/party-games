// من أول ثانية - what a song is called: from its tags, its file name and the list of famous songs,
// and what the host corrected.
import { store } from "../../engine/ui.js";
import { parseCsv } from "../arena/questions.js";

const EDITS = "songs-edits";  // {id: {title, artist, year, start}}

let known = [];               // songs.csv: famous songs, to fill in years and proper names
export const loadKnown = fetch(new URL("./songs.csv", import.meta.url)).then((r) => r.text()).then((text) => {
  known = parseCsv(text).map((r) => {
    const [artists, titles] = r.latin.split("/");
    return {
      title: r.title, artist: r.artist, alts: r.alternatives.split("|").filter(Boolean), year: Number(r.year),
      artists: [plain(r.artist), ...artists.split("|").map(bones)].filter(Boolean), titles: [r.title, ...r.alternatives.split("|")].map(plain).concat(titles.split("|").map(bones)).filter(Boolean),
    };
  });
}).catch(() => { /* only the years are missing then */ });

/** Changes what the host corrected, and remembers it for the next time. */
export function editSong(song, change) {
  Object.assign(song, change);
  const edits = store.get(EDITS) || {};
  edits[song.id] = { ...edits[song.id], ...change };
  store.set(EDITS, edits);
}

/** A song with a name, as the host left it. `from` is the file's name, `sound` its open(). */
export function named(id, from, tags, sound) {
  return { id, from, alts: [], start: 0, ...describe(from, tags), ...(store.get(EDITS) || {})[id], open: sound };
}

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
