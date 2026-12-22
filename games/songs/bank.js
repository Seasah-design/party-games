// من أول ثانية - the songs of this evening, whatever they come from.
//
// A song is {id, title, artist, alts, year, start, attach}. year and start may be 0 (not known, not chosen).
// attach(audio) gives the <audio> element its sound: it sets audio.src, or connects a stream to it. It may
// return a function that cleans up, or a promise of one, and throws when the song can't be played.
// The sound goes through Web Audio, so files from another site need CORS (set audio.crossOrigin).
//
// Now the songs are the host's own files (files.js); test mode has made-up tunes until files are chosen.
// Another source only has to make such songs and hand them to setSongs().
import { testNet } from "../../engine/ui.js";
import { practiceSongs } from "./practice.js";

let songs = new Map();
export let practising = false;

export function setSongs(list) {
  practising = !list.length && !!testNet;
  songs = new Map((practising ? practiceSongs() : list).map((s) => [s.id, s]));
}
setSongs([]);

export const allSongs = () => [...songs.values()];
export const findSong = (id) => songs.get(id) || null;
