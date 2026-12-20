// Every game on the site, in the order the cards appear.
// The host loads host.js, phones load player.js. `local` is optional: a version
// for one phone, or for a big screen without phones (`wide`). Each game's look is in its style.css, listed in styles.css.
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
  {
    id: "draw",
    ...S.draw.card,
    art: "games/draw/art.svg",
    host: () => import("./draw/host.js"),
    player: () => import("./draw/player.js"),
    local: () => import("./draw/local.js"),
    localName: S.draw.local,
    wide: true,
  },
  {
    id: "cipher",
    ...S.cipher.card,
    art: "games/cipher/art.svg",
    host: () => import("./cipher/host.js"),
    player: () => import("./cipher/player.js"),
  },
  {
    id: "mic",
    ...S.mic.card,
    art: "games/mic/art.svg",
    host: () => import("./mic/host.js"),
    player: () => import("./mic/player.js"),
  },
];
