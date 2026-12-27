import Link from "next/link";

export const metadata = {
  alternates: { canonical: "/prezzi" },
  title: "Prezzi – Piani owner e Premium",
  description:
    "Referti via email anche senza abbonamento: scopri il piano Premium UNIMALIA, pensato per consultare lo storico clinico del tuo animale in un solo posto.",
};

const comparisonRows = [
  {
    label: "Identità animale digitale",
    free: true,
    premium: true,
  },
  {
    label: "Scheda anagrafica dell’animale",
    free: true,
    premium: true,
  },
  {
    label: "Gestione delle informazioni essenziali",
    free: true,
    premium: true,
  },
  {
    label: "Referti e aggiornamenti ricevuti via email",
    free: true,
    premium: true,
  },
  {
    label: "Link temporanei per scaricare gli allegati disponibili",
    free: true,
    premium: true,
  },
  {
    label: "Archivio clinico alimentato dai veterinari secondo i tempi di conservazione",
    free: true,
    premium: true,
  },
  {
    label: "Consultazione autonoma dell’archivio clinico online",
    free: false,
    premium: true,
  },
  {
    label: "Storico cronologico dei documenti conservati",
    free: false,
    premium: true,
  },
  {
    label: "Recupero dei referti precedenti ancora in archivio",
    free: false,
    premium: true,
  },
  {
    label: "Promemoria automatici e gestione evoluta",
    free: false,
    premium: true,
  },
  {
    label: "Download autonomo dei documenti conservati",
    free: false,
    premium: true,
  },
];

function FeatureIcon({ enabled }: { enabled: boolean }) {
  if (enabled) {
    return (
      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-sm font-bold text-emerald-700">
        ✓
      </span>
    );
  }

  return (
    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-sm font-bold text-slate-400">
      ×
    </span>
  );
}

