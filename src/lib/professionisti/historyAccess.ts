export const NON_CLINICAL_HISTORY_SCOPES = ["owner_note", "owner_reminder", "professional_service", "professional_note"] as const;
export const PROFESSIONAL_HISTORY_VISIBILITY = ["shared", "professionals"] as const;
export const OWNER_HISTORY_VISIBILITY = ["shared", "owner"] as const;

export type HistoryGrant = {
  status: string | null;
  valid_from: string | null;
  valid_to: string | null;
  revoked_at: string | null;
  scope_read: boolean | null;
  scope_write: boolean | null;
};

export function historyGrantAllows(grant: HistoryGrant, scope: "read" | "write", now = Date.now()) {
  if (grant.status !== "active" || grant.revoked_at !== null) return false;
  if ((scope === "read" ? grant.scope_read : grant.scope_write) !== true) return false;
  if (grant.valid_from !== null) {
    const start = Date.parse(grant.valid_from);
    if (!Number.isFinite(start) || start > now) return false;
  }
  if (grant.valid_to !== null) {
    const end = Date.parse(grant.valid_to);
    if (!Number.isFinite(end) || end <= now) return false;
  }
  return true;
}

export function ownerHistoryPremiumActive(animal: { premium_active?: boolean | null; premium_expires_at?: string | null }, now = Date.now()) {
  if (animal.premium_active !== true) return false;
  return !animal.premium_expires_at || Date.parse(animal.premium_expires_at) > now;
}

// Only data required by the timeline UI, never arbitrary meta or private identifiers.
export const HISTORY_TIMELINE_COLUMNS = "id,animal_id,author_type,author_name_snapshot,source_scope,category,event_type,title,description,event_date,next_action_date,status,visibility,created_at,updated_at";
