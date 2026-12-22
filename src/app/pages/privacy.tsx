/** Informativa: è anche l'indirizzo richiesto da Google Play (/privacy). Va aggiornata se cambia che cosa esce dal dispositivo. */
const ISSUES = 'https://github.com/Roberto2213/ImparaDeputato-2/issues';

export const Privacy = () => (
  <div class="settings">
    <h1>Informativa sulla privacy</h1>
    <p>Vale per il sito e per l'app Android ImparaDeputato, realizzati da Roberto Bastevole. Ultima modifica: 22 dicembre 2026.</p>
    <section class="panel">
      <h2>In breve</h2>
      <p>ImparaDeputato non raccoglie i tuoi dati. Non c'è registrazione, non ci sono pubblicità, statistiche d'uso o strumenti di tracciamento.</p>
    </section>
    <section class="panel">
      <h2>Che cosa resta sul tuo dispositivo</h2>
      <p>Progressi, appunti, preferenze, selezione dei deputati e foto già viste sono salvati solo sul dispositivo. L'autore non li riceve e non può leggerli.</p>
      <p>Nell'app Android, se hai attivo il backup di Google, progressi, appunti e preferenze sono copiati nel tuo account Google, secondo le impostazioni del telefono.</p>
      <p>Puoi esportare o cancellare progressi e appunti dalla pagina Progressi. Per eliminare tutto, cancella i dati dell'app o del sito, oppure disinstalla l'app.</p>
    </section>
    <section class="panel">
      <h2>A chi si collega</h2>
      <p>Per funzionare scarica dati, pagine e foto da GitHub Pages. Solo se manca una foto, per esempio di chi è appena entrato, la chiede al sito della Camera dei deputati. Come per ogni sito, questi servizi ricevono l'indirizzo IP e le informazioni tecniche della richiesta, e li trattano secondo le proprie regole: <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">GitHub</a>, <a href="https://www.camera.it/privacy">Camera dei deputati</a>.</p>
      <p>Non vengono inviati i tuoi progressi né altre informazioni su di te.</p>
    </section>
    <section class="panel">
      <h2>Permessi dell'app Android</h2>
      <p>Le notifiche servono solo al promemoria di ripasso e si chiedono quando lo attivi. L'app non usa posizione, contatti, fotocamera, microfono o i file del telefono.</p>
    </section>
    <section class="panel">
      <h2>Dati dei deputati</h2>
      <p>Nomi, gruppi, incarichi, seggi e foto sono informazioni pubbliche sull'attività parlamentare, prese da <a href="https://dati.camera.it">dati.camera.it</a> e <a href="https://www.camera.it/deputati/">camera.it</a>. Le foto sono della Camera dei deputati, con licenza <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/deed.it">CC BY-NC-ND 4.0</a>: sono intere e non ritoccate, e non si possono usare a fini commerciali. ImparaDeputato è un progetto indipendente: non rappresenta la Camera dei deputati né altri enti pubblici.</p>
    </section>
    <section class="panel">
      <h2>Contatti</h2>
      <p>Per domande sulla privacy o per segnalare un dato sbagliato, scrivi nelle <a href={ISSUES}>segnalazioni del progetto</a>: sono pubbliche, quindi non inserire dati personali. Chi usa l'app da Google Play trova lì anche un indirizzo email.</p>
    </section>
  </div>
);
