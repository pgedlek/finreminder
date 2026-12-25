import { daysBetween, isDate, nextPayment, paymentsBetween } from "../shared/dates";
import { CATEGORIES, CURRENCIES, CYCLES, type Subscription, type SubscriptionInput } from "../shared/types";
import type { Env } from "./env";

interface Row {
  id: string; name: string; category: string; price_minor: number; currency: string;
  cycle: Subscription["cycle"]; anchor_date: string; is_trial: number; remind_days: number;
  cancel_url: string; status: Subscription["status"]; cancelled_on: string | null;
}
interface ReminderRow { subscription_id: string; due_date: string; last_sent_on: string | null; response: "keep" | "cancel" | null }

export type WithReminder = Subscription & { lastSentOn: string | null; response: "keep" | "cancel" | null };

export async function listSubscriptions(env: Env, owner: string, today: string): Promise<WithReminder[]> {
  const [subs, reminders] = await Promise.all([
    env.DB.prepare("SELECT * FROM subscriptions WHERE owner_id = ?").bind(owner).all<Row>(),
    env.DB.prepare(
      "SELECT r.* FROM reminders r JOIN subscriptions s ON s.id = r.subscription_id WHERE s.owner_id = ? AND r.due_date >= ?",
    ).bind(owner, today).all<ReminderRow>(),
  ]);
  return subs.results
    .map((r) => {
      const next = nextPayment(r.anchor_date, r.cycle, today);
      const reminder = reminders.results.find((x) => x.subscription_id === r.id && x.due_date === next);
      return {
        id: r.id, name: r.name, category: r.category, priceMinor: r.price_minor, currency: r.currency,
        cycle: r.cycle, anchorDate: r.anchor_date, isTrial: r.is_trial === 1, remindDays: r.remind_days,
        cancelUrl: r.cancel_url, status: r.status, cancelledOn: r.cancelled_on,
        nextPayment: next,
        daysUntil: daysBetween(today, next),
        trialActive: r.is_trial === 1 && today <= r.anchor_date,
        awaitingAnswer: r.status === "active" && !!reminder?.last_sent_on && !reminder.response,
        savedMinor: r.cancelled_on ? r.price_minor * paymentsBetween(r.anchor_date, r.cycle, r.cancelled_on, today) : 0,
        lastSentOn: reminder?.last_sent_on ?? null,
        response: reminder?.response ?? null,
      };
    })
    .sort((a, b) => a.nextPayment.localeCompare(b.nextPayment) || a.name.localeCompare(b.name));
}

/** Returns a clean input, or a message saying what is wrong. */
export function parseInput(body: unknown): SubscriptionInput | string {
  if (!body || typeof body !== "object") return "Invalid data";
  const b = body as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim() : "";
  if (!name || name.length > 80) return "Enter a name (up to 80 characters)";
  if (!Number.isInteger(b.priceMinor) || (b.priceMinor as number) < 0 || (b.priceMinor as number) > 100_000_000) return "Enter a valid price";
  if (!(CATEGORIES as readonly unknown[]).includes(b.category)) return "Choose a category";
  if (!(CURRENCIES as readonly unknown[]).includes(b.currency)) return "Choose a currency";
  if (!(CYCLES as readonly unknown[]).includes(b.cycle)) return "Choose how often you pay";
  if (!isDate(b.anchorDate)) return "Enter a valid payment date";
  if (!Number.isInteger(b.remindDays) || (b.remindDays as number) < 0 || (b.remindDays as number) > 60) return "Reminder must be 0 to 60 days before";
  const cancelUrl = typeof b.cancelUrl === "string" ? b.cancelUrl.trim() : "";
  // Only web links: this becomes a clickable href.
  if (cancelUrl && (cancelUrl.length > 500 || !/^https?:\/\//i.test(cancelUrl) || !URL.canParse(cancelUrl))) return "Cancellation link must start with https://";
  return {
    name, cancelUrl, priceMinor: b.priceMinor as number, category: b.category as string, currency: b.currency as string,
    cycle: b.cycle as SubscriptionInput["cycle"], anchorDate: b.anchorDate, isTrial: b.isTrial === true, remindDays: b.remindDays as number,
  };
}
