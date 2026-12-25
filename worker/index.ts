import { Hono } from "hono";
import { todayIn } from "../shared/dates";
import type { Answer } from "../shared/types";
import { login, logout, requireLogin } from "./auth";
import { readBody } from "./body";
import { OWNER, type Env } from "./env";
import { notify } from "./push";
import { runReminders } from "./reminders";
import { listSubscriptions, parseInput } from "./subscriptions";

export const app = new Hono<{ Bindings: Env }>().basePath("/api");

app.onError((error, c) => {
  console.error(error);
  return c.json({ error: "Something went wrong" }, 500);
});
app.notFound((c) => c.json({ error: "Not found" }, 404));

app.post("/login", login);
app.post("/logout", logout);
app.use("*", requireLogin);

app.get("/subscriptions", async (c) => {
  const today = todayIn(c.env.TIMEZONE);
  return c.json({ today, subscriptions: await listSubscriptions(c.env, OWNER, today) });
});

app.post("/subscriptions", async (c) => {
  const s = parseInput(await readBody(c));
  if (typeof s === "string") return c.json({ error: s }, 400);
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO subscriptions (id, owner_id, name, category, price_minor, currency, cycle, anchor_date, is_trial, remind_days, cancel_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, OWNER, s.name, s.category, s.priceMinor, s.currency, s.cycle, s.anchorDate, s.isTrial ? 1 : 0, s.remindDays, s.cancelUrl).run();
  return c.json({ id }, 201);
});

app.put("/subscriptions/:id", async (c) => {
  const s = parseInput(await readBody(c));
  if (typeof s === "string") return c.json({ error: s }, 400);
  const res = await c.env.DB.prepare(
    `UPDATE subscriptions SET name = ?, category = ?, price_minor = ?, currency = ?, cycle = ?, anchor_date = ?, is_trial = ?, remind_days = ?, cancel_url = ?
     WHERE id = ? AND owner_id = ?`,
  ).bind(s.name, s.category, s.priceMinor, s.currency, s.cycle, s.anchorDate, s.isTrial ? 1 : 0, s.remindDays, s.cancelUrl, c.req.param("id"), OWNER).run();
  return res.meta.changes ? c.json({ ok: true }) : c.notFound();
});

app.delete("/subscriptions/:id", async (c) => {
  const res = await c.env.DB.prepare("DELETE FROM subscriptions WHERE id = ? AND owner_id = ?").bind(c.req.param("id"), OWNER).run();
  return res.meta.changes ? c.json({ ok: true }) : c.notFound();
});

app.post("/subscriptions/:id/answer", async (c) => {
  const answer = (await readBody(c)).answer as Answer;
  const today = todayIn(c.env.TIMEZONE);
  const s = (await listSubscriptions(c.env, OWNER, today)).find((x) => x.id === c.req.param("id"));
  if (!s) return c.notFound();
  const setStatus = (status: string, cancelledOn: string | null) =>
    c.env.DB.prepare("UPDATE subscriptions SET status = ?, cancelled_on = ? WHERE id = ? AND owner_id = ?").bind(status, cancelledOn, s.id, OWNER);
  const respond = (response: "keep" | "cancel") =>
    c.env.DB.prepare("INSERT INTO reminders (subscription_id, due_date, response) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET response = excluded.response")
      .bind(s.id, s.nextPayment, response);

  if (answer === "keep") await c.env.DB.batch([respond("keep"), setStatus("active", null)]);
  else if (answer === "cancel") await c.env.DB.batch([respond("cancel"), setStatus("cancelling", null)]);
  else if (answer === "cancelled") await setStatus("cancelled", s.cancelledOn ?? today).run();
  else if (answer === "reactivate") {
    await c.env.DB.batch([setStatus("active", null), c.env.DB.prepare("DELETE FROM reminders WHERE subscription_id = ?").bind(s.id)]);
  } else return c.json({ error: "Unknown answer" }, 400);
  return c.json({ ok: true });
});

app.get("/push/key", (c) => c.json({ key: c.env.VAPID_PUBLIC_KEY ?? null }));

app.post("/push/subscribe", async (c) => {
  const body = await readBody(c);
  const endpoint = body.endpoint;
  const keys = body.keys as Record<string, unknown> | undefined;
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://") || typeof keys?.p256dh !== "string" || typeof keys?.auth !== "string") {
    return c.json({ error: "Invalid push subscription" }, 400);
  }
  // Push services want a contact for the sender; the app's own address does the job.
  const { protocol, origin } = new URL(c.req.url);
  await c.env.DB.prepare("INSERT OR REPLACE INTO push_subscriptions (endpoint, owner_id, p256dh, auth, origin) VALUES (?, ?, ?, ?, ?)")
    .bind(endpoint, OWNER, keys.p256dh, keys.auth, protocol === "https:" ? origin : "https://example.com").run();
  return c.json({ ok: true });
});

app.post("/push/unsubscribe", async (c) => {
  const endpoint = (await readBody(c)).endpoint;
  await c.env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ? AND owner_id = ?").bind(String(endpoint), OWNER).run();
  return c.json({ ok: true });
});

app.post("/push/test", async (c) => {
  const sent = await notify(c.env, OWNER, { title: "Finreminder", body: "Notifications work on this phone.", url: "/", tag: "test" });
  return sent ? c.json({ sent }) : c.json({ error: "No device accepted the notification. Turn notifications off and on again." }, 502);
});

export default {
  fetch: app.fetch,
  async scheduled(_event: unknown, env: Env) {
    console.log(`Reminders sent: ${await runReminders(env)}`);
  },
};
