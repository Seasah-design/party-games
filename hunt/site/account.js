// The host's account, on their phone: signing in, and letting a big screen in (account#<link>, from its QR code).
// See ../src/accounts.js.
import { ask, el } from "./common.js";

const S = {
  title: "حساب المضيف",
  why: "الحساب لمن يفتح الغرفة فقط. الضيوف يلعبون بلا حساب.",
  off: "الحسابات غير متاحة بعد.",
  use: "دخول بالبصمة أو الوجه",
  first: "أول مرة؟",
  name: "اسمك",
  make: "حساب جديد بالبصمة",
  noPasskey: "البصمة لا تعمل في هذا المتصفح. افتح الصفحة في Chrome أو Safari.",
  hello: "أهلًا",
  screen: "هل هذا الرقم على شاشتك؟",
  allow: "نعم، أدخل الشاشة",
  allowed: "تم! شاشتك دخلت إلى حسابك.",
  first1: "ادخل، ثم أدخل شاشتك.",
  addPasskey: "إضافة البصمة",
  addGoogle: "أضف Google، حتى لا يضيع حسابك إذا ضاع هاتفك:",
  out: "خروج",
  remove: "حذف الحساب",
  sure: "نحذف الحساب نهائيًا؟",
  what: "ماذا نحفظ؟",
  kept: "اسمك، ومفتاح الدخول الذي يصنعه هاتفك، ورقم حسابك عند Google إذا دخلت به. لا نحفظ بصمتك ولا بريدك ولا كلمة سر. حذف الحساب يمسح كل شيء.",
  errors: {
    name: "اكتب اسمك.", again: "لم ينجح الدخول. جرّب مرة ثانية.", unknown: "لا يوجد حساب بهذه البصمة. اعمل حسابًا جديدًا.",
    taken: "حساب Google هذا مرتبط بحساب آخر.", gone: "انتهت صلاحية الرمز. امسح الرمز من الشاشة مرة ثانية.",
    out: "ادخل من جديد.", "too fast": "محاولات كثيرة. انتظر دقيقة.", net: "لا يوجد اتصال. جرّب مرة ثانية.",
  },
};

const link = /^#[a-f0-9]{24}$/.test(location.hash) ? location.hash.slice(1) : "";
const main = el("main"), error = el("p.err", { role: "alert" });
document.getElementById("app").append(el("div.phone", el("header.top", el("h2", S.title)), main, error));
window.addEventListener("hashchange", () => location.reload()); // another QR code in the same tab

async function call(what, body) {
  let answer;
  try {
    answer = await fetch(`/api/account/${what}`, body ? { method: "POST", body: JSON.stringify(body) } : {});
  } catch (e) { throw new Error("net"); }
  const data = await answer.json().catch(() => ({}));
  if (!answer.ok) throw new Error(data.error || "again");
  return data;
}

// ---------- passkeys: bytes go over the line as base64url ----------
const bytes = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const text = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const ids = (list) => (list || []).map((c) => ({ ...c, type: "public-key", id: bytes(c.id) }));
const plain = ({ id, type, response }, fields) => ({ id, rawId: id, type, clientExtensionResults: {}, response: Object.fromEntries(fields.filter((f) => response[f]).map((f) => [f, text(response[f])])) });

async function makePasskey(name) {
  const { id, options: o } = await call("passkey/new", { name });
  const made = await navigator.credentials.create({ publicKey: { ...o, challenge: bytes(o.challenge), user: { ...o.user, id: bytes(o.user.id) }, excludeCredentials: ids(o.excludeCredentials) } });
  return call("passkey/made", { id, response: plain(made, ["clientDataJSON", "attestationObject"]) });
}
async function usePasskey() {
  const { id, options: o } = await call("passkey/ask", {});
  const used = await navigator.credentials.get({ publicKey: { ...o, challenge: bytes(o.challenge), allowCredentials: ids(o.allowCredentials) } });
  return call("passkey/use", { id, response: plain(used, ["clientDataJSON", "authenticatorData", "signature", "userHandle"]) });
}

