// من المندسّ؟ - what a player made by the computer does: see engine/bots.js. It votes at random.
import { pick } from "../../engine/ui.js";

export default (v) => (v.phase === "vote" && !v.mine ? [2500, { t: "vote", round: v.round, to: pick(v.choices).id }] : null);
