// الساحة - one hand-made board per number of players (2 to 10).
// Each letter is one player's land: 3 tiles that touch side by side, one for each category they picked.
// Which player gets which letter is drawn at the start.

export const LAYOUTS = {
  2: [
    "AAB",
    "ABB",
  ],
  3: [
    "AAB",
    "CAB",
    "CCB",
  ],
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
    "AABCCD",
    "ABBCDD",
    "EEFGGH",
    "EFFGHH",
    "IIIJJJ",
  ],
};

/** The tiles of a layout: [{r, c, letter}], and its size. */
export function readLayout(n) {
  const rows = LAYOUTS[n];
  const tiles = [];
  rows.forEach((line, r) => [...line].forEach((letter, c) => tiles.push({ r, c, letter })));
  return { rows: rows.length, cols: rows[0].length, tiles };
}

/** Side by side: up, down, left or right, not corners. */
export const touching = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
