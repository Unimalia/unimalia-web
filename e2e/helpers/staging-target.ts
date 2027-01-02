// The authenticated/mutating suite is not a production health check.
const PRODUCTION_SUPABASE = "pypyiowibataqzrpzrzo.supabase.co";
// Dedicated project provisioned for synthetic online collaudo; never infer isolation from a different project ref.
const STAGING_SUPABASE_ORIGIN = "https://ltlyshfgeeodbuhcgaba.supabase.co";
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

function origin(value: string | undefined, name: string) {
  if (!value) throw new Error(name + " is required for isolated E2E");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(name + " must be an origin");
  }
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/" ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && LOOPBACK.has(url.hostname)))) {
    throw new Error(name + " must be an HTTPS origin (HTTP only for localhost)");
  }
  return url;
}

export function isolatedE2ETarget(env: Record<string, string | undefined>) {
  if (env.E2E_STAGING_CONFIRMED !== "synthetic-only") {
    throw new Error("E2E disabled: explicitly confirm an isolated synthetic environment");
  }
  const target = origin(env.E2E_BASE_URL, "E2E_BASE_URL");
  const local = LOOPBACK.has(target.hostname);
  // Cloud collaudo is reserved for the dedicated staging domain; preview/production
  // aliases are not accepted. The remote deployment must be provisioned separately.
  if (!local && (target.hostname !== "staging.unimalia.it" || target.port)) {
    throw new Error("E2E blocked: use localhost or the dedicated staging.unimalia.it origin");
  }
  const expected = origin(env.E2E_STAGING_SUPABASE_URL, "E2E_STAGING_SUPABASE_URL");
  if (expected.hostname === PRODUCTION_SUPABASE || expected.hostname.endsWith(".unimalia.it") ||
      expected.hostname === "unimalia.it") {
    throw new Error("E2E blocked: production or unverified Supabase target");
  }
  if (local && !LOOPBACK.has(expected.hostname)) {
    throw new Error("Local E2E requires local Supabase; cloud projects are not allowed");
  }
  if (!local && LOOPBACK.has(expected.hostname)) {
    throw new Error("Remote staging cannot use the runner's local Supabase");
  }
  if (!local && expected.origin !== STAGING_SUPABASE_ORIGIN) {
    throw new Error("Remote E2E requires the verified dedicated staging Supabase project");
  }
  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"] as const) {
    if (origin(env[key], key).origin !== expected.origin) {
      throw new Error("E2E blocked: " + key + " does not match isolated Supabase");
    }
  }
  return { baseURL: target.origin, local };
}

// Fail before Playwright starts a local dev server, not just before a test logs in.
export function isolatedLocalServerCommand(target: ReturnType<typeof isolatedE2ETarget>, env: Record<string, string | undefined>) {
  const url = new URL(target.baseURL);
  if (!target.local || !LOOPBACK.has(url.hostname) || url.protocol !== "http:") {
    throw new Error("Local E2E server requires an HTTP loopback origin");
  }
  if (env.UNIMALIA_DEPLOYMENT_MODE !== "staging") {
    throw new Error("Local E2E server requires explicit staging deployment mode");
  }
  for (const key of Object.keys(env)) {
    if (/^(RESEND_|STRIPE_|CLOUDFLARE_R2_|AWS_|IMAGING_AWS_|SENTRY_DSN|SENTRY_AUTH_TOKEN|NEXT_PUBLIC_SENTRY_DSN)/.test(key) && env[key]?.trim()) {
      throw new Error("External integration configured for local E2E: " + key);
    }
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  return "npm run dev -- --hostname " + host + " --port " + (url.port || "80");
}
