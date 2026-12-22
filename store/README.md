# Pubblicare su Google Play

Il file da caricare è `app-release.aab` (non l'APK), firmato con la chiave dell'app, che fa da **chiave di caricamento**.

## Scheda dello Store

- **Nome** (max 30): ImparaDeputato
- **Categoria**: Istruzione. Gratuita, senza annunci né acquisti
- **Descrizione breve** (max 80): Impara volti, gruppi e seggi dei deputati. Progetto indipendente, non ufficiale.
- **Icona**: `icona-512.png`. **Immagine in evidenza**: `immagine-in-evidenza.png`. **Schermate**: `schermate/`
- **Informativa sulla privacy**: https://roberto2213.github.io/ImparaDeputato-2/privacy

**Descrizione completa** (max 4000). Avviso di indipendenza e fonti sono richiesti per le app che mostrano [informazioni pubbliche](https://support.google.com/googleplay/android-developer/answer/9514050): non vanno tolti.

```text
Impara a riconoscere i deputati della Repubblica: il volto, il gruppo parlamentare e il posto in Aula.

ImparaDeputato è un progetto didattico INDIPENDENTE. Non è un'app della Camera dei deputati, non la rappresenta e non è collegata ad alcun ente pubblico o partito.

ALLENAMENTO DI OGGI
Pochi minuti al giorno: ti presenta volti nuovi, te li richiede poco dopo e riporta chi stai per dimenticare.

OTTO MODI DI ALLENARSI
• Carte: guarda la foto, prova a ricordare, gira la carta
• Classica: vedi la foto, scegli il nome
• Trova il volto: leggi il nome, scegli la foto
• Di che gruppo è?: scegli il gruppo parlamentare
• Manuale: scrivi cognome e gruppo
• Chi siede qui?: scegli chi occupa il seggio acceso
• Indovina il seggio: scrivi il numero
• Clicca il seggio: trova il posto nella mappa

RIPASSO SU MISURA
Chi sbagli torna presto, chi sai torna dopo qualche giorno. Decidi tu dopo quante risposte esatte un deputato è imparato, e alleni solo un gruppo, una commissione o i deputati che scegli.

SFIDA DEL GIORNO
Dieci volti, uguali per tutti: gioca e condividi il risultato.

PER RICORDARE MEGLIO
Scrivi un appunto su ogni deputato e scopri quali volti confondi.

CERCA E ESPLORA
• Gruppi e commissioni, con incarichi e composizione
• Elenco completo, con ricerca per nome, gruppo, commissione o seggio
• Scheda con incarichi, circoscrizione e posto in Aula
• Mappa interattiva dell'emiciclo
• Novità: chi entra, chi cessa, chi cambia gruppo

FATTA PER ANDROID
• Widget “Chi è?” e “Da ripassare” sulla schermata principale
• Promemoria nei giorni in cui c'è qualcuno da ripassare
• Scorciatoie tenendo premuta l'icona
• Tema chiaro e scuro
• Funziona anche senza rete

SENZA PUBBLICITÀ, SENZA REGISTRAZIONE
L'app non raccoglie i tuoi dati: i progressi restano sul telefono.

FONTI DEI DATI
• Dati aperti della Camera dei deputati: https://dati.camera.it
• Elenco e schede dei deputati: https://www.camera.it/deputati/
I dati possono non essere aggiornati all'ultimo minuto: per le informazioni ufficiali fai riferimento a quei siti.
```

## Contenuti dell'app (Norme → Contenuti dell'app)

| Domanda | Risposta |
|---|---|
| Annunci | No |
| Accesso all'app | Tutte le funzioni sono disponibili senza accesso |
| Sicurezza dei dati: raccogli o condividi dati? | No |
| App governativa | No: progetto indipendente |
| App di notizie | No |
| Funzioni finanziarie, salute | Nessuna |
| Pubblico di destinazione | 13 anni e oltre; non pensata per i bambini |
| ID pubblicità | Non usato |
| Classificazione dei contenuti | Riferimento o istruzione; nessuna violenza, sesso, linguaggio forte, azzardo o interazione tra utenti |

L'app scarica da GitHub Pages dati e pagine (HTML, CSS, JavaScript nella WebView): le norme lo [consentono](https://support.google.com/googleplay/android-developer/answer/16559646). Il codice nativo cambia **solo** con una versione nuova su Google Play, e chi ha installato l'app da lì viene mandato lì.

## Passi

1. Creare l'account sviluppatore su [Play Console](https://play.google.com/console) (registrazione a pagamento) e verificare l'identità.
2. Creare l'app, compilare scheda e contenuti con quanto sopra.
3. **Test chiuso**: caricare l'AAB. Per gli account personali creati dopo il 13 novembre 2023 servono [almeno 12 tester iscritti per 14 giorni di fila](https://support.google.com/googleplay/android-developer/answer/14151465).
4. Chiedere l'accesso alla produzione e pubblicare.

**Firma.** Se in “Integrità dell'app” si lascia creare la chiave a Google, chi ha già l'APK deve disinstallarlo prima di passare alla versione dello Store: prima vanno esportati i progressi (Progressi → copia). Per evitarlo si può caricare la chiave attuale come chiave di firma, **prima** della prima pubblicazione.

**Foto**: l'[avviso legale della Camera](https://comunicazione.camera.it/policy/avvisolegale) le permette con licenza CC BY-NC-ND 4.0: uso non commerciale, fonte indicata, nessuna modifica. L'app deve quindi restare gratuita e senza pubblicità.

Per ogni versione nuova: aumentare `versionCode` e `versionName` in `android/app/build.gradle`.
