import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Chi siamo",
  description:
    "UNIMALIA nasce per unire proprietari, associazioni e professionisti: smarrimenti, adozioni, identità digitale e continuità veterinaria, passo dopo passo.",
  alternates: { canonical: "/chi-siamo" },
  openGraph: {
    title: "Chi siamo | UNIMALIA",
    description: "Un unico punto di riferimento per gli animali e le persone che se ne prendono cura. Scopri il progetto, passo dopo passo.",
    url: "https://unimalia.it/chi-siamo",
    type: "website",
    locale: "it_IT",
    images: ["/home/logo-app.png"],
  },
};

type Step = {
  id: string;
  title: string;
  description: string;
  points: string[];
  links?: { href: string; label: string }[];
};

const publicSteps: Step[] = [
  {
    id: "smarrimenti",
    title: "Se un animale si smarrisce",
    description: "Quando un animale scompare, ogni segnalazione conta. Spesso le informazioni restano disperse fra gruppi Facebook, chat e pagine locali a cui non tutti sono iscritti.",
    points: [
      "Il proprietario pubblica un annuncio con foto, descrizione e zona dello smarrimento.",
      "Chi trova o avvista un animale può pubblicare una segnalazione. Chiunque può consultare gli annunci pubblici, anche senza un account Facebook.",
      "Gli annunci si possono condividere sui social e nelle chat, mantenendo un riferimento sul sito. I lieti fine danno spazio alle storie di ricongiungimento.",
    ],
    links: [
      { href: "/smarrimenti", label: "Animali smarriti" },
      { href: "/trovati", label: "Trovati e avvistati" },
      { href: "/lieti-fine", label: "Lieti fine" },
    ],
  },
  {
    id: "adozioni",
    title: "Una nuova famiglia",
    description: "Uno spazio dedicato agli animali in cerca di casa e alle realtà che li accudiscono.",
    points: [
      "Le associazioni possono presentare gli animali disponibili per l’adozione.",
      "Chi desidera adottare può consultare gli annunci e avviare un contatto con la realtà responsabile.",
      "Il percorso di adozione resta nelle mani di chi conosce l’animale e valuta la famiglia più adatta.",
    ],
    links: [{ href: "/adotta", label: "Scopri le adozioni" }],
  },
  {
    id: "identita",
    title: "Un’identità digitale per ogni animale",
    description: "L’animale è il punto di partenza: una scheda dedicata che lo accompagni nelle diverse fasi della sua vita.",
    points: [
      "Il proprietario crea la scheda e inserisce le informazioni identificative dell’animale.",
      "Il codice UNIMALIA e il QR code aiutano a collegare l’animale alla sua identità digitale.",
      "L’identità digitale integra, ma non sostituisce, il microchip e le registrazioni ufficiali.",
    ],
    links: [
      { href: "/identita", label: "Identità animale" },
      { href: "/medaglietta", label: "Medaglietta e QR code" },
    ],
  },
  {
    id: "rete",
    title: "La rete delle persone che si prendono cura degli animali",
    description: "Veterinari, cliniche e altri professionisti del mondo animale trovano uno spazio in cui presentarsi. Il progetto vuole favorire il contatto fra queste figure e le famiglie.",
    points: [
      "Il proprietario può invitare il proprio veterinario e gli altri professionisti che seguono l’animale a iscriversi.",
      "I professionisti possono presentare le proprie attività e competenze nella rete.",
      "La presenza nella rete non equivale all’autorizzazione ad accedere alla cartella clinica.",
    ],
    links: [
      { href: "/rete/veterinari", label: "Rete veterinari" },
      { href: "/rete/professionisti", label: "Rete professionisti" },
      { href: "/servizi", label: "Servizi" },
    ],
  },
];

