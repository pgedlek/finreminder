import { api } from "./api";

export type PushState = "on" | "off" | "blocked" | "needs-install" | "unsupported";

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => matchMedia("(display-mode: standalone)").matches;
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export async function pushState(): Promise<PushState> {
  // iPhones only allow notifications for apps on the home screen.
  if (isIos() && !isInstalled()) return "needs-install";
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return "off";
  // Save it again in case the server lost it.
  await api.pushSubscribe(subscription.toJSON());
  return "on";
}

export async function enablePush(): Promise<void> {
  // Must come first: iOS only shows the prompt directly after a tap.
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications were not allowed.");
  const { key } = await api.pushKey();
  if (!key) throw new Error("Notification keys are missing on the server.");
  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await api.pushSubscribe(subscription.toJSON());
}

export async function disablePush(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await api.pushUnsubscribe(subscription.endpoint);
  await subscription.unsubscribe();
}
