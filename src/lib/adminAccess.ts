type AdminLikeUser = {
  email?: string | null;
  email_confirmed_at?: string | null;
  app_metadata?: Record<string, unknown> | null;
} | null | undefined;

export function getEmail(u: AdminLikeUser) {
  return String(u?.email || "").toLowerCase().trim();
}

export function isAdminUser(u: AdminLikeUser) {
  if (!u || u.app_metadata?.account_disabled === true || u.app_metadata?.account_deleted === true) return false;

  const email = getEmail(u);

  if (email === "valentinotwister@hotmail.it" && u.email_confirmed_at) return true;

  return Boolean(u?.app_metadata?.["is_admin"] === true);
}