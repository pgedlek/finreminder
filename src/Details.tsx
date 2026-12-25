import type { Answer, Subscription } from "../shared/types";
import { api } from "./api";
import { inDays, money, perYear, shortDate } from "./format";
import { Sheet } from "./Sheet";
import { useAction } from "./useAction";

interface Props { subscription: Subscription; onClose: () => void; onChanged: () => Promise<void>; onEdit: () => void; onDeleted: () => Promise<void> }

export function Details({ subscription: s, onClose, onChanged, onEdit, onDeleted }: Props) {
  const { busy, error, run } = useAction();
  const answer = (a: Answer, close = false) => run(async () => { await api.answer(s.id, a); await onChanged(); if (close) onClose(); });
  const remove = () => {
    if (confirm(`Delete ${s.name} from the app? This doesn't cancel the subscription itself.`)) void run(async () => { await api.remove(s.id); await onDeleted(); });
  };

  return (
    <Sheet title={s.name} onClose={onClose}>
      {s.status === "active" && (
        <>
          <p>{s.trialActive ? "Free trial ends" : "Renews"} {shortDate(s.nextPayment)}, {inDays(s.daysUntil)}, for <b>{money(s.priceMinor, s.currency)}</b>. That's {money(perYear(s), s.currency)} per year.</p>
          <h3>Still using it?</h3>
          <div className="actions">
            <button className="primary" disabled={busy} onClick={() => answer("keep", true)}>Keep</button>
            <button disabled={busy} onClick={() => answer("cancel")}>Cancel it</button>
          </div>
        </>
      )}
      {s.status === "cancelling" && (
        <>
          <p>You still have to cancel on the {s.name} website. The next payment is {shortDate(s.nextPayment)}, {inDays(s.daysUntil)}.</p>
          <ol>
            <li>{s.cancelUrl ? <a href={s.cancelUrl} target="_blank" rel="noreferrer">Open the {s.name} cancellation page</a> : `Sign in to your ${s.name} account`}</li>
            <li>Cancel, and wait for the confirmation</li>
            <li>Come back and mark it as cancelled</li>
          </ol>
          <p className="muted">If you signed up through the App Store, cancel in your iPhone's <a href="https://apps.apple.com/account/subscriptions" target="_blank" rel="noreferrer">subscription settings</a> instead.</p>
          <div className="actions">
            <button className="primary" disabled={busy} onClick={() => answer("cancelled")}>I've cancelled it</button>
            <button disabled={busy} onClick={() => answer("keep", true)}>Keep it after all</button>
          </div>
        </>
      )}
      {s.status === "cancelled" && (
        <>
          <p>Cancelled {shortDate(s.cancelledOn!)}. Saved so far: <b>{money(s.savedMinor, s.currency)}</b>, or {money(perYear(s), s.currency)} per year.</p>
          <div className="actions"><button disabled={busy} onClick={() => answer("reactivate")}>I subscribed again</button></div>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <footer><button className="quiet" onClick={onEdit}>Edit</button><button className="quiet danger" disabled={busy} onClick={remove}>Delete</button></footer>
    </Sheet>
  );
}
