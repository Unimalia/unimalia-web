export const PUSH_POLICY_VERSION = "2026-12-28-v1";
export const PUSH_CATEGORY = "account_updates";
export function validPushEndpoint(value: unknown): value is string {
  if(typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if(url.protocol !== "https:" || url.port || url.username || url.password || url.hash || url.pathname === "/") return false;
    return url.hostname === "fcm.googleapis.com" || url.hostname === "updates.push.services.mozilla.com" || url.hostname === "web.push.apple.com" || /^[a-z0-9-]+\.push\.apple\.com$/.test(url.hostname);
  } catch { return false; }
}
