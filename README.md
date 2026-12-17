# Flag Zoom

A daily Wordle-style flag guessing game built for CS 6 with plain HTML, CSS, and JavaScript — no backend, no build tools, and no AI.

## Features

- **Daily Seeded Puzzle** — Everyone gets the exact same mystery flag each day (`YYYY-MM-DD` seeded Mulberry32 PRNG + deterministic cycle shuffle so countries don't repeat for months).
- **Smart Progressive Zoom (6 Guesses Max)** — Starts zoomed way in (`6.5×`) on a high-detail piece of the flag (automatically avoiding blank solid-color corners). Each wrong guess or skip smoothly zooms the camera out (`6.5× → 4.6× → 3.3× → 2.3× → 1.65× → 1.22× → Full Flag`).
- **Forgiving Country Autocomplete** — Instant search across 197 sovereign countries with keyboard navigation, accent-insensitive matching, and common aliases (`USA`, `UK`, `UAE`, `Ivory Coast`, `Czech Republic`, `Turkey`, etc.).
- **Region Hints** — Each wrong guess says how close you are: the same region (like the Middle East or Southeast Asia), the same continent, or far away.
- **Typo-Friendly Guessing** — Ignores capitals, spaces and punctuation, sends obvious one-letter slips straight away, and asks "Did you mean…?" for bigger typos.
- **Mini-Map** — A small blank flag in the corner shows which part of the flag you're zoomed into.
- **Win/Lose Reveal + Wordle-Style Share** — Smoothly zooms out to reveal the full flag, country name and region, with one-click emoji share (`🔍 Flag Zoom · Dec 16` / `🟥🟥🟩⬜⬜⬜ 3/6`).
- **Streaks & Stats in `localStorage`** — Tracks games played, win rate, current & best streak, guess distribution (1–6), and restores today's in-progress game on refresh.
- **Practice Mode** — Unlimited practice flags (great for class demos without affecting your daily streak).
- **Six-Slot Board** — Every attempt has a slot under the flag showing the guess, its region result, and the zoom level it was made at.

## REST Countries API

All flag images load from **REST Countries' free Flag CDN** (`https://flags.restcountries.com/v5/w1280/{code}.png`, with the `/svg/{code}.svg` file as a fallback). No API key is needed. Country names and regions come from the built-in catalog in `js/countries.js`.

## How to Run

Open `index.html` directly in your browser, or run any static file server:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Project Structure

```text
├── index.html       # Page shell and script order
├── styles.css       # Shared mechanics + Board view styles (mobile-first)
├── og.png           # Link preview image (1200×630)
└── js/
    ├── countries.js # 197 sovereign countries + Flag CDN URL helpers
    ├── rng.js       # Date seeding, Mulberry32 PRNG, deterministic daily selection
    ├── storage.js   # localStorage persistence for daily game, stats, and streak
    ├── canvas.js    # Smart focal-point analyzer + smooth zoom-out canvas renderer
    ├── game.js      # Game controller: autocomplete, guesses, reveal, stats, share
    └── board.js     # Board view: markup and render hooks, mounts the game
```
