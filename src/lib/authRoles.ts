type RoleUser = { app_metadata?: Record<string, unknown> | null } | null | undefined;

// Only server-controlled authorization claims; never trust editable user_metadata.
export function hasTrustedVetRole(user: RoleUser): boolean {
  return user?.app_metadata?.is_vet === true;
}

export function hasTrustedProfessionalRole(user: RoleUser): boolean {
  return user?.app_metadata?.is_professional === true;
}
