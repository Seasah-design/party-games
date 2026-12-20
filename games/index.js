// Every game on the site. The host loads host.js, phones load player.js.
import S from "../strings.js";

export default [
  {
    id: "imposter",
    name: S.imposter.name,
    host: () => import("./imposter/host.js"),
    player: () => import("./imposter/player.js"),
  },
  {
    id: "shutbox",
    name: S.shutbox.name,
    host: () => import("./shutbox/host.js"),
    player: () => import("./shutbox/player.js"),
  },
];
