// حكي الجيران - buttons for test.html: whoever has to answer gives a right answer that is still closed, or a wrong one.
import strings from "../../strings.js";
import QUESTIONS from "./questions.js";

const answer = (right) => (phones) => phones.forEach(({ document: doc, window: win }) => {
  const input = doc.querySelector(".jiInput");
  if (!input) return;
  const rows = [...doc.querySelectorAll(".jiRows > div")];
  const { a } = QUESTIONS.find((x) => x.q === doc.querySelector(".jiQ h2").textContent);
  input.value = right ? a.find((_, i) => !rows[i].classList.contains("open"))[0] : "دبدوب";
  input.dispatchEvent(new win.Event("input", { bubbles: true }));
  doc.querySelector(".jiForm button").click();
});

export default [{ label: strings.jiran.testRight, run: answer(true) }, { label: strings.jiran.testWrong, run: answer(false) }];
