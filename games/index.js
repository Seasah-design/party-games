// Every game on the site, in the order the cards appear.
// The host loads host.js, phones load player.js. `local` is optional: a version
// for one phone. Each game's look is in its style.css, listed in styles.css.
import S from "../strings.js";

export default [
  {
    id: "imposter", // also the name of its theme
    ...S.imposter.card, // name, tagline, players, rules
    art: "games/imposter/art.svg",
    host: () => import("./imposter/host.js"),
    player: () => import("./imposter/player.js"),
    local: () => import("./imposter/local.js"),
  },
  {
    id: "shutbox",
    ...S.shutbox.card,
    art: "games/shutbox/art.svg",
    host: () => import("./shutbox/host.js"),
    player: () => import("./shutbox/player.js"),
  },
];
