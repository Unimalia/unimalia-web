import "server-only";

import { createClient } from "@/lib/supabase/server";
import { OrgMembership, OrgMemberRole } from "@/lib/org-membership";
import { getCurrentUserEmailOrThrow } from "@/lib/server/session";

type MembershipRow = {
  organization_id: string;
  role: string | null;
  active: boolean;
  organizations: { id: string; name: string } | { id: string; name: string }[] | null;
};

function toOrgMemberRole(role: string | null): OrgMemberRole | null {
  // Match the same explicit allowlist used by the clinic authorization query.
  if (role === "org_owner" || role === "vet" || role === "assistant" || role === "front_desk") return role;
  return null;
}

export async function getUserMemberships(): Promise<OrgMembership[]> {
  await getCurrentUserEmailOrThrow();

  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("UNAUTHORIZED");
  }

  const { data, error } = await supabase
    .from("organization_members")
    .select(`
      organization_id,
      role,
      active,
      organizations (
        id,
        name
      )
    `)
    .eq("user_id", user.id)
    .order("organization_id", { ascending: true });

  if (error) {
    throw new Error("MEMBERSHIP_QUERY_FAILED");
  }

  const rows = (data ?? []) as MembershipRow[];

  const counts = new Map<string, number>();
  for (const row of rows) {
    counts.set(row.organization_id, (counts.get(row.organization_id) ?? 0) + 1);
  }
  return rows.flatMap((row): OrgMembership[] => {
    const role = toOrgMemberRole(row.role);
    const org = Array.isArray(row.organizations) ? row.organizations[0] : row.organizations;
    if (!role || !org || org.id !== row.organization_id || counts.get(row.organization_id) !== 1) return [];
    return [{
      organizationId: row.organization_id,
      organizationName: org.name,
      memberRole: role,
      status: row.active === true ? "active" : "suspended",
      // is_default_validator is a clinical validation flag, not a preferred organization.
      isDefault: false,
    }];
  });
}
