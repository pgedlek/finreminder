import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { readBody } from "./body";
import type { Env } from "./env";

type Ctx = Context<{ Bindings: Env }>;
const COOKIE = "session";
const MAX_AGE = 180 * 86_400;
const WINDOW = 15 * 60_000;
const MAX_FAILURES = 10;

// Including the password means changing it signs every device out.
const signingKey = (env: Env) => `${env.SESSION_SECRET}:${env.APP_PASSWORD}`;
const configured = (env: Env) => (env.APP_PASSWORD?.length ?? 0) >= 12 && (env.SESSION_SECRET?.length ?? 0) >= 32;

async function samePassword(a: string, b: string): Promise<boolean> {
  const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  return x.reduce((diff, byte, i) => diff | (byte ^ y[i]), 0) === 0;
}

export async function login(c: Ctx) {
  if (!configured(c.env)) return c.json({ error: "The server password is not set up yet" }, 503);
  const ip = c.req.header("CF-Connecting-IP") ?? "local";
  const now = Date.now();
  await c.env.DB.prepare("DELETE FROM login_failures WHERE at < ?").bind(now - WINDOW).run();
  const failures = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM login_failures WHERE ip = ?").bind(ip).first<{ n: number }>();
  if (failures!.n >= MAX_FAILURES) return c.json({ error: "Too many attempts. Try again in 15 minutes." }, 429);

  const { password } = await readBody(c);
  if (typeof password !== "string" || !(await samePassword(password, c.env.APP_PASSWORD!))) {
    await c.env.DB.prepare("INSERT INTO login_failures (ip, at) VALUES (?, ?)").bind(ip, now).run();
    return c.json({ error: "Wrong password" }, 401);
  }
  await setSignedCookie(c, COOKIE, String(now + MAX_AGE * 1000), signingKey(c.env), {
    httpOnly: true, sameSite: "Strict", path: "/", maxAge: MAX_AGE, secure: new URL(c.req.url).protocol === "https:",
  });
  return c.json({ ok: true });
}

export function logout(c: Ctx) {
  deleteCookie(c, COOKIE, { path: "/" });
  return c.json({ ok: true });
}

export const requireLogin: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  const expires = configured(c.env) && (await getSignedCookie(c, signingKey(c.env), COOKIE));
  if (!expires || !(Number(expires) > Date.now())) return c.json({ error: "Please sign in" }, 401);
  await next();
};
