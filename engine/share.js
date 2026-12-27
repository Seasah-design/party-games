// Sends the way into a room to other devices: the link, with the QR code as a picture where the device allows it.
import S from "../strings.js";
import { qrRows } from "./qr.js";
import { el } from "./ui.js";

export const roomLink = (code) => new URL(`play.html#${code}`, location.href).href;

const inApp = / wv\)/.test(navigator.userAgent); // the Android host app has its own button for this

/** The QR code as a PNG file. Made in one go: iPhones only open the share menu directly after the tap. */
function qrFile(link, code) {
  const rows = qrRows(link), dot = 16, edge = 4, size = (rows.length + 2 * edge) * dot;
  const canvas = el("canvas", { width: size, height: size }), pen = canvas.getContext("2d");
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, size, size);
  pen.fillStyle = "#000";
  rows.forEach((row, y) => row.forEach((dark, x) => { if (dark) pen.fillRect((x + edge) * dot, (y + edge) * dot, dot, dot); }));
  const bytes = Uint8Array.from(atob(canvas.toDataURL("image/png").split(",")[1]), (c) => c.charCodeAt(0));
  return new File([bytes], `sahra-${code}.png`, { type: "image/png" });
}

async function share(code) {
  const link = roomLink(code);
  if (navigator.share) {
    let data = { text: S.share.text, url: link };
    try {
      const withPicture = { text: `${S.share.text}\n${link}`, files: [qrFile(link, code)] }; // some apps drop `url` beside a file
      if (navigator.canShare && navigator.canShare(withPicture)) data = withPicture;
    } catch (e) { /* no picture then */ }
    try { await navigator.share(data); return false; } catch (e) { if (e.name === "AbortError") return false; } // closed the menu
  }
  try { await navigator.clipboard.writeText(link); return true; } catch (e) { prompt(S.share.text, link); return false; } // old browsers: copy it by hand
}

/** The button, or null where there is another one already. `spec` is the element, such as "button.wide". */
export function shareButton(code, spec = "button") {
  if (inApp) return null;
  const button = el(spec, {
    "data-tv": true, // the leader's phone has its own
    onclick: async () => {
      if (!await share(code)) return;
      button.textContent = S.share.copied;
      setTimeout(() => { button.textContent = S.share.button; }, 2500);
    },
  }, S.share.button);
  return button;
}
