// Every game on the site, in the order the cards appear.
// The host loads host.js, phones load player.js. `local` is optional: a version
// for one phone, or for a big screen without phones (`wide`). Each game's look is in its style.css, listed in styles.css.
// `bot` is optional too: what players made by the computer do, for host.html?bots.
// `far: true`: the phone shows enough to play without seeing the big screen, for someone in another place.
// `test` is optional too: buttons that test.html shows while this game is on the big screen.
// `wheel` puts a game on the wheel that picks the next one: for how many players, its colour there, and a shorter
// name if it needs one, `card`: a darker colour for its card, where the text is white. Without it (a game that needs preparing first) the wheel never picks it.
import S from "../strings.js";

// `friends: true` keeps a game out of the menus until this browser has opened the site once with ?friends at the
// end of the address. It is hidden, not locked: the code is public. Phones that join a room always know the game.
const FRIENDS = "party-friends";
function withFriends() {
  try {
    if (new URLSearchParams(location.search).has("friends")) localStorage.setItem(FRIENDS, "1");
    return /\/(play|test)(\.html)?$/.test(location.pathname) || (window !== window.parent && !!window.parent.partyTestNet) || localStorage.getItem(FRIENDS) === "1";
  } catch (e) { return false; }
}

const games = [
  {
    id: "imposter", // also the name of its theme
    ...S.imposter.card, // name, tagline, players, rules
    wheel: { from: 3, to: 20, color: "#ffd23f", ink: "#2a1400", card: "#a87408" },
    art: "games/imposter/art.svg",
    host: () => import("./imposter/host.js"),
    player: () => import("./imposter/player.js"),
    bot: () => import("./imposter/bot.js"),
    local: () => import("./imposter/local.js"),
  },
  {
    id: "shutbox",
    ...S.shutbox.card,
    wheel: { from: 2, to: 20, color: "#17805a" },
    art: "games/shutbox/art.svg",
    host: () => import("./shutbox/host.js"),
    player: () => import("./shutbox/player.js"),
    bot: () => import("./shutbox/bot.js"),
  },
  {
    id: "draw",
    far: true,
    ...S.draw.card,
    wheel: { from: 2, to: 20, color: "#cf3672" },
    art: "games/draw/art.svg",
    host: () => import("./draw/host.js"),
    player: () => import("./draw/player.js"),
    bot: () => import("./draw/bot.js"),
    local: () => import("./draw/local.js"),
    localName: S.draw.local,
    wide: true,
  },
  {
    id: "cipher",
    ...S.cipher.card,
    wheel: { from: 4, to: 20, color: "#2f6f95" },
    art: "games/cipher/art.svg",
    host: () => import("./cipher/host.js"),
    player: () => import("./cipher/player.js"),
    bot: () => import("./cipher/bot.js"),
  },
  {
    id: "mic",
    ...S.mic.card,
    wheel: { from: 2, to: 20, color: "#a03a86" },
    art: "games/mic/art.svg",
    host: () => import("./mic/host.js"),
    player: () => import("./mic/player.js"),
    bot: () => import("./mic/bot.js"),
  },
  {
    id: "letters",
    ...S.letters.card,
    wheel: { from: 2, to: 20, color: "#b8452f", name: "اسم حيوان نبات" },
    art: "games/letters/art.svg",
    host: () => import("./letters/host.js"),
    player: () => import("./letters/player.js"),
    bot: () => import("./letters/bot.js"),
    test: () => import("./letters/test.js"), // extra buttons for test.html
  },
  {
    id: "fahem",
    ...S.fahem.card,
    wheel: { from: 3, to: 8, color: "#7448c4" },
    art: "games/fahem/art.svg",
    host: () => import("./fahem/host.js"),
    player: () => import("./fahem/player.js"),
    bot: () => import("./fahem/bot.js"),
  },
  {
    id: "arena",
    ...S.arena.card,
    wheel: { from: 2, to: 10, color: "#2b55c4" },
    art: "games/arena/art.svg",
    host: () => import("./arena/host.js"),
    player: () => import("./arena/player.js"),
    bot: () => import("./arena/bot.js"),
    test: () => import("./arena/test.js"), // the judge's buttons for test.html
  },
  {
    id: "wires",
    ...S.wires.card,
    wheel: { from: 2, to: 5, color: "#c4620c" },
    art: "games/wires/art.svg",
    host: () => import("./wires/host.js"),
    player: () => import("./wires/player.js"),
    bot: () => import("./wires/bot.js"),
    test: () => import("./wires/test.js"), // the first hints for test.html
  },
  {
    id: "laundry",
    ...S.laundry.card,
    wheel: { from: 3, to: 12, color: "#1b5876" },
    art: "games/laundry/art.svg",
    host: () => import("./laundry/host.js"),
    player: () => import("./laundry/player.js"),
    bot: () => import("./laundry/bot.js"),
    test: () => import("./laundry/test.js"), // fills the gaps for test.html
  },
  {
    id: "forehead",
    ...S.forehead.card,
    wheel: { from: 2, to: 20, color: "#128a80", card: "#0f7168" },
    art: "games/forehead/art.svg",
    host: () => import("./forehead/host.js"),
    player: () => import("./forehead/player.js"),
    local: () => import("./forehead/local.js"),
    bot: () => import("./forehead/bot.js"),
  },
  {
    id: "tayar",
    far: true,
    ...S.tayar.card,
    wheel: { from: 4, to: 20, color: "#0d7f8f" },
    art: "games/tayar/art.svg",
    host: () => import("./tayar/host.js"),
    player: () => import("./tayar/player.js"),
    bot: () => import("./tayar/bot.js"),
    test: () => import("./tayar/test.js"), // answers for test.html
  },
  {
    id: "jiran",
    far: true,
    ...S.jiran.card,
    wheel: { from: 2, to: 20, color: "#66751f", card: "#59661b" },
    art: "games/jiran/art.svg",
    host: () => import("./jiran/host.js"),
    player: () => import("./jiran/player.js"),
    bot: () => import("./jiran/bot.js"),
    test: () => import("./jiran/test.js"), // answers for test.html
  },
  {
    id: "songs",
    friends: true,
    ...S.songs.card,
    art: "games/songs/art.svg",
    host: () => import("./songs/host.js"),
    player: () => import("./songs/player.js"),
    test: () => import("./songs/test.js"), // the DJ's buttons for test.html
  },
];

export default games.filter((game) => !game.friends || withFriends());
