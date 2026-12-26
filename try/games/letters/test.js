// اسم، حيوان، نبات، جماد، بلاد - an extra button for test.html.
// Fills the empty fields of every phone with words that start with the letter:
// some the same on two phones, and one with a wrong first letter on purpose.
import strings from "../../strings.js";

const ENDINGS = ["نان", "ري", "لى", "وز", "يم", "ادر", "كر", "هر"];

export default [{
  label: strings.letters.fill,
  run(phones) {
    phones.forEach(({ document: doc, window: win }, p) => {
      const tile = doc.querySelector(".letWriteTop .letTile");
      if (!tile) return;
      const letter = tile.textContent;
      doc.querySelectorAll(".letField input").forEach((input, i) => {
        if (input.value) return;
        input.value = p === 2 && i === 1 ? "كلمة غلط" : letter + ENDINGS[(i + (p === 1 ? 0 : p)) % ENDINGS.length];
        input.dispatchEvent(new win.Event("input", { bubbles: true }));
      });
    });
  },
}];
