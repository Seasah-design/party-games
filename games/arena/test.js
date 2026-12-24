// الساحة - extra buttons for test.html: every phone picks its categories, or answers the question.
import strings from "../../strings.js";

const click = (pick) => (phones) => {
  for (const { document: doc } of phones) { const button = pick(doc); if (button) button.click(); }
};

export default [
  { label: strings.arena.testCats, run: click((doc) => doc.querySelector("[data-auto]")) },
  { label: strings.arena.testAnswer, run: click((doc) => {
    const list = doc.querySelectorAll("[data-choice]:not([disabled])");
    return list[Math.floor(Math.random() * list.length)];
  }) },
];
