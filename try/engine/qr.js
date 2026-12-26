// A small QR code maker, enough for the address of a room (up to 106 characters).
// It only knows sizes 1 to 5 with the lowest error correction ("L"), where all
// the data is in one block, and it always uses mask 0.

const DATA = [19, 34, 55, 80, 108]; // bytes of data per size
const ECC = [7, 10, 15, 20, 26];    // bytes of error correction per size
const FORMAT = 0x77c4;              // "L, mask 0", with its own error correction

// Multiplication in the finite field that QR codes use.
function times(a, b) {
  let r = 0;
  for (let i = 7; i >= 0; i--) {
    r = (r << 1) ^ ((r >> 7) * 0x11d);
    r ^= ((b >> i) & 1) * a;
  }
  return r;
}

function correction(data, count) {
  const divisor = Array(count).fill(0);
  divisor[count - 1] = 1;
  for (let i = 0, root = 1; i < count; i++, root = times(root, 2)) {
    for (let j = 0; j < count; j++) divisor[j] = times(divisor[j], root) ^ (divisor[j + 1] || 0);
  }
  const rest = Array(count).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest.shift();
    rest.push(0);
    divisor.forEach((d, i) => { rest[i] ^= times(d, factor); });
  }
  return rest;
}

/** Rows of true (dark) and false, or null if the text is too long. */
export function qrRows(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const v = DATA.findIndex((n) => bytes.length + 2 <= n);
  if (v < 0) return null;

  // "bytes" mode (0100), the length, the text, the end (0000), then filling.
  const bits = [0, 1, 0, 0];
  for (const b of [bytes.length, ...bytes]) for (let i = 7; i >= 0; i--) bits.push((b >> i) & 1);
  bits.push(0, 0, 0, 0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let pad = 0xec; data.length < DATA[v]; pad ^= 0xec ^ 0x11) data.push(pad);
  const all = [...data, ...correction(data, ECC[v])];

  const size = 21 + 4 * v;
  const rows = Array.from({ length: size }, () => Array(size).fill(null)); // null: free for data
  const set = (x, y, dark) => { if (x >= 0 && y >= 0 && x < size && y < size) rows[y][x] = !!dark; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const square = (cx, cy, radius, light) => {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) set(cx + dx, cy + dy, !light.includes(Math.max(Math.abs(dx), Math.abs(dy))));
    }
  };
  square(3, 3, 4, [2, 4]);
  square(size - 4, 3, 4, [2, 4]);
  square(3, size - 4, 4, [2, 4]);
  if (v > 0) square(size - 7, size - 7, 2, [1]);

  const f = (i) => (FORMAT >> i) & 1;
  for (let i = 0; i < 6; i++) set(8, i, f(i));
  set(8, 7, f(6)); set(8, 8, f(7)); set(7, 8, f(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, f(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, f(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, f(i));
  set(8, size - 8, true);

  // The data goes up and down in columns of two, from the right.
  let n = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i++) {
      const y = ((right + 1) & 2) === 0 ? size - 1 - i : i;
      for (const x of [right, right - 1]) {
        if (rows[y][x] !== null) continue;
        const bit = n < all.length * 8 ? (all[n >> 3] >> (7 - (n & 7))) & 1 : 0;
        rows[y][x] = !!(bit ^ ((x + y) % 2 === 0 ? 1 : 0));
        n++;
      }
    }
  }
  return rows;
}

/** The code as a picture, or null. */
export function qrCode(text, label) {
  const rows = qrRows(text);
  if (!rows) return null;
  const SVG = "http://www.w3.org/2000/svg", edge = 4, total = rows.length + 2 * edge;
  const svg = document.createElementNS(SVG, "svg");
  const path = document.createElementNS(SVG, "path");
  svg.setAttribute("viewBox", `0 0 ${total} ${total}`);
  svg.setAttribute("class", "qr");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", label);
  path.setAttribute("d", rows.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + edge} ${y + edge}h1v1h-1z` : ""))).join(""));
  svg.append(path);
  return svg;
}
