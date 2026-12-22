// مولّد الحارة - an extra button for test.html: every phone shows one of its wires, so that the first turn can begin.
import strings from "../../strings.js";

export default [{
  label: strings.wires.fill,
  run(phones) {
    phones.forEach(({ document: doc }) => {
      const wires = doc.querySelectorAll(".wrPhone.act .wrOwn button.wrWire");
      if (!wires.length || doc.querySelector(".wrMate")) return;
      wires[Math.floor(Math.random() * wires.length)].click();
      doc.querySelector(".wrBar button").click();
    });
  },
}];
