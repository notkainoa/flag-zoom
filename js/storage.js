/**
 * Flag Zoom — localStorage Persistence
 *
 * Stores:
 *   - Daily game progress (so refreshing restores today's guesses & outcome)
 *   - Lifetime stats & streak (played, won, currentStreak, maxStreak, distribution)
 *   - UI theme ('light' | 'dark')
 *   - Optional REST Countries v5 API key
 */
(function (global) {
  'use strict';

  const FZ = (global.FlagZoom = global.FlagZoom || {});

  const KEYS = {
    DAILY_STATE: 'flagzoom_daily_state_v1',
    STATS: 'flagzoom_stats_v1',
  };

  function defaultStats() {
    return {
      played: 0,
      won: 0,
      currentStreak: 0,
      maxStreak: 0,
      distribution: [0, 0, 0, 0, 0, 0], // guesses 1..6
      lastCompletedDate: null,
      lastWonDate: null,
    };
  }

  function safeGetJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function safeSetJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore private browsing / quota errors
    }
  }

  function loadDailyState(todayKey) {
    const saved = safeGetJSON(KEYS.DAILY_STATE, null);
    if (!saved || saved.dateKey !== todayKey) {
      return {
        dateKey: todayKey,
        guesses: [], // [{ code, name, region, skipped, correct }]
        status: 'playing', // 'playing' | 'won' | 'lost'
      };
    }
    return {
      dateKey: saved.dateKey,
      guesses: Array.isArray(saved.guesses) ? saved.guesses : [],
      status: saved.status || 'playing',
    };
  }

  function saveDailyState(state) {
    safeSetJSON(KEYS.DAILY_STATE, state);
  }

  function loadStats() {
    const saved = safeGetJSON(KEYS.STATS, null);
    const base = defaultStats();
    if (!saved || typeof saved !== 'object') return base;
    return {
      ...base,
      ...saved,
      distribution:
        Array.isArray(saved.distribution) && saved.distribution.length === 6
          ? saved.distribution.map((n) => Number(n) || 0)
          : base.distribution,
    };
  }

  function recordDailyResult({ dateKey, won, guessCount }) {
    const stats = loadStats();

    // Prevent double-counting the same day
    if (stats.lastCompletedDate === dateKey) {
      return stats;
    }

    stats.played += 1;
    stats.lastCompletedDate = dateKey;

    if (won) {
      stats.won += 1;
      if (FZ.rng.isConsecutiveDay(stats.lastWonDate, dateKey)) {
        stats.currentStreak += 1;
      } else {
        stats.currentStreak = 1;
      }
      stats.maxStreak = Math.max(stats.maxStreak, stats.currentStreak);
      stats.lastWonDate = dateKey;

      const idx = Math.min(5, Math.max(0, guessCount - 1));
      stats.distribution[idx] += 1;
    } else {
      stats.currentStreak = 0;
    }

    safeSetJSON(KEYS.STATS, stats);
    return stats;
  }

  FZ.storage = {
    loadDailyState,
    saveDailyState,
    loadStats,
    recordDailyResult,
  };
})(window);
