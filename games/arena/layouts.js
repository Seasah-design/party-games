// الساحة - one hand-made board per number of players (4 to 10).
// Each letter is one player's land: 2 or 3 tiles that touch side by side.
// Which player gets which letter is drawn at the start. "." would be an empty cell.

export const LAYOUTS = {
  4: [
    "AABB",
    "ACDB",
    "CCDD",
  ],
  5: [
    "AABBC",
    "ADBCC",
    "DDEEE",
  ],
  6: [
    "AABBCC",
    "ADBECF",
    "DDEEFF",
  ],
  7: [
    "AABBCCD",
    "AEBFCDD",
    "EEFFGGG",
  ],
  8: [
    "AABCCD",
    "ABBCDD",
    "EEFGGH",
    "EFFGHH",
  ],
  9: [
    "AABDDEGGH",
    "ACBDFEGIH",
    "CCBFFEIIH",
  ],
  10: [
    "AABCCDE",
    "ABBCDDE",
    "FFGHHIJ",
    "FGGHIIJ",
  ],
};

/** The tiles of a layout: [{r, c, letter}], and its size. */
export function readLayout(n) {
  const rows = LAYOUTS[n];
  const tiles = [];
  rows.forEach((line, r) => [...line].forEach((letter, c) => { if (letter !== ".") tiles.push({ r, c, letter }); }));
  return { rows: rows.length, cols: Math.max(...rows.map((l) => l.length)), tiles };
}

/** Side by side: up, down, left or right, not corners. */
export const touching = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
