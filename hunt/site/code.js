// The printed code: code#<house>. To print, or to send as a picture. It opens in a browser of
// its own, because the Android app can neither print nor save.
import S from "./words.js";
import { el, logo } from "./common.js";
import { qrCode, qrRows } from "./qr.js";

const T = S.code, house = location.hash.slice(1);
const link = new URL(`h#${house}`, location.href.replace(/^http:/, location.hostname === "localhost" ? "http:" : "https:")).href;
document.title = S.title;

/** Made in one go: iPhones only open the share menu directly after the tap. */
function picture() {
  const rows = qrRows(link), dot = 24, edge = 4, size = (rows.length + 2 * edge) * dot;
  const canvas = el("canvas", { width: size, height: size }), pen = canvas.getContext("2d");
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, size, size);
  pen.fillStyle = "#000";
  rows.forEach((row, y) => row.forEach((dark, x) => { if (dark) pen.fillRect((x + edge) * dot, (y + edge) * dot, dot, dot); }));
  return canvas.toDataURL("image/png");
}
async function send() {
  const url = picture();
  const file = new File([Uint8Array.from(atob(url.split(",")[1]), (c) => c.charCodeAt(0))], "sahra-code.png", { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const save = el("a", { href: url, download: file.name });
  document.body.append(save);
  save.click();
  save.remove();
}

const app = document.getElementById("app");
if (!/^[a-z2-9]{20}$/.test(house)) app.append(el("p.lead", S.phone.noHouse));
else {
  app.append(el("main.codePage", logo(), el("h1", S.title), qrCode(link, T.qr), el("p", T.text),
    el("div.row.middle", el("button.go", { onclick: () => print() }, T.print), el("button", { onclick: send }, T.send))));
  document.body.append(el("div.sheet", logo(), el("h1", S.title), el("p", T.scan), qrCode(link, T.qr), el("p", T.text)));
}
