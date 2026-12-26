// من أول ثانية - the songs of this evening, whatever they come from.
//
// A song is {id, title, artist, alts, year, start, from, open}. year and start may be 0 (not known, not chosen);
// `from` is the name of its file. open() gives its sound, or a promise of it, and throws when there is none:
//   {blob}  a music file, or
//   {url}   an address on another site that a page may play but not read (no CORS): the cuts are a little less exact.
//
// The songs are the host's own: files (files.js) and what they sent to their Telegram bot (telegram.js).
// Test mode has made-up tunes until there are any.
import { testNet } from "../../engine/ui.js";
import { practiceSongs } from "./practice.js";

const parts = {};         // {files: [songs], telegram: [songs]}
let songs = new Map();
export let practising = false;

export function setSongs(part, list) {
  parts[part] = list;
  const all = Object.values(parts).flat().sort((a, b) => a.artist.localeCompare(b.artist, "ar") || a.title.localeCompare(b.title, "ar"));
  practising = !all.length && !!testNet;
  songs = new Map((practising ? practiceSongs() : all).map((s) => [s.id, s]));
}
setSongs("files", []);

export const allSongs = () => [...songs.values()];
export const ownSongs = () => (practising ? [] : allSongs());
export const findSong = (id) => songs.get(id) || null;
