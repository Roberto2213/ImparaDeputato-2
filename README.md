# 🇮🇹 ImparaDeputato

**ImparaDeputato** è un'applicazione web interattiva progettata per aiutare gli utenti a memorizzare e riconoscere i membri della Camera dei Deputati italiana, la loro collocazione nell'emiciclo e i gruppi parlamentari di appartenenza attraverso un sistema di quiz e visualizzazione grafica.

## ✨ Funzionalità Principali

  * **Training Mode (Quiz):** Un sistema di gioco interattivo per testare la conoscenza sui deputati.
  * **Mappa dell'Emiciclo:** Visualizzazione grafica dei seggi parlamentari (basata su file SVG/HTML mappati).
  * **Feedback Audio:** Effetti sonori per risposte corrette, errate e inizio round (buzzer, suoni di vittoria).
  * **Gestione Dati:** Script automatici per convertire ed elaborare i dati dei deputati da formati CSV/SPARQL a JSON ottimizzati per il web.
  * **Supporto PWA:** Include un `service-worker.js` e un `manifest.json`, suggerendo che l'app può essere installata o utilizzata offline come Progressive Web App.

## 🛠️ Tecnologie Utilizzate

  * **Backend:** Python (Flask)
  * **Frontend:** HTML5, CSS3, JavaScript
  * **Dati:** Elaborazione di CSV e JSON (dati sui gruppi parlamentari e nominativi)
  * **Deployment:** Predisposto per Heroku (presenza del file `Procfile`)

## 📂 Struttura del Progetto

Ecco una panoramica dei file principali presenti nella repository:

  * `training_app.py`: L'applicazione principale Flask che gestisce il server web e le rotte.
  * `static/institutional.css` + `static/vendor/bootstrap-italia/`: interfaccia istituzionale basata su Bootstrap Italia (BSD-3-Clause; CSS, font Titillium Web e icone sono inclusi in locale, nessuna CDN).
  * `build_data_cache.py`: aggiornamento automatico scaricando i dataset in triple di dati.camera.it/it/download (Deputati 5220, Mandati 5221, Elezioni 5222, organi; SPARQL come ripiego) più la pagina emiciclo per seggi e gruppi; parsing (SPARQL JSON/CSV, emiciclo HTML/SVG/JSON), abbinamento deputato-seggio e generazione di `data_cache.json` e `static/seggi.json`.
  * `templates/`: Contiene i file HTML per l'interfaccia utente (es. `training.html`, `emiciclo_moderno.html`).
  * `static/`:
      * `audio/`: Effetti sonori (buzzer, correct, incorrect).
      * `training_styles.css`, `training_logic.js`: interfaccia e logica del gioco.
      * `vendor/`: librerie incluse localmente (Panzoom) per funzionare anche offline.
  * `data_cache.json` & `seggi.json`: Database locale dei deputati e delle posizioni dei seggi.

## 🚀 Installazione e Avvio Locale

Per eseguire il progetto in locale, assicurati di avere Python installato.

1.  **Clona la repository:**

    ```bash
    git clone https://github.com/roberto2213/imparadeputato.git
    cd imparadeputato
    ```

2.  **Crea un virtual environment (opzionale ma consigliato):**

    ```bash
    python -m venv venv
    source venv/bin/activate  # Su Windows: venv\Scripts\activate
    ```

3.  **Installa le dipendenze:**

    ```bash
    pip install -r requirements.txt
    ```

4.  **Configura la GodMode (area amministratore):**
    Le credenziali si leggono **solo** da variabili d'ambiente (nessuna password nel codice):

    ```bash
    export FLASK_SECRET_KEY="$(python -c 'import secrets; print(secrets.token_hex(32))')"
    export GODMODE_USER="il_tuo_utente"
    export GODMODE_PASSWORD_HASH="$(python -c "from werkzeug.security import generate_password_hash as g; print(g('LA_TUA_PASSWORD'))")"
    ```

    Senza queste variabili l'app funziona, ma la GodMode resta disattivata.

5.  **Aggiorna i dati (se necessario):**

    ```bash
    python build_data_cache.py                                   # download automatico da dati.camera.it e camera.it
    python build_data_cache.py --open-data query.json --committees commissioni.json --emiciclo deputati.html   # da file scaricati a mano (commissioni ed emiciclo facoltativi)
    python build_data_cache.py --sync-seggi                      # riallinea solo la mappa (static/seggi.json)
    ```

    Lo stesso aggiornamento è disponibile in GodMode ("Aggiorna automaticamente" o caricamento manuale dei file).
    Ogni aggiornamento rigenera anche `static/seggi.json`, mantiene i seggi esistenti se la pagina emiciclo non è disponibile
    e conserva come "cessati" i deputati non più in carica.

6.  **Avvia l'applicazione:**

    ```bash
    python training_app.py          # FLASK_DEBUG=1 per la modalità debug
    ```

7.  **Apri il browser:**
    L'applicazione sarà accessibile all'indirizzo `http://127.0.0.1:5000`.

## ☁️ Deployment

Il progetto include un `Procfile`, rendendolo pronto per il deploy su piattaforme come **Heroku**.

1.  Installa la Heroku CLI.
2.  Crea una nuova app su Heroku.
3.  Imposta le variabili d'ambiente (`heroku config:set FLASK_SECRET_KEY=... GODMODE_USER=... GODMODE_PASSWORD_HASH=... SESSION_COOKIE_SECURE=1`).
4.  Collega la repository ed esegui il push:
    ```bash
    git push heroku main
    ```

## 📄 Licenza

Vedi il file [LICENSE](LICENSE) per maggiori dettagli sui diritti di utilizzo.

## 🤝 Contribuire

Le Pull Request sono benvenute. Per modifiche importanti, apri prima una discussione per analizzare cosa vorresti cambiare.

1.  Fai un Fork del progetto
2.  Crea il tuo Feature Branch (`git checkout -b feature/NuovaFunzionalita`)
3.  Commiitta i tuoi cambiamenti (`git commit -m 'Aggiunta nuova funzionalità'`)
4.  Pusha sul Branch (`git push origin feature/NuovaFunzionalita`)
5.  Apri una Pull Request
