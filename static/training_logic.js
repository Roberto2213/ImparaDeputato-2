// Theme Toggle
const themeToggle = document.getElementById('theme-toggle');
const html = document.documentElement;

const savedTheme = localStorage.getItem('theme');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
const currentTheme = savedTheme || systemTheme;

html.setAttribute('data-theme', currentTheme);
themeToggle.textContent = currentTheme === 'dark' ? '☀️' : '🌙';

themeToggle.addEventListener('click', () => {
    const current = html.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    themeToggle.textContent = next === 'dark' ? '☀️' : '🌙';

    const quizEmicicloIframe = document.getElementById('quiz-emiciclo-iframe');
    const emicicloViewIframe = document.getElementById('emiciclo-view-iframe');
    if (quizEmicicloIframe && quizEmicicloIframe.contentWindow) {
        quizEmicicloIframe.contentWindow.postMessage({ type: 'setTheme', theme: next }, window.location.origin);
    }
    if (emicicloViewIframe && emicicloViewIframe.contentWindow) {
        emicicloViewIframe.contentWindow.postMessage({ type: 'setTheme', theme: next }, window.location.origin);
    }
});

document.addEventListener('DOMContentLoaded', () => {
    // Screen elements
    const setupScreen = document.getElementById('setup-screen');
    const gameScreen = document.getElementById('game-screen');
    const manualGameScreen = document.getElementById('manual-game-screen');
    const seatGameScreen = document.getElementById('seat-game-screen');
    const clickSeatGameScreen = document.getElementById('click-seat-game-screen');
    const endScreen = document.getElementById('end-screen');
    const searchScreen = document.getElementById('search-screen');
    const selectionScreen = document.getElementById('selection-screen');
    const modalOverlay = document.getElementById('modal-overlay');

    // Setup elements
    const gameModeSelect = document.getElementById('game-mode-select');
    const deputySourceSelect = document.getElementById('deputy-source-select');
    const manualSelectionControls = document.getElementById('manual-selection-controls');
    const openSelectionModalBtn = document.getElementById('open-selection-modal-btn');
    const selectedCountInfo = document.getElementById('selected-count-info');
    const groupSelectContainer = document.getElementById('group-select-container');
    const roundsInputContainer = document.getElementById('rounds-input-container');
    const groupSelect = document.getElementById('group-select');
    const committeeSelectContainer = document.getElementById('committee-select-container');
    const committeeSelect = document.getElementById('committee-select');
    const roundsInput = document.getElementById('rounds-input');
    const startBtn = document.getElementById('start-btn');
    const deputyCountInfo = document.getElementById('deputy-count-info');
    const searchBtn = document.getElementById('search-btn');

    // Admin & Cache elements
    const uploadDataForm = document.getElementById('upload-data-form');
    const adminPanel = document.getElementById('admin-panel');

    // Game elements (Classic)
    const progressText = document.getElementById('progress-text');
    const scoreText = document.getElementById('score-text');
    const deputyImage = document.getElementById('deputy-image');
    const answersContainer = document.getElementById('answers-container');
    const feedbackText = document.getElementById('feedback-text');
    const quitBtn = document.getElementById('quit-btn');

    // Game elements (Manual)
    const manualProgressText = document.getElementById('manual-progress-text');
    const manualScoreText = document.getElementById('manual-score-text');
    const manualDeputyImage = document.getElementById('manual-deputy-image');
    const lastnameInput = document.getElementById('lastname-input');
    const groupGuessWrapper = document.getElementById('group-guess-wrapper');
    const groupGuessSelect = document.getElementById('group-guess-select');
    const hintGroupBtn = document.getElementById('hint-group-btn');
    const hintInitialBtn = document.getElementById('hint-initial-btn');
    const hintsDisplayArea = document.getElementById('hints-display-area');
    const submitManualAnswerBtn = document.getElementById('submit-manual-answer-btn');
    const manualFeedbackText = document.getElementById('manual-feedback-text');
    const manualQuitBtn = document.getElementById('manual-quit-btn');

    // Game elements (Seat)
    const seatProgressText = document.getElementById('seat-progress-text');
    const seatScoreText = document.getElementById('seat-score-text');
    const seatDeputyImage = document.getElementById('seat-deputy-image');
    const seatInput = document.getElementById('seat-input');
    const submitSeatAnswerBtn = document.getElementById('submit-seat-answer-btn');
    const seatFeedbackText = document.getElementById('seat-feedback-text');
    const seatQuitBtn = document.getElementById('seat-quit-btn');

    // Game elements (Click-Seat)
    const clickSeatProgressText = document.getElementById('click-seat-progress-text');
    const clickSeatScoreText = document.getElementById('click-seat-score-text');
    const clickSeatQuestionText = document.getElementById('click-seat-question-text');
    const quizEmicicloIframe = document.getElementById('quiz-emiciclo-iframe');
    const clickSeatFeedbackText = document.getElementById('click-seat-feedback-text');
    const clickSeatQuitBtn = document.getElementById('click-seat-quit-btn');

    // End screen elements
    const finalScoreText = document.getElementById('final-score-text');
    const resultsSummaryContainer = document.getElementById('results-summary-container');
    const restartBtn = document.getElementById('restart-btn');

    // Search elements
    const searchBackBtn = document.getElementById('search-back-btn');
    const searchCognomeInput = document.getElementById('search-cognome-input');
    const searchNomeInput = document.getElementById('search-nome-input');
    const searchGruppoSelect = document.getElementById('search-gruppo-select');
    const searchCommitteeSelect = document.getElementById('search-committee-select');
    const searchResultsContainer = document.getElementById('search-results-container');
    const searchShowCessati = document.getElementById('search-show-cessati');
    const searchGodmodeBanner = document.getElementById('search-godmode-banner');
    const searchGmLogoutBtn = document.getElementById('search-gm-logout-btn');

    // Selection Screen elements
    const selectionCounter = document.getElementById('selection-counter');
    const selectionDoneBtn = document.getElementById('selection-done-btn');
    const selectCognomeInput = document.getElementById('select-cognome-input');
    const selectNomeInput = document.getElementById('select-nome-input');
    const selectGruppoSelect = document.getElementById('select-gruppo-select');
    const selectCommitteeSelect = document.getElementById('select-committee-select');
    const selectionResultsContainer = document.getElementById('selection-results-container');
    const selectionSelectAllVisibleBtn = document.getElementById('selection-select-all-visible-btn');
    const selectionDeselectAllVisibleBtn = document.getElementById('selection-deselect-all-visible-btn');
    const selectShowCessati = document.getElementById('select-show-cessati');

    // Modal Details + GodMode Editor elements
    const modalCloseBtn = document.getElementById('modal-close-btn');
    const modalContent = document.getElementById('modal-content');
    let modalOpener = null;
    let emicicloOpener = null;
    const modalImage = document.getElementById('modal-image');
    const modalName = document.getElementById('modal-name');
    const modalGroup = document.getElementById('modal-group');
    const modalConstituency = document.getElementById('modal-constituency');
    const modalGender = document.getElementById('modal-gender');
    const modalSeat = document.getElementById('modal-seat');
    const modalEmiciclo = document.getElementById('modal-emiciclo');
    const modalCommitteesContainer = document.getElementById('modal-committees-container');
    const modalCommittees = document.getElementById('modal-committees');

    const modalGodmodeEditor = document.getElementById('modal-godmode-editor');
    const modalGmForm = document.getElementById('modal-gm-form');
    const modalGmKey = document.getElementById('modal-gm-key');
    const modalGmCognome = document.getElementById('modal-gm-cognome');
    const modalGmNome = document.getElementById('modal-gm-nome');
    const modalGmGender = document.getElementById('modal-gm-gender');
    const modalGmSeat = document.getElementById('modal-gm-seat');
    const modalGmSimpleGroup = document.getElementById('modal-gm-simple-group');
    const modalGmGroupFull = document.getElementById('modal-gm-group-full');
    const modalGmStatus = document.getElementById('modal-gm-status');
    const modalGmConstituency = document.getElementById('modal-gm-constituency');
    const modalGmCommittees = document.getElementById('modal-gm-committees');
    const modalGmPhoto = document.getElementById('modal-gm-photo');
    const modalGmFeedback = document.getElementById('modal-gm-feedback');

    // GodMode Auth Overlay elements
    const gmTriggerBtn = document.getElementById('godmode-trigger-btn');
    const gmOverlay = document.getElementById('godmode-overlay');
    const gmCloseBtn = document.getElementById('godmode-close-btn');
    const gmLoginView = document.getElementById('godmode-login-view');
    const gmActiveView = document.getElementById('godmode-active-view');
    const gmLoginForm = document.getElementById('godmode-login-form');
    const gmLoginError = document.getElementById('gm-login-error');
    const gmLogoutBtn = document.getElementById('gm-logout-btn');
    const gmGotoSearchBtn = document.getElementById('gm-goto-search-btn');

    // Emiciclo Map Modal
    const viewEmicicloBtn = document.getElementById('view-emiciclo-btn');
    const emicicloViewOverlay = document.getElementById('emiciclo-view-overlay');
    const emicicloViewCloseBtn = document.getElementById('emiciclo-view-close-btn');
    const emicicloViewIframe = document.getElementById('emiciclo-view-iframe');

    const audioCorrect = document.getElementById('audio-correct');
    const audioIncorrect = document.getElementById('audio-incorrect');
    const audioStart = document.getElementById('audio-start');

    // ==========================================
    // UTILITÀ
    // ==========================================
    const PHOTO_CACHE = 'impara-deputato-photos';

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, ch => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[ch]));
    }

    /** Popola una <select> via DOM: niente problemi con virgolette/apostrofi nei valori. */
    function fillSelect(select, values, placeholder = null) {
        const previous = select.value;
        select.replaceChildren();
        if (placeholder !== null) select.add(new Option(placeholder, ''));
        values.forEach(v => select.add(new Option(v, v)));
        if ([...select.options].some(o => o.value === previous)) select.value = previous;
    }

    async function fetchJson(url, options) {
        const res = await fetch(url, options);
        let data = null;
        try { data = await res.json(); } catch { /* risposta non JSON */ }
        if (!res.ok) {
            const err = new Error((data && data.error) || `Errore HTTP ${res.status}`);
            err.status = res.status;
            throw err;
        }
        return data;
    }

    function normalizeText(str) {
        return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    }

    function levenshtein(a, b) {
        const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
        for (let i = 1; i <= a.length; i++) {
            let prev = dp[0];
            dp[0] = i;
            for (let j = 1; j <= b.length; j++) {
                const tmp = dp[j];
                dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
                prev = tmp;
            }
        }
        return dp[b.length];
    }

    // Foto non caricabile (offline, 404): segnaposto invece dell'icona di immagine rotta
    const PHOTO_PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 128"><rect width="96" height="128" fill="#cbd5e1"/>' +
        '<circle cx="48" cy="48" r="20" fill="#94a3b8"/><path d="M12 128c0-26 16-40 36-40s36 14 36 40z" fill="#94a3b8"/></svg>'
    );
    document.addEventListener('error', (e) => {
        const img = e.target;
        if (img instanceof HTMLImageElement && img.src && !img.src.startsWith('data:') && img.src !== 'about:blank'
            && img.src !== window.location.href) {
            img.src = PHOTO_PLACEHOLDER;
        }
    }, true);

    // State variables
    let allDeputies = [];
    let allGroups = [];
    let allGroupsNoTutti = [];
    let sessionDeputies = [];
    let sessionResults = [];
    const customDeputyIds = new Set();
    const getCustomDeputies = () => allDeputies.filter(d => customDeputyIds.has(d.id));
    let currentQuestionIndex = 0;
    let score = 0;
    let totalRounds = 10;
    let correctDeputy = null;
    let nextQuestionTimeout = null;
    let currentGameMode = 'classic';
    let sessionGroupFilter = 'Tutti';
    let iframeReady = false;
    let awaitingSeatClick = false;
    let seggiData = [];
    let isGodMode = false;
    let currentlyOpenDeputy = null;

    // ==========================================
    // GESTIONE AUTENTICAZIONE E STATO GOD MODE
    // ==========================================
    async function checkGodModeStatus() {
        try {
            const data = await fetchJson('/api/godmode/status');
            applyGodModeState(Boolean(data.authenticated));
        } catch (err) {
            console.error('Errore verifica stato GodMode:', err);
        }
    }

    function applyGodModeState(authenticated) {
        isGodMode = authenticated;

        if (gmTriggerBtn) {
            gmTriggerBtn.textContent = isGodMode ? '⚙' : '🔒';
            gmTriggerBtn.classList.toggle('is-active', isGodMode);
            gmTriggerBtn.setAttribute('aria-label', isGodMode ? 'Area riservata (accesso effettuato)' : 'Area riservata');
        }
        if (adminPanel) {
            adminPanel.classList.toggle('hidden', !isGodMode);
            if (isGodMode) loadAdminMeta();
        }
        if (searchGodmodeBanner) {
            searchGodmodeBanner.classList.toggle('hidden', !isGodMode);
        }
        if (gmLoginView && gmActiveView) {
            gmLoginView.classList.toggle('hidden', isGodMode);
            gmActiveView.classList.toggle('hidden', !isGodMode);
        }
        if (modalGodmodeEditor) {
            modalGodmodeEditor.classList.toggle('hidden', !isGodMode);
        }

        renderSearchResults();
        if (currentlyOpenDeputy && !modalOverlay.classList.contains('hidden')) {
            populateModalGodModeForm(currentlyOpenDeputy);
        }
    }

    if (gmTriggerBtn) {
        gmTriggerBtn.addEventListener('click', () => {
            gmOverlay.classList.remove('hidden');
            if (!isGodMode) {
                document.getElementById('gm-username').focus();
            }
        });
    }

    if (gmCloseBtn) {
        gmCloseBtn.addEventListener('click', () => { gmOverlay.classList.add('hidden'); restoreFocus(gmTriggerBtn); });
    }

    window.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'g') {
            e.preventDefault();
            gmOverlay.classList.toggle('hidden');
            if (!gmOverlay.classList.contains('hidden') && !isGodMode) {
                document.getElementById('gm-username').focus();
            }
        }
    });

    if (gmLoginForm) {
        gmLoginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            gmLoginError.textContent = '';
            const username = document.getElementById('gm-username').value;
            const password = document.getElementById('gm-password').value;

            try {
                await fetchJson('/api/godmode/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password })
                });
                document.getElementById('gm-password').value = '';
                applyGodModeState(true);
            } catch (err) {
                gmLoginError.textContent = err.status ? err.message : 'Errore di connessione al server.';
            }
        });
    }

    async function handleGodModeLogout() {
        try {
            await fetch('/api/godmode/logout', { method: 'POST' });
        } catch (err) {
            console.error('Logout GodMode non riuscito:', err);
        }
        applyGodModeState(false);
        gmOverlay.classList.add('hidden');
    }

    if (gmLogoutBtn) gmLogoutBtn.addEventListener('click', handleGodModeLogout);
    if (searchGmLogoutBtn) searchGmLogoutBtn.addEventListener('click', handleGodModeLogout);

    if (gmGotoSearchBtn) {
        gmGotoSearchBtn.addEventListener('click', () => {
            gmOverlay.classList.add('hidden');
            gameScreen.classList.add('hidden');
            manualGameScreen.classList.add('hidden');
            seatGameScreen.classList.add('hidden');
            clickSeatGameScreen.classList.add('hidden');
            endScreen.classList.add('hidden');
            selectionScreen.classList.add('hidden');
            showSearchScreen();
        });
    }

    // ==========================================
    // SALVATAGGIO ATTRIBUTI DEPUTATO DA "CERCA DEPUTATO"
    // ==========================================
    function populateModalGodModeForm(deputy) {
        if (!modalGmForm) return;
        modalGmFeedback.textContent = '';

        // Ricava Cognome e Nome in modo affidabile
        let cognome = deputy.cognome || '';
        let nome = deputy.nome || '';
        if (!cognome && !nome && deputy.name) {
            const parts = deputy.name.trim().split(/\s+/);
            cognome = parts[0] || '';
            nome = parts.slice(1).join(' ') || '';
        }

        modalGmKey.value = deputy.id || deputy.name;
        modalGmCognome.value = cognome;
        modalGmNome.value = nome;
        modalGmGender.value = deputy.gender === 'female' ? 'female' : 'male';
        modalGmSeat.value = (deputy.seat && deputy.seat !== 'N/D') ? deputy.seat : '';
        modalGmSimpleGroup.value = deputy.simple_group || 'Gruppo Misto';
        modalGmGroupFull.value = deputy.group || deputy.simple_group || '';
        modalGmStatus.value = deputy.status === 'cessato' ? 'cessato' : 'in_carica';
        modalGmConstituency.value = deputy.constituency || '';
        modalGmCommittees.value = Array.isArray(deputy.committees) ? deputy.committees.join(', ') : '';
        modalGmPhoto.value = deputy.photo_url || '';
    }

    if (modalGmForm) {
        modalGmForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const saveBtn = document.getElementById('modal-gm-save-btn');
            saveBtn.disabled = true;
            modalGmFeedback.className = 'gm-feedback';
            modalGmFeedback.textContent = 'Salvataggio in corso…';

            const payload = {
                lookup_key: modalGmKey.value,
                cognome: modalGmCognome.value.trim(),
                nome: modalGmNome.value.trim(),
                gender: modalGmGender.value,
                seat: modalGmSeat.value.trim() || 'N/D',
                simple_group: modalGmSimpleGroup.value,
                group: modalGmGroupFull.value.trim() || modalGmSimpleGroup.value,
                status: modalGmStatus.value,
                constituency: modalGmConstituency.value.trim() || 'N/D',
                committees: modalGmCommittees.value,
                photo_url: modalGmPhoto.value.trim()
            };

            try {
                const data = await fetchJson('/api/godmode/deputy', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                // Ricarica i dati freschi dal backend senza perdere la schermata di ricerca
                await loadData();
                renderSelectionList();

                const updatedDep = allDeputies.find(d => d.id === data.deputy.id);
                if (updatedDep) showDeputyDetails(updatedDep);
                modalGmFeedback.className = 'gm-feedback is-ok';
                modalGmFeedback.textContent = data.message;

                // Se la mappa Emiciclo generale è aperta sotto, la aggiorna
                if (!emicicloViewOverlay.classList.contains('hidden')) {
                    const theme = html.getAttribute('data-theme') || 'light';
                    emicicloViewIframe.src = `/emiciclo?mode=default&theme=${theme}&t=${Date.now()}`;
                }
            } catch (err) {
                console.error(err);
                modalGmFeedback.className = 'gm-feedback is-error';
                modalGmFeedback.textContent = err.status ? err.message : 'Errore di rete durante il salvataggio.';
            } finally {
                saveBtn.disabled = false;
            }
        });
    }

    function refreshFilterDropdowns(groups, committees) {
        allGroupsNoTutti = groups.filter(g => g !== 'Tutti');
        [groupSelect, searchGruppoSelect, selectGruppoSelect].forEach(sel => fillSelect(sel, groups));
        fillSelect(groupGuessSelect, allGroupsNoTutti, 'Seleziona un gruppo...');
        [committeeSelect, searchCommitteeSelect, selectCommitteeSelect].forEach(sel => fillSelect(sel, committees));
    }

    // ==========================================
    // LOGICA APP E INIZIALIZZAZIONE
    // ==========================================
    const btnForceUpdate = document.getElementById('btn-force-update');
    if (btnForceUpdate) {
        btnForceUpdate.addEventListener('click', async () => {
            if (!confirm("Vuoi forzare l'aggiornamento dell'app?")) return;
            btnForceUpdate.innerText = "⏳ Aggiornamento...";
            btnForceUpdate.disabled = true;
            try {
                if ('serviceWorker' in navigator) {
                    const registrations = await navigator.serviceWorker.getRegistrations();
                    for (let registration of registrations) {
                        await registration.unregister();
                    }
                }
                if ('caches' in window) {
                    const cacheNames = await caches.keys();
                    await Promise.all(cacheNames.map(name => caches.delete(name)));
                }
                window.location.reload(true);
            } catch (err) {
                alert("Errore durante l'aggiornamento. Ricarica manualmente.");
                btnForceUpdate.innerText = "Aggiorna l'app";
                btnForceUpdate.disabled = false;
            }
        });
    }

    async function fetchSeggiData() {
        try {
            seggiData = await fetchJson('/static/seggi.json?t=' + Date.now());
        } catch (e) {
            console.error('Errore nel caricamento dei seggi:', e);
            seggiData = [];
        }
    }

    async function loadData() {
        const [deputies, groups, committees] = await Promise.all([
            fetchJson('/api/deputies'),
            fetchJson('/api/groups'),
            fetchJson('/api/committees'),
            fetchSeggiData()
        ]);
        allDeputies = Array.isArray(deputies) ? deputies : [];
        allGroups = Array.isArray(groups) ? groups : ['Tutti'];
        refreshFilterDropdowns(allGroups, Array.isArray(committees) ? committees : ['Tutte']);
        // rimuove dalla selezione manuale eventuali deputati non più presenti
        const ids = new Set(allDeputies.map(d => d.id));
        [...customDeputyIds].forEach(id => { if (!ids.has(id)) customDeputyIds.delete(id); });
        updateDeputyCount();
        renderSearchResults();
    }

    async function initialize() {
        committeeSelect.addEventListener('change', updateDeputyCount);
        groupSelect.addEventListener('change', updateDeputyCount);
        deputySourceSelect.addEventListener('change', toggleDeputySourceControls);
        openSelectionModalBtn.addEventListener('click', showSelectionScreen);
        selectionDoneBtn.addEventListener('click', hideSelectionScreen);

        selectCognomeInput.addEventListener('input', renderSelectionList);
        selectNomeInput.addEventListener('input', renderSelectionList);
        selectGruppoSelect.addEventListener('change', renderSelectionList);
        selectCommitteeSelect.addEventListener('change', renderSelectionList);
        selectShowCessati.addEventListener('change', renderSelectionList);

        selectionSelectAllVisibleBtn.addEventListener('click', selectAllVisible);
        selectionDeselectAllVisibleBtn.addEventListener('click', deselectAllVisible);

        deputyCountInfo.textContent = 'Caricamento deputati...';
        try {
            await loadData();
        } catch (err) {
            console.error('Errore caricamento dati:', err);
            deputyCountInfo.textContent = '⚠️ Impossibile caricare i deputati. Controlla la connessione e ricarica la pagina.';
        }
        await checkGodModeStatus();
    }

    function updateDeputyCount() {
        const selectedGroup = groupSelect.value;
        const currentMode = gameModeSelect.value;

        let availableDeputies = (selectedGroup === 'Tutti')
            ? allDeputies
            : allDeputies.filter(d => d.simple_group === selectedGroup);

        availableDeputies = availableDeputies.filter(d => d.status !== 'cessato');
        const selectedCommittee = committeeSelect.value;
        if (selectedCommittee && selectedCommittee !== 'Tutte') {
            availableDeputies = availableDeputies.filter(d => d.committees && d.committees.includes(selectedCommittee));
        }

        const availableCount = (currentMode === 'seat' || currentMode === 'click-seat')
            ? availableDeputies.filter(d => d.seat && d.seat !== 'N/D').length
            : availableDeputies.length;

        deputyCountInfo.textContent = `${availableCount} deputati disponibili (in carica) per questa selezione`;
    }

    gameModeSelect.addEventListener('change', updateDeputyCount);

    function toggleDeputySourceControls() {
        const source = deputySourceSelect.value;
        if (source === 'manual') {
            groupSelectContainer.classList.add('hidden');
            committeeSelectContainer.classList.add('hidden');
            roundsInputContainer.classList.add('hidden');
            manualSelectionControls.classList.remove('hidden');
            deputyCountInfo.classList.add('hidden');
        } else {
            groupSelectContainer.classList.remove('hidden');
            committeeSelectContainer.classList.remove('hidden');
            roundsInputContainer.classList.remove('hidden');
            manualSelectionControls.classList.add('hidden');
            deputyCountInfo.classList.remove('hidden');
            updateDeputyCount();
        }
    }

    function showSelectionScreen() {
        setupScreen.classList.add('hidden');
        selectionScreen.classList.remove('hidden');
        renderSelectionList();
        updateSelectionCounter();
    }

    function hideSelectionScreen() {
        selectionScreen.classList.add('hidden');
        setupScreen.classList.remove('hidden');
        selectedCountInfo.textContent = `${customDeputyIds.size} deputati selezionati`;
    }

    function extractCognomeNome(deputy) {
        if (deputy.cognome || deputy.nome) {
            return {
                cognome: (deputy.cognome || '').toLowerCase().trim(),
                nome: (deputy.nome || '').toLowerCase().trim()
            };
        }
        const nameParts = (deputy.name || '').toLowerCase().split('(')[0].trim().split(/\s+/);
        return {
            cognome: nameParts[0] || '',
            nome: nameParts.slice(1).join(' ')
        };
    }

    function filterDeputies({ cognomeFilter, nomeFilter, gruppoFilter, committeeFilter, showCessati }) {
        return allDeputies.filter(deputy => {
            const { cognome, nome } = extractCognomeNome(deputy);
            return normalizeText(cognome).includes(cognomeFilter)
                && normalizeText(nome).includes(nomeFilter)
                && (!gruppoFilter || gruppoFilter === 'Tutti' || deputy.simple_group === gruppoFilter)
                && (!committeeFilter || committeeFilter === 'Tutte' || (deputy.committees || []).includes(committeeFilter))
                && (showCessati || deputy.status !== 'cessato');
        });
    }

    function deputyListItemHTML(deputy, extraLine = '', badge = '') {
        const statusTag = deputy.status === 'cessato' ? ' <span class="status-tag">Cessato</span>' : '';
        return `
            <img src="${escapeHtml(deputy.photo_url)}" class="result-thumb" alt="" loading="lazy" width="48" height="64">
            <span class="result-info">
                <span class="name">${escapeHtml(deputy.name)}${statusTag}</span>
                <span class="group">${escapeHtml(deputy.group)}${extraLine}</span>
            </span>
            ${badge}
        `;
    }

    function renderSelectionList() {
        const cognomeFilter = normalizeText(selectCognomeInput.value).trim();
        const nomeFilter = normalizeText(selectNomeInput.value).trim();
        const gruppoFilter = selectGruppoSelect.value;
        const committeeFilter = selectCommitteeSelect.value;
        const showCessati = selectShowCessati.checked;

        selectionResultsContainer.innerHTML = '';

        const filteredDeputies = filterDeputies({ cognomeFilter, nomeFilter, gruppoFilter, committeeFilter, showCessati });

        setResultsCount('selection-count', filteredDeputies.length);
        if (filteredDeputies.length === 0) {
            selectionResultsContainer.innerHTML = '<li class="no-results">Nessun deputato trovato. Prova a cambiare i filtri.</li>';
            return;
        }

        const frag = document.createDocumentFragment();
        filteredDeputies.forEach(deputy => {
            const li = document.createElement('li');
            const row = document.createElement('label');
            row.className = 'deputy-row deputy-pick';
            row.dataset.deputyId = deputy.id;
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.className = 'pick-box';
            box.checked = customDeputyIds.has(deputy.id);
            box.addEventListener('change', () => toggleDeputySelection(deputy, box.checked));
            row.appendChild(box);
            row.insertAdjacentHTML('beforeend', deputyListItemHTML(deputy));
            li.appendChild(row);
            frag.appendChild(li);
        });
        selectionResultsContainer.appendChild(frag);
    }

    function toggleDeputySelection(deputy, checked) {
        if (checked) customDeputyIds.add(deputy.id);
        else customDeputyIds.delete(deputy.id);
        updateSelectionCounter();
    }

    function updateSelectionCounter() {
        selectionCounter.textContent = `Selezionati: ${customDeputyIds.size}`;
    }

    function setVisibleSelection(selected) {
        selectionResultsContainer.querySelectorAll('.deputy-pick').forEach(row => {
            const id = row.dataset.deputyId;
            if (selected) customDeputyIds.add(id); else customDeputyIds.delete(id);
            row.querySelector('.pick-box').checked = selected;
        });
        updateSelectionCounter();
    }

    /** Annuncia ai lettori di schermo quanti risultati restano dopo i filtri. */
    function setResultsCount(id, n) {
        const el = document.getElementById(id);
        if (el) el.textContent = n === 1 ? '1 deputato trovato' : `${n} deputati trovati`;
    }

    const selectAllVisible = () => setVisibleSelection(true);
    const deselectAllVisible = () => setVisibleSelection(false);

    // ==========================================
    // MODALITÀ DI GIOCO
    // ==========================================
    function startTraining() {
        currentGameMode = gameModeSelect.value;
        const source = deputySourceSelect.value;
        let availableDeputies = [];

        if (source === 'manual') {
            const selected = getCustomDeputies();
            if (selected.length === 0) {
                alert("Non hai selezionato nessun deputato per l'allenamento!");
                return;
            }
            availableDeputies = selected.filter(d => d.status !== 'cessato');
            if (availableDeputies.length === 0) {
                alert("Tutti i deputati selezionati sono cessati dal mandato.");
                return;
            }
        } else {
            sessionGroupFilter = groupSelect.value;
            totalRounds = parseInt(roundsInput.value, 10);
            if (!Number.isFinite(totalRounds) || totalRounds < 1) {
                alert('Inserisci un numero di deputati da indovinare valido (almeno 1).');
                return;
            }

            let filteredByGroup = (sessionGroupFilter === 'Tutti')
                ? [...allDeputies]
                : allDeputies.filter(d => d.simple_group === sessionGroupFilter);

            availableDeputies = filteredByGroup.filter(d => d.status !== 'cessato');
            const sessionCommitteeFilter = committeeSelect.value;
            if (sessionCommitteeFilter && sessionCommitteeFilter !== 'Tutte') {
                availableDeputies = availableDeputies.filter(d => d.committees && d.committees.includes(sessionCommitteeFilter));
            }
        }

        if (currentGameMode === 'seat' || currentGameMode === 'click-seat') {
            availableDeputies = availableDeputies.filter(d => d.seat && d.seat !== 'N/D');
            if (availableDeputies.length === 0) {
                alert("Non ci sono deputati in carica con un seggio valido per questa selezione.");
                return;
            }
        } else if (currentGameMode === 'classic' && availableDeputies.length < 4) {
            alert("Servono almeno 4 deputati in carica per la modalità Classica.");
            return;
        } else if (availableDeputies.length === 0) {
            alert("Nessun deputato disponibile per questa selezione.");
            return;
        }

        shuffleArray(availableDeputies);
        launchSession((source === 'all')
            ? availableDeputies.slice(0, Math.min(totalRounds, availableDeputies.length))
            : availableDeputies);
    }

    /** Avvia una sessione con un elenco di deputati già scelto (usato anche da "Ripassa gli errori"). */
    function launchSession(deputies) {
        sessionDeputies = deputies;
        totalRounds = sessionDeputies.length;
        currentQuestionIndex = 0;
        score = 0;
        sessionResults = [];

        audioStart.play().catch(() => {});
        setupScreen.classList.add('hidden');
        endScreen.classList.add('hidden');

        if (currentGameMode === 'classic') {
            gameScreen.classList.remove('hidden');
            displayNextQuestion();
        } else if (currentGameMode === 'manual') {
            manualGameScreen.classList.remove('hidden');
            displayNextManualQuestion();
        } else if (currentGameMode === 'seat') {
            seatGameScreen.classList.remove('hidden');
            displayNextSeatQuestion();
        } else if (currentGameMode === 'click-seat') {
            clickSeatGameScreen.classList.remove('hidden');
            const theme = html.getAttribute('data-theme') || 'light';
            iframeReady = false;
            awaitingSeatClick = false;
            quizEmicicloIframe.src = `/emiciclo?mode=quiz&theme=${theme}&t=${Date.now()}`;
        }
    }

    function displayNextQuestion() {
        if (currentQuestionIndex >= totalRounds) {
            endSession();
            return;
        }
        updateGameHeader();
        feedbackText.textContent = '';
        feedbackText.className = 'feedback-text';

        correctDeputy = sessionDeputies[currentQuestionIndex];
        deputyImage.src = correctDeputy.photo_url;

        const correctGender = correctDeputy.gender;
        const customActive = getCustomDeputies().filter(d => d.status !== 'cessato');
        let sourcePool = (deputySourceSelect.value === 'manual' && customActive.length >= 4)
            ? customActive
            : allDeputies.filter(d => d.status !== 'cessato');

        let wrongOptionsPool = (sessionGroupFilter === 'Tutti' || deputySourceSelect.value === 'manual')
            ? sourcePool.filter(d => d.id !== correctDeputy.id && d.gender === correctGender)
            : sourcePool.filter(d => d.id !== correctDeputy.id && d.gender === correctGender && d.simple_group === sessionGroupFilter);

        shuffleArray(wrongOptionsPool);
        let wrongOptions = wrongOptionsPool.slice(0, 3);

        if (wrongOptions.length < 3) {
            let needed = 3 - wrongOptions.length;
            const existingIds = new Set([correctDeputy.id, ...wrongOptions.map(d => d.id)]);
            let fallbackPool1 = allDeputies.filter(d => d.status !== 'cessato' && !existingIds.has(d.id) && d.gender === correctGender);
            shuffleArray(fallbackPool1);
            wrongOptions = [...wrongOptions, ...fallbackPool1.slice(0, needed)];
        }

        if (wrongOptions.length < 3) {
            let needed = 3 - wrongOptions.length;
            const existingIds = new Set([correctDeputy.id, ...wrongOptions.map(d => d.id)]);
            let fallbackPool2 = allDeputies.filter(d => d.status !== 'cessato' && !existingIds.has(d.id));
            shuffleArray(fallbackPool2);
            wrongOptions = [...wrongOptions, ...fallbackPool2.slice(0, needed)];
        }

        const options = [correctDeputy, ...wrongOptions];
        shuffleArray(options);

        answersContainer.innerHTML = '';
        options.forEach(option => {
            const button = document.createElement('button');
            button.className = 'answer-btn';
            button.dataset.deputyId = option.id;
            button.innerHTML = `<span class="answer-key" aria-hidden="true">${answersContainer.children.length + 1}</span><span class="answer-text"><span class="name">${escapeHtml(option.name)}</span><span class="group">${escapeHtml(option.group)}</span></span>`;
            button.onclick = () => handleAnswer(option.id === correctDeputy.id, button);
            answersContainer.appendChild(button);
        });
    }

    function handleAnswer(isCorrect, clickedButton) {
        document.querySelectorAll('.answer-btn').forEach(btn => btn.disabled = true);
        sessionResults.push({ deputy: correctDeputy, correct: isCorrect });

        if (isCorrect) {
            score++;
            clickedButton.classList.add('correct');
            feedbackText.textContent = '✅ Corretto!';
            feedbackText.className = 'feedback-text correct';
            audioCorrect.play().catch(() => {});
        } else {
            clickedButton.classList.add('incorrect');
            feedbackText.textContent = `❌ Sbagliato! La risposta era ${correctDeputy.name}`;
            feedbackText.className = 'feedback-text incorrect';
            audioIncorrect.play().catch(() => {});
            document.querySelectorAll('.answer-btn').forEach(btn => {
                if (btn.dataset.deputyId === correctDeputy.id) btn.classList.add('correct');
            });
        }
        updateGameHeader();
        currentQuestionIndex++;
        nextQuestionTimeout = setTimeout(displayNextQuestion, 2000);
    }

    function displayNextManualQuestion() {
        if (currentQuestionIndex >= totalRounds) {
            endSession();
            return;
        }
        updateGameHeader();
        correctDeputy = sessionDeputies[currentQuestionIndex];
        manualDeputyImage.src = correctDeputy.photo_url;
        lastnameInput.value = '';
        manualFeedbackText.textContent = '';
        manualFeedbackText.className = 'feedback-text';
        hintsDisplayArea.innerHTML = '';
        hintsDisplayArea.classList.add('hidden');

        if (sessionGroupFilter === 'Tutti' || deputySourceSelect.value === 'manual') {
            groupGuessWrapper.classList.remove('hidden');
            groupGuessSelect.value = '';
        } else {
            groupGuessWrapper.classList.add('hidden');
            groupGuessSelect.value = sessionGroupFilter;
        }

        submitManualAnswerBtn.disabled = false;
        lastnameInput.disabled = false;
        groupGuessSelect.disabled = false;
        hintGroupBtn.disabled = false;
        hintInitialBtn.disabled = false;
        lastnameInput.focus();
    }

    function handleManualAnswer() {
        lastnameInput.blur();
        const guessName = lastnameInput.value.trim();
        const guessGroup = groupGuessSelect.value;
        const correctGroup = correctDeputy.simple_group;

        // Confronto sul COGNOME (senza accenti, spazi, apostrofi) con tolleranza di 1 errore di battitura
        const compact = (str) => normalizeText(str).replace(/[^a-z0-9]/g, '');
        const guess = compact(guessName);
        const rawSurname = extractCognomeNome(correctDeputy).cognome;
        // "De Luca" si accetta anche come "Luca"; "Di Biase" anche come "Biase"
        const particles = new Set(['de', 'di', 'del', 'della', 'dei', 'degli', 'da', 'la', 'lo', 'le', 'd', 'dal', 'dalla']);
        const words = normalizeText(rawSurname).split(/[^a-z0-9]+/).filter(Boolean);
        const accepted = new Set([compact(rawSurname), words.filter(w => !particles.has(w)).join('')].filter(Boolean));
        const isNameCorrect = guess.length > 0 && [...accepted].some(sn =>
            guess === sn || (sn.length >= 5 && levenshtein(guess, sn) <= 1)
        );
        const isGroupCorrect = guessGroup === correctGroup;
        const fullAnswer = `${correctDeputy.name} (${correctDeputy.group})`;

        const roundCorrect = (sessionGroupFilter !== 'Tutti' && deputySourceSelect.value !== 'manual')
            ? isNameCorrect
            : (isNameCorrect && isGroupCorrect);

        sessionResults.push({ deputy: correctDeputy, correct: roundCorrect });

        submitManualAnswerBtn.disabled = true;
        lastnameInput.disabled = true;
        groupGuessSelect.disabled = true;
        hintGroupBtn.disabled = true;
        hintInitialBtn.disabled = true;

        if (roundCorrect) {
            score++;
            manualFeedbackText.textContent = `✅ Corretto! Era ${fullAnswer}`;
            manualFeedbackText.className = 'feedback-text correct';
            audioCorrect.play().catch(() => {});
        } else {
            manualFeedbackText.textContent = `❌ Sbagliato! La risposta corretta era ${fullAnswer}`;
            manualFeedbackText.className = 'feedback-text incorrect';
            audioIncorrect.play().catch(() => {});
        }

        updateGameHeader();
        currentQuestionIndex++;
        nextQuestionTimeout = setTimeout(displayNextManualQuestion, 2500);
    }

    function handleHintGroup() {
        hintsDisplayArea.insertAdjacentHTML('afterbegin', `<p>Gruppo: <strong>${escapeHtml(correctDeputy.simple_group)}</strong></p>`);
        hintsDisplayArea.classList.remove('hidden');
        hintGroupBtn.disabled = true;
    }

    function handleHintInitial() {
        const { cognome } = extractCognomeNome(correctDeputy);
        const initial = (cognome.charAt(0) || '?').toUpperCase();
        hintsDisplayArea.insertAdjacentHTML('beforeend', `<p>Iniziale Cognome: <strong>${escapeHtml(initial)}</strong></p>`);
        hintsDisplayArea.classList.remove('hidden');
        hintInitialBtn.disabled = true;
    }

    function displayNextSeatQuestion() {
        if (currentQuestionIndex >= totalRounds) {
            endSession();
            return;
        }
        updateGameHeader();
        correctDeputy = sessionDeputies[currentQuestionIndex];
        seatDeputyImage.src = correctDeputy.photo_url;
        seatInput.value = '';
        seatFeedbackText.textContent = '';
        seatFeedbackText.className = 'feedback-text';
        submitSeatAnswerBtn.disabled = false;
        seatInput.disabled = false;
        seatInput.focus();
    }

    function handleSeatAnswer() {
        const guessSeat = seatInput.value.trim();
        const correctSeat = String(correctDeputy.seat);
        if (!guessSeat) {
            seatFeedbackText.textContent = 'Inserisci un numero di seggio.';
            seatFeedbackText.className = 'feedback-text incorrect';
            return;
        }
        const isCorrect = (parseInt(guessSeat, 10) === parseInt(correctSeat, 10));

        sessionResults.push({ deputy: correctDeputy, correct: isCorrect });
        submitSeatAnswerBtn.disabled = true;
        seatInput.disabled = true;

        if (isCorrect) {
            score++;
            seatFeedbackText.textContent = `✅ Corretto! È il seggio ${correctSeat}.`;
            seatFeedbackText.className = 'feedback-text correct';
            audioCorrect.play().catch(() => {});
        } else {
            seatFeedbackText.textContent = `❌ Sbagliato! Era ${correctDeputy.name}, seggio ${correctSeat}.`;
            seatFeedbackText.className = 'feedback-text incorrect';
            audioIncorrect.play().catch(() => {});
        }
        updateGameHeader();
        currentQuestionIndex++;
        nextQuestionTimeout = setTimeout(displayNextSeatQuestion, 2500);
    }

    function quitSeatGame() {
        if (nextQuestionTimeout) clearTimeout(nextQuestionTimeout);
        seatGameScreen.classList.add('hidden');
        setupScreen.classList.remove('hidden');
    }

    function displayNextClickSeatQuestion() {
        if (!iframeReady) return;
        if (currentQuestionIndex >= totalRounds) {
            endSession();
            return;
        }
        updateGameHeader();
        correctDeputy = sessionDeputies[currentQuestionIndex];
        clickSeatQuestionText.innerHTML = `Dove siede <strong>${escapeHtml(correctDeputy.name)}</strong>?`;
        awaitingSeatClick = true;
        clickSeatFeedbackText.textContent = '';
        clickSeatFeedbackText.className = 'feedback-text';
        if (quizEmicicloIframe.contentWindow) {
            quizEmicicloIframe.contentWindow.postMessage({ type: 'reset' }, window.location.origin);
        }
    }

    function handleIframeAnswer(guessedSeat) {
        // Un solo click per domanda: evita punteggi multipli e domande saltate
        if (!awaitingSeatClick || !correctDeputy) return;
        awaitingSeatClick = false;
        const correctSeat = correctDeputy.seat;
        const isExactMatch = (String(guessedSeat) === String(correctSeat));

        let points = 0;
        let feedback = '';
        let isRoundCorrect = false;
        const guessedNode = seggiData.find(s => String(s.id) === String(guessedSeat));
        const correctNode = seggiData.find(s => String(s.id) === String(correctSeat));

        if (isExactMatch) {
            points = 100;
            isRoundCorrect = true;
            feedback = `🎯 Perfetto! Hai indovinato il seggio esatto (${correctSeat}). +100 punti!`;
            audioCorrect.play().catch(() => {});
            clickSeatFeedbackText.className = 'feedback-text correct';
        } else if (guessedNode && correctNode) {
            audioIncorrect.play().catch(() => {});
            clickSeatFeedbackText.className = 'feedback-text incorrect';
            const dx = guessedNode.x - correctNode.x;
            const dy = guessedNode.y - correctNode.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            const maxDist = 2200;
            points = Math.max(0, Math.floor(100 * (1 - distance / maxDist)));
            if (points === 100) points = 99;
            feedback = `Sbagliato! Hai ottenuto ${points} punti per la vicinanza. (Era il seggio ${correctSeat})`;
        } else {
            feedback = `❌ Sbagliato! ${correctDeputy.name} siede al ${correctSeat}.`;
            audioIncorrect.play().catch(() => {});
            clickSeatFeedbackText.className = 'feedback-text incorrect';
        }

        sessionResults.push({ deputy: correctDeputy, correct: isRoundCorrect, points });
        score += points;

        if (quizEmicicloIframe.contentWindow) {
            quizEmicicloIframe.contentWindow.postMessage({
                type: 'showAnswer',
                correct: correctSeat,
                guessed: guessedSeat
            }, window.location.origin);
        }
        clickSeatFeedbackText.textContent = feedback;
        updateGameHeader();
        currentQuestionIndex++;
        nextQuestionTimeout = setTimeout(displayNextClickSeatQuestion, 3500);
    }

    function quitClickSeatGame() {
        if (nextQuestionTimeout) clearTimeout(nextQuestionTimeout);
        clickSeatGameScreen.classList.add('hidden');
        quizEmicicloIframe.src = 'about:blank';
        iframeReady = false;
        awaitingSeatClick = false;
        setupScreen.classList.remove('hidden');
    }

    window.addEventListener('message', (event) => {
        if (event.origin !== window.location.origin) return;
        const data = event.data || {};
        if (event.source === quizEmicicloIframe.contentWindow) {
            if (data.type === 'seatClick') handleIframeAnswer(data.seat);
            if (data.type === 'iframeReady' && !iframeReady) {
                iframeReady = true;
                displayNextClickSeatQuestion();
            }
        }
        if (event.source === emicicloViewIframe.contentWindow) {
            if (data.type === 'mapSeatClick') {
                const seatNumber = data.seat;
                const deputy = allDeputies.find(d => String(d.seat) === String(seatNumber));
                if (deputy) showDeputyDetails(deputy);
            }
        }
    });

    // ==========================================
    // CERCA DEPUTATO E DETTAGLI / GODMODE EDIT
    // ==========================================
    function showSearchScreen() {
        setupScreen.classList.add('hidden');
        searchScreen.classList.remove('hidden');
        renderSearchResults();
    }

    function hideSearchScreen() {
        searchScreen.classList.add('hidden');
        setupScreen.classList.remove('hidden');
    }

    function renderSearchResults() {
        const cognomeFilter = normalizeText(searchCognomeInput.value).trim();
        const nomeFilter = normalizeText(searchNomeInput.value).trim();
        const gruppoFilter = searchGruppoSelect.value;
        const committeeFilter = searchCommitteeSelect.value;
        const showCessati = searchShowCessati.checked;

        searchResultsContainer.innerHTML = '';

        const filteredDeputies = filterDeputies({ cognomeFilter, nomeFilter, gruppoFilter, committeeFilter, showCessati });

        setResultsCount('search-count', filteredDeputies.length);
        if (filteredDeputies.length === 0) {
            searchResultsContainer.innerHTML = '<li class="no-results">Nessun deputato trovato. Prova a cambiare i filtri.</li>';
            return;
        }

        const frag = document.createDocumentFragment();
        filteredDeputies.forEach(deputy => {
            const li = document.createElement('li');
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'deputy-row';

            const badge = isGodMode ? '<span class="gm-badge-edit">Modifica</span>' : '';
            const seatInfo = deputy.seat && deputy.seat !== 'N/D' ? ` · Seggio ${escapeHtml(deputy.seat)}` : '';
            row.innerHTML = deputyListItemHTML(deputy, seatInfo, badge);
            row.setAttribute('aria-label', `${deputy.name}, ${deputy.group}${deputy.status === 'cessato' ? ', cessato' : ''}. Apri la scheda`);
            row.addEventListener('click', () => showDeputyDetails(deputy));
            li.appendChild(row);
            frag.appendChild(li);
        });
        searchResultsContainer.appendChild(frag);
    }

    function showDeputyDetails(deputy) {
        currentlyOpenDeputy = deputy;
        modalImage.src = deputy.photo_url;
        modalImage.alt = `Foto di ${deputy.name}`;

        const statusTag = deputy.status === 'cessato' ? ' <span class="status-tag">Cessato</span>' : '';
        modalName.innerHTML = `${escapeHtml(deputy.name)}${statusTag}`;
        modalGroup.textContent = deputy.group;
        modalConstituency.textContent = deputy.constituency || 'N/D';

        const genderText = deputy.gender === 'male' ? 'Uomo' : (deputy.gender === 'female' ? 'Donna' : 'N/D');
        modalGender.textContent = genderText;

        if (deputy.seat && deputy.seat !== 'N/D') {
            modalSeat.textContent = `n. ${deputy.seat}`;
            modalSeat.classList.remove('hidden');
            const theme = html.getAttribute('data-theme') || 'light';
            modalEmiciclo.src = `/emiciclo?mode=embed&highlight=${encodeURIComponent(deputy.seat)}&theme=${theme}&t=${Date.now()}`;
            modalEmiciclo.classList.remove('hidden');
        } else {
            modalSeat.textContent = 'N/D';
            modalSeat.classList.remove('hidden');
            modalEmiciclo.src = 'about:blank';
            modalEmiciclo.classList.add('hidden');
        }

        if (deputy.committees && deputy.committees.length > 0) {
            modalCommittees.innerHTML = '<ul>' + deputy.committees.map(c => `<li>${escapeHtml(c)}</li>`).join('') + '</ul>';
            modalCommitteesContainer.classList.remove('hidden');
        } else {
            modalCommittees.innerHTML = '';
            modalCommitteesContainer.classList.add('hidden');
        }

        if (modalGodmodeEditor) {
            modalGodmodeEditor.classList.toggle('hidden', !isGodMode);
            if (isGodMode) {
                populateModalGodModeForm(deputy);
            }
        }

        if (modalOverlay.classList.contains('hidden')) modalOpener = document.activeElement;
        modalOverlay.classList.remove('hidden');
        modalOverlay.scrollTop = 0;
        modalContent.scrollTop = 0;
        modalCloseBtn.focus();
    }

    function hideModal() {
        modalOverlay.classList.add('hidden');
        modalEmiciclo.src = 'about:blank';
        currentlyOpenDeputy = null;
        restoreFocus(modalOpener);
        modalOpener = null;
    }

    /** Rimette il focus sull'elemento che aveva aperto la finestra, se esiste ancora. */
    function restoreFocus(el) {
        if (el && document.contains(el) && typeof el.focus === 'function') el.focus();
    }

    function showEmicicloMap() {
        emicicloOpener = document.activeElement;
        const theme = html.getAttribute('data-theme') || 'light';
        emicicloViewIframe.src = `/emiciclo?mode=default&theme=${theme}&t=${Date.now()}`;
        const oldLegend = document.getElementById('emiciclo-view-legend');
        if (oldLegend) oldLegend.style.display = 'none';
        emicicloViewOverlay.classList.remove('hidden');
        emicicloViewCloseBtn.focus();
    }

    function hideEmicicloMap() {
        emicicloViewOverlay.classList.add('fade-out');
        setTimeout(() => {
            emicicloViewOverlay.classList.add('hidden');
            emicicloViewOverlay.classList.remove('fade-out');
            emicicloViewIframe.src = 'about:blank';
            restoreFocus(emicicloOpener);
            emicicloOpener = null;
        }, 200);
    }

    function endSession() {
        if (nextQuestionTimeout) clearTimeout(nextQuestionTimeout);
        awaitingSeatClick = false;
        if (currentGameMode === 'click-seat') {
            quizEmicicloIframe.src = 'about:blank';
            iframeReady = false;
        }
        gameScreen.classList.add('hidden');
        manualGameScreen.classList.add('hidden');
        seatGameScreen.classList.add('hidden');
        clickSeatGameScreen.classList.add('hidden');
        endScreen.classList.remove('hidden');

        document.querySelectorAll('.progress-fill').forEach(el => { el.style.width = '100%'; });
        const correctCount = sessionResults.filter(r => r.correct).length;
        const accuracy = totalRounds ? Math.round((correctCount / totalRounds) * 100) : 0;
        const scoreLabel = document.getElementById('final-score-label');
        if (currentGameMode === 'click-seat') {
            finalScoreText.textContent = `${score} pt`;
            scoreLabel.textContent = `Punti (${correctCount} su ${totalRounds} esatti)`;
        } else {
            finalScoreText.textContent = `${score} / ${totalRounds}`;
            scoreLabel.textContent = 'Risposte corrette';
        }
        document.getElementById('final-accuracy-text').textContent = `${accuracy}%`;

        const modeName = MODE_LABELS[currentGameMode] || currentGameMode;
        const previousBest = getRecord(currentGameMode);
        const countsForRecord = !reviewMode && totalRounds >= MIN_ROUNDS_FOR_RECORD;
        const isNewRecord = countsForRecord && (previousBest === null || accuracy > previousBest);
        if (isNewRecord) setRecord(currentGameMode, accuracy);
        const recordText = document.getElementById('final-record-text');
        const recordLabel = document.getElementById('final-record-label');
        if (isNewRecord) {
            recordText.textContent = 'Nuovo record!';
            recordLabel.textContent = `Precisione migliore in modalità ${modeName}`;
        } else {
            recordText.textContent = previousBest === null ? '–' : `${previousBest}%`;
            recordLabel.textContent = countsForRecord
                ? `Record in modalità ${modeName}`
                : `Record in modalità ${modeName} (conta da ${MIN_ROUNDS_FOR_RECORD} domande, ripasso escluso)`;
        }

        const wrong = sessionResults.filter(r => !r.correct).length;
        reviewErrorsBtn.disabled = wrong === 0;
        reviewErrorsBtn.textContent = wrong ? `Ripassa gli errori (${wrong})` : 'Nessun errore da ripassare';
        reviewMode = false;
        updateRecordDisplay();

        renderEndGameSummary();
    }

    function renderEndGameSummary() {
        resultsSummaryContainer.innerHTML = '';
        if (sessionResults.length === 0) return;

        sessionResults.forEach(result => {
            const item = document.createElement('div');
            item.className = 'result-summary-item';
            const { cognome: rawCognome } = extractCognomeNome(result.deputy);
            const formattedName = escapeHtml(result.deputy.cognome
                ? `${result.deputy.cognome.toUpperCase()} ${result.deputy.nome || ''}`.trim()
                : (rawCognome.toUpperCase() + ' ' + result.deputy.name.split(' ').slice(1).join(' ')).trim());
            const iconClass = result.correct ? 'correct' : 'incorrect';
            const pointsTag = (result.points !== undefined && currentGameMode === 'click-seat')
                ? ` <span style="font-size: 0.85em; color: var(--text-secondary);">(${result.points} pt)</span>`
                : '';

            item.setAttribute('role', 'listitem');
            item.innerHTML = `
                <img src="${escapeHtml(result.deputy.photo_url)}" class="result-summary-thumb" alt="" loading="lazy">
                <div class="result-summary-info">
                    <div class="name">${formattedName}${pointsTag}</div>
                    <div class="group">${escapeHtml(result.deputy.group)}</div>
                </div>
                <span class="result-chip ${iconClass}">${result.correct ? 'Corretta' : 'Sbagliata'}</span>
            `;
            resultsSummaryContainer.appendChild(item);
        });
    }

    function restartTraining() {
        endScreen.classList.add('hidden');
        setupScreen.classList.remove('hidden');
        toggleDeputySourceControls();
    }

    document.getElementById('btn-download-offline').addEventListener('click', async () => {
        const btn = document.getElementById('btn-download-offline');
        const progressBar = document.getElementById('offline-progress');
        const progressLabel = document.getElementById('offline-progress-text');
        const container = document.getElementById('progress-container');

        if (!allDeputies || allDeputies.length === 0) {
            alert("Attendi il caricamento dei dati dei deputati prima di scaricare.");
            return;
        }

        btn.disabled = true;
        btn.innerText = "Preparazione download...";
        container.style.display = 'block';

        try {
            if (!('caches' in window)) throw new Error('Cache API non supportata dal browser.');
            const photoCache = await caches.open(PHOTO_CACHE);
            const targets = allDeputies.filter(d => d.photo_url);
            const total = targets.length;
            let count = 0;
            let successCount = 0;

            // Salva direttamente nella cache foto usata dal Service Worker (risposte opache incluse)
            const fetchImage = async (deputy) => {
                try {
                    if (!(await photoCache.match(deputy.photo_url))) {
                        // CORS prima (risposta con dimensione reale); se il server non lo consente, no-cors
                        let response;
                        try {
                            response = await fetch(deputy.photo_url, { mode: 'cors' });
                        } catch {
                            response = await fetch(deputy.photo_url, { mode: 'no-cors' });
                        }
                        if (response.type !== 'opaque' && !response.ok) throw new Error(`HTTP ${response.status}`);
                        await photoCache.put(deputy.photo_url, response);
                    }
                    successCount++;
                } catch (e) {
                    console.warn(`Errore download foto per ${deputy.name}:`, e);
                } finally {
                    count++;
                    if (count % 5 === 0 || count === total) {
                        const percent = Math.round((count / total) * 100);
                        progressBar.value = percent;
                        if (progressLabel) progressLabel.innerText = `${percent}% (${count}/${total})`;
                    }
                }
            };

            const batchSize = 5;
            for (let i = 0; i < total; i += batchSize) {
                await Promise.all(targets.slice(i, i + batchSize).map(fetchImage));
            }

            btn.innerText = "Foto scaricate";
            alert(`Download completato! ${successCount}/${total} immagini pronte per l'offline.`);
        } catch (err) {
            console.error(err);
            btn.innerText = "Errore nel download";
            alert(`Errore durante il download: ${err.message}`);
        } finally {
            setTimeout(() => {
                btn.disabled = false;
                btn.innerText = "Scarica le foto per l'uso offline";
            }, 2000);
        }
    });

    function quitGame() {
        if (nextQuestionTimeout) clearTimeout(nextQuestionTimeout);
        gameScreen.classList.add('hidden');
        setupScreen.classList.remove('hidden');
    }

    function quitManualGame() {
        if (nextQuestionTimeout) clearTimeout(nextQuestionTimeout);
        manualGameScreen.classList.add('hidden');
        setupScreen.classList.remove('hidden');
    }

    function updateGameHeader() {
        const shown = Math.min(currentQuestionIndex + 1, totalRounds);
        const progress = `Domanda ${shown} di ${totalRounds}`;
        const scoreTextContent = `Punteggio: ${score}`;
        const pct = totalRounds ? Math.round((currentQuestionIndex / totalRounds) * 100) : 0;
        document.querySelectorAll('.progress-fill').forEach(el => { el.style.width = `${pct}%`; });

        if (currentGameMode === 'classic') {
            progressText.textContent = progress;
            scoreText.textContent = scoreTextContent;
        } else if (currentGameMode === 'manual') {
            manualProgressText.textContent = progress;
            manualScoreText.textContent = scoreTextContent;
        } else if (currentGameMode === 'seat') {
            seatProgressText.textContent = progress;
            seatScoreText.textContent = scoreTextContent;
        } else if (currentGameMode === 'click-seat') {
            clickSeatProgressText.textContent = progress;
            clickSeatScoreText.textContent = `${scoreTextContent} pt`;
        }
    }

    function shuffleArray(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
    }

    // Event Listeners
    // --- Schede modalità, record personali, ripasso errori, tastiera ---
    const MODE_LABELS = { classic: 'Classica', manual: 'Manuale', seat: 'Indovina il seggio', 'click-seat': 'Clicca il seggio' };
    const MIN_ROUNDS_FOR_RECORD = 5;
    const reviewErrorsBtn = document.getElementById('review-errors-btn');
    const personalRecordDisplay = document.getElementById('personal-record-display');
    let reviewMode = false;

    function getRecord(mode) {
        let raw = null;
        try { raw = localStorage.getItem(`record:${mode}`); } catch (e) { /* storage non disponibile */ }
        const v = parseInt(raw, 10);
        return Number.isFinite(v) ? v : null;
    }
    function setRecord(mode, value) {
        try { localStorage.setItem(`record:${mode}`, String(value)); } catch (e) { /* storage pieno o disattivato */ }
    }
    function updateRecordDisplay() {
        const mode = gameModeSelect.value;
        const best = getRecord(mode);
        personalRecordDisplay.classList.toggle('hidden', best === null);
        if (best !== null) personalRecordDisplay.textContent = `Il tuo record in modalità ${MODE_LABELS[mode]}: ${best}% di risposte esatte`;
    }

    const modeCards = Array.from(document.querySelectorAll('.mode-card'));
    function selectMode(mode) {
        gameModeSelect.value = mode;
        modeCards.forEach(card => {
            const on = card.dataset.mode === mode;
            card.setAttribute('aria-checked', on ? 'true' : 'false');
            card.tabIndex = on ? 0 : -1;
        });
        gameModeSelect.dispatchEvent(new Event('change'));
        updateRecordDisplay();
    }
    modeCards.forEach((card, i) => {
        card.addEventListener('click', () => selectMode(card.dataset.mode));
        card.addEventListener('keydown', (e) => {
            const dir = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1
                : (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ? -1 : 0;
            if (!dir) return;
            e.preventDefault();
            const next = modeCards[(i + dir + modeCards.length) % modeCards.length];
            selectMode(next.dataset.mode);
            next.focus();
        });
    });
    selectMode(gameModeSelect.value || 'classic');

    reviewErrorsBtn.addEventListener('click', () => {
        const wrong = sessionResults.filter(r => !r.correct).map(r => r.deputy);
        if (!wrong.length) return;
        shuffleArray(wrong);
        reviewMode = true;
        launchSession(wrong);
    });

    // Modalità Classica: tasti 1-4 per rispondere
    document.addEventListener('keydown', (e) => {
        if (gameScreen.classList.contains('hidden') || e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const n = parseInt(e.key, 10);
        if (n >= 1 && n <= 4) {
            const btn = answersContainer.querySelectorAll('.answer-btn')[n - 1];
            if (btn && !btn.disabled) btn.click();
        }
    });

    startBtn.addEventListener('click', () => { reviewMode = false; startTraining(); });
    restartBtn.addEventListener('click', restartTraining);
    quitBtn.addEventListener('click', quitGame);
    manualQuitBtn.addEventListener('click', quitManualGame);
    submitManualAnswerBtn.addEventListener('click', handleManualAnswer);
    hintGroupBtn.addEventListener('click', handleHintGroup);
    hintInitialBtn.addEventListener('click', handleHintInitial);

    lastnameInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            if (!submitManualAnswerBtn.disabled) submitManualAnswerBtn.click();
        }
    });

    seatQuitBtn.addEventListener('click', quitSeatGame);
    submitSeatAnswerBtn.addEventListener('click', handleSeatAnswer);
    seatInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            if (!submitSeatAnswerBtn.disabled) submitSeatAnswerBtn.click();
        }
    });

    clickSeatQuitBtn.addEventListener('click', quitClickSeatGame);

    searchBtn.addEventListener('click', showSearchScreen);
    searchBackBtn.addEventListener('click', hideSearchScreen);
    searchCognomeInput.addEventListener('input', renderSearchResults);
    searchNomeInput.addEventListener('input', renderSearchResults);
    searchGruppoSelect.addEventListener('change', renderSearchResults);
    searchCommitteeSelect.addEventListener('change', renderSearchResults);
    searchShowCessati.addEventListener('change', renderSearchResults);

    // Finestre: Esc chiude quella in primo piano, Tab resta dentro la scheda
    const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    document.addEventListener('keydown', (e) => {
        const isOpen = (el) => el && !el.classList.contains('hidden');
        if (e.key === 'Escape') {
            if (isOpen(gmOverlay)) { gmOverlay.classList.add('hidden'); restoreFocus(gmTriggerBtn); }
            else if (isOpen(modalOverlay)) hideModal();
            else if (isOpen(emicicloViewOverlay)) hideEmicicloMap();
            return;
        }
        if (e.key === 'Tab' && isOpen(modalOverlay) && !isOpen(gmOverlay)) {
            const items = Array.from(modalContent.querySelectorAll(FOCUSABLE)).filter(el => el.offsetParent !== null);
            if (!items.length) return;
            const first = items[0], last = items[items.length - 1];
            if (e.shiftKey && (document.activeElement === first || document.activeElement === modalContent)) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
    });

    modalCloseBtn.addEventListener('click', hideModal);
    modalOverlay.addEventListener('click', (event) => {
        if (event.target === modalOverlay) hideModal();
    });

    viewEmicicloBtn.addEventListener('click', showEmicicloMap);
    emicicloViewCloseBtn.addEventListener('click', hideEmicicloMap);

    document.querySelectorAll('[data-copy-target]').forEach(btn => {
        btn.addEventListener('click', async () => {
            const queryText = document.getElementById(btn.dataset.copyTarget).value;
            try {
                await navigator.clipboard.writeText(queryText.trim());
                const originalText = btn.textContent;
                btn.textContent = 'Copiata!';
                setTimeout(() => { btn.textContent = originalText; }, 2000);
            } catch (err) {
                alert('Impossibile copiare automaticamente: seleziona il testo e copialo a mano.');
            }
        });
    });

    if (uploadDataForm) {
        uploadDataForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = document.getElementById('submit-upload');
            const statusDiv = document.getElementById('upload-status');
            submitBtn.disabled = true;
            showNotice(statusDiv, 'info', 'Aggiornamento dei dati sul server in corso…');

            try {
                const result = await fetchJson('/api/update_cache', {
                    method: 'POST',
                    body: new FormData(uploadDataForm)
                });
                showNotice(statusDiv, 'success', escapeHtml(result.message));
                await loadData();
                uploadDataForm.reset();
            } catch (error) {
                showNotice(statusDiv, 'error', escapeHtml(error.status ? `Errore: ${error.message}` : 'Errore di connessione al server.'));
            } finally {
                submitBtn.disabled = false;
            }
        });
    }

    const autoUpdateBtn = document.getElementById('auto-update-btn');
    const autoUpdateStatus = document.getElementById('auto-update-status');

    const updateSteps = Array.from(document.querySelectorAll('#update-steps li'));
    const groupChangesPanel = document.getElementById('group-changes-panel');
    const groupChangesBody = document.getElementById('group-changes-body');

    /** kind: 'info' | 'success' | 'warning' | 'error' */
    function showNotice(el, kind, html) {
        el.className = `notice notice-${kind}`;
        el.innerHTML = html;
    }

    function setSteps(state) {
        updateSteps.forEach(li => {
            li.classList.toggle('is-done', state === 'done');
            li.classList.toggle('is-running', state === 'running');
        });
    }

    function formatDate(iso) {
        if (!iso) return '–';
        const d = new Date(iso);
        return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('it-IT', { dateStyle: 'long', timeStyle: 'short' });
    }

    async function loadAdminMeta() {
        try {
            const meta = await fetchJson('/api/meta');
            document.getElementById('admin-kpi-deputati').textContent = meta.deputati_in_carica;
            document.getElementById('admin-kpi-seggi').textContent = meta.con_seggio;
            document.getElementById('admin-kpi-gruppi').textContent = meta.gruppi;
            document.getElementById('admin-kpi-commissioni').textContent = meta.commissioni;
            document.getElementById('admin-last-update').textContent = `Ultimo aggiornamento dei dati: ${formatDate(meta.updated_at)}`;
        } catch (err) { /* i riquadri restano con il trattino */ }
    }

    function renderUpdateResult(status) {
        const summary = status.summary || {};
        if (status.state === 'done') {
            setSteps('done');
            let html = `<strong>Aggiornamento completato.</strong> ${escapeHtml(status.message || '')}`;
            if (summary.fonte) html += `<br><span class="notice-meta">Fonte: ${escapeHtml(summary.fonte)}${summary.gruppi_da_elenco_camera !== undefined ? ` · gruppi dall'elenco della Camera: ${summary.gruppi_da_elenco_camera}` : ''}</span>`;
            showNotice(autoUpdateStatus, summary.avviso ? 'warning' : 'success', html);
        } else {
            setSteps('');
            showNotice(autoUpdateStatus, 'error', `<strong>Aggiornamento non riuscito.</strong> ${escapeHtml(status.message || '')}`);
        }
        const changes = summary.elenco_cambi_gruppo || [];
        groupChangesPanel.classList.toggle('hidden', changes.length === 0);
        groupChangesBody.innerHTML = changes.map(c => `
            <tr><td>${escapeHtml(c.nome)}</td>
                <td><span class="tag tag-old">${escapeHtml(c.da)}</span></td>
                <td><span class="tag tag-new">${escapeHtml(c.a)}</span></td></tr>`).join('');
    }

    async function pollAutoUpdate() {
        try {
            const status = await fetchJson('/api/godmode/auto_update');
            if (status.state === 'running') {
                setTimeout(pollAutoUpdate, 3000);
                return;
            }
            autoUpdateBtn.disabled = false;
            renderUpdateResult(status);
            if (status.state === 'done') {
                await loadData();
                await loadAdminMeta();
            }
        } catch (err) {
            autoUpdateBtn.disabled = false;
            setSteps('');
            showNotice(autoUpdateStatus, 'error', `Errore: ${escapeHtml(err.message)}`);
        }
    }

    if (autoUpdateBtn) {
        autoUpdateBtn.addEventListener('click', async () => {
            autoUpdateBtn.disabled = true;
            setSteps('running');
            groupChangesPanel.classList.add('hidden');
            showNotice(autoUpdateStatus, 'info', '<strong>Aggiornamento in corso.</strong> Download dai server della Camera: può richiedere fino a 2 minuti.');
            try {
                await fetchJson('/api/godmode/auto_update', { method: 'POST' });
            } catch (err) {
                if (err.status !== 409) {
                    autoUpdateBtn.disabled = false;
                    setSteps('');
                    showNotice(autoUpdateStatus, 'error', `Errore: ${escapeHtml(err.message)}`);
                    return;
                }
            }
            setTimeout(pollAutoUpdate, 3000);
        });
    }

    initialize();

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/service-worker.js').catch(() => {});
        });
    }
});