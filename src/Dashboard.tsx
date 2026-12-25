import type { Subscription } from "../shared/types";
import { inDays, money, perMonth, perYear, shortDate, showTotals, sumBy } from "./format";

interface Props { subscriptions: Subscription[]; onOpen: (id: string) => void; onAdd: () => void; onNotifications: () => void }

const CYCLE_LABEL = { weekly: "week", monthly: "month", quarterly: "3 months", yearly: "year" };

export function Dashboard({ subscriptions, onOpen, onAdd, onNotifications }: Props) {
  const current = subscriptions.filter((s) => s.status !== "cancelled");
  const cancelled = subscriptions.filter((s) => s.status === "cancelled");
  const paying = current.filter((s) => !s.trialActive);
  const attention = current.filter((s) => s.awaitingAnswer || s.status === "cancelling");

  return (
    <main>
      <header className="top">
        <h1>Finreminder</h1>
        <button className="quiet" onClick={onNotifications}>Notifications</button>
      </header>

      {subscriptions.length === 0 ? (
        <section className="empty">
          <h2>Add your first subscription</h2>
          <p>You'll see what you spend and get a reminder before each payment.</p>
          <button className="primary" onClick={onAdd}>Add subscription</button>
        </section>
      ) : (
        <>
          <section className="hero" aria-label="Spending">
            <p className="label">You spend per month</p>
            <p className="big">{showTotals(sumBy(paying, perMonth))}</p>
            <p>{showTotals(sumBy(paying, perYear))} per year</p>
          </section>

          {attention.length > 0 && (
            <section>
              <h2>Needs your answer</h2>
              <ul className="list attention">
                {attention.map((s) => (
                  <li key={s.id}><button onClick={() => onOpen(s.id)}>
                    <span><b>{s.name}</b><small>{s.status === "cancelling" ? "You planned to cancel this" : "Still using it?"}</small></span>
                    <span className="end"><b>{money(s.priceMinor, s.currency)}</b><small>{inDays(s.daysUntil)}</small></span>
                  </button></li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <div className="row"><h2>Upcoming payments</h2><button className="primary" onClick={onAdd}>Add</button></div>
            {current.length === 0 && <p className="muted">No active subscriptions.</p>}
            <ul className="list">
              {current.map((s) => (
                <li key={s.id}><button onClick={() => onOpen(s.id)}>
                  <span><b>{s.name}</b><small>{s.trialActive ? "Free trial ends" : "Renews"} {shortDate(s.nextPayment)}, {inDays(s.daysUntil)}</small></span>
                  <span className="end"><b>{money(s.priceMinor, s.currency)}</b><small>per {CYCLE_LABEL[s.cycle]}</small></span>
                </button></li>
              ))}
            </ul>
          </section>

          <Categories items={paying} />

          {cancelled.length > 0 && (
            <section>
              <h2>Cancelled</h2>
              <p className="muted">Saved so far: {showTotals(sumBy(cancelled, (s) => s.savedMinor))}. That's {showTotals(sumBy(cancelled, perYear))} per year.</p>
              <ul className="list">
                {cancelled.map((s) => (
                  <li key={s.id}><button onClick={() => onOpen(s.id)}>
                    <span><b>{s.name}</b><small>Cancelled {shortDate(s.cancelledOn!)}</small></span>
                    <span className="end"><b>{money(s.savedMinor, s.currency)}</b><small>saved</small></span>
                  </button></li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}

/** One block of bars per currency, since amounts in different currencies can't be compared. */
function Categories({ items }: { items: Subscription[] }) {
  return sumBy(items, perMonth).filter(([, total]) => total > 0).map(([currency, total]) => {
    const byCategory = new Map<string, number>();
    for (const s of items) if (s.currency === currency) byCategory.set(s.category, (byCategory.get(s.category) ?? 0) + perMonth(s));
    const rows = [...byCategory].sort((a, b) => b[1] - a[1]);
    return (
      <section key={currency}>
        <h2>Monthly by category{currency === "PLN" ? "" : ` (${currency})`}</h2>
        <ul className="bars">
          {rows.map(([category, value]) => (
            <li key={category} title={`${category}: ${money(value, currency)}, ${Math.round((value / total) * 100)}%`}>
              <span>{category}</span><span>{money(value, currency)}</span>
              <i style={{ width: `${(value / rows[0][1]) * 100}%` }} />
            </li>
          ))}
        </ul>
      </section>
    );
  });
}
