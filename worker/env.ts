import type { D1Database } from "@cloudflare/workers-types";

export interface Env {
  DB: D1Database;
  TIMEZONE: string;
  APP_PASSWORD?: string;
  SESSION_SECRET?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
}

/** One user for now. Every query is already scoped by owner, so accounts can be added later. */
export const OWNER = "me";
