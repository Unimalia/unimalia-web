"use client";

export const dynamic = "force-dynamic";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { ownerHistoryPremiumActive } from "@/lib/professionisti/historyAccess";
import { formatHistoryDateTime, historyCategoryLabels, historyStatusLabels, type AnimalHistoryEventRow } from "@/lib/professionisti/history";
import { PageShell } from "@/_components/ui/page-shell";

type Animal = {
  id: string;
  owner_id: string;
  created_at: string;
  name: string;
  species: string;
  breed: string | null;
  status: string;
  premium_active?: boolean;
  premium_expires_at?: string | null;
};

export default function StoriaAnimalePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id;

  const [loading, setLoading] = useState(true);
  const [animal, setAnimal] = useState<Animal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<AnimalHistoryEventRow[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    let alive = true;

    async function load() {
      if (!id) return;

      setLoading(true);
      setError(null);
      setEvents([]);
      setHistoryError(null);
      setHistoryLoading(false);

      const { data: authData } = await supabase.auth.getUser();
      const user = authData.user;

      if (!user) {
        router.replace(`/login?next=/identita/${id}/storia`);
        return;
      }

      const { data, error } = await supabase
        .from("animals")
        .select(
          "id, owner_id, created_at, name, species, breed, status, premium_active, premium_expires_at"
        )
        .eq("id", id)
        .eq("owner_id", user.id)
        .single();

      if (!alive) return;

      if (error || !data) {
        setError("Scheda animale non trovata.");
        setAnimal(null);
        setLoading(false);
        return;
      }

      if (data.owner_id !== user.id) {
        router.replace("/identita");
        return;
      }

      setAnimal(data as Animal);
      setLoading(false);
      if (ownerHistoryPremiumActive(data)) {
        setHistoryLoading(true);
        try {
          const res = await fetch(`/api/owner/animals/${encodeURIComponent(id)}/history`, { cache: "no-store" });
          const body = await res.json().catch(() => ({}));
          if (!alive) return;
          if (!res.ok) setHistoryError("Non è stato possibile caricare la storia animale.");
          else setEvents(Array.isArray(body.events) ? body.events : []);
        } catch {
          if (alive) setHistoryError("Storia animale temporaneamente non disponibile.");
        } finally {
          if (alive) setHistoryLoading(false);
        }
      }
    }

    void load();

    return () => {
      alive = false;
    };
  }, [id, router]);

  const premiumOk = useMemo(() => animal !== null && ownerHistoryPremiumActive(animal), [animal]);

  if (loading) {
    return (
      <PageShell
        title="Storia animale"
        subtitle="Caricamento…"
        backFallbackHref={id ? `/identita/${id}` : "/identita"}
      >
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <p className="text-sm text-zinc-700">Sto caricando la pagina…</p>
        </div>
      </PageShell>
    );
  }

  if (error || !animal) {
    return (
      <PageShell
        title="Storia animale"
        backFallbackHref={id ? `/identita/${id}` : "/identita"}
      >
        <div className="rounded-2xl border border-red-200 bg-white p-6 text-sm text-red-700 shadow-sm">
          {error || "Scheda animale non trovata."}
        </div>
      </PageShell>
    );
  }

  if (!premiumOk) {
    return (
      <PageShell
        title="Storia animale"
        subtitle={`${animal.name} · funzione Premium`}
        backFallbackHref={`/identita/${animal.id}`}
      >
        <div className="space-y-6">
          <section className="rounded-3xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-amber-900">
                  Disponibile con Premium
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-amber-800">
                  La Storia animale raccoglie gli eventi non clinici del tuo animale:
                  servizi, promemoria, attività e appuntamenti pratici. La cartella clinica
                  resta separata e dedicata alla parte sanitaria.
                </p>
              </div>

              <span className="inline-flex items-center rounded-full border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-800">
                Premium
              </span>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/prezzi"
                className="inline-flex items-center justify-center rounded-2xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-zinc-800"
              >
                Vai a Premium
              </Link>

              <Link
                href={`/identita/${animal.id}`}
                className="inline-flex items-center justify-center rounded-2xl border border-zinc-200 bg-white px-5 py-3 text-sm font-semibold text-zinc-900 shadow-sm hover:bg-zinc-50"
              >
                Torna alla scheda animale
              </Link>
            </div>
          </section>

          <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-zinc-900">
              Cosa trovi in Storia animale
            </h2>

            <ul className="mt-4 list-disc space-y-2 pl-6 text-sm text-zinc-700">
              <li>toelettatura e prodotti usati</li>
              <li>pensione, pet sitter e altri servizi non clinici</li>
              <li>promemoria owner e appuntamenti futuri</li>
              <li>timeline pratica della vita dell’animale</li>
              <li>eventi separati dalla cartella clinica veterinaria</li>
            </ul>
          </section>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell
      title="Storia animale"
      subtitle={`${animal.name}${animal.breed ? ` · ${animal.breed}` : ""}`}
      backFallbackHref={`/identita/${animal.id}`}
      actions={
        <Link
          href={`/identita/${animal.id}`}
          className="inline-flex items-center justify-center rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 shadow-sm hover:bg-zinc-50"
        >
          Torna alla scheda
        </Link>
      }
    >
      <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-zinc-900">Attività e servizi</h2>
        <p className="mt-2 text-sm text-zinc-600">Cronologia non clinica: servizi, attività e promemoria condivisi. Le informazioni sanitarie restano nella cartella clinica.</p>
        {historyLoading ? <p className="mt-4 text-sm text-zinc-600">Caricamento…</p> : historyError ? (
          <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{historyError}</p>
        ) : !events.length ? (
          <p className="mt-4 text-sm text-zinc-600">Non risultano ancora attività condivise.</p>
        ) : (
          <div className="mt-5 space-y-4">
            {events.map(event => (
              <article key={event.id} className="rounded-2xl border border-zinc-200 p-4">
                <p className="text-xs font-medium text-zinc-500">{historyCategoryLabels[event.category]} · {historyStatusLabels[event.status]}</p>
                <h3 className="mt-2 font-semibold text-zinc-900">{event.title}</h3>
                <p className="mt-1 text-sm text-zinc-600">{formatHistoryDateTime(event.event_date)}</p>
                {event.description && <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-700">{event.description}</p>}
                {event.author_name_snapshot && <p className="mt-2 text-xs text-zinc-500">Da: {event.author_name_snapshot}</p>}
                {event.next_action_date && <p className="mt-2 text-sm font-medium text-zinc-800">Prossimo promemoria: {formatHistoryDateTime(event.next_action_date)}</p>}
              </article>
            ))}
          </div>
        )}
      </section>
    </PageShell>
  );
}