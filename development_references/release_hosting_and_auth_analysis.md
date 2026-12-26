# Analisi di hosting, autenticazione e salvataggi (step 11)

La soluzione approvata è **Firebase** (Auth e Firestore) per account e salvataggi, con **Cloudflare Pages** per pubblicare il gioco. Costa 0 €, non richiede un server da gestire e include il login con Google e con email e password.

- **Stato:** approvata il 2026-12-24, sia Firebase sia Cloudflare Pages. Il gioco è pubblicato su `https://game-dnd.pages.dev`. Account e salvataggi sono sviluppati e usano Firebase.
- **Data dell'analisi:** 2026-12-24. I limiti dei piani free possono cambiare.
- **Verifica:** i limiti vengono dalle pagine ufficiali, salvo dove indicato. La configurazione già attiva è descritta in [Strumenti e configurazione](#strumenti-e-configurazione).

## Decisione approvata

**Firebase** gestisce account e salvataggi, con il piano gratuito Spark. La scelta accetta che Firebase Authentication tratti i dati degli account, come email e indirizzo IP, solo negli USA. L'informativa privacy deve indicarlo.

**Cloudflare Pages** pubblica il gioco, con il piano gratuito.

Supabase resta la seconda scelta, se in futuro i dati degli account dovessero restare in UE.

## Requisiti

- Pubblicare il gioco gratuitamente, con pochi utenti e poco traffico nella fase di test.
- Permettere registrazione e salvataggio delle partite in modo sicuro.
- Permettere l'accesso con l'account Google già connesso nel browser.
- Mantenere la modalità ospite, con i salvataggi solo sul dispositivo.

L'hosting Linux su Aruba è disponibile, ma non è un vincolo.

## Account e salvataggi

| Soluzione               | Piano free                                                   | Limite principale                                                                      | Giudizio             |
| ----------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------- | -------------------- |
| Firebase                | 50K utenti/mese, 1 GiB, 50K letture e 20K scritture/giorno   | Auth tratta i dati solo negli USA                                                      | Prima scelta         |
| Supabase                | 50K utenti/mese, 500 MB, 5 GB di traffico, 2 progetti attivi | Pausa dopo 1 settimana di inattività, nessun backup automatico                         | Seconda scelta       |
| Neon con Auth           | 60K utenti/mese, 1 GB per progetto, 100 CU-ore/mese          | Integrazione da valutare                                                               | Riserva              |
| Cloudflare Workers e D1 | 100K richieste/giorno, 5 GB                                  | Login da costruire, 10 ms di CPU per richiesta sono pochi per l'hashing delle password | Troppo lavoro        |
| Clerk                   | 50K utenti di ritorno/mese, 3 login social                   | Solo autenticazione, serve un database a parte                                         | Un servizio in più   |
| Appwrite                | 2 progetti                                                   | Altri limiti non leggibili nelle pagine consultate                                     | Non valutabile       |
| PocketBase              | Software gratuito                                            | Richiede un server proprio, sconsigliato dagli autori per applicazioni critiche        | Scartato             |
| Aruba                   | Già disponibile: PHP 8, MySQL 8, SSL                         | Login, reset password e protezioni da sviluppare. MySQL è un extra opzionale su Basic  | Scartato per account |

Due differenze pesano a favore di Firebase in questa fase:

- **Pausa:** con pochi tester un progetto Supabase può fermarsi, e va riattivato a mano.
- **Email:** senza un SMTP proprio, Supabase scrive solo ai membri del progetto, con un massimo di 2 email all'ora. Firebase invia fino a 1.000 email di verifica e 150 di reset password al giorno.

## Pubblicazione

| Soluzione        | Piano free                                                   | Nota                                                               | Giudizio       |
| ---------------- | ------------------------------------------------------------ | ------------------------------------------------------------------ | -------------- |
| Cloudflare Pages | Traffico statico illimitato, 500 build/mese, 25 MiB per file | Fino a 20.000 file per sito                                        | Prima scelta   |
| Firebase Hosting | 10 GB, 360 MB di traffico/giorno                             | Circa 40 download completi al giorno con la build attuale (8,8 MB) | Alternativa    |
| GitHub Pages     | 1 GB per sito, 100 GB/mese                                   | Non ammette transazioni sensibili, come l'invio di password        | Alternativa    |
| Vercel           | 100 GB/mese                                                  | Vincoli sull'uso commerciale da verificare                         | Alternativa    |
| Netlify          | 300 crediti, pari a circa 15 GB oppure 20 deploy             | Il comportamento oltre la soglia non è indicato                    | Limiti stretti |
| itch.io          | 500 MB, 1.000 file                                           | Il gioco gira in un iframe, che può complicare il login Google     | Vetrina        |
| Aruba            | Già disponibile                                              | Deploy da configurare                                              | Alternativa    |

Il gioco può partire dall'indirizzo gratuito `*.pages.dev`. Un dominio proprio si può collegare in seguito.

## Login con Google

- **Account già connesso:** Google One Tap propone l'account attivo nel browser. Serve anche il pulsante "Accedi con Google", perché One Tap non compare sempre.
- **Permessi:** bastano `openid`, `email` e `profile`. Con questi permessi non serve registrare i tester.
- **Verifica:** Google la richiede per mostrare nome e logo dell'app nella schermata di consenso.

## Sicurezza e obblighi

- **Password:** le gestisce Firebase. Il gioco non le conserva.
- **Accesso ai dati:** le regole Firestore devono limitare ogni utente al proprio salvataggio e controllarne formato e dimensione. La configurazione Firebase nel client è pubblica, quindi la protezione dipende da queste regole, che vanno testate.
- **Salvataggi alterati:** un giocatore potrà modificare il proprio salvataggio. È accettabile finché non ci sono classifiche o multiplayer.
- **Costi:** il piano Spark non richiede una carta. Oltre la quota il servizio si blocca senza addebiti.
- **Privacy:** servono un'informativa, la cancellazione dell'account e una regola per i minori. In Italia il consenso digitale parte da 14 anni.
- **Licenza:** la versione pubblica deve mostrare l'attribuzione Creative Commons dell'SRD.

## Account e salvataggi nel gioco

- **Isolamento del servizio:** il gioco conosce solo l'interfaccia `Cloud` in `src/core/cloud.ts`. `src/core/firebase.ts` la realizza con Firebase e si scarica in un file separato, senza rallentare l'avvio.
- **Formato di salvataggio:** `src/core/save-file.ts` scrive e legge la partita con un numero di versione. Un campo aggiunto in seguito prende il valore iniziale nei salvataggi vecchi.
- **Partite sul dispositivo:** `src/core/local-saves.ts` conserva le partite in IndexedDB. `src/core/saves.ts` le allinea con quelle online. Le regole Firestore sono le stesse con o senza rete.
- **Mappa generata:** è salvata con la partita.
- **Auto-save e due dispositivi:** le regole sono in `core_gameplay_logic_specification.md`, sezione 1.
- **Verifica dell'email:** chi si registra con email e password deve aprire il link ricevuto prima di poter salvare.
- **Eliminazione dell'account:** cancella anche i salvataggi. Firebase la accetta solo entro 5 minuti dall'accesso, quindi il gioco può chiedere di accedere di nuovo.
- **Età:** il gioco è pensato dai 10 anni in su. Sotto i 14 anni serve il consenso di un genitore per creare l'account.
- **Informativa privacy:** è nel gioco, nelle pagine di accesso e in Account. Il testo va fatto controllare.
- **Google One Tap:** non è attivo. C'è il pulsante "Accedi con Google".

## Strumenti e configurazione

Stato al 2026-12-24. **Vincolo:** si usano solo piani free. Il progetto Firebase resta su Spark, senza passare a Blaze, e Cloudflare resta sul piano gratuito.

### Strumenti usati

Nessuno strumento è installato nel progetto o a livello globale: `package.json` non è cambiato. `npx` scarica le CLI nella cache dell'utente (`~/.npm/_npx`) e le esegue da lì.

| Strumento           | Uso                                         | Comando                            |
| ------------------- | ------------------------------------------- | ---------------------------------- |
| `wrangler`          | Pubblicazione su Cloudflare Pages           | `npx --yes wrangler`               |
| `firebase-tools`    | Database e regole Firestore                 | `npx --yes firebase-tools`         |
| Emulatore Firestore | Prova locale delle regole, richiede Java 25 | Container `eclipse-temurin:25-jre` |

### Account e credenziali

Gli account Cloudflare e Firebase sono quelli personali del proprietario del progetto. Le credenziali restano sul computer, fuori dal repository, e non vanno copiate né condivise.

| Servizio   | Console                                                                               | Credenziali locali                                    | Controllo dell'accesso                | Uscita                            |
| ---------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------- | --------------------------------- |
| Cloudflare | [dash.cloudflare.com](https://dash.cloudflare.com)                                    | `~/Library/Preferences/.wrangler/config/default.toml` | `npx --yes wrangler whoami`           | `npx --yes wrangler logout`       |
| Firebase   | [game-dnd-590e2](https://console.firebase.google.com/project/game-dnd-590e2/overview) | `~/.config/configstore/firebase-tools.json`           | `npx --yes firebase-tools login:list` | `npx --yes firebase-tools logout` |

### Configurazione di Firebase

- **Progetto:** `game-dnd-590e2`.
- **App web:** `game-dnd`. I suoi identificativi sono pubblici e si trovano in `src/core/firebase.ts`.
- **Login:** Google ed email/password, attivati dal proprietario nella console, sezione Authentication. Qui compaiono anche gli account dei giocatori.
- **Domini autorizzati per il login:** `localhost` e `game-dnd.pages.dev`.
- **Database:** Firestore `(default)`, regione `europe-west8` (Milano). La regione non si può cambiare.

I file nel repository sono:

- `.firebaserc`: collega il repository al progetto Firebase.
- `firebase.json`: indica database, regione e file delle regole.
- `firestore.rules`: regole di accesso ai dati.
- `tests/rules/firestore.test.mjs`: test delle regole sull'emulatore.

Le regole accettano tre salvataggi per giocatore, in `saves/{uid}/slots/1`, `2` e `3`. Ogni salvataggio ha questi campi:

- `name`: nome scelto dal giocatore, da 1 a 24 caratteri.
- `version`: numero di versione del formato.
- `state`: la partita in formato testo, massimo 100.000 caratteri. Una partita occupa meno di 20.000 caratteri.
- `updatedAt`: data del salvataggio, impostata dal server.

### Lista dei tester

I salvataggi sono aperti a tutti dal 2026-12-25: basta un account con email verificata. La lista resta nel database, ma conta solo quando il gioco è [chiuso ai tester](#chiudere-di-nuovo-ai-soli-tester).

Con il gioco chiuso, chi non è in lista può creare un account e giocare. Se prova a salvare, il gioco spiega che l'account non è abilitato.

Per aggiungere un tester:

1. Aprire [Firestore nella console](https://console.firebase.google.com/project/game-dnd-590e2/firestore).
2. Aprire la raccolta `testers` e premere **Aggiungi documento**.
3. Usare come ID del documento l'email in minuscolo. I campi sono liberi.
4. Salvare. La modifica vale subito, senza pubblicare il gioco.

Per togliere un tester basta eliminare il suo documento. Le email non vanno scritte nel repository.

### Aprire il gioco a tutti

L'accesso ai salvataggi dipende dalla funzione `isTester()` in `firestore.rules`. Il gioco non va ripubblicato.

Prima di aprire:

- Far controllare l'informativa privacy.
- Tenere conto dei limiti gratuiti giornalieri di Firestore, cioè 50.000 letture e 20.000 scritture. Oltre il limite i salvataggi si fermano fino al giorno dopo, senza addebiti.

Per aprire:

1. In `firestore.rules`, lasciare nella funzione solo il controllo dell'email verificata:

   ```text
   function isTester() {
     return request.auth.token.email_verified == true;
   }
   ```

2. Unire la modifica in `master` con una pull request, così il repository corrisponde alle regole attive.
3. Pubblicare le regole con il comando di [Provare e pubblicare le regole](#provare-e-pubblicare-le-regole).

Nella stessa pull request va adattato `tests/rules/firestore.test.mjs`: con le regole aperte chi non è in lista salva e carica, con le regole chiuse riceve un errore `403`.

La raccolta `testers` va conservata, perché serve per richiudere il gioco.

### Chiudere di nuovo ai soli tester

1. In `firestore.rules`, rimettere il controllo della lista:

   ```text
   function isTester() {
     return request.auth.token.email_verified == true
       && exists(/databases/$(database)/documents/testers/$(request.auth.token.email));
   }
   ```

2. Controllare che la raccolta `testers` contenga le email giuste.
3. Adattare `tests/rules/firestore.test.mjs`: il test `a verified player who is not in the tester list saves and loads` deve aspettarsi `403`. Poi unire la modifica in `master` e pubblicare le regole.

Gli account e i salvataggi di chi non è in lista restano nel database. Quei giocatori non possono più caricarli o aggiornarli, ma possono eliminare l'account. Se il gioco riapre, ritrovano le loro partite.

### Chiave API

La chiave API è visibile nel codice e nel browser, e non si può nascondere. Identifica il progetto Firebase, ma non dà accesso ai dati, che sono protetti dal login e dalle regole Firestore.

La chiave accetta richieste solo dai siti autorizzati. La restrizione è attiva dal 2026-12-25. Per modificarla:

1. Aprire [le credenziali nella console Google Cloud](https://console.cloud.google.com/apis/credentials?project=game-dnd-590e2) e scegliere la chiave del browser.
2. In **Restrizioni delle applicazioni** scegliere **Siti web**.
3. Inserire questi indirizzi:
   - `https://game-dnd.pages.dev/*`: il gioco pubblicato.
   - `https://game-dnd-590e2.firebaseapp.com/*`: la finestra di accesso con Google e i link inviati per email.
   - `http://localhost:5173/*`: lo sviluppo in locale.

Un nuovo dominio del gioco va aggiunto qui e nei [domini autorizzati per il login](https://console.firebase.google.com/project/game-dnd-590e2/authentication/settings). Da un indirizzo non autorizzato, come l'IP del computer nella rete locale, accesso e salvataggi non funzionano.

### Provare e pubblicare le regole

Con un emulatore Firestore attivo su `127.0.0.1:8080`:

```bash
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node --test tests/rules/firestore.test.mjs
npx --yes firebase-tools deploy --only firestore:rules --project game-dnd-590e2
```

Il primo comando prova le regole in locale, il secondo le pubblica.

### Provare gli account in locale

`npm run dev` usa il progetto Firebase vero. Il login con Google funziona da `localhost`, ma non da un indirizzo IP della rete locale.

Per non toccare i dati veri, avviare gli emulatori Auth (porta `9099`) e Firestore (porta `8080`) con il progetto `demo-game-dnd`, poi aprire il gioco con `?cloud=emulator`. I test nel browser usano invece un servizio finto, che vive nel browser.

### Pubblicare il gioco

La pubblicazione parte solo a mano da GitHub. Un push non pubblica nulla.

1. Aprire [il workflow Publish](https://github.com/balo85/game_dnd/actions/workflows/publish.yml).
2. Premere **Run workflow** e scegliere `master`.

Il workflow esegue i test, crea la build e pubblica su Cloudflare Pages nel progetto `game-dnd`. Se un test fallisce, non pubblica. Accetta solo l'avvio da parte del proprietario del repository.

L'ambiente `production` di GitHub è utilizzabile solo da `master` e contiene:

- `CLOUDFLARE_API_TOKEN`: secret con un token dell'account Cloudflare limitato a Pages. Se scade va creato di nuovo.
- `CLOUDFLARE_ACCOUNT_ID`: variabile con l'ID dell'account Cloudflare.

### Gioco offline e aggiornamenti

La build scrive `sw.js`, il service worker che conserva una versione completa del gioco sul dispositivo. Il modello è in `tools/pwa/sw.js`, il plugin di Vite in `tools/pwa/plugin.mjs`.

- **Primo scarico:** circa 15 MB. Ogni browser scarica un solo formato della musica.
- **Aggiornamento:** pubblicare basta. Il gioco scarica solo i file cambiati e controlla che siano tutti della stessa versione. Se lo scarico si interrompe, resta in uso la versione precedente.
- **File nuovi:** entrano da soli nell'elenco, perché il plugin legge la cartella della build.
- **Sviluppo:** `npm run dev` non usa il service worker. Per provarlo, usare `npm run build` e `npm run preview`.

### Statistiche delle visite

Le visite si contano con Cloudflare Web Analytics, gratuito e senza cookie. Google Analytics non è usato: il gioco non lo carica.

Per attivare le statistiche:

1. Nella [dashboard Cloudflare](https://dash.cloudflare.com), aprire **Workers & Pages** e il progetto `game-dnd`.
2. In **Metrics**, premere **Enable** sotto Web Analytics.
3. Pubblicare il gioco: Cloudflare aggiunge lo script alla pagina dalla pubblicazione successiva. Nel codice non serve nulla.

Una visita è un'apertura del gioco da un link diretto o da un altro sito. Chi torna più volte conta più volte, quindi il numero di visite supera quello delle persone. Gli account registrati si contano nella console Firebase, sezione Authentication.

L'informativa privacy nel gioco descrive queste statistiche. Va aggiornata se cambia lo strumento.

### Protezioni del repository

- `master` si aggiorna solo con una pull request.
- Nessuno può cancellare `master` o fare force push.
- I workflow delle pull request di esterni richiedono l'approvazione del proprietario.

### Da fare

- Far controllare l'informativa privacy: il gioco è già aperto a tutti.

## Fonti

- **Firebase:** [prezzi](https://firebase.google.com/pricing), [limiti email](https://firebase.google.com/docs/auth/limits), [privacy](https://firebase.google.com/support/privacy), [regioni Firestore](https://firebase.google.com/docs/firestore/locations)
- **Supabase:** [prezzi](https://supabase.com/pricing), [SMTP](https://supabase.com/docs/guides/auth/auth-smtp), [login Google](https://supabase.com/docs/guides/auth/social-login/auth-google), [pausa dei progetti](https://supabase.com/docs/guides/platform/free-project-pausing)
- **Cloudflare:** [limiti di Pages](https://developers.cloudflare.com/pages/platform/limits/), [traffico statico](https://developers.cloudflare.com/pages/functions/pricing/), [prezzi di Workers](https://developers.cloudflare.com/workers/platform/pricing/), [prezzi di D1](https://developers.cloudflare.com/d1/platform/pricing/)
- **Altri backend:** [Neon](https://neon.com/pricing), [Clerk](https://clerk.com/pricing), [Appwrite](https://appwrite.io/docs/advanced/billing/free), [PocketBase](https://pocketbase.io/faq/), [Aruba](https://hosting.aruba.it/hosting/linux.aspx)
- **Altri hosting:** [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [Vercel](https://vercel.com/pricing), [Netlify](https://www.netlify.com/pricing/), [itch.io](https://itch.io/docs/creators/html5)
- **Google:** [One Tap](https://developers.google.com/identity/gsi/web/guides/overview), [tester e permessi](https://support.google.com/cloud/answer/15549945), [verifica dell'app](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification)
