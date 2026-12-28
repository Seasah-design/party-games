import test from "node:test";
import assert from "node:assert/strict";
import { SignJWT, generateKeyPair } from "jose";
import { googlePerson } from "./src/google.js";

test("a Google sign-in counts only if Google made it, for this site and this try", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256"), other = await generateKeyPair("RS256");
  const token = (claims = {}, key = privateKey, until = "5m") => new SignJWT({ nonce: "n1", given_name: "سارة", ...claims }).setProtectedHeader({ alg: "RS256" })
    .setIssuer(claims.iss || "https://accounts.google.com").setAudience(claims.aud || "us").setSubject("123").setIssuedAt().setExpirationTime(until).sign(key);
  assert.deepEqual(await googlePerson(await token(), "us", "n1", publicKey), { id: "123", name: "سارة" });
  for (const bad of [token({ aud: "them" }), token({ iss: "https://evil.example" }), token({ nonce: "n2" }), token({}, other.privateKey), token({}, privateKey, "-1m"), "x", undefined]) {
    await assert.rejects(googlePerson(await bad, "us", "n1", publicKey));
  }
  await assert.rejects(googlePerson(await token(), "", "n1", publicKey));
});
