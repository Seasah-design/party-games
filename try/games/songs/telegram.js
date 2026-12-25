// من أول ثانية - songs the host sent to a Telegram bot of their own.
//
// The host makes a bot with BotFather, forwards songs to it (or adds it to a channel of theirs and
// forwards them there), and types the bot's key here. The key is only kept in this browser: it must never
// be written into the site's files, which everyone can read. It opens that bot and nothing else.
//
// A bot gets a message once, and Telegram keeps it for a day at most, so the list of songs is saved here.
// Only one chat counts, the first one that sends a song: anybody could write to a bot.
import { store } from "../../engine/ui.js";
import { setSongs } from "./bank.js";
import { loadKnown, named } from "./names.js";

const API = "https://api.telegram.org";
const SAVED = "songs-bot";           // {key, name, chat, next, songs: [{id, file, title, artist, from}], big}
const KEY = /\b\d{5,}:[\w-]{30,}\b/;  // also finds it in BotFather's whole message
const MAX_BYTES = 20000000;          // Telegram gives bots no bigger files
const SONG_FILE = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i;
const PATIENCE = 20000;

let bot = store.get(SAVED);
if (!bot || !KEY.test(bot.key) || !Array.isArray(bot.songs)) bot = null;
let readable = true;                 // false once Telegram didn't let the page read a file: then it can only play it

export const botName = () => (bot ? bot.name : "");
export const tooBig = () => (bot ? bot.big : 0);

async function ask(method, params = {}, key = bot.key) {
  const response = await fetch(`${API}/bot${key}/${method}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(PATIENCE), referrerPolicy: "no-referrer" });
  const answer = await response.json();
  if (!answer.ok) throw Object.assign(new Error(answer.description), { code: answer.error_code });
  return answer.result;
}

async function fill() {
  await loadKnown;
  setSongs("telegram", bot ? bot.songs.map((s) => named(s.id, s.from, { title: s.title, artist: s.artist }, () => sound(s.file))) : []);
}
export const savedSongs = fill();

/** Connects a bot. Returns "ok", "key" (that is no key of a bot) or "net". */
export async function connect(text) {
  const key = (KEY.exec(text) || [""])[0];
  if (!key) return "key";
  try {
    const me = await ask("getMe", {}, key);
    if (!bot || bot.key !== key) bot = { key, name: `@${me.username}`, chat: 0, next: 0, songs: [], big: 0 };
    store.set(SAVED, bot);
    await fill();
    return "ok";
  } catch (e) { return [401, 404].includes(e.code) ? "key" : "net"; }
}

export async function forget() {
  bot = null;
  store.set(SAVED, null);
  await fill();
}

let looking = null;
/** Fetches what was sent to the bot since the last time. Resolves to how many songs are new; throws without internet. */
export function look() {
  looking = looking || collect().finally(() => { looking = null; });
  return looking;
}

async function collect() {
  const mine = bot;
  let added = 0;
  while (mine && bot === mine) {
    const updates = await ask("getUpdates", { offset: mine.next, limit: 100, allowed_updates: JSON.stringify(["message", "channel_post"]) });
    if (bot !== mine || !updates.length) break;
    for (const update of updates) {
      mine.next = update.update_id + 1;
      if (take(mine, update.message || update.channel_post)) added++;
    }
    store.set(SAVED, mine); // before asking for more: asking tells Telegram to throw these away
  }
  if (added) await fill();
  return added;
}

function take(into, post) {
  if (!post || !post.chat) return false;
  const file = post.audio || (post.document && (/^audio\//.test(post.document.mime_type) || SONG_FILE.test(post.document.file_name)) ? post.document : null);
  if (!file) return false;
  if (!into.chat) into.chat = post.chat.id;
  if (post.chat.id !== into.chat) return false;
  if (file.file_size > MAX_BYTES) { into.big++; return false; }
  const id = `tg/${file.file_unique_id}`;
  if (into.songs.some((s) => s.id === id)) return false;
  into.songs.push({ id, file: file.file_id, title: file.title || "", artist: file.performer || "", from: file.file_name || file.title || "" });
  return true;
}

export async function dropSong(id) {
  if (!bot) return;
  bot.songs = bot.songs.filter((s) => s.id !== id);
  store.set(SAVED, bot);
  await fill();
}

/** The sound of a song. The address holds the bot's key and works for an hour, so it is asked for each time. */
async function sound(file) {
  if (!bot) throw new Error("no bot");
  const { file_path: path } = await ask("getFile", { file_id: file });
  const url = `${API}/file/bot${bot.key}/${path}`;
  if (readable) {
    let response = null;
    try { response = await fetch(url, { referrerPolicy: "no-referrer" }); } catch (e) { readable = !navigator.onLine; }
    if (response) {
      if (!response.ok) throw new Error(String(response.status));
      return { blob: await response.blob() };
    }
  }
  return { url };
}
