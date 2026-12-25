import { createECDH, createDecipheriv, hkdfSync, randomBytes, webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import type { D1Database } from "@cloudflare/workers-types";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { addDays, todayIn } from "../shared/dates";
import type { Env } from "../worker/env";
import { app } from "../worker/index";
import { runReminders } from "../worker/reminders";

// Real D1 engine in memory; only the outgoing push request is faked.
let env: Env;
let cookie = "";
let dispose: () => Promise<void>;
const phone = createECDH("prime256v1");
phone.generateKeys();
const auth = randomBytes(16);
let pushes: { url: string; message: { title: string; body: string; url: string } }[] = [];
let pushStatus = 201;

/** Decrypts a push the way a phone does (RFC 8291), so the encryption is really tested. */
function decrypt(body: Uint8Array) {
  const b = Buffer.from(body);
  const salt = b.subarray(0, 16), keyLength = b[20], server = b.subarray(21, 21 + keyLength), data = b.subarray(21 + keyLength);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), phone.getPublicKey(), server]);
  const ikm = Buffer.from(hkdfSync("sha256", phone.computeSecret(server), auth, info, 32));
  const key = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: aes128gcm\0", 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: nonce\0", 12));
  const d = createDecipheriv("aes-128-gcm", key, nonce);
  d.setAuthTag(data.subarray(-16));
  const plain = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]);
  return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString());
}

