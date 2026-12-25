// نشر الغسيل - what the big screen and the phones both draw.
import { el } from "../../engine/ui.js";

export const MAX_TEXT = 45;

/** A sentence with its gaps filled in; a gap without a text stays an empty line. */
export function sentence({ s, name, texts = [] }) {
  let gap = 0;
  return s.split(/([_@])/).filter(Boolean).map((part) => {
    if (part === "@") return el("bdi.laWho", name);
    if (part !== "_") return part;
    const text = texts[gap++];
    return text ? el("mark", el("bdi", text)) : el("span.laGap", "\u00a0");
  });
}
