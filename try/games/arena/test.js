// الساحة - extra buttons for test.html: every phone picks its categories, or answers the question.
import strings from "../../strings.js";

const click = (pick) => (phones) => {
  for (const { document: doc } of phones) { const button = pick(doc); if (button) button.click(); }
};

export default [
  { label: strings.arena.testCats, run: (phones) => { // they choose in turns: press until everybody is done
    let left = 40;
    const timer = setInterval(() => { click((doc) => doc.querySelector("[data-auto]"))(phones); if (!--left) clearInterval(timer); }, 250);
  } },
  { label: strings.arena.testAnswer, run: click((doc) => {
    const list = doc.querySelectorAll("[data-choice]:not([disabled])");
    return list[Math.floor(Math.random() * list.length)];
  }) },
];
