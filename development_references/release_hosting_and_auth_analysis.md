# Analisi di hosting, autenticazione e salvataggi (step 11)

La soluzione approvata è **Firebase** (Auth e Firestore) per account e salvataggi, con **Cloudflare Pages** per pubblicare il gioco. Costa 0 €, non richiede un server da gestire e include il login con Google e con email e password.

- **Stato:** approvata il 2026-12-24, sia Firebase sia Cloudflare Pages. Database e regole Firestore sono attivi, mentre il gioco non usa ancora Firebase e non è pubblicato.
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
- Mantenere la modalità ospite, senza salvataggio.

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

## Impatto sul gioco

- **Formato di salvataggio:** `Session` in `src/core/session.ts` prevede solo `mode: 'guest'` e contiene `rng`, una funzione che non si può salvare. Serve un formato separato con un numero di versione, così le partite restano leggibili quando il gioco cambia.
- **Mappa generata:** va salvata, oppure la partita riprende dall'ultimo rifugio.
- **Auto-save:** le specifiche lo prevedono all'ingresso in un rifugio, dopo una vittoria, dopo il crafting e al passaggio di livello.
- **Due dispositivi:** la proposta è avvisare il giocatore prima di sovrascrivere un salvataggio più recente.
- **Isolamento del servizio:** una piccola interfaccia (`login`, `load`, `save`) permette di sostituire Firebase senza toccare il resto del gioco.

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
- **Login:** Google ed email/password, attivati dal proprietario nella console, sezione Authentication. Qui compaiono anche gli account dei giocatori.
- **Database:** Firestore `(default)`, regione `europe-west8` (Milano). La regione non si può cambiare.

I file nel repository sono:

- `.firebaserc`: collega il repository al progetto Firebase.
- `firebase.json`: indica database, regione e file delle regole.
- `firestore.rules`: regole di accesso ai dati.
- `tests/rules/firestore.test.mjs`: test delle regole sull'emulatore.

Le regole accettano un salvataggio per giocatore in `saves/{uid}`, con i campi `version`, `state` (testo, massimo 100.000 caratteri) e `updatedAt`. Il formato si può rivedere durante lo sviluppo dello step 11.

### Lista dei tester

Solo chi è in lista, con email verificata, può salvare e caricare. Gli altri possono creare un account, ma non salvare.

Per aggiungere un tester:

1. Aprire [Firestore nella console](https://console.firebase.google.com/project/game-dnd-590e2/firestore).
2. Aprire la raccolta `testers` e aggiungere un documento.
3. Usare come ID del documento l'email in minuscolo. I campi sono liberi.

Per togliere un tester basta eliminare il suo documento. Le email non vanno scritte nel repository.

### Provare e pubblicare le regole

Con un emulatore Firestore attivo su `127.0.0.1:8080`:

```bash
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node --test tests/rules/firestore.test.mjs
npx --yes firebase-tools deploy --only firestore:rules --project game-dnd-590e2
```

Il primo comando prova le regole in locale, il secondo le pubblica.

### Pubblicare il gioco

La pubblicazione parte solo a mano da GitHub. Un push non pubblica nulla.

1. Aprire [il workflow Publish](https://github.com/balo85/game_dnd/actions/workflows/publish.yml).
2. Premere **Run workflow** e scegliere `master`.

Il workflow esegue i test, crea la build e pubblica su Cloudflare Pages nel progetto `game-dnd`. Se un test fallisce, non pubblica. Accetta solo l'avvio da parte del proprietario del repository.

L'ambiente `production` di GitHub è utilizzabile solo da `master` e contiene:

- `CLOUDFLARE_API_TOKEN`: secret con un token dell'account Cloudflare limitato a Pages. Se scade va creato di nuovo.
- `CLOUDFLARE_ACCOUNT_ID`: variabile con l'ID dell'account Cloudflare.

### Protezioni del repository

- Solo gli amministratori possono aggiornare `master`.
- Nessuno può cancellare `master` o fare force push.
- I workflow delle pull request di esterni richiedono l'approvazione del proprietario.

### Da fare

- Creare il progetto Cloudflare Pages.
- Registrare l'app web in Firebase e aggiungere il dominio del sito ai domini autorizzati per il login.
- Sviluppare login e salvataggi nel gioco.

## Fonti

- **Firebase:** [prezzi](https://firebase.google.com/pricing), [limiti email](https://firebase.google.com/docs/auth/limits), [privacy](https://firebase.google.com/support/privacy), [regioni Firestore](https://firebase.google.com/docs/firestore/locations)
- **Supabase:** [prezzi](https://supabase.com/pricing), [SMTP](https://supabase.com/docs/guides/auth/auth-smtp), [login Google](https://supabase.com/docs/guides/auth/social-login/auth-google), [pausa dei progetti](https://supabase.com/docs/guides/platform/free-project-pausing)
- **Cloudflare:** [limiti di Pages](https://developers.cloudflare.com/pages/platform/limits/), [traffico statico](https://developers.cloudflare.com/pages/functions/pricing/), [prezzi di Workers](https://developers.cloudflare.com/workers/platform/pricing/), [prezzi di D1](https://developers.cloudflare.com/d1/platform/pricing/)
- **Altri backend:** [Neon](https://neon.com/pricing), [Clerk](https://clerk.com/pricing), [Appwrite](https://appwrite.io/docs/advanced/billing/free), [PocketBase](https://pocketbase.io/faq/), [Aruba](https://hosting.aruba.it/hosting/linux.aspx)
- **Altri hosting:** [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [Vercel](https://vercel.com/pricing), [Netlify](https://www.netlify.com/pricing/), [itch.io](https://itch.io/docs/creators/html5)
- **Google:** [One Tap](https://developers.google.com/identity/gsi/web/guides/overview), [tester e permessi](https://support.google.com/cloud/answer/15549945), [verifica dell'app](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification)
