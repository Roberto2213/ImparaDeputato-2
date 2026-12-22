# ImparaDeputato

[imparadeputati.it](https://imparadeputati.it) è un sito per imparare a riconoscere i deputati della XIX legislatura: il volto, il gruppo, il posto in Aula. Funziona su telefono e computer, si installa come app e va anche senza rete.

Riscrittura da zero di [roberto2213/imparadeputato](https://github.com/roberto2213/imparadeputato). Non serve un server: sono file statici, quindi l'hosting è gratuito.

## Che cosa fa

- **Allenamento di oggi**: con un tocco, i ripassi in scadenza e qualche volto nuovo, prima presentato e poi chiesto. Gli errori tornano nella stessa partita e la difficoltà cresce con ciò che sai.
- **Guida al primo utilizzo**: attraversa le pagine e illumina ogni funzione. Si rivede dalle impostazioni.
- **Foto dal sito stesso**: copie leggere degli originali della Camera, preparate da `npm run foto`. Se ne manca una si usa l'originale.
- **Otto modalità di allenamento**: Carte (si gira e ci si giudica da soli), Classica (dalla foto al nome), Trova il volto, Di che gruppo è?, Manuale (scrivi cognome e gruppo), Chi siede qui?, Indovina il seggio, Clicca il seggio.
- **Ripasso programmato**: chi sbagli torna presto, chi sai torna dopo giorni o settimane. Sul tabellone dell'Aula si accende il seggio di chi hai imparato: quante risposte esatte di fila servono si sceglie nelle impostazioni.
- **Sfida del giorno**: dieci volti uguali per tutti, con il risultato da condividere.
- **Memoria**: appunti personali su ogni deputato, elenco dei volti che si confondono, partita a metà che si riprende.
- **Filtri** per gruppo, commissione, regione e livello di studio, tempo massimo a domanda, oppure una selezione personale. Risultato finale con record e ripasso degli errori.
- **Ricerca e schede** di tutti i deputati, **gruppi e commissioni** con incarichi e composizione, **mappa dell'emiciclo** con filtri per gruppo e commissione e seggi liberi.
- **Novità**: chi entra, chi esce, chi cambia gruppo o posto, e i controlli fatti sui dati.
- **Amministrazione**: aggiornamento immediato, correzioni a mano, caricamento di file.

## Da dove vengono i dati

Il 1° e il 15 di ogni mese `pipeline/` legge le fonti ufficiali della Camera e le confronta tra loro:

| Dato | Fonte principale |
| --- | --- |
| Chi è in carica, seggio e gruppo | pagina dell'emiciclo su camera.it |
| Anagrafica, mandati, collegi, incarichi | dataset aperti di dati.camera.it |
| Commissioni e altri organi | pagina di ciascun organo |
| Controprova dei gruppi | elenco dei deputati e, se non coincide, scheda personale |

Prima di pubblicare controlla che i totali coincidano con quelli dichiarati dalla Camera (deputati, donne e uomini, regioni), che non ci siano seggi doppi, che le commissioni siano complete e che i cambiamenti non siano sospetti. Se qualcosa non torna **restano online i dati precedenti** e il motivo si legge nella pagina Novità.

I dati stanno in `public/dati/`. Ogni aggiornamento è un commit, quindi la cronologia di Git racconta quando è cambiato che cosa.

## Mettere online il sito

1. Il repository deve essere **pubblico**: così GitHub Pages e GitHub Actions sono gratuiti. Con un repository privato, nel piano gratuito, Pages non è disponibile e i minuti di Actions sono limitati.
2. In **Settings → Pages**, alla voce Source, scegli **GitHub Actions**.
3. In **Actions** avvia “Pubblica il sito”. Da lì in poi ogni modifica su `main` va online da sola.

Il sito è una cartella di file: `npm run build` la crea in `dist/` e qualunque altro hosting statico va bene. Se non sta alla radice del dominio, indica il percorso con `BASE_PATH=/cartella/ npm run build`.

## Aggiornare i dati

In automatico il 1° e il 15 di ogni mese, con “Aggiorna i dati”. A mano, in uno di questi modi:

- dal sito: Impostazioni → Amministrazione (o Ctrl+Maiusc+G) → **Aggiorna ora**;
- dal proprio computer, **senza GitHub Actions**:

  ```bash
  npm run aggiorna
  ```

  poi si salvano i file di `public/dati/` con un commit. `npm run aggiorna -- --prova` controlla senza scrivere, `npm run aggiorna -- --aiuto` elenca le altre opzioni.

### Accesso all'amministrazione

Non ci sono password nel codice né un server che le custodisca. Si entra con un token personale di GitHub (*fine-grained*) limitato a questo repository, con permessi **Contents** e **Actions** in lettura e scrittura. Il token resta nella scheda del browser aperta e viene inviato solo a GitHub.

Le correzioni a mano stanno in `public/dati/correzioni.json`: si sommano ai dati ufficiali, sopravvivono agli aggiornamenti e spariscono da sole quando la Camera riporta lo stesso valore.

## App Android

È il sito stesso, chiuso in un'app con [Capacitor](https://capacitorjs.com). **Si aggiorna da sola**: a ogni apertura confronta la sua versione con quella pubblicata su GitHub Pages e, se è diversa (codice o dati), scarica un pacchetto di circa 300 KB, ne verifica l'impronta e lo usa dall'avvio successivo, o subito toccando “Aggiorna”. Se la versione nuova non parte, torna a quella di prima. Senza rete usa quella che ha.

In più del sito ha il **promemoria di ripasso** (notifica nei giorni in cui c'è qualcuno da ripassare, programmata sul telefono senza server), la **vibrazione** sulle risposte e le **scorciatoie** tenendo premuta l'icona (Ripassa, Allenati, Cerca deputato), due **widget** (“Chi è?” e “Da ripassare”) e il **backup** di progressi e preferenze nell'account Google. L'area di amministrazione resta solo sul sito.

Testi, immagini e risposte per **Google Play** sono in [`store/`](store/README.md).

“Pubblica il sito” prepara il pacchetto a ogni pubblicazione. L'APK va rifatto solo se cambia la parte Android (`android/`, `capacitor.config.ts`, i componenti nativi): se ne occupa “App Android”, da avviare a mano (**Actions → App Android → Run workflow**), che prova l'app in due telefoni simulati, la firma e la mette tra le [versioni](../../releases). Quando si rifà:

1. aumentare `versionCode` e `versionName` in `android/app/build.gradle`;
2. se il sito non può più funzionare con le app già installate, portare allo stesso numero `MIN_SHELL` in `vite.config.ts`: chi ha l'app vecchia riceve l'invito a scaricare la nuova.

La firma usa due segreti del repository (**Settings → Secrets and variables → Actions**): `ANDROID_CHIAVE`, il file della chiave in base64, e `ANDROID_CHIAVE_PASSWORD`. La chiave **non va mai messa nel repository** e va conservata: senza la stessa chiave Android rifiuta gli aggiornamenti dell'APK.

## Lavorare sul codice

Serve Node 22.18 o successivo.

```bash
npm install
npm run dev        # sito in locale
npm test           # prove della logica e delle fonti
npm run test:e2e   # prove nel browser (la prima volta: npx playwright install chromium)
npm run build      # controllo dei tipi e compilazione
npm run build:app  # la versione per l'app Android (serve Node 24 per i comandi di Capacitor)
```

| Cartella | Contenuto |
| --- | --- |
| `src/core/` | modello dei dati, lettura delle fonti, controlli: usata sia dalla pipeline sia dal sito |
| `src/quiz/` | regole delle modalità, punteggi, ripasso programmato |
| `src/app/` | interfaccia (Preact) |
| `src/sw.js` | uso senza rete |
| `app/`, `android/` | pacchetto degli aggiornamenti, prova nell'emulatore, progetto Android |
| `pipeline/` | scaricamento e aggiornamento dei dati, senza dipendenze |
| `tests/` | prove, con estratti reali delle pagine della Camera |

## Licenze

Progetto didattico indipendente, non affiliato né approvato dalla Camera dei deputati. Realizzato da Roberto Bastevole.

Codice: [CC BY-SA 4.0](LICENSE). Dati: [dati.camera.it](https://dati.camera.it) e [camera.it](https://www.camera.it), CC BY-SA. Foto: Camera dei deputati, [CC BY-NC-ND 4.0](public/foto/LICENZA.txt), solo per usi non commerciali. Grafica: [Bootstrap Italia](https://github.com/italia/bootstrap-italia), BSD 3-Clause. Carattere Titillium Web: SIL Open Font License ([src/fonts/OFL.txt](src/fonts/OFL.txt)). App: [Capacitor](https://github.com/ionic-team/capacitor), MIT, e [capacitor-updater](https://github.com/Cap-go/capacitor-updater), MPL-2.0.
