export const PUSH_POLICY_VERSION = "2026-12-28-v2";
export const PUSH_CATEGORY = "account_updates";
export function validPushEndpoint(value: unknown): value is string {
  if(typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if(url.protocol !== "https:" || url.port || url.username || url.password || url.hash || url.pathname === "/") return false;
    return url.hostname === "fcm.googleapis.com" || url.hostname === "updates.push.services.mozilla.com" || url.hostname === "web.push.apple.com" || /^[a-z0-9-]+\.push\.apple\.com$/.test(url.hostname);
  } catch { return false; }
}

export function normalizePushProvince(value: unknown): string | null {
  if(typeof value !== "string") return null;
  const normalized=value.trim().replace(/\s+/g," ").toLowerCase();
  return normalized.length>=2&&normalized.length<=80&&/^[\p{L}][\p{L} '\-]*$/u.test(normalized)?normalized:null;
}
export function parsePushPreferences(value: unknown): {accountUpdates:boolean;localProvince:string|null}|null {
  if(!value||typeof value!=="object")return null;
  const pref=value as Record<string,unknown>;
  if(typeof pref.accountUpdates!=="boolean"||typeof pref.localAlerts!=="boolean")return null;
  const localProvince=pref.localAlerts?normalizePushProvince(pref.province):null;
  if(pref.localAlerts&&!localProvince)return null;
  if(!pref.accountUpdates&&!localProvince)return null;
  return {accountUpdates:pref.accountUpdates,localProvince};
}
