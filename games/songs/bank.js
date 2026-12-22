// من أول ثانية - the songs: songs.csv says what they are, source.js where their sound comes from.
import { parseCsv } from "../arena/questions.js";
import { source } from "./source.js";

let songs = new Map(); // {id, title, artist, alts, year}

/** The songs the source can play. Without a source there are none. */
export async function loadSongs() {
  if (!source) return;
  const response = await fetch(new URL("./songs.csv", import.meta.url));
  if (!response.ok) throw new Error("songs.csv");
  const list = parseCsv(await response.text()).map((r) => ({
    id: r.id, title: r.title, artist: r.artist, alts: (r.alternatives || "").split("|").filter(Boolean), year: Number(r.year) || 0,
  }));
  songs = new Map(list.filter((s) => s.id && s.title && source.has(s.id)).map((s) => [s.id, s]));
}

export const allSongs = () => [...songs.values()];
export const findSong = (id) => songs.get(id) || null;
