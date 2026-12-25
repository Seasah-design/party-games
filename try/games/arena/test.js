// الساحة - extra buttons for test.html: the judge's two buttons, pressed on whichever phone is judging.
// With two players the judge is the waiting duelist, so this finds the phone that shows the buttons.
import strings from "../../strings.js";

const press = (which) => (phones) => {
  for (const { document: doc } of phones) {
    const button = doc.querySelector(`[data-judge="${which}"]:not([disabled])`);
    if (button) { button.click(); return; }
  }
};

export default [
  { label: strings.arena.testOk, run: press("ok") },
  { label: strings.arena.testPass, run: press("pass") },
];
