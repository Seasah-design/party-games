// Light or dark. Dark until someone chooses, because people play at night. Runs before anything is drawn, in every page,
// the ones of the secret game too. The dark colours are in style.css and in each game's own, under html.night.
//   night.on()         is it dark now?
//   night.set(on)      someone chose it on this device
//   night.follow(on)   the big screen has this: for a phone that did not choose for itself
// Each change gives the window a "night" event.
(() => {
  const KEY = "party-night", OWN = "party-night-own", root = document.documentElement;
  const get = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  const put = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: only until the page closes */ } };
  let dark = get(KEY) !== "0";
  function show() {
    root.classList.toggle("night", dark);
    const bar = document.querySelector("meta[name=theme-color]"), color = getComputedStyle(root).getPropertyValue("--bg").trim();
    if (bar && color) bar.content = color;
  }
  function change(on) {
    if (on === dark) return;
    dark = on;
    put(KEY, on ? "1" : "0");
    show();
    dispatchEvent(new Event("night"));
  }
  window.night = {
    on: () => dark,
    set(on) { put(OWN, "1"); change(on); },
    follow(on) { if (get(OWN) !== "1") change(on); },
    share(on) { put(OWN, "0"); change(on); }, // the leader chose it for everybody
  };
  addEventListener("storage", (e) => { if (e.key === KEY) { dark = e.newValue !== "0"; show(); } }); // the page inside or around this one
  addEventListener("load", show);
  show();
})();
