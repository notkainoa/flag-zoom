/**
 * Flag Zoom — Game Controller
 *
 * Runs the game (seeded daily flag, practice rounds, autocomplete, guesses,
 * zoom steps, reveal, localStorage stats and streaks, emoji share) against a
 * view definition (js/board.js) that supplies the markup and render hooks.
 * Elements are found by data-fz="..." attributes inside the view's root.
 */
(function (global) {
  'use strict';

  const FZ = global.FlagZoom;
  const MAX_GUESSES = 6;
  const WIN_HEADLINES = [
    'Unbelievable!',
    'Eagle Eyes!',
    'Sharp!',
    'Nicely Done!',
    'Close Call!',
    'Phew!',
  ];

  // iOS-style share glyph (box with an up arrow)
  const SHARE_ICON = '<svg class="fz-share-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 14V3"/><path d="M8 7l4-4 4 4"/><path d="M8 10H7a3 3 0 0 0-3 3v5a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-5a3 3 0 0 0-3-3h-1"/></svg>';

  function normalizeText(str) {
    return (str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Name in its loosest form: no case, accents, spaces or punctuation, so
   * "cote divoire", "Côte d'Ivoire" and "COTE D IVOIRE" are all the same.
   */
  function compactText(str) {
    return normalizeText(str).replace(/ /g, '');
  }

  /** Edit distance where swapping two neighboring letters counts as one edit. */
  function typoDistance(a, b) {
    const m = a.length;
    const n = b.length;
    if (Math.abs(m - n) > 3) return 99;
    const d = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
      }
    }
    return d[m][n];
  }

  /** How many typos to forgive for a query of this length. */
  function typoAllowance(len) {
    if (len <= 2) return 0;
    if (len <= 4) return 1;
    if (len <= 8) return 2;
    return 3;
  }

  /**
   * Typo score of query q against a country name or alias s: the smaller of
   * the distance to the whole name and to the start of it (for half-typed
   * names like "geramn" → "German…"). Returns null if it's too far off.
   */
  function typoMatch(q, s) {
    const whole = typoDistance(q, s);
    const start = q.length < s.length ? typoDistance(q, s.slice(0, q.length)) + 0.5 : 99;
    const dist = Math.min(whole, start);
    return dist <= typoAllowance(q.length) ? dist : null;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildEmojiStrip(guesses) {
    const cells = [];
    for (let i = 0; i < MAX_GUESSES; i++) {
      const g = guesses[i];
      if (!g) cells.push('⬜');
      else if (g.correct) cells.push('🟩');
      else cells.push('🟥'); // wrong guesses and skips are both misses
    }
    return cells.join('');
  }

  function parseDateKey(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  /** "Dec 16": names the daily puzzle in the header and the share text. */
  function formatShortDate(dateKey) {
    return parseDateKey(dateKey).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  /** "Wednesday" */
  function formatWeekday(dateKey) {
    return parseDateKey(dateKey).toLocaleDateString('en-US', { weekday: 'long' });
  }

  function formatPrettyDate(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  // Persist current mode across variant flips so flipping variants feels seamless
  const session = {
    mode: 'daily',
    practiceCountry: null,
    practiceSeed: '',
    practiceGuesses: [],
    practiceStatus: 'playing',
    practiceNum: 0,
    practiceHistory: [],
  };

  function mountGame(root, config) {
    const ac = new AbortController();
    const { signal } = ac;
    const countries = FZ.BUILTIN_COUNTRIES;
    const todayKey = FZ.rng.getTodayKey();
    const puzzleNumber = FZ.rng.getPuzzleNumber(todayKey);

    // Lets the shared modal styles follow the view's tone
    document.documentElement.dataset.theme = config.surfaceTone || 'light';

    const $ = (name) => root.querySelector(`[data-fz="${name}"]`);
    const canvasEl = $('canvas');
    const fallbackEl = $('fallback');
    const ambientEl = $('ambient');
    const viewfinderEl = $('viewfinder');
    const zoomValEl = $('zoom-val');
    const attemptValEl = $('attempt-val');
    const zoomBarEl = $('zoom-bar');
    const stepTicksEl = $('step-ticks');
    const puzzleLabelEl = $('puzzle-label');
    const dateLabelEl = $('date-label');
    const modeDailyBtn = $('mode-daily');
    const modePracticeBtn = $('mode-practice');

    const guessAreaEl = $('guess-area');
    const formEl = $('form');
    const inputBoxEl = $('input-box');
    const inputEl = $('input');
    const clearBtn = $('clear');
    const acListEl = $('ac-list');
    const skipBtn = $('skip');
    const feedbackEl = $('feedback');
    const guessesEl = $('guesses');

    const revealEl = $('reveal');
    const revealStatusEl = $('reveal-status');
    const revealEmojiEl = $('reveal-emoji');
    const revealNameEl = $('reveal-name');
    const revealMetaEl = $('reveal-meta');
    const revealStripEl = $('reveal-strip');
    const btnShare = $('btn-share');
    const btnStats = $('btn-stats');
    const btnNext = $('btn-next');

    const btnOpenStats = $('btn-open-stats');
    const btnOpenHelp = $('btn-open-help');
    const btnReset = $('btn-reset');
    const loadingEl = $('loading');
    const toastEl = $('toast');

    // Stats and help modals, injected inside the view root
    const modalWrap = document.createElement('div');
    modalWrap.innerHTML = `
      <div class="pv-modal-backdrop" data-pv-modal="stats" hidden>
        <div class="pv-modal" role="dialog" aria-modal="true" aria-label="Statistics">
          <div class="pv-modal-head">
            <h3>Statistics</h3>
            <button type="button" class="pv-modal-x" data-pv-close="stats" aria-label="Close">×</button>
          </div>
          <div class="pv-modal-body">
            <div class="pv-result-box" data-pv="res-box" hidden>
              <div class="pv-result-tag" data-pv="res-tag"></div>
              <div class="pv-result-flag"><img data-pv="res-flag" alt="" /></div>
              <div class="pv-result-name" data-pv="res-name"></div>
              <div class="pv-result-meta" data-pv="res-meta"></div>
            </div>
            <div class="pv-kpis">
              <div class="pv-kpi"><strong data-pv="k-played">0</strong><span>Played</span></div>
              <div class="pv-kpi"><strong data-pv="k-win">0%</strong><span>Win %</span></div>
              <div class="pv-kpi"><strong data-pv="k-streak">0</strong><span>Streak</span></div>
              <div class="pv-kpi"><strong data-pv="k-best">0</strong><span>Best</span></div>
            </div>
            <div class="pv-dist">
              <div class="pv-dist-title">Guess Distribution</div>
              <div class="pv-dist-rows" data-pv="dist"></div>
            </div>
            <div class="pv-share-box" data-pv="share-box" hidden>
              <pre class="pv-share-pre" data-pv="share-pre"></pre>
              <div class="pv-share-foot">
                <div>
                  <span class="pv-cd-lbl">Next Flag</span>
                  <strong class="pv-cd-val" data-pv="countdown">--:--:--</strong>
                </div>
                <button type="button" class="pv-btn-primary" data-pv="copy-btn">${SHARE_ICON}<span>Share</span></button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="pv-modal-backdrop" data-pv-modal="help" hidden>
        <div class="pv-modal" role="dialog" aria-modal="true" aria-label="How to Play">
          <div class="pv-modal-head">
            <h3>How to Play</h3>
            <button type="button" class="pv-modal-x" data-pv-close="help" aria-label="Close">×</button>
          </div>
          <div class="pv-modal-body pv-help">
            <p>Guess today's mystery country from a zoomed-in slice of its flag in <strong>6 tries</strong>.</p>
            <ul>
              <li>You start zoomed in at <strong>6.5×</strong> on an interesting detail of the flag.</li>
              <li>Every wrong guess or skip zooms the lens out further.</li>
              <li>Wrong guesses tell you how close you are: the <strong>same region</strong> (like Southeast Asia), the <strong>same continent</strong>, or <strong>far away</strong>.</li>
              <li>Switch to <strong>Practice Mode</strong> anytime for unlimited flags without affecting your daily streak.</li>
            </ul>
          </div>
        </div>
      </div>
    `;
    root.appendChild(modalWrap);

    const pv = (k) => modalWrap.querySelector(`[data-pv="${k}"]`);
    const statsBackdrop = modalWrap.querySelector('[data-pv-modal="stats"]');
    const helpBackdrop = modalWrap.querySelector('[data-pv-modal="help"]');

    const renderer = new FZ.FlagZoomRenderer(canvasEl, fallbackEl);

    // Mini-map: a blank flag with a box showing which part you're looking at.
    // Always drawn 3:2 so it doesn't give away unusual flag shapes.
    const minimapBoxEl = $('minimap-box');
    if (minimapBoxEl) {
      renderer.onView = ({ x, y, w, h }) => {
        minimapBoxEl.style.left = `${(x * 100).toFixed(2)}%`;
        minimapBoxEl.style.top = `${(y * 100).toFixed(2)}%`;
        minimapBoxEl.style.width = `${(w * 100).toFixed(2)}%`;
        minimapBoxEl.style.height = `${(h * 100).toFixed(2)}%`;
      };
    }

    let targetCountry = null;
    let roundSeed = '';
    let guesses = [];
    let status = 'playing';
    let acMatches = [];
    let acActiveIdx = -1;
    let selectedCountry = null;
    let toastTimer = null;
    let cdTimer = null;
    let isMounted = true;
    let loading = false;
    let loadSeq = 0;
    let refocusAfterLoad = false;
    const loadMsgEl = $('load-msg');
    const loadRetryEl = $('load-retry');
    const submitBtnEl = formEl ? formEl.querySelector('[type="submit"]') : null;
    const inputPlaceholder = inputEl ? inputEl.placeholder : '';

    function showToast(msg) {
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        if (toastEl) toastEl.hidden = true;
      }, 2200);
    }

    function getGuessedCodes() {
      return new Set(guesses.filter((g) => g.code).map((g) => g.code));
    }

    function searchCountries(query) {
      const q = normalizeText(query);
      if (!q) return [];
      const guessed = getGuessedCodes();
      const scored = [];
      for (const c of countries) {
        if (guessed.has(c.code)) continue;
        const n = normalizeText(c.name);
        let score = 0;
        let matchedAlias = '';
        if (n === q) score = 1000;
        else if (n.startsWith(q)) score = 800 - n.length;
        else if (n.split(' ').some((w) => w.startsWith(q))) score = 620 - n.length;
        else if (n.includes(q)) score = 450 - n.indexOf(q);
        else {
          for (const alias of c.aliases || []) {
            const na = normalizeText(alias);
            if (na === q) { score = 750; matchedAlias = alias; break; }
            if (na.startsWith(q)) { score = 520; matchedAlias = alias; break; }
            if (na.includes(q)) { score = 320; matchedAlias = alias; break; }
          }
        }
        if (score < 1000 && [c.name, ...(c.aliases || [])].some((x) => compactText(x) === compactText(query))) {
          score = 1000;
        }
        let fuzzy = false;
        if (score === 0) {
          // Forgive typos ("yenem" → Yemen, "phillipines" → Philippines)
          let best = null;
          for (const s of [c.name, ...(c.aliases || [])]) {
            const dist = typoMatch(q, normalizeText(s));
            if (dist !== null && (best === null || dist < best)) best = dist;
          }
          if (best !== null) {
            score = 300 - best * 60;
            fuzzy = true;
          }
        }
        if (score > 0) scored.push({ country: c, score, matchedAlias, fuzzy });
      }
      scored.sort((a, b) => b.score - a.score || a.country.name.localeCompare(b.country.name));
      return scored.slice(0, 7);
    }

    function highlightMatch(text, query) {
      const cq = query.trim();
      if (!cq) return escapeHtml(text);
      const idx = text.toLowerCase().indexOf(cq.toLowerCase());
      if (idx === -1) return escapeHtml(text);
      return `${escapeHtml(text.slice(0, idx))}<mark>${escapeHtml(text.slice(idx, idx + cq.length))}</mark>${escapeHtml(text.slice(idx + cq.length))}`;
    }

    function closeAC() {
      acMatches = [];
      acActiveIdx = -1;
      if (acListEl) {
        acListEl.hidden = true;
        acListEl.innerHTML = '';
      }
      if (inputEl) inputEl.setAttribute('aria-expanded', 'false');
    }

    function renderAC() {
      if (!inputEl || !acListEl) return;
      const q = inputEl.value;
      if (clearBtn) clearBtn.hidden = !q.length;
      if (!q.trim()) {
        closeAC();
        return;
      }
      acMatches = searchCountries(q);
      acActiveIdx = acMatches.length ? 0 : -1;

      if (!acMatches.length) {
        acListEl.innerHTML = '<li class="fz-ac-empty">No matching countries</li>';
        acListEl.hidden = false;
        inputEl.setAttribute('aria-expanded', 'true');
        return;
      }

      acListEl.innerHTML = acMatches
        .map(({ country, matchedAlias }, idx) => {
          const active = idx === acActiveIdx ? ' is-active' : '';
          const alias = matchedAlias
            ? `<span class="fz-ac-alias">(${escapeHtml(matchedAlias)})</span>`
            : '';
          return `
            <li class="fz-ac-item${active}" role="option" aria-selected="${idx === acActiveIdx}" data-code="${country.code}">
              <span class="fz-ac-main">
                <span class="fz-ac-name">${highlightMatch(country.name, q)}</span>
                ${alias}
              </span>
              <span class="fz-ac-region">${escapeHtml(country.subregion)}</span>
            </li>
          `;
        })
        .join('');
      acListEl.hidden = false;
      inputEl.setAttribute('aria-expanded', 'true');
    }

    function updateACHighlight() {
      if (!acListEl) return;
      acListEl.querySelectorAll('.fz-ac-item').forEach((el, idx) => {
        const active = idx === acActiveIdx;
        el.classList.toggle('is-active', active);
        el.setAttribute('aria-selected', String(active));
        if (active) el.scrollIntoView({ block: 'nearest' });
      });
    }

    function selectCountry(code) {
      const c = countries.find((x) => x.code === code);
      if (!c) return;
      selectedCountry = c;
      inputEl.value = c.name;
      if (clearBtn) clearBtn.hidden = false;
      if (feedbackEl) feedbackEl.textContent = '';
      closeAC();
      inputEl.focus();
    }

    function resolveTyped(raw) {
      if (selectedCountry && normalizeText(selectedCountry.name) === normalizeText(raw)) {
        return selectedCountry;
      }
      const q = compactText(raw);
      if (!q) return null;
      for (const c of countries) {
        if (compactText(c.name) === q) return c;
        if ((c.aliases || []).some((a) => compactText(a) === q)) return c;
      }
      return null;
    }

    /**
     * An obvious slip: exactly one letter off a single country ("ukrane"), with
     * no other country close enough to be a real alternative. Those are sent
     * straight away; bigger or ambiguous typos ask "Did you mean…?" first.
     */
    function obviousTypo(raw) {
      const q = compactText(raw);
      if (q.length < 4) return null;
      let best = null;
      let runnerUp = 99;
      for (const c of countries) {
        let d = 99;
        for (const name of [c.name, ...(c.aliases || [])]) {
          d = Math.min(d, typoDistance(q, compactText(name)));
        }
        if (best === null || d < best.d) {
          if (best) runnerUp = Math.min(runnerUp, best.d);
          best = { country: c, d };
        } else {
          runnerUp = Math.min(runnerUp, d);
        }
      }
      return best && best.d === 1 && runnerUp >= 3 ? best.country : null;
    }

    /** Best guess at what the player meant when the text isn't an exact name. */
    function bestSuggestion(raw) {
      if (acMatches.length && acActiveIdx >= 0 && acListEl && !acListEl.hidden) {
        return acMatches[acActiveIdx];
      }
      return searchCountries(raw)[0] || null;
    }

    // tone: 'error' (red, shakes) or 'note' (neutral, e.g. a spelling fix)
    function setFeedback(msg, tone = 'error') {
      if (!feedbackEl) return;
      feedbackEl.textContent = msg;
      feedbackEl.classList.toggle('is-note', tone === 'note');
    }

    function triggerError(msg) {
      setFeedback(msg, 'error');
      if (inputBoxEl) {
        inputBoxEl.classList.remove('is-shake');
        void inputBoxEl.offsetWidth;
        inputBoxEl.classList.add('is-shake');
      }
    }

    function buildShareText(modeOverride) {
      const m = modeOverride || session.mode;
      if (m === 'practice') {
        const s = status === 'won' ? `${guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
        return `🔍 Flag Zoom · Practice\n${buildEmojiStrip(guesses)} ${s}`;
      }
      const d = session.mode === 'daily'
        ? { guesses, status }
        : FZ.storage.loadDailyState(todayKey);
      const s = d.status === 'won' ? `${d.guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
      const st = FZ.storage.loadStats();
      const lines = [`🔍 Flag Zoom · ${formatShortDate(todayKey)}`, `${buildEmojiStrip(d.guesses)} ${s}`];
      if (st.currentStreak > 0) lines.push(`Streak: 🔥 ${st.currentStreak}`);
      return lines.join('\n');
    }

    /**
     * Share the result with the system share sheet wherever the browser has
     * one (iOS, Android, macOS Safari/Chrome/Edge, Windows Chrome/Edge). Where
     * it doesn't (e.g. Firefox on desktop), copy to the clipboard instead.
     * Cancelling the sheet does nothing.
     */
    async function shareResult(modeOverride) {
      const text = `${buildShareText(modeOverride)}\n${location.origin}${location.pathname}`;
      const canNativeShare =
        typeof navigator.share === 'function' &&
        (!navigator.canShare || navigator.canShare({ text }));

      if (canNativeShare) {
        try {
          // Text only (no separate url field): some apps drop the text when a url is passed
          await navigator.share({ text });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return; // user closed the sheet
          // Any other failure: fall back to copying
        }
      }
      await copyText(text);
    }

    async function copyText(text) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          showToast('Copied to clipboard');
          return;
        }
      } catch {
        // fallback below
      }
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        showToast('Copied to clipboard');
      } catch {
        showToast('Copy failed');
      }
      document.body.removeChild(ta);
    }

    function syncSessionOut() {
      if (session.mode === 'daily') {
        FZ.storage.saveDailyState({ dateKey: todayKey, guesses, status });
        if (status !== 'playing') {
          FZ.storage.recordDailyResult({
            dateKey: todayKey,
            won: status === 'won',
            guessCount: guesses.length,
          });
        }
      } else {
        session.practiceGuesses = guesses.slice();
        session.practiceStatus = status;
      }
    }

    function commitGuess(country, skipped = false) {
      if (status !== 'playing' || loading) return;
      const correct = !skipped && country.code === targetCountry.code;
      guesses.push({
        code: skipped ? null : country.code,
        name: skipped ? 'Skipped' : country.name,
        region: skipped ? null : country.region,
        skipped,
        correct,
      });

      if (correct) status = 'won';
      else if (guesses.length >= MAX_GUESSES) status = 'lost';

      syncSessionOut();

      selectedCountry = null;
      if (inputEl) inputEl.value = '';
      if (clearBtn) clearBtn.hidden = true;
      if (feedbackEl) feedbackEl.textContent = '';
      closeAC();

      const wrongCount = guesses.filter((g) => !g.correct).length;
      const revealed = status !== 'playing';
      // Render first so status-driven CSS (canvas theming vars, stage size) is applied
      renderUI();
      renderer.refreshStyle();
      renderer.setView(wrongCount, revealed, true);

      if (typeof config.onGuess === 'function') {
        config.onGuess(root, guesses[guesses.length - 1], getState());
      }
      if (correct && typeof config.onWin === 'function') {
        config.onWin(root);
      }
    }

    function getState() {
      const wrongCount = guesses.filter((g) => !g.correct).length;
      const revealed = status !== 'playing';
      return {
        mode: session.mode,
        status,
        guesses: guesses.slice(),
        target: targetCountry,
        wrongCount,
        revealed,
        zoom: renderer.getZoomForWrongCount(wrongCount, revealed),
        zoomLevels: FZ.ZOOM_LEVELS.slice(),
        maxGuesses: MAX_GUESSES,
        puzzleNumber,
        practiceNum: session.practiceNum,
        todayKey,
        prettyDate: formatPrettyDate(todayKey),
        stats: FZ.storage.loadStats(),
        dailyState: FZ.storage.loadDailyState(todayKey),
        emojiStrip: buildEmojiStrip(guesses),
        winHeadline: status === 'won' ? WIN_HEADLINES[guesses.length - 1] || 'Solved!' : null,
      };
    }

    function renderUI() {
      const revealed = status !== 'playing';
      const wrongCount = guesses.filter((g) => !g.correct).length;
      const zoom = renderer.getZoomForWrongCount(wrongCount, revealed);
      const isDaily = session.mode === 'daily';

      root.dataset.status = status;
      root.dataset.mode = session.mode;

      if (puzzleLabelEl) {
        puzzleLabelEl.textContent = config.formatPuzzleLabel
          ? config.formatPuzzleLabel(isDaily, formatShortDate(todayKey), session.practiceNum)
          : isDaily
          ? formatShortDate(todayKey)
          : `Practice #${session.practiceNum}`;
      }
      if (dateLabelEl) {
        dateLabelEl.textContent = formatWeekday(todayKey);
      }
      if (modeDailyBtn) {
        modeDailyBtn.classList.toggle('is-active', isDaily);
        modeDailyBtn.setAttribute('aria-selected', String(isDaily));
      }
      if (modePracticeBtn) {
        modePracticeBtn.classList.toggle('is-active', !isDaily);
        modePracticeBtn.setAttribute('aria-selected', String(!isDaily));
      }

      if (viewfinderEl) viewfinderEl.classList.toggle('is-hidden', revealed);

      if (zoomValEl) {
        zoomValEl.textContent = config.formatZoom
          ? config.formatZoom(zoom, revealed, wrongCount)
          : revealed
          ? '1.0× FULL'
          : `${zoom.toFixed(1)}×`;
      }

      if (attemptValEl) {
        const cur = Math.min(guesses.length + (revealed ? 0 : 1), MAX_GUESSES);
        attemptValEl.textContent = config.formatAttempt
          ? config.formatAttempt(cur, MAX_GUESSES, status, guesses.length)
          : `${cur} / ${MAX_GUESSES}`;
      }

      if (zoomBarEl) {
        const pct = revealed ? 100 : Math.round(((wrongCount + 1) / (MAX_GUESSES + 1)) * 100);
        zoomBarEl.style.width = `${pct}%`;
      }

      if (stepTicksEl && typeof config.renderStepTicks === 'function') {
        stepTicksEl.innerHTML = config.renderStepTicks(guesses, status, MAX_GUESSES);
      }

      if (guessAreaEl) guessAreaEl.hidden = revealed;
      if (revealEl) {
        revealEl.hidden = !revealed;
        revealEl.classList.toggle('is-won', status === 'won');
        revealEl.classList.toggle('is-lost', status === 'lost');
      }

      if (revealed && targetCountry) {
        if (revealStatusEl) {
          revealStatusEl.textContent =
            status === 'won'
              ? `${WIN_HEADLINES[guesses.length - 1] || 'Solved!'} · ${guesses.length}/${MAX_GUESSES}`
              : 'Missed';
        }
        if (revealEmojiEl) revealEmojiEl.textContent = targetCountry.emoji;
        if (revealNameEl) revealNameEl.textContent = targetCountry.name;
        if (revealMetaEl) {
          revealMetaEl.textContent = targetCountry.subregion;
        }
        if (revealStripEl) revealStripEl.textContent = buildEmojiStrip(guesses);
        if (btnNext) btnNext.hidden = isDaily;
        if (btnStats) btnStats.hidden = !isDaily;
      }

      if (guessesEl && typeof config.renderGuesses === 'function') {
        guessesEl.innerHTML = config.renderGuesses(
          guesses,
          targetCountry,
          MAX_GUESSES,
          escapeHtml,
          status
        );
      }

      root.dataset.guesses = String(guesses.length);
      root.style.setProperty('--fz-step', String(wrongCount));
      if (typeof config.onRender === 'function') {
        config.onRender(root, getState());
      }
    }

    /**
     * While a flag loads: the old flag is cleared, a placeholder shows, and the
     * guess form is locked so nobody can answer before seeing the new flag.
     * root[data-loading] / root[data-load-failed] drive the styles.
     */
    function setLoading(on, failed = false) {
      loading = on || failed;
      root.toggleAttribute('data-loading', on);
      root.toggleAttribute('data-load-failed', failed);
      if (loadingEl) loadingEl.hidden = !(on || failed);
      if (loadMsgEl) loadMsgEl.textContent = failed ? "Couldn't load this flag." : 'Loading flag…';
      if (loadRetryEl) loadRetryEl.hidden = !failed;

      const wasFocused = document.activeElement === inputEl;
      if (inputEl) {
        inputEl.disabled = loading;
        inputEl.placeholder = loading ? 'Loading flag…' : inputPlaceholder;
      }
      if (submitBtnEl) submitBtnEl.disabled = loading;
      if (skipBtn) skipBtn.disabled = loading;
      if (loading) {
        closeAC();
        if (inputEl) inputEl.value = '';
        selectedCountry = null;
        setFeedback('');
        if (clearBtn) clearBtn.hidden = true;
      } else if (wasFocused || refocusAfterLoad) {
        refocusAfterLoad = false;
        if (inputEl && status === 'playing') inputEl.focus();
      }
      if (loading && wasFocused) refocusAfterLoad = true;
    }

    async function loadCurrentFlag() {
      if (!targetCountry || !isMounted) return;
      const seq = ++loadSeq;
      setLoading(true);
      if (ambientEl) ambientEl.src = targetCountry.flagPng;

      const wrongCount = guesses.filter((g) => !g.correct).length;
      const revealed = status !== 'playing';
      renderer.refreshStyle();
      const ok = await renderer.loadFlag(targetCountry, {
        seedStr: roundSeed,
        wrongCount,
        revealed,
      });
      // A newer round started while this one loaded: let that one decide
      if (!isMounted || seq !== loadSeq || ok === 'stale') return;
      setLoading(false, !ok);
      if (ok && session.mode === 'practice') preloadNextPractice();
    }

    async function enterDaily() {
      session.mode = 'daily';
      const daily = FZ.storage.loadDailyState(todayKey);
      targetCountry = FZ.rng.pickDailyCountry(countries, todayKey);
      roundSeed = `flag-zoom-focal-${todayKey}-${targetCountry.code}`;
      guesses = daily.guesses.slice();
      status = daily.status;
      renderUI();
      await loadCurrentFlag();
    }

    function pickPracticeCountry() {
      const dailyC = FZ.rng.pickDailyCountry(countries, todayKey);
      const exclude = new Set([dailyC.code, ...session.practiceHistory.slice(-15)]);
      if (session.practiceCountry) exclude.add(session.practiceCountry.code);
      const pool = countries.filter((c) => !exclude.has(c.code));
      const from = pool.length ? pool : countries;
      return from[Math.floor(Math.random() * from.length)];
    }

    // Choose the next practice flag early and download it in the background,
    // so "Next flag" shows it straight away.
    function preloadNextPractice() {
      if (!session.nextPractice) session.nextPractice = pickPracticeCountry();
      const img = new Image();
      img.crossOrigin = 'anonymous'; // same request mode as the canvas, so the cache is reused
      img.src = session.nextPractice.flagPng;
    }

    async function enterPractice(forceNew = false) {
      session.mode = 'practice';
      if (forceNew || !session.practiceCountry) {
        session.practiceNum += 1;
        const picked = session.nextPractice || pickPracticeCountry();
        session.nextPractice = null;
        session.practiceHistory.push(picked.code);
        session.practiceCountry = picked;
        session.practiceSeed = `practice-${Date.now()}-${Math.random()}-${picked.code}`;
        session.practiceGuesses = [];
        session.practiceStatus = 'playing';
      }
      targetCountry = session.practiceCountry;
      roundSeed = session.practiceSeed;
      guesses = session.practiceGuesses.slice();
      status = session.practiceStatus;
      renderUI();
      await loadCurrentFlag();
    }

    function openStatsModal() {
      const stats = FZ.storage.loadStats();
      const daily = FZ.storage.loadDailyState(todayKey);
      const dailyCountry = FZ.rng.pickDailyCountry(countries, todayKey);
      const dailyDone = daily.status !== 'playing';

      pv('k-played').textContent = String(stats.played);
      pv('k-win').textContent = `${stats.played ? Math.round((stats.won / stats.played) * 100) : 0}%`;
      pv('k-streak').textContent = String(stats.currentStreak);
      pv('k-best').textContent = String(stats.maxStreak);

      const resBox = pv('res-box');
      resBox.hidden = !dailyDone;
      if (dailyDone) {
        const won = daily.status === 'won';
        pv('res-tag').textContent = won
          ? WIN_HEADLINES[daily.guesses.length - 1] || 'Solved!'
          : 'Missed';
        pv('res-tag').classList.toggle('is-lost', !won);
        pv('res-flag').src = dailyCountry.flagSvg;
        pv('res-flag').alt = `Flag of ${dailyCountry.name}`;
        pv('res-name').textContent = `${dailyCountry.emoji} ${dailyCountry.name}`;
        pv('res-meta').textContent = dailyCountry.subregion;
      }

      const maxV = Math.max(1, ...stats.distribution);
      const hl = daily.status === 'won' ? daily.guesses.length - 1 : -1;
      pv('dist').innerHTML = stats.distribution
        .map((cnt, i) => {
          const w = Math.max(11, Math.round((cnt / maxV) * 100));
          return `
            <div class="pv-dist-row">
              <span>${i + 1}</span>
              <div class="pv-dist-bar${i === hl ? ' is-hl' : ''}" style="width:${w}%">${cnt}</div>
            </div>
          `;
        })
        .join('');

      const shareBox = pv('share-box');
      shareBox.hidden = !dailyDone;
      if (dailyDone) {
        pv('share-pre').textContent = buildShareText('daily');
      }

      clearInterval(cdTimer);
      const tick = () => {
        pv('countdown').textContent = FZ.rng.formatCountdown(FZ.rng.msUntilNextDay());
      };
      tick();
      cdTimer = setInterval(tick, 1000);

      statsBackdrop.hidden = false;
    }

    function closeModals() {
      statsBackdrop.hidden = true;
      helpBackdrop.hidden = true;
      clearInterval(cdTimer);
    }

    // Event wiring (all scoped to AbortController)
    if (modeDailyBtn) {
      modeDailyBtn.addEventListener('click', () => enterDaily(), { signal });
    }
    if (modePracticeBtn) {
      modePracticeBtn.addEventListener(
        'click',
        () => enterPractice(session.mode === 'practice' && status !== 'playing'),
        { signal }
      );
    }

    if (inputEl) {
      inputEl.addEventListener(
        'input',
        () => {
          selectedCountry = null;
          if (feedbackEl) feedbackEl.textContent = '';
          renderAC();
        },
        { signal }
      );
      inputEl.addEventListener(
        'focus',
        () => {
          if (inputEl.value.trim()) renderAC();
        },
        { signal }
      );
      inputEl.addEventListener(
        'keydown',
        (e) => {
          if (!acListEl || acListEl.hidden || !acMatches.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            acActiveIdx = (acActiveIdx + 1) % acMatches.length;
            updateACHighlight();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            acActiveIdx = (acActiveIdx - 1 + acMatches.length) % acMatches.length;
            updateACHighlight();
          } else if (e.key === 'Tab' && acActiveIdx >= 0) {
            e.preventDefault();
            selectCountry(acMatches[acActiveIdx].country.code);
          } else if (e.key === 'Escape') {
            closeAC();
          }
        },
        { signal }
      );
    }

    if (acListEl) {
      acListEl.addEventListener('mousedown', (e) => e.preventDefault(), { signal });
      acListEl.addEventListener(
        'click',
        (e) => {
          const li = e.target.closest('.fz-ac-item');
          if (li) selectCountry(li.dataset.code);
        },
        { signal }
      );
    }

    document.addEventListener(
      'click',
      (e) => {
        if (formEl && !formEl.contains(e.target)) closeAC();
      },
      { signal }
    );

    if (clearBtn) {
      clearBtn.addEventListener(
        'click',
        () => {
          inputEl.value = '';
          selectedCountry = null;
          if (feedbackEl) feedbackEl.textContent = '';
          closeAC();
          inputEl.focus();
        },
        { signal }
      );
    }

    if (formEl) {
      formEl.addEventListener(
        'submit',
        (e) => {
          e.preventDefault();
          if (status !== 'playing' || loading) return;
          const raw = inputEl.value.trim();
          if (!raw) {
            triggerError('Type a country name or skip to zoom out.');
            return;
          }
          const match = resolveTyped(raw);
          if (match) {
            if (getGuessedCodes().has(match.code)) {
              triggerError(`You already guessed ${match.name}.`);
              return;
            }
            commitGuess(match, false);
            return;
          }
          const slip = obviousTypo(raw);
          if (slip) {
            if (getGuessedCodes().has(slip.code)) {
              triggerError(`You already guessed ${slip.name}.`);
              return;
            }
            commitGuess(slip, false);
            return;
          }
          // Not a full country name: fill in the best match and let the next
          // Enter send it, instead of guessing for the player or erroring.
          const suggestion = bestSuggestion(raw);
          if (!suggestion) {
            triggerError(`No country called “${raw}”. Check the spelling.`);
            return;
          }
          selectCountry(suggestion.country.code);
          if (suggestion.fuzzy) {
            setFeedback(`Did you mean ${suggestion.country.name}?`, 'note');
          }
          if (inputBoxEl) {
            inputBoxEl.classList.remove('is-filled-in');
            void inputBoxEl.offsetWidth;
            inputBoxEl.classList.add('is-filled-in');
          }
        },
        { signal }
      );
    }

    if (skipBtn) {
      skipBtn.addEventListener(
        'click',
        () => {
          if (status === 'playing') commitGuess(null, true);
        },
        { signal }
      );
    }

    if (btnShare) btnShare.addEventListener('click', () => shareResult(), { signal });
    if (loadRetryEl) loadRetryEl.addEventListener('click', () => loadCurrentFlag(), { signal });
    if (btnStats) btnStats.addEventListener('click', () => openStatsModal(), { signal });
    if (btnNext) btnNext.addEventListener('click', () => enterPractice(true), { signal });
    if (btnOpenStats) btnOpenStats.addEventListener('click', () => openStatsModal(), { signal });
    if (btnOpenHelp) btnOpenHelp.addEventListener('click', () => { helpBackdrop.hidden = false; }, { signal });

    if (btnReset) {
      btnReset.addEventListener(
        'click',
        () => {
          if (session.mode === 'daily') {
            localStorage.removeItem('flagzoom_daily_state_v1');
            enterDaily();
            showToast('Daily round reset');
          } else {
            enterPractice(true);
          }
        },
        { signal }
      );
    }

    modalWrap.querySelectorAll('[data-pv-close]').forEach((b) => {
      b.addEventListener('click', closeModals, { signal });
    });
    [statsBackdrop, helpBackdrop].forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) closeModals();
      }, { signal });
    });
    pv('copy-btn').addEventListener('click', () => shareResult('daily'), { signal });

    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') closeModals();
      },
      { signal }
    );

    // Optional view-specific behavior (gets a small API; returns a cleanup fn)
    let variantCleanup = null;
    if (typeof config.onMount === 'function') {
      variantCleanup = config.onMount(root, {
        countries,
        normalizeText,
        escapeHtml,
        searchCountries,
        getState,
        openStats: openStatsModal,
        openHelp: () => { helpBackdrop.hidden = false; },
        share: () => shareResult(),
        submitGuess: () => formEl && formEl.requestSubmit(),
        skip: () => { if (status === 'playing') commitGuess(null, true); },
        signal,
      });
    }

    // Boot into whichever mode is active in this session
    if (session.mode === 'practice') {
      enterPractice(false);
    } else {
      enterDaily();
    }

    return function unmount() {
      isMounted = false;
      ac.abort();
      clearTimeout(toastTimer);
      clearInterval(cdTimer);
      renderer.destroy();
      if (typeof variantCleanup === 'function') variantCleanup();
    };
  }

  /**
   * Shared guess-form markup. Variants style it under their own root, or write
   * their own markup with the same data-fz hooks (form, input-box, input,
   * clear, ac-list, feedback, skip).
   */
  function formMarkup({ placeholder = 'Type a country name…', submitLabel = 'Guess', skipLabel = 'Skip' } = {}) {
    return `
      <form data-fz="form" class="fz-form" autocomplete="off">
        <div class="fz-form-row">
          <div class="fz-ac-wrap">
            <div class="fz-input-box" data-fz="input-box">
              <input
                type="text"
                data-fz="input"
                class="fz-input"
                placeholder="${placeholder}"
                autocomplete="off"
                autocorrect="off"
                spellcheck="false"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded="false"
              />
              <button type="button" class="fz-clear" data-fz="clear" aria-label="Clear" hidden>×</button>
            </div>
            <ul class="fz-ac-list" data-fz="ac-list" role="listbox" hidden></ul>
          </div>
          <button type="submit" class="fz-submit">${submitLabel}</button>
        </div>
        <div class="fz-form-foot">
          <span class="fz-feedback" data-fz="feedback" role="alert"></span>
          <button type="button" class="fz-skip" data-fz="skip">${skipLabel}</button>
        </div>
      </form>
    `;
  }

  FZ.game = { mount: mountGame, escapeHtml, formMarkup, SHARE_ICON };
})(window);
