import type { Answer, Subscription, SubscriptionInput } from "../shared/types";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("No connection. Check your internet and try again.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Something went wrong", res.status);
  return data as T;
}

export const api = {
  login: (password: string) => call("POST", "/login", { password }),
  logout: () => call("POST", "/logout"),
  list: () => call<{ today: string; subscriptions: Subscription[] }>("GET", "/subscriptions"),
  create: (s: SubscriptionInput) => call("POST", "/subscriptions", s),
  update: (id: string, s: SubscriptionInput) => call("PUT", `/subscriptions/${id}`, s),
  remove: (id: string) => call("DELETE", `/subscriptions/${id}`),
  answer: (id: string, answer: Answer) => call("POST", `/subscriptions/${id}/answer`, { answer }),
  pushKey: () => call<{ key: string | null }>("GET", "/push/key"),
  pushSubscribe: (s: PushSubscriptionJSON) => call("POST", "/push/subscribe", s),
  pushUnsubscribe: (endpoint: string) => call("POST", "/push/unsubscribe", { endpoint }),
  pushTest: () => call("POST", "/push/test"),
};