// ---------- Google ----------
let google = ""; // our number at Google; empty: not set up
let script = null;
async function googleButton() {
  const place = el("div.googleButton");
  try {
    script = script || new Promise((resolve, reject) => {
      const s = el("script", { src: "https://accounts.google.com/gsi/client?hl=ar", onload: resolve, onerror: reject });
      document.head.append(s);
    });
    const [{ id, nonce }] = await Promise.all([call("nonce", {}), script]);
    window.google.accounts.id.initialize({ client_id: google, nonce, callback: ({ credential }) => run(() => call("google", { id, credential })) });
    window.google.accounts.id.renderButton(place, { theme: "filled_blue", size: "large", shape: "pill", text: "continue_with", locale: "ar", width: 280 });
  } catch (e) { script = null; }
  return place;
}

// ---------- the page ----------
/** Does one thing that ends signed in, and shows what is wrong otherwise. */
async function run(what) {
  error.textContent = "";
  try { await signedIn(await what()); } catch (e) {
    if (e.name === "NotAllowedError") return; // closed the window of the phone
    error.textContent = S.errors[e.message] || S.errors.again;
    if (e.message === "out") await signedOut();
  }
}

async function signedOut() {
  const name = el("input", { id: "name", maxLength: 30, autocomplete: "given-name", enterKeyHint: "go" });
  main.replaceChildren(...[
    el("p.lead", link ? S.first1 : S.why),
    google && await googleButton(),
    window.PublicKeyCredential ? el("button.go.huge.wide", { onclick: () => run(usePasskey) }, S.use) : el("p.note", S.noPasskey),
    window.PublicKeyCredential && el("form.panel", {
      noValidate: true, onsubmit: (e) => {
        e.preventDefault();
        if (!name.value.trim()) { error.textContent = S.errors.name; name.focus(); return; }
        run(() => makePasskey(name.value));
      },
    }, el("h3", S.first), el("label", { htmlFor: "name" }, S.name), name, el("button.wide", S.make)),
    kept(),
  ].filter(Boolean));
}

const kept = () => el("details", el("summary", S.what), el("p.note", S.kept));

let done = false; // the screen is in
async function signedIn(me) {
  let screen = null;
  if (link && !done) {
    try {
      const { number } = await call(`number?link=${link}`);
      screen = el("div.panel.result", el("p.lead", S.screen), el("p.number", String(number)),
        el("button.go.huge.wide", { onclick: () => run(async () => { await call("allow", { link }); done = true; return me; }) }, S.allow));
    } catch (e) { error.textContent = S.errors[e.message] || S.errors.again; }
  }
  main.replaceChildren(...[
    el("h3", S.hello, " ", el("bdi", me.name)),
    screen,
    done && el("p.lead", { role: "status" }, S.allowed),
    !me.google && google && !screen && el("div.panel", el("p", S.addGoogle), await googleButton()),
    !me.passkey && !screen && window.PublicKeyCredential && el("button.wide", { onclick: () => run(() => makePasskey("")) }, S.addPasskey),
    !screen && el("button.wide", { onclick: () => leave("out") }, S.out),
    !screen && el("button.quiet.wide", { onclick: async () => { if (await ask(S.sure)) leave("delete"); } }, S.remove),
    kept(),
  ].filter(Boolean));
}

async function leave(how) {
  error.textContent = "";
  try { await call(how, {}); await signedOut(); } catch (e) { error.textContent = S.errors[e.message] || S.errors.again; }
}

try {
  const config = await call("config");
  google = config.google;
  if (!config.on) main.append(el("p.lead", S.off));
  else {
    const me = await call("me").catch((e) => { if (e.message === "out") return null; throw e; });
    if (me) await signedIn(me); else await signedOut();
  }
} catch (e) { error.textContent = S.errors[e.message] || S.errors.again; }
