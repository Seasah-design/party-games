import { jwtVerify } from "jose";

/** Who signed in, from what Google's button gave the page: {id, name}. Throws if Google didn't make it for us, just now. */
export async function googlePerson(credential, clientId, nonce, keys) {
  if (!clientId) throw new Error("Google is not set up");
  const { payload } = await jwtVerify(String(credential), keys, {
    issuer: ["https://accounts.google.com", "accounts.google.com"], audience: clientId, algorithms: ["RS256"], requiredClaims: ["sub", "exp"],
  });
  if (!nonce || payload.nonce !== nonce) throw new Error("another sign-in");
  return { id: payload.sub, name: payload.given_name || payload.name || "" };
}
