import { useState } from "react";
import { api } from "./api";
import { useAction } from "./useAction";

export function Login({ onDone }: { onDone: () => Promise<void> }) {
  const [password, setPassword] = useState("");
  const { busy, error, run } = useAction();
  return (
    <form className="login" onSubmit={(e) => { e.preventDefault(); void run(async () => { await api.login(password); await onDone(); }); }}>
      <img src="/icon.svg" alt="" width="64" height="64" />
      <h1>Finreminder</h1>
      <input type="text" name="username" autoComplete="username" value="me" readOnly hidden />
      <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>Sign in</button>
    </form>
  );
}
