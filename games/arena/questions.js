// الساحة - reads the question files in games/arena/questions/ (see the README there).
//
//   categories.csv  file,name,icon
//   <file>.csv      id,type,clue,image,answer,alternatives,difficulty,wrong
//   songs.csv       id,type,artist,answer,alternatives,year,youtube,start,difficulty
//
// type is text, list (named in turn), image, song, or a creative duel: write, act or draw (only a clue); alternatives are separated by |; image is a file in questions/images/.

/** The creative duels: made by the players, decided by a vote. */
export const SHOWS = ["write", "act", "draw"];

export const FOLDER = new URL("./questions/", import.meta.url);

/** A small CSV reader: commas, "quoted, fields", "" inside quotes, CRLF, and a BOM. */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  text = text.replace(/^\ufeff/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim())) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((f) => f.trim())) rows.push(row);
  // The first row names the columns.
  const [head = [], ...body] = rows;
  const names = head.map((h) => h.trim().toLowerCase());
  return body.map((cells) => Object.fromEntries(names.map((n, i) => [n, (cells[i] || "").trim()])));
}

/**
 * Loads every category. Returns {cats: {key: {key, name, icon, items: [...]}}, problems: [text]}.
 * A category with a missing file or no usable rows is left out, with a line in problems.
 */
export async function loadBank() {
  const problems = [];
  const read = async (file) => {
    const response = await fetch(new URL(file, FOLDER));
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    return parseCsv(await response.text());
  };
  const cats = {};
  let list = [];
  try { list = await read("categories.csv"); } catch (e) { problems.push(String(e.message)); }
  await Promise.all(list.map(async ({ file, name, icon }) => {
    if (!file || !name || !/^[\w.-]+\.csv$/i.test(file)) { problems.push(`categories.csv: ${file || "?"}`); return; }
    let rows;
    try { rows = await read(file); } catch (e) { problems.push(String(e.message)); return; }
    const seen = new Set();
    const items = [];
    rows.forEach((r, i) => {
      const type = (r.type || "text").toLowerCase();
      const image = type === "image" && /^[\w.-]+\.(png|jpe?g|webp|gif|svg)$/i.test(r.image) ? r.image : "";
      const song = type === "song" ? readSong(r) : null;
      const show = SHOWS.includes(type);
      const ok = (r.answer || show) && (type === "song" ? song : show || type === "text" || type === "list" ? r.clue : image) && !seen.has(r.id || i);
      if (!ok) { problems.push(`${file}: ${i + 2}`); return; } // the line number in the file
      seen.add(r.id || i);
      items.push({
        id: r.id || String(i), type, clue: r.clue, image, answer: r.answer,
        alts: (r.alternatives || "").split("|").map((a) => a.trim()).filter(Boolean),
        wrong: (r.wrong || "").split("|").map((a) => a.trim()).filter(Boolean),
        level: Number(r.difficulty) || 1, ...song,
      });
    });
    // Songs and creative duels are played in their own way, so such a category has nothing else.
    if (items.some((it) => ["song", ...SHOWS].includes(it.type) && it.type !== items[0].type) || (["song", ...SHOWS].includes((items[0] || {}).type) && items.some((it) => it.type !== items[0].type))) { problems.push(file); return; }
    if (items.length) cats[file] = { key: file, name, icon: icon || "❓", items };
    else problems.push(`${file}: 0`);
  }));
  return { cats, problems };
}

/** The extra fields of a song: its year, and one or more YouTube videos, best first. Null if something is wrong. */
function readSong(r) {
  const year = Number(r.year);
  const ids = (r.youtube || "").split("|").map((v) => videoId(v.trim())).filter(Boolean);
  if (!r.artist || !Number.isInteger(year) || year < 1900 || year > 2100 || !ids.length) return null;
  return { artist: r.artist, year, ids, start: Math.max(0, Math.floor(Number(r.start) || 0)) };
}

/** The 11 characters that name a video, from a YouTube link or as they are. */
export function videoId(text) {
  const found = /(?:[?&]v=|youtu\.be\/|\/embed\/|\/shorts\/)([\w-]{11})(?![\w-])/.exec(text) || /^([\w-]{11})$/.exec(text);
  return found ? found[1] : "";
}

/** The address of an image clue. */
export const imageUrl = (name) => new URL(`images/${name}`, FOLDER).href;
