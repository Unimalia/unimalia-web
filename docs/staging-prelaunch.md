# UNIMALIA — collaudo separato dalla produzione

## Prima di eseguire test con account o dati

1. Creare un progetto Supabase dedicato; applicare schema, RLS, RPC e funzioni versionate, senza copiare account o cartelle cliniche reali. Confrontare le migrazioni con il progetto di produzione prima di ogni rilascio.
2. Creare un progetto Vercel separato, con hostname **staging.unimalia.it** protetto tramite autenticazione/accesso limitato. Bloccare indicizzazione con X-Robots-Tag noindex, nofollow e robots.txt Disallow: / su staging. La protezione accessi è necessaria anche per gli asset. Impostare `UNIMALIA_DEPLOYMENT_MODE=staging` soltanto sul progetto separato (non sulla produzione) prima del build e del deploy. Il codice applica noindex globale, robots disallow e sitemap vuota nelle anteprime Vercel e in staging; verificare che le variabili di sistema Vercel siano esposte. Questi accorgimenti non sostituiscono la protezione accessi né provano l'isolamento delle risorse.
3. Configurare il progetto esclusivamente con chiavi di staging: Supabase pubblica e server, bucket R2 dedicato (nessun accesso al bucket produzione), Orthanc isolato, Stripe test mode quando attivo, posta intercettata o consentita solo verso indirizzi di test, Sentry separato, cron disattivati finché non isolati. Nessun dato/credenziale reale. Verificare anche i callback e URL di ritorno.
4. Creare due cliniche sintetiche A e B, un proprietario gratuito, uno Premium simulato, due veterinari approvati e abilitati, un veterinario non pagante, un assistente e un profilo non approvato/sospeso. Creare animali con autorizzazioni distinte e file DICOM sintetici senza dati personali.
5. Ottenere conferma esplicita dell'isolamento delle risorse e della destinazione effettiva del deploy prima di eseguire i test. Il controllo Playwright verifica URL/configurazione dichiarati dal runner, **non** può attestare da solo che il server remoto usi le risorse corrette.

## Comandi

- Produzione: `python3 scripts/public-site-audit.py` (solo GET anonimi su URL fissi, niente login o dati).
- Regressioni locali: `node --test tests/*.test.mjs`.
- Preflight HTTP: `npm run test:e2e:preflight` dopo il provisioning e la conferma di isolamento, prima dei test con credenziali. Solo GET, senza seguire redirect: verifica accesso anonimo negato dalle API, header anti-indicizzazione, robots e sitemap vuota. Se il controllo accessi dello staging blocca il runner, il test resta non verificato; non disabilitare le protezioni.
- Collaudo Playwright: configurare le variabili qui sotto nel runner protetto; non inserirle nel repository. Il comando esistente `npm run test:e2e` è bloccato senza conferma.

```dotenv
E2E_STAGING_CONFIRMED=synthetic-only
E2E_BASE_URL=https://staging.unimalia.it
E2E_STAGING_SUPABASE_URL=https://<progetto-test>.supabase.co
NEXT_PUBLIC_SUPABASE_URL=https://<progetto-test>.supabase.co
SUPABASE_URL=https://<progetto-test>.supabase.co
# Credenziali sintetiche E2E solo in variabili protette, mai in Git.
```

Per esecuzione locale è ammesso localhost, con Supabase locale o progetto test isolato. Non riutilizzare un server già in ascolto. I test clinici esistenti con azioni o assert TODO sono esplicitamente marcati fixme finché non possiedono fixture e verifiche reali. La configurazione non attiva screenshot, video o trace.

## Matrice minima obbligatoria di rilascio

| Caso | Risultato atteso da verificare |
|---|---|
| Superadmin approva/sospende/revoca veterinario | Ruoli e accessi coerenti anche dopo nuova sessione |
| Veterinario A o B senza grant | Nessun accesso alla cartella di un animale non autorizzato |
| Veterinario A pagante con grant lettura/scrittura | Solo operazioni incluse nel grant; test incrociato clinica B |
| Operatore assistente e PIN | Nessun privilegio superiore, cambio clinica e PIN controllati |
| Grant revocato o scaduto | Lettura, upload e firma multipart cessano |
| Proprietario gratuito | Ricezione referti, nessun accesso autonomo allo storico Premium; canale richieste dati separato |
| Proprietario Premium simulato | Storico disponibile per i propri animali, mai per animali altrui |
| Veterinario non pagante con link | Solo il file autorizzato, scadenza, revoca e rinnovo |
| DICOM | Pausa, ripresa (ricaricamento e browser diversi), errore rete, integrità, annullamento con PIN da implementare |
| Spazio clinica | Contatore separato A/B, nessun doppio addebito; verifica in bozza prima di Stripe |
| Pubblicazione annuncio | Solo staging, verifica creazione e rimozione dell'elemento sintetico |
| SEO | Produzione indicizzabile; staging e pagine private non indicizzabili |

Stato: predisposizione del controllo e del protocollo, non attestazione del collaudo clinico. Non dichiarare pronto il rilascio finché la matrice non è eseguita e documentata. Search Console verifica l'indicizzazione effettiva, distinta dai controlli tecnici su canonical, sitemap e robots.txt.
