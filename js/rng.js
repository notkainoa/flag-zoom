/**
 * Flag Zoom — Deterministic Daily Seeding & PRNG
 *
 * Everyone playing on the same calendar day (local YYYY-MM-DD, just like
 * Wordle) gets the exact same country AND the exact same zoomed focal region.
 *
 * Countries are shuffled deterministically in full cycles (no repeats until
 * every country in the pool has been used once).
 */
(function (global) {
  'use strict';

  const FZ = (global.FlagZoom = global.FlagZoom || {});

  // Fixed launch epoch so Puzzle #1 starts cleanly on a known date.
  const EPOCH_YEAR = 2026;
  const EPOCH_MONTH = 12; // 1-indexed (December)
  const EPOCH_DAY = 1;

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  /** Local calendar date string: "YYYY-MM-DD" */
  function getTodayKey(date = new Date()) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  /** Parse "YYYY-MM-DD" into a UTC midnight day index (DST-safe). */
  function dayIndexFromKey(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  }

  const EPOCH_DAY_INDEX = Math.floor(
    Date.UTC(EPOCH_YEAR, EPOCH_MONTH - 1, EPOCH_DAY) / 86400000
  );

  /** Puzzle number (#1 on epoch date, #15 on 2026-12-15, etc.) */
  function getPuzzleNumber(dateKey) {
    return dayIndexFromKey(dateKey) - EPOCH_DAY_INDEX + 1;
  }

  /** Milliseconds until next local midnight */
  function msUntilNextDay(now = new Date()) {
    const tomorrow = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      0,
      0
    );
    return Math.max(0, tomorrow.getTime() - now.getTime());
  }

  /** Format milliseconds as HH:MM:SS */
  function formatCountdown(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  }

  /** FNV-1a 32-bit string hash */
  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  /** Mulberry32 deterministic PRNG returning floats in [0, 1) */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Deterministic Fisher-Yates shuffle returning a new array */
  function seededShuffle(items, seedStr) {
    const arr = items.slice();
    const rand = mulberry32(hashString(seedStr));
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /**
   * Pick today's country deterministically from a sorted pool of countries.
   * Uses a stable code-sorted copy so the daily country is identical regardless
   * of whether the country list came from the CDN catalog or live v5 API.
   */
  function pickDailyCountry(countries, dateKey) {
    const stablePool = countries
      .slice()
      .sort((a, b) => a.code.localeCompare(b.code));
    const n = stablePool.length;
    const rawOffset = dayIndexFromKey(dateKey) - EPOCH_DAY_INDEX;
    const cycle = Math.floor(rawOffset / n);
    const pos = ((rawOffset % n) + n) % n;

    const shuffled = seededShuffle(stablePool, `flag-zoom-cycle-v1-${cycle}`);
    return shuffled[pos];
  }

  /** Check if dateKeyB is the exact calendar day immediately after dateKeyA */
  function isConsecutiveDay(dateKeyA, dateKeyB) {
    if (!dateKeyA || !dateKeyB) return false;
    return dayIndexFromKey(dateKeyB) - dayIndexFromKey(dateKeyA) === 1;
  }

  FZ.rng = {
    getTodayKey,
    dayIndexFromKey,
    getPuzzleNumber,
    msUntilNextDay,
    formatCountdown,
    hashString,
    mulberry32,
    seededShuffle,
    pickDailyCountry,
    isConsecutiveDay,
  };
})(window);
