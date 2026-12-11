# Retro Racing

A pixel-art, top-down arcade lane racer built as a Progressive Web App.
Dodge traffic across three lanes; the road keeps getting faster.

**Status:** Phases 1–4 done: a complete Classic mode with traffic,
collisions, scoring, rising difficulty, a main menu (How to Play, High
Scores, Settings), chiptune sound effects and music, pixel-art cars and
scenery, and crash and score effects. It installs as an app and plays
offline after the first visit. Phase 5 (backend and global leaderboard)
is next.

## Install and offline play

Retro Racing is a Progressive Web App. After the first visit the whole
game is cached, and a "Ready to play offline" notice appears.

- **Desktop Chrome or Edge:** use the install icon in the address bar.
- **Android Chrome:** menu → *Add to Home screen* / *Install app*.
- **iPhone/iPad Safari:** Share → *Add to Home Screen*.

When a new version is published, the game shows "A new version is ready"
on the menu or game-over screen. It never reloads in the middle of a run.

All art and audio are original and generated in code: sprites are drawn
from character maps and sounds are synthesized with the Web Audio API.
Best score, the top five runs and settings are stored in the browser's
`localStorage`.

**Scoring:** 1 point per meter travelled + 10 points per car passed.

## Run it

Requires Node.js 22 or later (24 LTS recommended).

```powershell
cd client
npm install
npm run dev
```

Then open http://localhost:5173. The service worker only exists in
production builds; to try installing and offline play locally, run
`npm run build` and `npm run preview`, then open http://localhost:4173.

## Controls

| Action      | Keyboard              | Touch                     |
| ----------- | --------------------- | ------------------------- |
| Change lane | Left/Right arrows, A/D | Left/Right buttons        |
| Keep moving | Hold the key          | Hold the button           |
| Pause       | Space or Esc          | Pause button (top right)  |

## Project layout

- `client/`: React + Vite + Tailwind front end. The game engine lives in
  `client/src/game/` and does not depend on React.
- `server/`: Express + MongoDB API (planned, Phase 5).

See [CLAUDE.md](CLAUDE.md) for the full specification, architecture rules
and roadmap.
