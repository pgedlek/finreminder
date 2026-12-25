import { useCallback, useEffect, useState } from "react";
import type { Subscription } from "../shared/types";
import { api, ApiError } from "./api";
import { Dashboard } from "./Dashboard";
import { Details } from "./Details";
import { Login } from "./Login";
import { Notifications } from "./Notifications";
import { SubscriptionForm } from "./SubscriptionForm";

type View = { kind: "details" | "edit"; id: string } | { kind: "add" } | { kind: "notifications" } | null;
interface Data { today: string; subscriptions: Subscription[] }

const viewFromUrl = (url: string): View => {
  const id = new URL(url, location.origin).searchParams.get("s");
  return id ? { kind: "details", id } : null;
};

export function App() {
  const [data, setData] = useState<Data | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>(() => viewFromUrl(location.href));

  const load = useCallback(async () => {
    try {
      setData(await api.list());
      setSignedOut(false);
      setError("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setSignedOut(true);
      else setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (location.search) history.replaceState(null, "", "/");
    void load();
    // A home screen app stays open for days, so refresh whenever it comes back.
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    const onMessage = (e: MessageEvent) => { setView(viewFromUrl(e.data.url)); void load(); };
    document.addEventListener("visibilitychange", onVisible);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, [load]);

  if (signedOut) return <Login onDone={load} />;
  if (!data) return <p className="center" role="status">{error || "Loading…"}{error && <button onClick={load}>Try again</button>}</p>;

  const close = () => setView(null);
  const done = async () => { close(); await load(); };
  const selected = view && "id" in view ? data.subscriptions.find((s) => s.id === view.id) : undefined;

  return (
    <>
      {error && <p className="error banner" role="alert">{error}</p>}
      <Dashboard
        subscriptions={data.subscriptions}
        onOpen={(id) => setView({ kind: "details", id })}
        onAdd={() => setView({ kind: "add" })}
        onNotifications={() => setView({ kind: "notifications" })}
      />
      {view?.kind === "add" && <SubscriptionForm today={data.today} onClose={close} onDone={done} />}
      {view?.kind === "edit" && selected && <SubscriptionForm today={data.today} existing={selected} onClose={close} onDone={done} />}
      {view?.kind === "details" && selected && (
        <Details subscription={selected} onClose={close} onChanged={load} onEdit={() => setView({ kind: "edit", id: selected.id })} onDeleted={done} />
      )}
      {view?.kind === "notifications" && <Notifications onClose={close} onSignedOut={() => { close(); setData(null); setSignedOut(true); }} />}
    </>
  );
}
