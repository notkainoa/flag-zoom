/**
 * Flag Zoom — Board view: six attempt slots under the zoomed flag.
 * Markup and render hooks for js/game.js, then mounts the game.
 */
(function () {
  const FZ = window.FlagZoom;
  const ZOOMS = FZ.ZOOM_LEVELS || [6.5, 4.6, 3.3, 2.3, 1.65, 1.22];

  // Inline icons (stroke = currentColor)
  const svg = (d, size = 16, sw = 2) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 14, 2.6),
    near: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>', 14, 2.2),
    far: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9s1.2-6.4 3.8-9z"/>', 14, 2),
    skip: svg('<path d="M6 6l8 6-8 6z" fill="currentColor"/><path d="M18 6v12"/>', 14, 2.2),
    stats: svg('<path d="M5 20V11M12 20V4M19 20v-6"/>', 20, 2.4),
    help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6"/><circle cx="12" cy="17.2" r="0.6" fill="currentColor"/>', 20, 2.2),
    lens: svg('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>', 14, 2.6),
    arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 18, 2.4),
    half: svg('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>', 14, 2.2),
    target: svg('<path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="5"/>', 14, 2.2),
  };

  const BADGE = {
    correct: { cls: 'is-correct', icon: ICON.check, wide: 'Correct', narrow: 'Correct' },
    same: { cls: 'is-same', icon: ICON.near, wide: 'Same region', narrow: 'Region' },
    continent: { cls: 'is-continent', icon: ICON.half, wide: 'Same continent', narrow: 'Continent' },
    other: { cls: 'is-other', icon: ICON.far, wide: 'Far away', narrow: 'Far' },
    skipped: { cls: 'is-skipped', icon: ICON.skip, wide: 'Skipped', narrow: 'Skipped' },
  };

  const fmtZoom = (z) => `${z}×`;

  // Track what was rendered last so only a freshly added row animates in.
  let last = { key: '', count: 0 };

  function badge(kind) {
    const b = BADGE[kind];
    const text = b.wide === b.narrow
      ? b.wide
      : `<span class="bd-wide">${b.wide}</span><span class="bd-narrow">${b.narrow}</span>`;
    return `<span class="bd-badge ${b.cls}">${b.icon}<span>${text}</span></span>`;
  }

  const boardView = {
    surfaceTone: 'light',
    html: () => {
      last = { key: '', count: 0 };
      return `
      <div class="v-root v-board">
        <div class="bd-wrap">
          <header class="bd-head">
            <div class="bd-brand">
              <span class="bd-mark" aria-hidden="true">${svg('<circle cx="10.5" cy="10.5" r="5.5"/><path d="M14.6 14.6L19 19"/>', 18, 3)}</span>
              <span class="bd-word">Flag Zoom</span>
            </div>
            <div class="bd-icons">
              <button type="button" class="bd-icon-btn" data-fz="btn-open-stats" aria-label="Statistics">${ICON.stats}</button>
              <button type="button" class="bd-icon-btn" data-fz="btn-open-help" aria-label="How to play">${ICON.help}</button>
            </div>
          </header>

          <div class="bd-sub">
            <div class="bd-seg" role="tablist" aria-label="Mode">
              <button type="button" class="bd-seg-btn is-active" role="tab" data-fz="mode-daily">Daily</button>
              <button type="button" class="bd-seg-btn" role="tab" data-fz="mode-practice">Practice</button>
            </div>
            <div class="bd-label">
              <span data-fz="puzzle-label"></span>
              <span class="bd-date" data-fz="date-label"></span>
            </div>
          </div>

          <div class="bd-frame">
            <div class="bd-screen">
              <canvas data-fz="canvas" class="fz-canvas" aria-label="Zoomed-in flag"></canvas>
              <img data-fz="fallback" class="fz-fallback" alt="" hidden />
              <div class="fz-loading bd-loading" data-fz="loading" hidden>
                <div class="bd-loading-inner">
                  <span class="bd-spinner" aria-hidden="true"></span>
                  <span data-fz="load-msg" role="status">Loading flag…</span>
                  <button type="button" class="bd-retry" data-fz="load-retry" hidden>Try again</button>
                </div>
              </div>
              <span class="bd-zoom">${ICON.lens}<span data-fz="zoom-val">6.5×</span></span>
              <span class="bd-minimap" aria-hidden="true" title="Where you're zoomed in">
                <span class="bd-minimap-flag"><span class="bd-minimap-box" data-fz="minimap-box"></span></span>
              </span>
            </div>
          </div>

          <section class="bd-reveal" data-fz="reveal" hidden>
            <span class="bd-reveal-status" data-fz="reveal-status"></span>
            <h2 class="bd-reveal-name"><span class="bd-reveal-emoji" data-fz="reveal-emoji"></span><span data-fz="reveal-name"></span></h2>
            <p class="bd-reveal-meta" data-fz="reveal-meta"></p>
            <span class="bd-strip" data-fz="reveal-strip" hidden></span>
            <div class="bd-actions">
              <button type="button" class="bd-btn bd-btn-secondary" data-fz="btn-stats">Statistics</button>
              <button type="button" class="bd-btn bd-btn-primary bd-share" data-fz="btn-share">${FZ.game.SHARE_ICON}<span>Share result</span></button>
              <button type="button" class="bd-btn bd-btn-primary bd-next" data-fz="btn-next" hidden>Next flag ${ICON.arrow}</button>
            </div>
          </section>

          <section class="bd-board" aria-label="Your guesses">
            <ol class="bd-rows" data-fz="guesses"></ol>

            <div class="bd-active" data-fz="guess-area">
              <form data-fz="form" class="fz-form bd-form" autocomplete="off">
                <div class="fz-form-row bd-form-row">
                  <span class="bd-num bd-num-active" data-fz="attempt-val">1</span>
                  <div class="fz-ac-wrap">
                    <div class="fz-input-box" data-fz="input-box">
                      <input type="text" data-fz="input" class="fz-input" placeholder="Which country is this?"
                        autocomplete="off" autocorrect="off" spellcheck="false" role="combobox"
                        aria-autocomplete="list" aria-expanded="false" aria-label="Your guess" />
                      <button type="button" class="fz-clear" data-fz="clear" aria-label="Clear" hidden>×</button>
                    </div>
                    <ul class="fz-ac-list" data-fz="ac-list" role="listbox" hidden></ul>
                  </div>
                  <button type="submit" class="fz-submit bd-submit">Guess</button>
                </div>
                <div class="fz-form-foot bd-foot">
                  <span class="fz-feedback" data-fz="feedback" role="alert"></span>
                  <span class="bd-hint" data-bd="hint"></span>
                  <button type="button" class="fz-skip bd-skip" data-fz="skip">${ICON.skip}<span>Skip</span></button>
                </div>
              </form>
            </div>

            <ol class="bd-rows bd-future" data-bd="future" aria-hidden="true"></ol>
          </section>

          <footer class="bd-foot-links">
            <button type="button" class="bd-reset" data-fz="btn-reset">Reset round</button>
          </footer>
        </div>

        <div class="fz-toast" data-fz="toast" hidden></div>
      </div>
    `;
    },

    formatPuzzleLabel: (isDaily, shortDate, pNum) => (isDaily ? shortDate : `Practice ${pNum}`),
    formatZoom: (z, revealed) => (revealed ? 'Full flag' : `${z.toFixed(1)}×`),
    formatAttempt: (cur) => String(cur),

    renderGuesses(guesses, target, max, esc, status) {
      const key = target ? target.code : '';
      const isNewRound = key !== last.key;
      const grew = !isNewRound && guesses.length === last.count + 1;

      const rows = guesses.map((g, i) => {
        let kind = 'other';
        if (g.correct) kind = 'correct';
        else if (g.skipped) kind = 'skipped';
        const found = FZ.BUILTIN_COUNTRIES.find((c) => c.code === g.code);
        if (!g.correct && !g.skipped && found && target) {
          const m = FZ.regionMatch(found, target);
          kind = m === 'subregion' ? 'same' : m === 'continent' ? 'continent' : 'other';
        }
        const emoji = found ? found.emoji : '';
        const isNew = grew && i === guesses.length - 1 ? ' is-new' : '';
        const name = g.skipped ? 'No guess' : esc(g.name);
        const title = g.skipped ? 'Skipped' : `${esc(g.name)} · ${esc(found ? found.subregion : g.region || '')}`;
        return `
          <li class="bd-row is-filled ${BADGE[kind].cls}${isNew}" title="${title}">
            <span class="bd-num">${i + 1}</span>
            <span class="bd-country">${emoji ? `<span class="bd-emoji">${emoji}</span>` : ''}<span class="bd-name">${name}</span></span>
            ${badge(kind)}
            <span class="bd-z">${fmtZoom(ZOOMS[i])}</span>
          </li>`;
      });

      if (status === 'lost' && target) {
        rows.push(`
          <li class="bd-row bd-answer${grew ? ' is-new' : ''}">
            <span class="bd-num">${ICON.target}</span>
            <span class="bd-country"><span class="bd-emoji">${target.emoji}</span><span class="bd-name">${esc(target.name)}</span></span>
            <span class="bd-badge is-answer"><span>Answer</span></span>
          </li>`);
      }

      last = { key, count: guesses.length };
      return rows.join('');
    },

    onRender(root, state) {
      const playing = state.status === 'playing';
      const start = state.guesses.length + (playing ? 1 : 0);
      const future = root.querySelector('[data-bd="future"]');
      if (future) {
        let html = '';
        for (let i = start; i < state.maxGuesses; i++) {
          html += `<li class="bd-row is-empty"><span class="bd-num">${i + 1}</span><span class="bd-z">${fmtZoom(ZOOMS[i])}</span></li>`;
        }
        future.innerHTML = html;
      }
      const hint = root.querySelector('[data-bd="hint"]');
      if (hint && playing) {
        const left = state.maxGuesses - state.guesses.length;
        hint.textContent =
          left === state.maxGuesses ? 'Each miss zooms out' : left === 1 ? 'Last guess' : `${left} guesses left`;
      }
      const reset = root.querySelector('[data-fz="btn-reset"]');
      // Practice has its own "Next flag" button, so the footer link is daily-only
      if (reset) reset.textContent = "Reset today's round";
    },

    onGuess(root, guess, state) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const el = state.revealed
        ? root.querySelector('[data-fz="reveal"]')
        : root.querySelector('[data-fz="guess-area"]');
      if (el) el.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    },

    onMount(root, api) {
      const { signal } = api;
      const input = root.querySelector('[data-fz="input"]');
      const list = root.querySelector('[data-fz="ac-list"]');
      const wrap = root.querySelector('.fz-ac-wrap');

      // Open the autocomplete upward when there is not enough room below it.
      const place = () => {
        if (!list || list.hidden || !wrap) return;
        const r = wrap.getBoundingClientRect();
        const below = window.innerHeight - 16 - r.bottom;
        const above = r.top - 12;
        const need = Math.min(list.scrollHeight, 264) + 8;
        root.classList.toggle('bd-ac-up', below < need && above > below);
      };
      if (input) {
        input.addEventListener('input', place, { signal });
        input.addEventListener('focus', place, { signal });
      }

      // Add a legend to the help modal so the badge colors are explained.
      const help = root.querySelector('.pv-help');
      if (help && !help.querySelector('.bd-legend')) {
        const legend = document.createElement('div');
        legend.className = 'bd-legend';
        legend.innerHTML = `
          <div class="bd-legend-row">${badge('correct')}<span>You got it</span></div>
          <div class="bd-legend-row">${badge('same')}<span>Same region, like Southeast Asia or West Africa</span></div>
          <div class="bd-legend-row">${badge('continent')}<span>Right continent, different region</span></div>
          <div class="bd-legend-row">${badge('other')}<span>The answer is on another continent</span></div>
          <div class="bd-legend-row">${badge('skipped')}<span>Passed to zoom out</span></div>`;
        const ul = help.querySelector('ul');
        if (ul) ul.after(legend);
        else help.appendChild(legend);
      }

      return () => {
        root.classList.remove('bd-ac-up');
      };
    },
  };

  const host = document.getElementById('app');
  host.innerHTML = boardView.html();
  FZ.game.mount(host.firstElementChild, boardView);
})();
