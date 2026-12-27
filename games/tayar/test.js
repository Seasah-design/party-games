// مع التيّار - a button for test.html: every phone answers. The second and third write the same in another way, the last swims alone.
import strings from "../../strings.js";

const ANSWERS = ["القهوة", "قهوه", "قهوة", "شاي", "الشاي"];

export default [{
  label: strings.tayar.fill,
  run(phones) {
    phones.forEach(({ document: doc, window: win }, i) => {
      const input = doc.querySelector(".tyInput");
      if (!input) return;
      input.value = i === phones.length - 1 ? "بطيخ" : ANSWERS[i % ANSWERS.length];
      input.dispatchEvent(new win.Event("input", { bubbles: true }));
      doc.querySelector(".tyForm button").click();
    });
  },
}];
