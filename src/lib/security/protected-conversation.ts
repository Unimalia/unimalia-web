import type { SupabaseClient } from "@supabase/supabase-js";

type ReportSummary = { id: string; title: string | null; status: string | null };
export type ConversationRow = {
  id: string;
  report_id: string;
  owner_email: string;
  requester_email: string;
  owner_token: string;
  requester_token: string;
  reports: ReportSummary | ReportSummary[] | null;
};

export function isConversationToken(token: unknown): token is string {
  // Existing UUID and URL-safe random tokens; never interpolate a token into
  // PostgREST filter grammar.
  return typeof token === "string" && /^[A-Za-z0-9_-]{16,256}$/.test(token);
}

export async function findProtectedConversation(admin: SupabaseClient, token: unknown) {
  if (!isConversationToken(token)) return null;
  const fields = "id,report_id,owner_email,requester_email,owner_token,requester_token,reports:report_id(id,title,status)";
  const [owner, requester] = await Promise.all([
    admin.from("report_conversations").select(fields).eq("owner_token", token).maybeSingle<ConversationRow>(),
    admin.from("report_conversations").select(fields).eq("requester_token", token).maybeSingle<ConversationRow>(),
  ]);
  if (owner.error || requester.error || (!!owner.data === !!requester.data)) return null;
  const row = owner.data ?? requester.data;
  if (!row) return null;
  const role = owner.data ? "owner" as const : "requester" as const;
  // A mismatch, ambiguity or shared token must never grant access.
  if (row[role === "owner" ? "owner_token" : "requester_token"] !== token ||
      row.owner_token === row.requester_token) return null;
  return { row, role };
}
