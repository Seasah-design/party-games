// How the phone is held, from its own sensor. Only numbers, no screen.
//
// The browser gives angles. What matters here is where "up" is, seen from the phone: x to its right, y to its
// top, z out of its screen. On a forehead the screen looks at the others, so z is about 0. Nodding turns the
// screen to the floor (z below 0), looking up turns it to the ceiling (z above 0). Unlike the angles, this
// doesn't jump when the phone is upright, and it is the same on Android and iPhone.
const RAD = Math.PI / 180;
const FAR = 0.6, BACK = 0.35; // 37 degrees counts, and then it has to come back to within 20

export function upFrom({ beta, gamma }) {
  if (beta == null || gamma == null) return null; // a computer
  const b = beta * RAD, g = gamma * RAD;
  return { x: -Math.cos(b) * Math.sin(g), y: Math.sin(b), z: Math.cos(b) * Math.cos(g) };
}

/** Turns positions into nods: feed it every `up`, it answers "down", "up" or null. It starts once the phone is upright. */
export function nods() {
  let ready = false;
  return (up) => {
    if (Math.abs(up.z) < BACK) { ready = true; return null; }
    if (!ready || Math.abs(up.z) < FAR) return null;
    ready = false;
    return up.z < 0 ? "down" : "up";
  };
}

/** iPhones ask the person first, and only after a tap: call this from one. */
export async function allowTilt() {
  try {
    const { requestPermission } = window.DeviceOrientationEvent || {};
    if (typeof requestPermission === "function") await window.DeviceOrientationEvent.requestPermission();
  } catch (e) { /* no sensor: the buttons work too */ }
}
