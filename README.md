# Retro Racing

A pixel-art, top-down arcade lane racer built as a Progressive Web App.
Dodge traffic across three lanes; the road keeps getting faster.

**Status:** Phases 1 and 2 done: a complete Classic run with traffic,
collisions, scoring, rising difficulty, game over, restart and a locally
saved best score. Phase 3 (menus, sound, visual polish) is next.

**Scoring:** 1 point per meter travelled + 10 points per car passed.

## Run it

Requires Node.js 22 or later (24 LTS recommended).

```powershell
cd client
npm install
npm run dev
```

Then open http://localhost:5173.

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