export default function PrezziPage() {
  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#f8fbff_0%,#ffffff_38%,#f6f9fc_100%)]">
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="overflow-hidden rounded-[32px] border border-[#e3e9f0] bg-white/94 p-6 shadow-[0_24px_70px_rgba(48,72,111,0.08)] backdrop-blur sm:p-8 lg:p-10">
          <div className="max-w-3xl">
            <div className="inline-flex items-center rounded-full border border-[#dbe5ef] bg-[#f5f9fd] px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#5f708a]">
              Prezzi UNIMALIA
            </div>

            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-[#30486f] sm:text-5xl">
              Il veterinario ti invia i referti. Con Premium, li ritrovi quando ti servono.
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-8 text-[#55657d] sm:text-lg">
              La ricezione dei referti tramite UNIMALIA non richiede un abbonamento. Il piano Premium è pensato per consultare lo storico
              clinico del tuo animale senza dover cercare tra vecchie email, documenti e chiavette USB.
            </p>

            <p className="mt-3 text-sm text-[#5f708a]">Premium in preparazione. Nessun acquisto da questa pagina.</p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="#premium"
                className="inline-flex items-center justify-center rounded-full bg-[#30486f] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_14px_34px_rgba(48,72,111,0.18)] transition hover:bg-[#263b59]"
              >
                Scopri il piano Premium
              </Link>

              <Link
                href="/scopri-unimalia"
                className="inline-flex items-center justify-center rounded-full border border-[#d7e0ea] bg-white px-6 py-3.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff]"
              >
                Scopri come funziona
              </Link>
            </div>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <div className="rounded-[28px] border border-[#e3e9f0] bg-[linear-gradient(180deg,#ffffff_0%,#f8fbff_100%)] p-6 shadow-[0_14px_34px_rgba(48,72,111,0.05)] sm:p-8">
              <div className="inline-flex items-center rounded-full border border-[#dbe5ef] bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#5f708a]">
                Per proprietari
              </div>

              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[#30486f]">
                Un solo archivio, anche quando cambi veterinario
              </h2>

              <p className="mt-4 text-sm leading-7 text-[#55657d]">
                I documenti registrati dai veterinari restano associati all’animale secondo i tempi di
                conservazione previsti, indipendentemente dal piano. Con Premium potrai consultarli
                direttamente, mentre un veterinario autorizzato potrà accedere secondo i propri permessi.
              </p>
            </div>

            <div className="rounded-[28px] border border-[#e3e9f0] bg-white p-6 shadow-[0_14px_34px_rgba(48,72,111,0.05)] sm:p-8">
              <div className="inline-flex items-center rounded-full border border-[#dbe5ef] bg-[#f5f9fd] px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#5f708a]">
                Per veterinari e professionisti
              </div>

              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[#30486f]">
                Una sezione dedicata arriverà separatamente
              </h2>

              <p className="mt-4 text-sm leading-7 text-[#55657d]">
                Stiamo costruendo un percorso specifico per cliniche, veterinari e professionisti
                del settore. La sezione prezzi professionisti sarà presentata in una fase dedicata,
                con logiche, accessi e strumenti propri.
              </p>

              <div className="mt-6">
                <Link
                  href="/professionisti"
                  className="inline-flex items-center justify-center rounded-full border border-[#d7e0ea] bg-white px-5 py-3 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff]"
                >
                  Vai all’area professionisti
                </Link>
              </div>
            </div>
          </div>

          <section className="mt-10 grid gap-6 xl:grid-cols-[1fr_1.2fr]">
            <div className="space-y-6">
              <div className="rounded-[28px] border border-[#e3e9f0] bg-white p-6 shadow-[0_14px_34px_rgba(48,72,111,0.05)] sm:p-8">
                <div className="inline-flex items-center rounded-full border border-[#dbe5ef] bg-[#f5f9fd] px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#5f708a]">
                  Piano base
                </div>

                <h2 className="mt-4 text-2xl font-semibold text-[#30486f]">
                  Gratis
                </h2>

                <p className="mt-3 text-sm leading-7 text-[#55657d]">
                  Ricevi gli aggiornamenti e conserva personalmente i documenti che scarichi.
                </p>

                <ul className="mt-6 space-y-3 text-sm leading-7 text-[#55657d]">
                  <li>• Identità animale digitale</li>
                  <li>• Scheda anagrafica dell’animale</li>
                  <li>• Informazioni essenziali organizzate</li>
                  <li>• Referti e aggiornamenti ricevuti via email</li>
                  <li>• Link temporanei per scaricare gli allegati disponibili</li>
                </ul>
              </div>

              <div id="premium" className="scroll-mt-24 rounded-[28px] border border-[#30486f] bg-[linear-gradient(180deg,#30486f_0%,#263b59_100%)] p-6 text-white shadow-[0_18px_40px_rgba(48,72,111,0.22)] sm:p-8">
                <div className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-white/85">
                  Piano Premium
                </div>

                <h2 className="mt-4 text-2xl font-semibold">
                  6 € / anno
                </h2>

                <p className="mt-3 text-sm leading-7 text-white/80">
                  Prezzo previsto, pari a 0,50 € al mese. Il piano è in preparazione:
                  l’attivazione sarà disponibile dopo il collaudo delle funzionalità.
                </p>

                <ul className="mt-6 space-y-3 text-sm leading-7 text-white/85">
                  <li>• Storico clinico consultabile da un unico punto</li>
                  <li>• Recupero e download dei documenti ancora conservati</li>
                  <li>• Consultazione degli esami senza cercare le email originali</li>
                  <li>• Promemoria e strumenti evoluti previsti per il piano</li>
                </ul>

                <div className="mt-7">
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center rounded-full bg-white px-5 py-3 text-sm font-semibold text-[#30486f] transition hover:bg-[#f4f7fb]"
                  >
                    Accedi al tuo profilo
                  </Link>
                </div>
              </div>
            </div>

            <div className="rounded-[28px] border border-[#e3e9f0] bg-white p-4 shadow-[0_14px_34px_rgba(48,72,111,0.05)] sm:p-6 lg:p-8">
              <div className="max-w-2xl">
                <div className="inline-flex items-center rounded-full border border-[#dbe5ef] bg-[#f5f9fd] px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#5f708a]">
                  Confronto owner
                </div>

                <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[#30486f]">
                  Confronta il piano base con il Premium previsto
                </h2>

                <p className="mt-3 text-sm leading-7 text-[#55657d]">
                  La versione gratuita permette di ricevere i referti. Il Premium aggiungerà la
                  consultazione autonoma e continuativa dell’archivio online.
                </p>
              </div>

              <div className="mt-8 overflow-hidden rounded-[24px] border border-[#e3e9f0]">
                <div className="grid grid-cols-[1.6fr_0.7fr_0.7fr] border-b border-[#e3e9f0] bg-[#f8fbff]">
                  <div className="px-4 py-4 text-sm font-semibold text-[#30486f] sm:px-6">
                    Funzionalità
                  </div>
                  <div className="px-4 py-4 text-center text-sm font-semibold text-[#5f708a] sm:px-6">
                    Base
                  </div>
                  <div className="px-4 py-4 text-center text-sm font-semibold text-[#30486f] sm:px-6">
                    Premium
                  </div>
                </div>

                {comparisonRows.map((row, index) => (
                  <div
                    key={row.label}
                    className={[
                      "grid grid-cols-[1.6fr_0.7fr_0.7fr] items-center",
                      index !== comparisonRows.length - 1 ? "border-b border-[#eef3f8]" : "",
                      index % 2 === 0 ? "bg-white" : "bg-[#fbfdff]",
                    ].join(" ")}
                  >
                    <div className="px-4 py-4 text-sm leading-6 text-[#55657d] sm:px-6">
                      {row.label}
                    </div>
                    <div className="flex justify-center px-4 py-4 sm:px-6">
                      <FeatureIcon enabled={row.free} />
                    </div>
                    <div className="flex justify-center px-4 py-4 sm:px-6">
                      <FeatureIcon enabled={row.premium} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="mt-10 rounded-[28px] border border-[#e3e9f0] bg-[linear-gradient(180deg,#ffffff_0%,#f8fbff_100%)] p-6 shadow-[0_14px_34px_rgba(48,72,111,0.05)] sm:p-8">
            <div className="max-w-3xl">
              <div className="inline-flex items-center rounded-full border border-[#dbe5ef] bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#5f708a]">
                Rete UNIMALIA
              </div>

              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[#30486f]">
                Una nuova visita, senza ricominciare a cercare i referti
              </h2>

              <p className="mt-4 text-sm leading-7 text-[#55657d]">
                Immagina che un nuovo veterinario ti chieda un esame di qualche anno fa. Senza
                Premium puoi recuperarlo dalle email o dalle copie che hai conservato; con Premium
                potrai ritrovarlo nell’archivio, se ancora conservato.
              </p>

              <p className="mt-4 text-sm leading-7 text-[#55657d]">
                Per radiografie DICOM, TAC e risonanze, il servizio di consegna in preparazione
                prevede link temporanei per scaricare gli esami e salvarli anche su una chiavetta USB.
                Il Premium è pensato per ritrovare online gli esami ancora conservati, senza dover
                custodire personalmente ogni copia.
              </p>

              <p className="mt-4 text-sm leading-7 text-[#55657d]">
                Il piano del proprietario non modifica le autorizzazioni cliniche: un veterinario
                abilitato al servizio, con un permesso valido sull’animale, potrà consultare i documenti
                consentiti. Restano inoltre garantiti gli obblighi di consegna e i diritti sui dati.
              </p>
            </div>
          </section>

          <section className="mt-10 rounded-[30px] border border-[#e3e9f0] bg-[linear-gradient(135deg,#30486f_0%,#5f708a_100%)] p-6 text-white shadow-[0_22px_50px_rgba(48,72,111,0.2)] sm:p-8 lg:p-10">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/75">
                Owner Premium
              </p>

              <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
                Non paghi UNIMALIA per ricevere un referto. Paghi per non doverlo cercare ogni volta.
              </h2>

              <p className="mt-4 text-sm leading-7 text-white/85 sm:text-base">
                Il Premium avrà un prezzo previsto di 6 € all’anno. Uno spazio per ritrovare lo
                storico dell’animale quando serve, anche dopo aver cambiato veterinario.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="#premium"
                  className="inline-flex items-center justify-center rounded-full bg-white px-6 py-3.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f4f7fb]"
                >
                  Scopri il piano Premium
                </Link>

                <Link
                  href="/scopri-unimalia"
                  className="inline-flex items-center justify-center rounded-full border border-white/20 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-white/15"
                >
                  Approfondisci UNIMALIA
                </Link>
              </div>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}