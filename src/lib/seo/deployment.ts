// Server/build-only policy. Preview deployments and explicitly isolated deployments
// must never advertise indexable content. This is not access control.
export function isNonPublicDeployment(env: Record<string, string | undefined> = process.env) {
  return [env.UNIMALIA_DEPLOYMENT_MODE, env.VERCEL_ENV, env.VERCEL_TARGET_ENV]
    .some((value) => Boolean(value && value !== "production"));
}
