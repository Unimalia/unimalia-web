"use client";

import { Turnstile } from "@marsidev/react-turnstile";
import type { TurnstileAction } from "@/lib/security/turnstile";

export function SecurityChallenge({
  action, attempt, onToken, label = "Controllo di sicurezza",
}: {
  action: TurnstileAction;
  attempt: number;
  onToken: (token: string | null) => void;
  label?: string;
}) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  return (
    <div className="my-3 max-w-full" aria-label={label}>
      <p className="mb-2 text-sm font-medium text-[#30486f]">{label}</p>
      {siteKey ? (
        <Turnstile key={attempt} siteKey={siteKey} options={{ action, size: "flexible" }}
          onSuccess={onToken} onExpire={() => onToken(null)} onError={() => onToken(null)} />
      ) : (
        <p role="alert" className="text-sm text-red-700">Controllo di sicurezza non disponibile. Riprova più tardi.</p>
      )}
    </div>
  );
}
