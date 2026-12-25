export const CYCLES = ["weekly", "monthly", "quarterly", "yearly"] as const;
export type Cycle = (typeof CYCLES)[number];

export const CATEGORIES = ["Video", "Music", "Shopping", "Software", "Cloud", "Games", "News", "Fitness", "Other"] as const;
export const CURRENCIES = ["PLN", "EUR", "USD", "GBP"] as const;

export type Status = "active" | "cancelling" | "cancelled";
export type Answer = "keep" | "cancel" | "cancelled" | "reactivate";

export interface SubscriptionInput {
  name: string;
  category: string;
  /** Price in grosz / cents, so sums are exact. */
  priceMinor: number;
  currency: string;
  cycle: Cycle;
  anchorDate: string;
  isTrial: boolean;
  remindDays: number;
  cancelUrl: string;
}

export interface Subscription extends SubscriptionInput {
  id: string;
  status: Status;
  cancelledOn: string | null;
  nextPayment: string;
  daysUntil: number;
  trialActive: boolean;
  /** A reminder was sent for the next payment and has no answer yet. */
  awaitingAnswer: boolean;
  /** Payments avoided since cancelling. */
  savedMinor: number;
}
