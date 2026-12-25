import { useEffect, useState } from "react";
import { api } from "./api";
import { disablePush, enablePush, pushState, type PushState } from "./push";
import { Sheet } from "./Sheet";
import { useAction } from "./useAction";

export function Notifications({ onClose, onSignedOut }: { onClose: () => void; onSignedOut: () => void }) {
  const [state, setState] = useState<PushState | null>(null);
  const [sent, setSent] = useState(false);
  const { busy, error, setError, run } = useAction();
  const refresh = async () => setState(await pushState());
  useEffect(() => { refresh().catch((e: Error) => setError(e.message)); }, []);

  return (
    <Sheet title="Notifications" onClose={onClose}>
      {state === null && !error && <p>Checking…</p>}
      {state === "needs-install" && (
        <>
          <p>On iPhone, add the app to your home screen first:</p>
          <ol><li>Open this page in Safari</li><li>Tap Share, then Add to Home Screen</li><li>Open Finreminder from the new icon and come back here</li></ol>
        </>
      )}
      {state === "unsupported" && <p>This browser doesn't support notifications.</p>}
      {state === "blocked" && <p>Notifications are blocked. Allow them for Finreminder in your phone or browser settings, then reopen the app.</p>}
      {state === "off" && (
        <>
          <p>Get a reminder on this device before each payment.</p>
          <button className="primary wide" disabled={busy} onClick={() => run(async () => { await enablePush(); await refresh(); })}>Turn on notifications</button>
        </>
      )}
      {state === "on" && (
        <>
          <p>Notifications are on for this device.</p>
          <div className="actions">
            <button className="primary" disabled={busy} onClick={() => run(async () => { setSent(false); await api.pushTest(); setSent(true); })}>Send a test</button>
            <button disabled={busy} onClick={() => run(async () => { await disablePush(); await refresh(); })}>Turn off</button>
          </div>
          {sent && <p role="status">Sent. It should arrive in a few seconds.</p>}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <footer><button className="quiet" disabled={busy} onClick={() => run(async () => { await api.logout(); onSignedOut(); })}>Sign out</button></footer>
    </Sheet>
  );
}
