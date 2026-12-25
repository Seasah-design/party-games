// نشر الغسيل - extra buttons for test.html: every phone writes, or votes.
import strings from "../../strings.js";
import { pick } from "../../engine/ui.js";
import { KINDS } from "./lines.js";

const S = strings.laundry;
const ideas = Object.values(KINDS).flatMap((k) => k.ideas);

export default [
  { label: S.testFill, run(phones) {
    for (const { document: doc, window: win } of phones) {
      const input = doc.querySelector(".laInput");
      if (!input || input.disabled) continue;
      if (!input.value) input.value = pick(ideas);
      input.dispatchEvent(new win.Event("input", { bubbles: true }));
      doc.querySelector("[data-main]").click();
    }
  } },
  { label: S.testVote, run(phones) {
    for (const { document: doc } of phones) {
      const options = [...doc.querySelectorAll(".laOpts button")].filter((b) => !b.disabled);
      if (options.length) pick(options).click();
    }
  } },
];
