// The faces of players in another place, on the big screen. Only a picture: they talk in an ordinary call.
//
// The video goes straight from the phone to the big screen (WebRTC), and is never recorded or saved. The two find each other
// over the line that the game already has. Where the network lets no video through, small still pictures
// go over that same line instead, two each second; the relay (net.js) can carry those.
//
//   phone -> big screen   face {a: "sdp" or "pic", k: attempt, i, n: part i of n, s: text}   face {a: "off"}
//   big screen -> phone   face {k, sdp: the answer}   face {full: true}
import S from "../strings.js";
import { STUN } from "./net.js";
import { el } from "./ui.js";

const PART = 1500;         // characters: a phone's message may have 2000 (net.js)
const MAX_PARTS = 14;
const PATIENCE = 7000;     // ms without video before the still pictures start
const GATHER = 1500;       // ms to look for ways to connect
const PICTURE = 120, EVERY = 500; // pixels, ms
const BITRATE = 250000;
const MAX_FACES = 6;
const GROWN = 5000;        // ms that a face stays big
const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const query = new URLSearchParams(location.search);
const STILLS = query.has("stills"); // play.html?stills: only still pictures, for testing them

/** Not for everybody yet: host.html?faces. */
export const wanted = () => query.has("faces");

const newPeer = () => new RTCPeerConnection({ iceServers: STUN });

/** Everything needed to connect goes into one text, so wait for it a moment. */
async function described(pc, description) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== "complete") {
    await new Promise((resolve) => {
      setTimeout(resolve, GATHER);
      pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") resolve(); });
    });
  }
  return pc.localDescription.sdp;
}

// ---------- phone ----------

/**
 * The camera of this phone. send(message) returns false without a connection. changed() runs when it goes on or off.
 * Returns {view: a button with the own face, that switches it off, on(), start(), stop(), connect(): after a new connection, take(message), problem()}
 */
export function createCamera(send, changed) {
  let wants = false, stream = null, pc = null, k = 0, timer = 0, pictures = 0, problem = "", asking = 0;
  const video = el("video", { muted: true, autoplay: true, playsInline: true });
  const view = el("button.myFace", { hidden: true, "aria-label": S.face.off, title: S.face.off, onclick: () => stop() }, video);
  const canvas = el("canvas", { width: PICTURE, height: PICTURE });

  function parts(a, text) {
    const n = Math.ceil(text.length / PART);
    for (let i = 0; i < n; i++) if (send({ t: "face", a, k, i, n, s: text.slice(i * PART, (i + 1) * PART) }) === false) return;
  }

  function still() {
    const { videoWidth: w, videoHeight: h } = video, side = Math.min(w, h);
    if (!side) return;
    canvas.getContext("2d").drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, PICTURE, PICTURE);
    parts("pic", canvas.toDataURL("image/jpeg", 0.5));
  }
  const stills = (on) => { clearInterval(pictures); pictures = on ? setInterval(still, EVERY) : 0; };

  function hangUp() {
    clearTimeout(timer);
    stills(false);
    if (pc) pc.close();
    pc = null;
  }

  async function connect() {
    if (!stream) return;
    hangUp();
    k++;
    if (STILLS || !window.RTCPeerConnection) { stills(true); return; }
    const mine = pc = newPeer(), here = () => pc === mine;
    timer = setTimeout(() => { if (here()) stills(true); }, PATIENCE);
    mine.onconnectionstatechange = () => {
      if (!here()) return;
      if (mine.connectionState === "connected") { clearTimeout(timer); stills(false); }
      if (mine.connectionState === "failed" || mine.connectionState === "disconnected") stills(true); // it may still come back
    };
    try {
      const sender = mine.addTrack(stream.getVideoTracks()[0], stream);
      const sdp = await described(mine, await mine.createOffer());
      if (!here()) return;
      parts("sdp", sdp);
      const settings = sender.getParameters();
      if (settings.encodings && settings.encodings.length) { settings.encodings[0].maxBitrate = BITRATE; sender.setParameters(settings).catch(() => {}); }
    } catch (e) { if (here()) stills(true); }
  }

  async function open() {
    const turn = ++asking;
    let found = null;
    try {
      found = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 320 }, height: { ideal: 320 }, frameRate: { ideal: 15, max: 20 } } });
    } catch (e) { if (turn === asking) { wants = false; problem = S.face.refused; } }
    if (turn !== asking || !wants) { if (found) found.getTracks().forEach((t) => t.stop()); changed(); return; }
    stream = found;
    stream.getVideoTracks()[0].onended = () => stop(); // another app took the camera
    video.srcObject = stream;
    video.play().catch(() => {});
    view.hidden = false;
    changed();
    connect();
  }

  function shut() {
    asking++;
    hangUp();
    if (stream) stream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    stream = video.srcObject = null;
    view.hidden = true;
    send({ t: "face", a: "off" });
  }

  function start() { if (!wants) { wants = true; problem = ""; open(); } }
  function stop() { if (wants) { wants = false; shut(); changed(); } }
  // Nobody is filmed while the page is not on the screen.
  document.addEventListener("visibilitychange", () => { if (wants) { if (document.visibilityState === "visible") { if (!stream) open(); } else shut(); } });

  return {
    view, start, stop, connect,
    on: () => wants,
    problem: () => problem,
    take(m) {
      if (m.full) { stop(); problem = S.face.full; changed(); } else if (pc && m.k === k && typeof m.sdp === "string") pc.setRemoteDescription({ type: "answer", sdp: m.sdp }).catch(() => {});
    },
  };
}

