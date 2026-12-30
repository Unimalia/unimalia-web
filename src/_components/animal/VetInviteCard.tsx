"use client";

import { useState } from "react";
import Link from "next/link";
import { VET_INVITE_TEXT } from "@/lib/growth/vet-invite";

export default function VetInviteCard() {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function copyInvite() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(VET_INVITE_TEXT);
      setStatus("Invito copiato. Puoi incollarlo nella conversazione con il tuo veterinario.");
    } catch {
      setStatus("Copia manualmente il messaggio qui sotto.");
    }
  }

  async function shareInvite() {
    if (busy) return;
    if (typeof navigator.share !== "function") {
      await copyInvite();
      return;
    }
    setBusy(true);
    try {
      await navigator.share({ text: VET_INVITE_TEXT });
      setStatus("Condivisione completata dal dispositivo.");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        setStatus("Condivisione annullata.");
      } else {
        setStatus("Condivisione non disponibile. Puoi copiare il messaggio.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="invita-veterinario" className="scroll-mt-24 rounded-[1.75rem] border border-[#e3e9f0] bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-semibold text-[#30486f]">Il tuo veterinario non è ancora su UNIMALIA?</h2>
      <p className="mt-2 text-sm leading-6 text-[#5f708a]">
        Invitalo a partecipare alla rete e a collaborare alla storia sanitaria del tuo animale.
        L’invito non concede accesso alla cartella: ogni collegamento richiede una specifica autorizzazione.
      </p>
      <label htmlFor="vet-invite-message" className="mt-4 block text-xs font-semibold text-[#30486f]">Messaggio da condividere</label>
      <textarea id="vet-invite-message" readOnly value={VET_INVITE_TEXT} rows={4}
        className="mt-2 w-full resize-y rounded-xl border border-[#d7dfe9] bg-[#f8fbff] p-3 text-sm text-[#30486f]" />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void shareInvite()}
          className="rounded-full bg-[#30486f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          Invita il tuo veterinario
        </button>
        <button type="button" disabled={busy} onClick={() => void copyInvite()}
          className="rounded-full border border-[#d7dfe9] px-4 py-2 text-sm font-semibold text-[#30486f] disabled:opacity-60">
          Copia invito
        </button>
        <Link href="/rete/veterinari" className="self-center text-sm font-semibold text-[#30486f] underline">
          Scopri la rete veterinaria
        </Link>
      </div>
      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-xs text-[#5f708a]">{status}</p>
    </section>
  );
}
