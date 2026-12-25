import { useState } from "react";
import { CATEGORIES, CURRENCIES, type Cycle, type Subscription } from "../shared/types";
import { api } from "./api";
import { parsePrice } from "./format";
import { SERVICES } from "./services";
import { Sheet } from "./Sheet";
import { useAction } from "./useAction";

interface Props { today: string; existing?: Subscription; onClose: () => void; onDone: () => Promise<void> }

export function SubscriptionForm({ today, existing, onClose, onDone }: Props) {
  const [form, setForm] = useState(() => ({
    name: existing?.name ?? "",
    price: existing ? (existing.priceMinor / 100).toFixed(2) : "",
    category: existing?.category ?? "Other",
    currency: existing?.currency ?? "PLN",
    cycle: existing?.cycle ?? ("monthly" as Cycle),
    anchorDate: existing?.anchorDate ?? today,
    isTrial: existing?.isTrial ?? false,
    remindDays: String(existing?.remindDays ?? 3),
    cancelUrl: existing?.cancelUrl ?? "",
  }));
  const { busy, error, setError, run } = useAction();
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const save = () => {
    const priceMinor = parsePrice(form.price);
    if (priceMinor === null) return setError("Enter a price like 43.00");
    const { price: _, ...rest } = form;
    const input = { ...rest, priceMinor, remindDays: Number(form.remindDays) };
    void run(async () => { await (existing ? api.update(existing.id, input) : api.create(input)); await onDone(); });
  };

  return (
    <Sheet title={existing ? `Edit ${existing.name}` : "Add subscription"} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        {!existing && (
          <div className="chips" role="group" aria-label="Popular services">
            {SERVICES.map((s) => <button type="button" key={s.name} aria-pressed={form.name === s.name} onClick={() => set(s)}>{s.name}</button>)}
          </div>
        )}
        <label>Name<input required maxLength={80} value={form.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <div className="pair">
          <label>Price<input required inputMode="decimal" placeholder="43.00" value={form.price} onChange={(e) => set({ price: e.target.value })} /></label>
          <label>Currency<select value={form.currency} onChange={(e) => set({ currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        </div>
        <div className="pair">
          <label>You pay
            <select value={form.cycle} onChange={(e) => {
              const cycle = e.target.value as Cycle;
              // Yearly payments are big, so suggest more notice.
              set({ cycle, ...(!existing && { remindDays: cycle === "yearly" ? "14" : "3" }) });
            }}>
              <option value="weekly">Every week</option><option value="monthly">Every month</option>
              <option value="quarterly">Every 3 months</option><option value="yearly">Every year</option>
            </select>
          </label>
          <label>Category<select value={form.category} onChange={(e) => set({ category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        </div>
        <label className="check"><input type="checkbox" checked={form.isTrial} onChange={(e) => set({ isTrial: e.target.checked })} />This is a free trial</label>
        <div className="pair">
          <label>{form.isTrial ? "Trial ends" : "Payment date"}<input type="date" required value={form.anchorDate} onChange={(e) => set({ anchorDate: e.target.value })} /></label>
          <label>Remind me
            <select value={form.remindDays} onChange={(e) => set({ remindDays: e.target.value })}>
              <option value="1">1 day before</option><option value="3">3 days before</option><option value="7">7 days before</option>
              <option value="14">14 days before</option><option value="30">30 days before</option>
            </select>
          </label>
        </div>
        <label>Cancellation link (optional)<input type="url" placeholder="https://" value={form.cancelUrl} onChange={(e) => set({ cancelUrl: e.target.value })} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary wide" disabled={busy}>{existing ? "Save changes" : "Add subscription"}</button>
      </form>
    </Sheet>
  );
}