const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = { cookie }) =>
  app.request(`https://app.test/api${path}`, { method, headers: { ...headers, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }, env);
const list = async () => ((await (await call("GET", "/subscriptions")).json()) as any).subscriptions as any[];

const today = todayIn("Europe/Warsaw");
const at = (day: string) => new Date(`${day}T08:00:00Z`);
const netflix = (patch = {}) => ({ name: "Netflix", category: "Video", priceMinor: 4300, currency: "PLN", cycle: "monthly", anchorDate: addDays(today, 3), isTrial: false, remindDays: 3, cancelUrl: "https://www.netflix.com/cancelplan", ...patch });
const add = async (patch = {}) => ((await (await call("POST", "/subscriptions", netflix(patch))).json()) as any).id as string;
const enablePhone = () => call("POST", "/push/subscribe", { endpoint: "https://push.test/phone", keys: { p256dh: phone.getPublicKey("base64url"), auth: auth.toString("base64url") } });

beforeAll(async () => {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({ persist: false });
  dispose = proxy.dispose;
  const pair = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  env = {
    DB: proxy.env.DB, TIMEZONE: "Europe/Warsaw", APP_PASSWORD: "correct-horse-battery", SESSION_SECRET: "s".repeat(40),
    VAPID_PUBLIC_KEY: Buffer.from(await webcrypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url"),
    VAPID_PRIVATE_KEY: (await webcrypto.subtle.exportKey("jwk", pair.privateKey)).d!,
  };
  const sql = readFileSync("migrations/0001_init.sql", "utf8").replace(/--.*$/gm, "");
  await env.DB.batch(sql.split(";").filter((s) => s.trim()).map((s) => env.DB.prepare(s)));
});
afterAll(() => dispose());

beforeEach(async () => {
  await env.DB.batch(["reminders", "subscriptions", "push_subscriptions", "login_failures"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
  pushes = [];
  pushStatus = 201;
  vi.stubGlobal("fetch", async (url: string, init: { body: Uint8Array }) => {
    if (pushStatus === 201) pushes.push({ url, message: decrypt(init.body) });
    return new Response(null, { status: pushStatus });
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  const res = await call("POST", "/login", { password: "correct-horse-battery" }, {});
  cookie = res.headers.get("set-cookie")!.split(";")[0];
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test("nothing is readable without a valid session", async () => {
  for (const [m, p] of [["GET", "/subscriptions"], ["POST", "/subscriptions"], ["GET", "/push/key"], ["POST", "/push/test"], ["DELETE", "/subscriptions/x"]]) {
    expect((await call(m, p, m === "GET" ? undefined : {}, {})).status).toBe(401);
  }
  expect((await call("GET", "/subscriptions", undefined, { cookie: `session=${Date.now() + 1e9}.forged` })).status).toBe(401);
});

test("login fails closed without a configured password", async () => {
  const saved = env.APP_PASSWORD;
  env.APP_PASSWORD = undefined;
  expect((await call("POST", "/login", { password: "" }, {})).status).toBe(503);
  expect((await call("GET", "/subscriptions")).status).toBe(401);
  env.APP_PASSWORD = saved;
});

test("password guessing is blocked after 10 tries, per address", async () => {
  const from = (ip: string, password: string) => call("POST", "/login", { password }, { "CF-Connecting-IP": ip });
  for (let i = 0; i < 10; i++) expect((await from("1.1.1.1", "wrong")).status).toBe(401);
  expect((await from("1.1.1.1", "correct-horse-battery")).status).toBe(429);
  expect((await from("2.2.2.2", "correct-horse-battery")).status).toBe(200);
});

test("create, edit and delete", async () => {
  const id = await add();
  expect((await call("PUT", `/subscriptions/${id}`, netflix({ priceMinor: 4900 }))).status).toBe(200);
  expect(await list()).toMatchObject([{ id, priceMinor: 4900, daysUntil: 3, status: "active" }]);
  expect((await call("DELETE", `/subscriptions/${id}`)).status).toBe(200);
  expect(await list()).toEqual([]);
  expect((await call("DELETE", `/subscriptions/${id}`)).status).toBe(404);
});

test("rejects bad input, including script links", async () => {
  for (const patch of [{ cancelUrl: "javascript:alert(1)" }, { priceMinor: 1.5 }, { priceMinor: -1 }, { anchorDate: "2026-02-30" }, { cycle: "daily" }, { name: " " }, { remindDays: 99 }]) {
    expect((await call("POST", "/subscriptions", netflix(patch))).status).toBe(400);
  }
});

test("reminds when the window opens, once a day, and again the day before", async () => {
  await enablePhone();
  const id = await add({ anchorDate: addDays(today, 5) });
  expect(await runReminders(env, at(today))).toBe(0);
  expect(await runReminders(env, at(addDays(today, 2)))).toBe(1);
  expect(await runReminders(env, at(addDays(today, 2)))).toBe(0);
  expect(await runReminders(env, at(addDays(today, 3)))).toBe(0);
  expect(await runReminders(env, at(addDays(today, 4)))).toBe(1);
  expect(await runReminders(env, at(addDays(today, 5)))).toBe(0);
  expect(pushes.map((p) => p.message)).toMatchObject([
    { title: "Netflix", body: expect.stringMatching(/43\.00 renews in 3 days\. Still using it\?/), url: `/?s=${id}` },
    { body: expect.stringContaining("renews tomorrow") },
  ]);
});

test("a failed push is retried, and a dead device is forgotten", async () => {
  await enablePhone();
  await add();
  pushStatus = 500;
  expect(await runReminders(env, at(today))).toBe(0);
  pushStatus = 201;
  expect(await runReminders(env, at(today))).toBe(1);
  pushStatus = 410;
  expect((await call("POST", "/push/test")).status).toBe(502);
  expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM push_subscriptions").first<{ n: number }>())!.n).toBe(0);
});

test("keep silences this payment but not the next one", async () => {
  await enablePhone();
  const id = await add();
  await runReminders(env, at(today));
  expect((await list())[0].awaitingAnswer).toBe(true);
  await call("POST", `/subscriptions/${id}/answer`, { answer: "keep" });
  expect((await list())[0].awaitingAnswer).toBe(false);
  expect(await runReminders(env, at(addDays(today, 2)))).toBe(0);
  expect(await runReminders(env, at(addDays((await list())[0].nextPayment, 30)))).toBe(1);
});

test("cancelling nags daily until confirmed, then counts savings", async () => {
  await enablePhone();
  const id = await add();
  await call("POST", `/subscriptions/${id}/answer`, { answer: "cancel" });
  expect(await runReminders(env, at(today))).toBe(1);
  expect(await runReminders(env, at(addDays(today, 1)))).toBe(1);
  expect(pushes[0].message.title).toBe("Cancel Netflix?");
  await call("POST", `/subscriptions/${id}/answer`, { answer: "cancelled" });
  expect(await runReminders(env, at(addDays(today, 2)))).toBe(0);
  expect((await list())[0]).toMatchObject({ status: "cancelled", cancelledOn: today, savedMinor: 0 });
  await env.DB.prepare("UPDATE subscriptions SET anchor_date = ?, cancelled_on = ?, cycle = 'weekly'").bind(addDays(today, -20), addDays(today, -20)).run();
  expect((await list())[0].savedMinor).toBe(8600);
});

test("trial reminders say when it ends and what it will cost", async () => {
  await enablePhone();
  await add({ isTrial: true });
  await runReminders(env, at(today));
  expect(pushes[0].message.body).toMatch(/Free trial ends in 3 days, then .*43\.00\./);
});
