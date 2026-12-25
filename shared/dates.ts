import type { Cycle } from "./types";

// Dates are plain YYYY-MM-DD strings, so they compare correctly as text and
// daylight saving can never shift them.
const DAY = 86_400_000;
const MONTHS: Partial<Record<Cycle, number>> = { monthly: 1, quarterly: 3, yearly: 12 };
const PER_YEAR: Record<Cycle, number> = { weekly: 52, monthly: 12, quarterly: 4, yearly: 1 };

const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

export function isDate(value: unknown): value is string {
  return typeof value === "string" && /^20\d\d-\d\d-\d\d$/.test(value) && !Number.isNaN(ms(value)) && iso(ms(value)) === value;
}

export const daysBetween = (from: string, to: string) => Math.round((ms(to) - ms(from)) / DAY);
export const addDays = (d: string, n: number) => iso(ms(d) + n * DAY);

export function todayIn(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** The k-th payment after the anchor. The 31st becomes the last day of shorter months. */
export function occurrence(anchor: string, cycle: Cycle, k: number): string {
  const step = MONTHS[cycle];
  if (!step) return addDays(anchor, 7 * k);
  const [y, m, d] = anchor.split("-").map(Number);
  const month = m - 1 + step * k;
  const lastDay = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
  return iso(Date.UTC(y, month, Math.min(d, lastDay)));
}

/** Index of the first payment on or after `date` (0 if the anchor is still ahead). */
function indexOnOrAfter(anchor: string, cycle: Cycle, date: string): number {
  if (anchor >= date) return 0;
  const cycleDays = MONTHS[cycle] ? MONTHS[cycle]! * 31 : 7;
  let k = Math.floor(daysBetween(anchor, date) / cycleDays);
  while (occurrence(anchor, cycle, k) < date) k++;
  return k;
}

export const nextPayment = (anchor: string, cycle: Cycle, today: string) =>
  occurrence(anchor, cycle, indexOnOrAfter(anchor, cycle, today));

/** Number of payments after `from`, up to and including `to`. */
export const paymentsBetween = (anchor: string, cycle: Cycle, from: string, to: string) =>
  Math.max(0, indexOnOrAfter(anchor, cycle, addDays(to, 1)) - indexOnOrAfter(anchor, cycle, addDays(from, 1)));

export const yearlyMinor = (priceMinor: number, cycle: Cycle) => priceMinor * PER_YEAR[cycle];
