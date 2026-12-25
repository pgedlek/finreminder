// Creates .dev.vars with a random password and notification keys. Never overwrites it.
import { existsSync, writeFileSync } from "node:fs";
import { randomBytes, webcrypto } from "node:crypto";

if (existsSync(".dev.vars")) {
  console.log(".dev.vars already exists, nothing changed.");
} else {
  const pair = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicKey = Buffer.from(await webcrypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url");
  const { d } = await webcrypto.subtle.exportKey("jwk", pair.privateKey);
  writeFileSync(".dev.vars", [
    `APP_PASSWORD=${randomBytes(12).toString("base64url")}`,
    `SESSION_SECRET=${randomBytes(32).toString("base64url")}`,
    `VAPID_PUBLIC_KEY=${publicKey}`,
    `VAPID_PRIVATE_KEY=${d}`, "",
  ].join("\n"), { mode: 0o600 });
  console.log("Created .dev.vars. Your password is on its APP_PASSWORD line.");
}
