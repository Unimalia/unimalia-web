export const TURNSTILE_ACTIONS = {
  report: "report_create",
  photo: "report_photo",
  message: "report_message",
  reply: "report_reply",
} as const;

export type TurnstileAction = (typeof TURNSTILE_ACTIONS)[keyof typeof TURNSTILE_ACTIONS];

export function isChallengeToken(token: unknown): token is string {
  return typeof token === "string" && token.length > 0 && token.length <= 2048 &&
    !/\s/.test(token);
}

/** Fail closed; a challenge issued for a different action or hostname is not valid. */
export async function verifyChallenge(
  token: unknown,
  action: TurnstileAction,
  requestURL: string,
  secret: string | undefined,
  fetcher: typeof fetch = fetch
): Promise<boolean> {
  if (!secret || !isChallengeToken(token)) return false;
  try {
    const hostname = new URL(requestURL).hostname.toLowerCase();
    const response = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(8000),
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result?.success === true && result?.action === action &&
      typeof result?.hostname === "string" && result.hostname.toLowerCase() === hostname;
  } catch {
    return false;
  }
}
