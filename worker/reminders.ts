import { todayIn } from "../shared/dates";
import { OWNER, type Env } from "./env";
import { notify, type Notification } from "./push";
import { listSubscriptions, type WithReminder } from "./subscriptions";

export function shouldRemind(s: WithReminder, today: string): boolean {
  if (s.status === "cancelled" || s.daysUntil > s.remindDays || s.lastSentOn === today) return false;
  // You said you'd cancel: nag daily until it's confirmed.
  if (s.status === "cancelling") return true;
  if (s.response) return false;
  // Once when the window opens, then again the day before if there was no answer.
  return !s.lastSentOn || s.daysUntil === 1;
}

export function reminderFor(s: WithReminder): Notification {
  const price = new Intl.NumberFormat("en-GB", { style: "currency", currency: s.currency, currencyDisplay: "narrowSymbol" }).format(s.priceMinor / 100);
  const when = s.daysUntil === 0 ? "today" : s.daysUntil === 1 ? "tomorrow" : `in ${s.daysUntil} days`;
  const what = s.trialActive ? `Free trial ends ${when}, then ${price}.` : `${price} renews ${when}.`;
  return {
    title: s.status === "cancelling" ? `Cancel ${s.name}?` : s.name,
    body: `${what} ${s.status === "cancelling" ? "You planned to cancel this." : "Still using it?"}`,
    url: `/?s=${s.id}`,
    tag: s.id,
  };
}

export async function runReminders(env: Env, now = new Date()): Promise<number> {
  const today = todayIn(env.TIMEZONE, now);
  let sent = 0;
  for (const s of await listSubscriptions(env, OWNER, today)) {
    if (!shouldRemind(s, today)) continue;
    // Recorded only once a device accepted it, so a failure is retried on the next run.
    if ((await notify(env, OWNER, reminderFor(s))) === 0) continue;
    await env.DB.prepare(
      "INSERT INTO reminders (subscription_id, due_date, last_sent_on) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET last_sent_on = excluded.last_sent_on",
    ).bind(s.id, s.nextPayment, today).run();
    sent++;
  }
  return sent;
}