const clinicalSteps: Step[] = [
  {
    id: "autorizzazioni",
    title: "Accessi distinti e controllati",
    description: "La rete clinica in collaudo è pensata per collegare più veterinari intorno allo stesso animale, non per rendere pubblici i suoi dati.",
    points: [
      "Il profilo veterinario è soggetto ad approvazione da parte di UNIMALIA; l’abilitazione a operare per una clinica è un controllo distinto.",
      "Il proprietario può concedere un’autorizzazione (grant) per uno specifico animale. Le operazioni disponibili dipendono dai permessi assegnati.",
      "Il modello previsto riserva l’accesso continuativo alla cartella ai veterinari con piano attivo e autorizzazione valida.",
    ],
    links: [{ href: "/professionisti", label: "Area professionisti" }],
  },
  {
    id: "cartella",
    title: "La storia clinica segue l’animale",
    description: "L’obiettivo è evitare che la storia sanitaria sia frammentata tra strutture, documenti cartacei e dispositivi personali.",
    points: [
      "Il veterinario autorizzato aggiorna la cartella con visite, annotazioni e referti, secondo i suoi permessi.",
      "L’archivio è organizzato per animale e non dipende dall’acquisto del Premium da parte del proprietario.",
      "Un altro veterinario abilitato, con piano attivo e autorizzato, può consultare le informazioni disponibili per proseguire il percorso di cura.",
    ],
  },
  {
    id: "referti",
    title: "Referti al proprietario, anche senza Premium",
    description: "Nel modello previsto, il proprietario riceve le comunicazioni relative ai referti e agli aggiornamenti del veterinario tramite email, anche con il piano gratuito.",
    points: [
      "I documenti possono essere consegnati in PDF o in altri formati disponibili.",
      "Per immagini diagnostiche e allegati di grandi dimensioni è previsto un link temporaneo: il destinatario può scaricarli e conservarli anche su una chiavetta.",
      "I referti ricevuti restano a disposizione del proprietario, che può organizzarli personalmente anche senza abbonamento.",
    ],
  },
  {
    id: "consulti",
    title: "Consulto a distanza e diagnostica per immagini",
    description: "Una clinica può avere bisogno del parere di un altro veterinario, anche quando lavora in una struttura diversa.",
    points: [
      "Il progetto prevede la condivisione di esami, compresi i file DICOM, mediante accessi specifici.",
      "Un veterinario senza abbonamento potrà ricevere un link temporaneo al singolo esame, senza ottenere accesso automatico all’intera cartella.",
      "Il professionista mittente potrà gestire la durata e il rinnovo del link. Il consulto resta una valutazione del professionista, non della piattaforma.",
    ],
  },
  {
    id: "premium",
    title: "Premium: ritrovare tutto quando serve",
    description: "Il piano facoltativo per il proprietario è pensato per semplificare la consultazione, non per condizionare la consegna dei referti.",
    points: [
      "Consultare autonomamente lo storico clinico disponibile in un unico luogo.",
      "Recuperare e scaricare i documenti ancora conservati, senza cercare tra vecchie email e supporti esterni.",
      "Il piano gratuito continua a prevedere la ricezione dei referti. Le richieste di accesso ai dati sono distinte dall’abbonamento.",
    ],
    links: [{ href: "/prezzi", label: "Scopri il modello gratuito e Premium" }],
  },
];

const allSteps = [...publicSteps, ...clinicalSteps];

