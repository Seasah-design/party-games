// Keeps a copy of the site on the host's computer, so that the games without
// phones still open when the internet fails. With internet, the newest version
// always wins: the copy is only used when the network does not answer.
const COPY = "party-copy";
const PATIENCE = 4000; // ms to wait for a bad network before using the copy
const FILES = [
  "./", "index.html", "host.html", "style.css", "strings.js", "icon.svg",
  "engine/home.js", "engine/theme.js", "engine/ui.js", "engine/lobby.js", "engine/net.js", "engine/qr.js",
  "games/index.js", "games/styles.css",
  "games/imposter/art.svg", "games/imposter/style.css", "games/imposter/local.js", "games/imposter/deck.js", "games/imposter/words.js",
  "games/shutbox/art.svg", "games/shutbox/style.css", "games/cipher/art.svg", "games/cipher/style.css",
  "games/draw/art.svg", "games/draw/style.css", "games/draw/local.js", "games/draw/host.js", "games/draw/player.js",
  "games/draw/rules.js", "games/draw/board.js", "games/draw/deck.js", "games/draw/words.js", "games/draw/fun.js", "games/draw/parts.js",
  "games/draw/ink.js", "games/draw/sound.js", "games/draw/hints.js", "games/draw/hints.json",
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

async function answer(request) {
  const copy = await caches.open(COPY);
  const network = fetch(request).then((response) => {
    if (response.ok || response.type === "opaque") copy.put(request, response.clone()).catch(() => {});
    return response;
  });
  network.catch(() => {}); // handled below
  const saved = await copy.match(request, { ignoreSearch: true });
  if (!saved) return network;
  const late = new Promise((resolve) => { setTimeout(() => resolve(saved), PATIENCE); });
  return Promise.race([network.catch(() => saved), late]);
}
