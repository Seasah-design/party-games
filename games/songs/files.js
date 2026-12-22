// من أول ثانية - the host's own song files, from a folder on the host's computer.
//
// The files are only read where they are: nothing is copied or uploaded. The browser remembers which
// folder it was (Chrome and Edge; it asks again after a restart) and the names the host corrected.
import { setSongs } from "./bank.js";
import { loadKnown, named } from "./names.js";

const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i;
const TAG_BYTES = 300000;     // the tags are at the start of the file, sometimes after a picture
const AT_ONCE = 8;
const MAX_DEPTH = 5;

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

/** Makes these files the songs of the game. Resolves to how many there are. */
export async function useFiles(files, progress = () => {}) {
  await loadKnown;
  const found = new Map(), queue = [...files].filter((f) => f.size && AUDIO.test(f.name));
  let done = 0;
  const work = async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      const id = `${file.name}/${file.size}`;
      found.set(id, named(id, file.name, await readTags(file), () => ({ blob: file })));
      if (++done % 20 === 0) progress(done);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  setSongs("files", [...found.values()]);
  return found.size;
}

// ---------- tags ----------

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
