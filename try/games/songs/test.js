// من أول ثانية - extra buttons for test.html: the DJ's.
import strings from "../../strings.js";

const S = strings.songs;
const press = (selector) => (phones) => {
  for (const { document: doc } of phones) {
    const button = [...doc.querySelectorAll(selector)].find((b) => b.getClientRects().length);
    if (button) { button.click(); return; }
  }
};

export default [
  { label: S.testPlay, run: press(".soPlay") },
  { label: S.right, run: press('[data-judge="ok"]') },
  { label: S.wrong, run: press('[data-judge="no"]') },
];