// ---------- big screen ----------

/** Returns {node: goes in the header, take(id, name, message, answer), keep(ids that may stay), grow(ids, or null for everybody)} */
export function createFaces() {
  const faces = new Map(); // id -> {node, video, picture, pc, k, got: {a: {k, parts}}, timer}
  const node = el("div.faces", { "data-tv": true });

  function faceOf(id, name) {
    let f = faces.get(id);
    if (!f) {
      const video = el("video", { muted: true, autoplay: true, playsInline: true, hidden: true }), picture = el("img", { alt: "", hidden: true });
      f = { video, picture, pc: null, got: {}, timer: 0, node: el("figure.face", { hidden: true }, el("div", video, picture), el("figcaption", el("bdi", name))) };
      faces.set(id, f);
      node.append(f.node);
    }
    return f;
  }

  function drop(id) {
    const f = faces.get(id);
    if (!f) return;
    clearTimeout(f.timer);
    if (f.pc) f.pc.close();
    f.node.remove();
    faces.delete(id);
  }

  function show(f, video) {
    f.video.hidden = !video;
    f.picture.hidden = video;
    f.node.hidden = false;
  }

  async function connect(f, k, sdp, answer) {
    if (f.pc) f.pc.close();
    const pc = f.pc = newPeer();
    pc.ontrack = ({ track }) => {
      f.video.srcObject = new MediaStream([track]);
      f.video.onplaying = () => { if (f.pc === pc) show(f, true); };
      f.video.play().catch(() => {});
    };
    try {
      await pc.setRemoteDescription({ type: "offer", sdp });
      const mine = await described(pc, await pc.createAnswer());
      if (f.pc === pc) answer({ t: "face", k, sdp: mine });
    } catch (e) { /* still pictures come by themselves */ }
  }

  /** A message from a phone: check everything in it. */
  function take(id, name, m, answer) {
    if (m.a === "off") { drop(id); return; }
    const { a, k, i, n, s } = m;
    if (!["sdp", "pic"].includes(a) || ![k, i, n].every(Number.isInteger) || n < 1 || n > MAX_PARTS || i < 0 || i >= n || typeof s !== "string") return;
    if (!faces.has(id) && faces.size >= MAX_FACES) { answer({ t: "face", full: true }); return; }
    const f = faceOf(id, name);
    if (i === 0) f.got[a] = { k, parts: [] };
    const got = f.got[a];
    if (!got || got.k !== k || got.parts.length !== i) return;
    got.parts.push(s);
    if (i < n - 1) return;
    const text = got.parts.join("");
    delete f.got[a];
    if (a === "sdp") connect(f, k, text, answer);
    else if (JPEG.test(text)) { f.picture.src = text; show(f, false); }
  }

  function grow(ids) {
    for (const [id, f] of faces) {
      if (ids && !ids.includes(id)) continue;
      clearTimeout(f.timer);
      f.node.classList.add("big");
      f.timer = setTimeout(() => f.node.classList.remove("big"), GROWN);
    }
  }

  return { node, take, grow, keep: (ids) => { for (const id of [...faces.keys()]) if (!ids.includes(id)) drop(id); } };
}
