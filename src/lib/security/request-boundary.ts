export function isSensitiveMutationPath(path: string) {
  return ["/api/superadmin", "/api/profile"].some(prefix => path === prefix || path.startsWith(prefix + "/"));
}

// Header rules for cookie-authenticated administrative/account mutations.
// This is defense in depth: the route must still authenticate and authorize.
export function isSameOriginMutation(request: Pick<Request, "method" | "url" | "headers">) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase())) return true;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = request.headers.get("origin");
  try {
    if (origin && origin !== "null") return origin === new URL(request.url).origin;
    // Some browsers omit Origin under strict referrer policies. A browser
    // controlled Fetch Metadata same-origin assertion is acceptable instead.
    return site === "same-origin";
  } catch {
    return false;
  }
}
