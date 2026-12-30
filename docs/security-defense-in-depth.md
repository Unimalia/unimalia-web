# Sicurezza a più livelli — impostazione pre-lancio

Obiettivo: ridurre probabilità e impatto di abusi automatizzati, anche assistiti da IA, furti di credenziali, errori applicativi e compromissioni della supply chain. Nessun controllo rende il sistema invulnerabile. Le impostazioni dei fornitori sotto indicate richiedono verifica e attivazione separata; questo documento non ne certifica l'attivazione.

## Controlli applicativi

- Challenge Turnstile obbligatoria e verificata sul server, distinta per pubblicazione, foto, contatto e risposta. In assenza di configurazione o in caso di errore, nessuna operazione viene autorizzata.
- Accesso alle conversazioni con confronto esatto e ruolo univoco. La dichiarazione di un indirizzo email già associato non autentica il mittente.
- Foto pubbliche decodificate, limitate e ricodificate senza metadati; allegati di consulti scaricabili, non eseguiti come pagine dello stesso dominio.
- Protezioni aggiuntive per le richieste mutanti a profilo e superadmin; autorizzazioni indipendenti lato server restano obbligatorie.
- Minimizzazione della telemetria, niente invio automatico delle URL private a sistemi di analisi. Nessuna cache o referer sui percorsi sensibili.
- Scansione delle dipendenze, controllo credenziali, typecheck e test anche nelle esecuzioni automatiche giornaliere. I risultati inconclusivi degli scanner pubblici non sono successi.

## Configurazione operativa da verificare prima del lancio

1. Account nominativi, MFA resistente al phishing (preferibilmente passkey/chiavi fisiche), due strumenti di recupero custoditi separatamente; niente account o chiavi condivisi. Imporre MFA ai superadmin dopo aver provato iscrizione, recupero e revoca in staging. Migrare il riconoscimento del fondatore verso un identificativo immutabile autorizzato lato server.
2. Cloudflare: regole WAF gestite, mitigazione bot/DDoS, rate limit distinti per login, reset password, email, messaggi, immagini e API sensibili, con limiti per account/clinica e non soltanto IP. Usare limiti e allarmi iniziali calibrati, testare reti condivise da cliniche. Verificare che l'origine non sia raggiungibile aggirando il proxy. Nessun piano a pagamento attivato automaticamente.
3. Supabase: RLS e autorizzazioni per ogni tabella e bucket privato, policy di test tra cliniche, sessioni revocabili, segreti server-only. Separare privilegi di produzione e staging.
4. Storage/Orthanc: accesso privato, credenziali a scopo minimo, budget e quote per clinica, link temporanei e revocabili. Verificare che anche l'accesso diretto al viewer e al backend richieda autorizzazione, che non si possa aggirare la scadenza del link e che download incompleti non diventino oggetti permanenti. Non dichiarare questo controllo verificato senza test end-to-end.
5. GitHub/deploy: proteggere main, richiedere CI verde, permessi minimi delle azioni, revisione dipendenze, protezione dei segreti, autenticazione robusta anche per email e registrar. Separare segreti staging/produzione, ruotare quelli esposti e usare credenziali temporanee quando supportato.
6. Backup cifrati con immutabilità o copia isolata, prova di ripristino in ambiente separato. Allarmi su anomalie di autenticazione, accessi clinici, invio massivo, consumo storage, modifiche amministrative e costi. Definire contatti, revoca immediata, ripristino e valutazione delle notifiche in caso di incidente.
7. Test pre-lancio: utenti di prova, dati sintetici, stesso/altro veterinario e clinica, ruoli e abbonamenti, link DICOM validi/scaduti/revocati, upload interrotto/ripreso, foto e segnalazioni, reset/MFA, limiti email. Non usare dati reali né effettuare stress test sulla produzione.
8. Riesame mensile delle regole e dopo ogni nuova funzione o incidente; aggiornamenti tempestivi, audit indipendente prima del lancio e periodicamente. Priorità basata su impatto e rischio, non sul nome del metodo di attacco.

La telemetria delle performance e l'analisi globale delle visite sono sospese in favore della riservatezza; eventuale reintroduzione soltanto sulle pagine pubbliche autorizzate con configurazione verificata, minimizzazione e consenso ove richiesto.
