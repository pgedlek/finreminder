export interface Service { name: string; category: string; cancelUrl: string }

/** Popular services with the page where each one is cancelled. */
export const SERVICES: Service[] = [
  { name: "Netflix", category: "Video", cancelUrl: "https://www.netflix.com/cancelplan" },
  { name: "Spotify", category: "Music", cancelUrl: "https://www.spotify.com/account/" },
  { name: "Amazon Prime", category: "Shopping", cancelUrl: "https://www.amazon.pl/prime" },
  { name: "YouTube Premium", category: "Video", cancelUrl: "https://www.youtube.com/paid_memberships" },
  { name: "Disney+", category: "Video", cancelUrl: "https://www.disneyplus.com/account" },
  { name: "HBO Max", category: "Video", cancelUrl: "https://www.hbomax.com/" },
  { name: "iCloud+", category: "Cloud", cancelUrl: "https://apps.apple.com/account/subscriptions" },
  { name: "Google One", category: "Cloud", cancelUrl: "https://one.google.com/settings" },
  { name: "Microsoft 365", category: "Software", cancelUrl: "https://account.microsoft.com/services" },
  { name: "Adobe", category: "Software", cancelUrl: "https://account.adobe.com/plans" },
];
