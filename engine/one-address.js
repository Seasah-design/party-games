// The games have one address. Whoever opens the old one is sent on to the same page there: room codes and
// links that were shared before keep working. What this browser had saved (settings, words that came up,
// points) goes along once, in the part of the address that never leaves the browser: see hunt/site/move.html.
// Runs before anything else in index.html, host.html and play.html. Everywhere else it does nothing.
(() => {
  const NEW = "https://party-hunt.sahra-games-hunt.workers.dev", DONE = "party-moved";
  const { hostname, pathname, search, hash } = location;
  if (hostname !== "seasah-design.github.io" || window !== top || !navigator.onLine) return; // offline, the copy in sw.js still opens here
  const page = pathname.split("/").pop().replace(/\.html$|^index(\.html)?$/, "");
  const to = `/party/${page === "index" ? "" : page}${search}${hash}`;
  let url = NEW + to;
  try {
    if (!localStorage.getItem(DONE)) {
      const data = {};
      for (const key of Object.keys(localStorage)) if (!/^(party-(key|account|host|active|room)|songs-bot|test-)/.test(key)) data[key] = localStorage.getItem(key); // no keys or secrets
      const text = encodeURIComponent(JSON.stringify({ to, data }));
      if (text.length < 500000) url = `${NEW}/move#${text}`;
      localStorage.setItem(DONE, "1");
    }
  } catch (e) { /* nothing is saved here */ }
  location.replace(url);
  document.write("<plaintext hidden>"); // the rest of this page must not start
})();
