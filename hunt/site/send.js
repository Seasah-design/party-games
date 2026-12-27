// Sends the way into the hunt as a plain link, without a picture: most guests don't know how to scan one.
// Also used in the other games: party.js copies this file into their engine/ folder.
export const huntLink = (house, base) => {
  const url = new URL(`h#${house}`, new URL(base, location.href));
  if (url.hostname !== "localhost") url.protocol = "https:";
  return url.href;
};

/** true when the link was copied, because this device has no share menu. */
export async function sendLink(link, text) {
  const message = `${text}\n${link}`;
  if (navigator.share) {
    try { await navigator.share({ text: message }); return false; } catch (e) { if (e.name === "AbortError") return false; } // closed the menu
  }
  try { await navigator.clipboard.writeText(message); return true; } catch (e) { prompt(text, link); return false; } // old browsers: copy it by hand
}

/** For a button: send, and say so on it for a moment when the link was only copied. */
export const sender = (link, T) => async (e) => {
  const button = e.currentTarget;
  if (!await sendLink(link(), T.text)) return;
  button.textContent = T.copied;
  setTimeout(() => { button.textContent = T.button; }, 2500);
};