function StepList({ steps, offset = 0 }: { steps: Step[]; offset?: number }) {
  return (
    <ol start={offset + 1} className="space-y-5">
      {steps.map((step, index) => (
        <li key={step.id} id={step.id} className="scroll-mt-40 rounded-3xl border border-[#e3e9f0] bg-white p-5 sm:p-8">
          <div className="flex items-start gap-4 sm:gap-6">
            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e8f0fa] text-base font-semibold text-[#30486f]">
              {offset + index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-xl font-semibold tracking-tight text-[#30486f] sm:text-2xl">{step.title}</h3>
              <p className="mt-3 leading-7 text-[#55657d]">{step.description}</p>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-7 text-[#455670] marker:text-[#5675a0] sm:text-base">
                {step.points.map((point) => <li key={point}>{point}</li>)}
              </ul>
              {step.links && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {step.links.map((link) => (
                    <Link key={link.href} href={link.href} className="rounded-full border border-[#d7e0ea] px-4 py-2 text-sm font-semibold text-[#30486f] transition hover:bg-[#eff5fc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#30486f]">{link.label} →</Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function ChiSiamoPage() {
  return (
    <article className="mx-auto max-w-6xl space-y-12">
      <section className="rounded-[2rem] bg-[#30486f] px-6 py-10 text-white sm:px-10 sm:py-14 lg:px-14">
        <p className="text-sm font-semibold text-[#dbe7f8]">Chi siamo</p>
        <h1 className="mt-4 max-w-4xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
          Una sola identità. Una rete di persone. Tutta la vita dell’animale.
        </h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-[#e2eaf5]">
          UNIMALIA nasce per mettere in relazione proprietari, associazioni, veterinari e professionisti. Dagli smarrimenti alle adozioni, dall’identità digitale alla continuità delle cure: un progetto costruito intorno all’animale, non intorno a una singola struttura.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="#percorsi" className="rounded-full bg-white px-6 py-3 font-semibold text-[#30486f] hover:bg-[#e8f0fa]">Scopri il progetto passo per passo</Link>
          <Link href="/professionisti/nuovo" className="rounded-full border border-white/60 px-6 py-3 font-semibold hover:bg-white/10">Sei un professionista?</Link>
        </div>
      </section>

      <section className="grid gap-8 lg:grid-cols-[1fr_2fr]">
        <nav aria-label="Indice della pagina" className="self-start rounded-3xl border border-[#e3e9f0] bg-white p-6 lg:sticky lg:top-28">
          <h2 className="font-semibold text-[#30486f]">Il progetto, passo per passo</h2>
          <ol className="mt-4 space-y-3 text-sm text-[#455670]">
            {allSteps.map((step, index) => (
              <li key={step.id}><a href={"#" + step.id} className="flex gap-2 hover:underline"><span className="w-5 shrink-0 text-[#5675a0]">{index + 1}.</span>{step.title}</a></li>
            ))}
          </ol>
          <a href="#futuro" className="mt-5 block text-sm font-semibold text-[#30486f] hover:underline">Le prossime evoluzioni →</a>
        </nav>

        <div id="percorsi" className="min-w-0 space-y-10 scroll-mt-40">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-[#30486f]">Da dove partiamo</h2>
            <p className="mb-6 mt-3 leading-7 text-[#55657d]">Le sezioni del sito dedicate alle famiglie, alle associazioni e alla rete dei professionisti.</p>
            <StepList steps={publicSteps} />
          </div>
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-[#30486f]">La continuità veterinaria</h2>
            <p className="mb-6 mt-3 rounded-2xl border border-[#dbe5ef] bg-[#eaf1fa] p-4 leading-7 text-[#30486f]">
              Queste funzioni descrivono il modello clinico e commerciale in preparazione e collaudo. La disponibilità definitiva e i piani a pagamento saranno comunicati al lancio.
            </p>
            <StepList steps={clinicalSteps} offset={publicSteps.length} />
          </div>
        </div>
      </section>

      <section id="futuro" className="scroll-mt-40 rounded-[2rem] border border-[#e3e9f0] bg-white p-6 sm:p-10">
        <h2 className="text-3xl font-semibold tracking-tight text-[#30486f]">Dove vogliamo arrivare</h2>
        <p className="mt-4 max-w-3xl leading-7 text-[#55657d]">La prossima evoluzione riguarda la collaborazione clinica: condivisione controllata di esami, gestione dei file voluminosi, monitoraggio dello spazio per clinica e strumenti per seguire meglio la storia dell’animale.</p>
        <p className="mt-4 max-w-3xl leading-7 text-[#55657d]">UNIMALIA non nasce per sostituire i gestionali delle cliniche né per erogare prestazioni veterinarie. Vuole collegare realtà diverse, affinché le informazioni disponibili possano accompagnare l’animale nei suoi percorsi di cura.</p>
        <div className="mt-6 flex flex-wrap gap-4 text-sm font-semibold text-[#30486f]">
          <Link href="/scopri-unimalia" className="hover:underline">Guida al funzionamento del sito →</Link>
          <Link href="/privacy" className="hover:underline">Privacy →</Link>
          <Link href="/termini" className="hover:underline">Termini di utilizzo →</Link>
        </div>
      </section>

      <section className="rounded-[2rem] bg-[#e8f0fa] p-6 sm:p-10">
        <h2 className="text-3xl font-semibold tracking-tight text-[#30486f]">Costruiamo questa rete insieme</h2>
        <p className="mt-4 max-w-3xl leading-7 text-[#455670]">Se hai un animale, invita il veterinario e i professionisti che lo seguono. Se lavori nel mondo animale, scopri come entrare nella rete. Se hai smarrito o trovato un animale, parti da una segnalazione.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/identita" className="rounded-full bg-[#30486f] px-5 py-3 text-sm font-semibold text-white hover:bg-[#263b59]">I miei animali</Link>
          <Link href="/professionisti/nuovo" className="rounded-full border border-[#b8c9dd] bg-white px-5 py-3 text-sm font-semibold text-[#30486f] hover:bg-[#f8fbff]">Iscrizione professionisti</Link>
          <Link href="/smarrimenti" className="rounded-full border border-[#b8c9dd] bg-white px-5 py-3 text-sm font-semibold text-[#30486f] hover:bg-[#f8fbff]">Cerca un animale</Link>
        </div>
      </section>
    </article>
  );
}
