import { yearlyMinor } from "../shared/dates";
import type { Subscription } from "../shared/types";

export const money = (minor: number, currency: string) =>
  new Intl.NumberFormat(undefined, { style: "currency", currency, currencyDisplay: "narrowSymbol" }).format(minor / 100);

export const shortDate = (d: string) =>
  new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

export const inDays = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

/** "43.00" or "43,00" to 4300; null if it isn't a price. */
export function parsePrice(text: string): number | null {
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : null;
}

export type Totals = [currency: string, minor: number][];

/** Sums per currency, biggest first. Currencies are never mixed. */
export function sumBy(items: Subscription[], value: (s: Subscription) => number): Totals {
  const totals = new Map<string, number>();
  for (const s of items) totals.set(s.currency, (totals.get(s.currency) ?? 0) + value(s));
  return [...totals].sort((a, b) => b[1] - a[1]);
}

export const showTotals = (totals: Totals) => (totals.length ? totals.map(([c, v]) => money(v, c)).join(" + ") : "–");
export const perYear = (s: Subscription) => yearlyMinor(s.priceMinor, s.cycle);
export const perMonth = (s: Subscription) => perYear(s) / 12;
