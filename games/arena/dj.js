// الساحة - the song player on the judge's phone (the category زمن الأغاني).
//
// The songs play in YouTube's own player, in full view on the phone of the judge, who is
// the DJ: YouTube doesn't allow hiding or covering a player, and its title gives the
// answer away, so it can't be on the big screen. The others hear it from the phone.
// The player stays on the page from one song to the next: a phone only lets a page
// start sound by itself after a tap, and a new player would need a new tap every time.
import { el } from "../../engine/ui.js";

const API = "https://www.youtube.com/iframe_api";
const PLAYING = 1;
let loading = null;

/** Loads YouTube's script once. After a failure, the next call tries again. */
function youtube() {
  loading = loading || new Promise((resolve, reject) => {
    if (window.YT && window.YT.Player) { resolve(window.YT); return; }
    const fail = () => { loading = null; reject(new Error("youtube")); };
    const timer = setTimeout(fail, 12000);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); resolve(window.YT); };
    document.head.append(el("script", { src: API, onerror: () => { clearTimeout(timer); fail(); } }));
  });
  return loading;
}

/**
 * One player. report("play" | "wait" | "bad") is called when the song is heard, when it
 * stops (a pause, loading, an advert), and when none of the song's videos work.
 * Put `node` on the page before calling show().
 */
export function makeDj(report) {
  const spot = el("div");
  const node = el("div.arTube", spot);
  let player = null, ready = false, making = false;
  let song = null, video = 0, last = -1, moved = 0, dead = false;

  const load = () => player.loadVideoById({ videoId: song.ids[video], startSeconds: song.start });

  /** This video doesn't work (removed, or its owner doesn't allow it on other sites): the song's next one. */
  function next() {
    if (!song || dead) return;
    video++;
    if (video < song.ids.length) load();
    else { dead = true; report("bad"); }
  }

  async function make() {
    if (making || player) return;
    making = true;
    try {
      const YT = await youtube();
      if (!node.isConnected) { making = false; return; }
      player = new YT.Player(spot, {
        width: "100%", height: "100%", host: "https://www.youtube-nocookie.com",
        videoId: song.ids[0],
        playerVars: { autoplay: 1, playsinline: 1, rel: 0, start: song.start, origin: location.origin },
        events: {
          onReady: () => { ready = true; if (song.s !== made) load(); },
          onError: next,
        },
      });
    } catch (e) {
      making = false;
      dead = true;
      report("bad");
    }
  }
  let made = null; // the song the player was made with

  return {
    node,
    show(s) {
      if (song && song.s === s.s) return;
      song = s;
      video = 0; last = -1; moved = 0; dead = false;
      if (ready) load();
      else if (!player) { made = s.s; make(); }
    },
    /** Is the song heard now? The time in the song has to move: it stands still during an advert or while loading. */
    heard() {
      if (!ready || dead) return false;
      const at = player.getCurrentTime() || 0;
      if (player.getPlayerState() !== PLAYING) { last = at; moved = 0; return false; }
      if (at !== last) moved = Date.now();
      last = at;
      return at > 0 && Date.now() - moved < 1200;
    },
    pause() { if (ready) player.pauseVideo(); },
    resume() { if (ready) player.playVideo(); },
    skip(seconds) { if (ready) player.seekTo((player.getCurrentTime() || 0) + seconds, true); },
  };
}
