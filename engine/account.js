// The host's account on the big screen. A TV has no keyboard and no fingerprint reader, so nobody signs in here:
// the big screen shows a QR code, and the host lets it in from their phone. See hunt/src/accounts.js.
// While accounts are switched off there, nothing of this can be seen. Guests never need one.
import S from "../strings.js";
import { qrCode } from "./qr.js";
import { el, store, testNet } from "./ui.js";

const SERVICE = "https://party-hunt.sahra-games-hunt.workers.dev";
const SAVED = "party-account"; // {key, name}
const EVERY = 3000; // ms between two questions whether the phone has let us in

async function call(what, body) {
  const me = store.get(SAVED);
  const answer = await fetch(`${SERVICE}/api/account/${what}`, {
    method: body ? "POST" : "GET", body: body && JSON.stringify(body), headers: me ? { Authorization: `Bearer ${me.key}` } : {}, credentials: "omit",
  });
  if (answer.status === 401) { store.set(SAVED, null); throw new Error("out"); }
  if (!answer.ok) throw new Error(String(answer.status));
  return answer.json();
}

/** The way to the account, for the line of small links. Hidden until the service says that there are accounts. */
export function accountButton() {
  const button = el("button.link", { hidden: true, "data-tv": true, onclick: open });
  const show = () => { const me = store.get(SAVED); button.replaceChildren(...(me ? ["👤 ", el("bdi", me.name)] : [S.account.button])); };
  if (testNet) return button;
  show();
  call("config").then(async ({ on }) => {
    button.hidden = !on;
    if (on && store.get(SAVED)) {
      try { const { name } = await call("me"); store.set(SAVED, { ...store.get(SAVED), name }); } catch (e) { /* out, or no internet: then the name stays */ }
      show();
    }
  }).catch(() => { /* no service, no accounts */ });

  function open() {
    let timer = 0;
    const content = el("div");
    const box = el("dialog.account", { "data-tv": true, onclose: () => { clearTimeout(timer); box.remove(); show(); } },
      content, el("button", { onclick: () => box.close() }, S.common.back));
    const failed = () => content.replaceChildren(el("p", S.account.failed), el("button.go", { onclick: ask }, S.common.retry));

    async function ask() {
      content.replaceChildren(el("p", S.account.wait));
      try {
        const { link, secret, number } = await call("screen", {});
        content.replaceChildren(el("h3", S.account.scan), qrCode(`${SERVICE}/account#${link}`, S.account.scan), el("p.accountNumber", String(number)), el("p.note", S.account.number));
        const look = async () => {
          let now = { state: "wait" };
          try { now = await call("wait", { secret }); } catch (e) { /* asks again */ }
          if (!box.open) return;
          if (now.state === "gone") { ask(); return; }
          if (now.state === "in") { store.set(SAVED, { key: now.key, name: now.name }); signedIn(); return; }
          timer = setTimeout(look, EVERY);
        };
        timer = setTimeout(look, EVERY);
      } catch (e) { failed(); }
    }
    function signedIn() {
      content.replaceChildren(el("h3", S.account.hello, " ", el("bdi", store.get(SAVED).name)),
        el("button", { onclick: async () => { try { await call("out", {}); } catch (e) { /* forgotten here all the same */ } store.set(SAVED, null); box.close(); } }, S.account.out));
    }
    document.body.append(box);
    box.showModal();
    if (store.get(SAVED)) signedIn(); else ask();
  }
  return button;
}
