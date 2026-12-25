import { buildPushPayload } from "@block65/webcrypto-web-push";
import type { Env } from "./env";

export interface Notification { title: string; body: string; url: string; tag: string }
interface Device { endpoint: string; p256dh: string; auth: string; origin: string }

/** Sends to every device of the owner and returns how many accepted it. */
export async function notify(env: Env, owner: string, message: Notification): Promise<number> {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) throw new Error("VAPID keys are not configured");
  const devices = await env.DB.prepare("SELECT * FROM push_subscriptions WHERE owner_id = ?").bind(owner).all<Device>();
  const results = await Promise.all(devices.results.map((device) => send(env, device, message)));
  return results.filter(Boolean).length;
}

async function send(env: Env, device: Device, message: Notification): Promise<boolean> {
  try {
    const request = await buildPushPayload(
      { data: { ...message }, options: { ttl: 2 * 86_400, urgency: "high" } },
      { endpoint: device.endpoint, expirationTime: null, keys: { p256dh: device.p256dh, auth: device.auth } },
      { subject: device.origin, publicKey: env.VAPID_PUBLIC_KEY!, privateKey: env.VAPID_PRIVATE_KEY! },
    );
    const res = await fetch(device.endpoint, request as RequestInit);
    if (res.ok) return true;
    // The browser dropped this subscription for good.
    if (res.status === 404 || res.status === 410) {
      await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(device.endpoint).run();
    }
    console.error("Push rejected", res.status, await res.text());
  } catch (error) {
    console.error("Push failed", error);
  }
  return false;
}
