// Keeps a copy of the site on the host's computer, so that the games without
// phones, and the test mode, still open when the internet fails. With internet, the newest version
// always wins: the copy is only used when the network does not answer.
// Changing this file makes every browser fetch the new version of it.
const COPY = "party-copy";
const PATIENCE = 4000; // ms to wait for a bad network before using the copy
const FILES = [
  "./", "index.html", "host.html", "play.html", "test.html", "style.css", "strings.js", "icon.svg",
  "engine/one-address.js", "engine/night.js", "engine/home.js", "engine/theme.js", "engine/ui.js", "engine/lobby.js", "engine/bots.js", "engine/remote.js", "engine/evening.js", "engine/wheel.js", "engine/lead.js", "engine/full.js", "engine/faces.js", "engine/net.js", "engine/qr.js", "engine/share.js", "engine/account.js",
  "engine/phone.js", "engine/test.js", "engine/localnet.js",
  "games/index.js", "games/styles.css",
  "games/imposter/art.svg", "games/imposter/style.css", "games/imposter/local.js", "games/imposter/deck.js", "games/imposter/words.js",
  "games/imposter/host.js", "games/imposter/player.js", "games/imposter/bot.js",
  "games/shutbox/art.svg", "games/shutbox/style.css", "games/shutbox/host.js", "games/shutbox/player.js", "games/shutbox/bot.js", "games/shutbox/parts.js", "games/shutbox/rules.js", "games/shutbox/sound.js",
  "games/cipher/art.svg", "games/cipher/style.css", "games/cipher/host.js", "games/cipher/player.js", "games/cipher/bot.js", "games/cipher/parts.js",
  "games/cipher/rules.js", "games/cipher/deck.js", "games/cipher/words.js",
  "games/mic/art.svg", "games/mic/style.css", "games/mic/host.js", "games/mic/player.js", "games/mic/bot.js", "games/mic/lists.js", "games/mic/words.js", "games/mic/sound.js",
  "games/letters/art.svg", "games/letters/style.css", "games/letters/host.js", "games/letters/player.js", "games/letters/bot.js", "games/letters/content.js",
  "games/letters/sound.js", "games/letters/test.js",
  "games/forehead/art.svg", "games/forehead/style.css", "games/forehead/host.js", "games/forehead/player.js", "games/forehead/parts.js", "games/forehead/local.js", "games/forehead/bot.js", "games/forehead/deck.js", "games/forehead/words.js", "games/forehead/tilt.js", "games/forehead/sound.js",
  "games/fahem/art.svg", "games/fahem/style.css", "games/fahem/host.js", "games/fahem/player.js", "games/fahem/bot.js", "games/fahem/prompts.js", "games/fahem/sound.js",
  "games/arena/art.svg", "games/arena/style.css", "games/arena/host.js", "games/arena/player.js", "games/arena/bot.js", "games/arena/sound.js",
  "games/arena/questions.js", "games/arena/layouts.js", "games/arena/test.js",
  "games/arena/questions/categories.csv", "games/arena/questions/how.csv", "games/arena/questions/why.csv", "games/arena/questions/body.csv", "games/arena/questions/space.csv", "games/arena/questions/animals.csv", "games/arena/questions/health.csv", "games/arena/questions/photos.csv", "games/arena/questions/capitals.csv", "games/arena/questions/geography.csv", "games/arena/questions/food.csv", "games/arena/questions/history.csv", "games/arena/questions/philosophy.csv", "games/arena/questions/sayings.csv", "games/arena/questions/meanings.csv", "games/arena/questions/lyrics.csv", "games/arena/questions/riddles.csv", "games/arena/questions/english.csv", "games/arena/questions/arabic.csv", "games/arena/questions/languages.csv", "games/arena/questions/fusha.csv", "games/arena/questions/books.csv", // the photos load when a question needs them, so phones stay light
  "games/wires/art.svg", "games/wires/style.css", "games/wires/host.js", "games/wires/player.js", "games/wires/bot.js", "games/wires/parts.js", "games/wires/rules.js", "games/wires/sound.js", "games/wires/test.js",
  "games/laundry/art.svg", "games/laundry/style.css", "games/laundry/host.js", "games/laundry/player.js", "games/laundry/bot.js", "games/laundry/questions.js", "games/laundry/sound.js", "games/laundry/test.js",
  "games/tayar/art.svg", "games/tayar/fish.svg", "games/tayar/slipper.svg", "games/tayar/style.css", "games/tayar/host.js", "games/tayar/player.js", "games/tayar/bot.js", "games/tayar/rules.js", "games/tayar/questions.js", "games/tayar/test.js",
  "games/jiran/art.svg", "games/jiran/pot.svg", "games/jiran/broken.svg", "games/jiran/style.css", "games/jiran/host.js", "games/jiran/player.js", "games/jiran/bot.js", "games/jiran/rules.js", "games/jiran/questions.js", "games/jiran/test.js",
  "games/songs/art.svg", "games/songs/style.css", "games/songs/host.js", "games/songs/player.js", "games/songs/deck.js", "games/songs/bank.js", "games/songs/test.js", "games/songs/songs.csv", "games/songs/files.js", "games/songs/names.js", "games/songs/telegram.js", "games/songs/library.js", "games/songs/practice.js",
  "games/draw/art.svg", "games/draw/style.css", "games/draw/local.js", "games/draw/host.js", "games/draw/player.js", "games/draw/bot.js",
  "games/draw/rules.js", "games/draw/board.js", "games/draw/deck.js", "games/draw/words.js", "games/draw/fun.js", "games/draw/parts.js",
  "games/draw/ink.js", "games/draw/far.js", "games/draw/sound.js", "games/draw/hints.js", "games/draw/hints.json",
];
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(COPY).then((copy) => Promise.all(FILES.map((f) => copy.add(f).catch(() => {})))));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET") return;
  if (!request.url.startsWith(self.registration.scope) && !FONTS.test(request.url)) return;
  e.respondWith(answer(request));
});

// Our own files are always checked with the server ("no-cache" is a short
// "has it changed?" question), so that a page never mixes an old cached file
// with new ones after an update. The fonts may come from the browser's cache.
function ask(request) {
  if (FONTS.test(request.url)) return fetch(request);
  // A page: a redirect must reach the browser as it is, hence "manual".
  if (request.mode === "navigate") return fetch(request.url, { cache: "no-cache", credentials: "same-origin", redirect: "manual" });
  return fetch(request, { cache: "no-cache" });
}

async function answer(request) {
  const copy = await caches.open(COPY);
  const network = ask(request).then((response) => {
    if (response.ok || response.type === "opaque") copy.put(request, response.clone()).catch(() => {});
    return response;
  });
  network.catch(() => {}); // handled below
  const saved = await copy.match(request, { ignoreSearch: true });
  if (!saved) return network;
  const late = new Promise((resolve) => { setTimeout(() => resolve(saved), PATIENCE); });
  return Promise.race([network.catch(() => saved), late]);
}
