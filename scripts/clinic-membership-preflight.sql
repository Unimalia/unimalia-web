-- Manual preflight for a trusted database administrator; run in staging first.
-- Read-only, returns counts only. No account IDs or clinical data are emitted.
-- The legacy operator's role is not automatically equivalent to an organization role.
BEGIN TRANSACTION READ ONLY;

WITH profiles AS (
  SELECT p.user_id, p.organization_id,
    u.id IS NOT NULL AND o.id IS NOT NULL AS valid_references,
    coalesce(u.raw_app_meta_data -> 'is_vet' = 'true'::jsonb, false)
      AND coalesce(u.raw_app_meta_data -> 'is_professional' = 'true'::jsonb, false) AS trusted_vet
  FROM public.professional_profiles p
  LEFT JOIN auth.users u ON u.id = p.user_id
  LEFT JOIN public.organizations o ON o.id = p.organization_id
), review AS (
  SELECT p.*,
    (SELECT count(*) FROM public.clinic_operators c
      WHERE c.organization_id = p.organization_id AND c.user_id = p.user_id
        AND c.is_active IS TRUE AND c.is_veterinarian IS TRUE
        AND c.approval_status = 'active') AS direct_operator_matches,
    (SELECT count(*) FROM public.organization_members m
      WHERE m.organization_id = p.organization_id AND m.user_id = p.user_id) AS membership_rows,
    (SELECT count(*) FROM public.organization_members m
      WHERE m.organization_id = p.organization_id AND m.user_id = p.user_id
        AND m.active IS TRUE AND m.role IN ('org_owner', 'vet')) AS active_vet_memberships
  FROM profiles p
)
SELECT count(*) AS profiles,
  count(*) FILTER (WHERE NOT valid_references) AS invalid_references,
  count(*) FILTER (WHERE valid_references AND NOT trusted_vet) AS unverified_claims,
  count(*) FILTER (WHERE valid_references AND trusted_vet AND direct_operator_matches = 1 AND membership_rows = 0) AS direct_candidates_for_manual_review,
  count(*) FILTER (WHERE valid_references AND trusted_vet AND membership_rows = 0 AND direct_operator_matches <> 1) AS missing_or_ambiguous_operator_links,
  count(*) FILTER (WHERE membership_rows > 1) AS duplicate_memberships,
  count(*) FILTER (WHERE valid_references AND trusted_vet AND active_vet_memberships = 1 AND membership_rows = 1) AS existing_active_vet_memberships
FROM review;

-- Review the actual constraints before drafting any separately approved write migration.
SELECT conname AS constraint_name, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'public.organization_members'::regclass;

ROLLBACK;
