# Speed Racer

**Play:** https://speed-racer-app.onrender.com

A pixel-art, top-down arcade lane racer built as a Progressive Web App.
Dodge traffic across four lanes; the road keeps getting faster.

**Status:** Phases 1–4 done: a complete Classic mode with traffic,
collisions, scoring, rising difficulty, a main menu (How to Play, High
Scores, Settings), chiptune sound effects and music, pixel-art cars and
scenery, and crash and score effects. It installs as an app and plays
offline after the first visit. Phase 5 added an optional online layer:
accounts, player stats and a global leaderboard. Phase 6 prepared the
release: deployment config for Render, a production Content
Security Policy, and tests on desktop, tablet and phones in portrait and
landscape.

**Deploying:** see [DEPLOYMENT.md](DEPLOYMENT.md) for MongoDB Atlas and
Render setup, every environment variable, and a checklist for the live
site. In production one Render web service serves the game, the API and
multiplayer from one address.

## Install and offline play

Speed Racer is a Progressive Web App. After the first visit the whole
game is cached, and a "Ready to play offline" notice appears.

The main menu shows an **Install** button when the browser allows it. You
can also install from the browser itself:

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

## Online features (optional)

The game never needs the network. When the client is built with
`VITE_API_URL`, the menu also offers **Sign in** and High Scores gains a
**Global** tab:

- Accounts use a username, email and password (hashed with bcrypt).
  Signing in accepts the username or the email.
- Each finished run is posted to the leaderboard while signed in. If the
  server can't be reached, the run waits on the device and is sent later.
- The server rejects runs that break the game's rules: the distance
  points (score − 10 × cars passed) must lie between ×0.5 and ×2 the
  distance, the run time must lie between braking and accelerating the
  whole way, and the number of cars passed must be possible for the
  distance.
  This stops edited numbers, not a modified game client.
- Guest scores stay on the device only.

## Multiplayer (online)

With `VITE_API_URL` set, the menu also offers **Multiplayer**: real-time
races for up to 4 players (one per lane), as guests or signed in.

- **Find race**: public matchmaking. Once 4 racers are found
  (`MP_MATCH_SIZE`), each has 15 seconds to **Accept** the race, and it
  starts when all of them have. Anyone who declines or does not answer
  leaves the search; the others keep searching. Without a match for two
  minutes, the search times out.
- **Create private room**: get a 6-character code to copy or share (the
  share link opens the join screen). The creator is the host: they can
  remove players and start once everyone is ready.
- **Join**: enter a code. Full rooms and rooms already racing say so.

Everyone races the same course (same traffic) to a finish line at 1500 m.
A crash costs time instead of ending the race. Racers start side by
side, one per lane in room order. Rivals appear as labelled cars that can
bump you: both cars slow down (no stall), and a car that changed lane into
a rival bounces back. After a crash or bump a car blinks and cannot be hit
for 2 seconds. Rivals far ahead or behind show as markers at the screen
edge. Controls are the same as Classic.

The server is authoritative: clients send only lane and pedal changes, and the
server runs every car's simulation, so positions, crashes, finish times
and rankings are its own. Your own car is predicted locally with the same
code, so steering is instant. Dropping out (tunnel, app switch, reload)
keeps your car racing; reconnecting puts you back in the same race or
lobby. Finished races are saved to MongoDB, and signed-in players get
win and best-time stats.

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

To try the online features locally, run the API with a throwaway
in-memory database, then the client in online mode:

```powershell
cd server
npm install
npm run dev:memory
```

```powershell
cd client
npm run dev:online
```

The first `dev:memory` or `npm test` run in `server/` downloads a
MongoDB binary. To use MongoDB Atlas instead, copy `server/.env.example`
to `server/.env`, fill in `MONGODB_URI` and `JWT_SECRET`, and run
`npm run dev`.

### API

| Method | Path                 | Auth     | Purpose                                  |
| ------ | -------------------- | -------- | ---------------------------------------- |
| GET    | `/api/health`        | —        | Health check                             |
| POST   | `/api/auth/register` | —        | Create an account → token, user, player  |
| POST   | `/api/auth/login`    | —        | Sign in with username or email           |
| GET    | `/api/players/me`    | Required | Profile, stats and global rank           |
| POST   | `/api/scores`        | Required | Submit a run (validated)                 |
| GET    | `/api/leaderboard`   | Optional | Best score per player; `?limit=1..50`    |

Security: helmet headers, CORS limited to `CORS_ORIGINS`, 10 KB JSON
limit, strict input validation (zod), per-IP rate limits on sign-in,
sign-up, score and read endpoints, and JWT bearer tokens.

## Controls

| Action      | Keyboard              | Touch                     |
| ----------- | --------------------- | ------------------------- |
| Change lane | Left/Right arrows, A/D | Left/Right buttons        |
| Keep moving | Hold the key          | Hold the button           |
| Accelerate  | Hold Up arrow or W    | Hold GAS                  |
| Brake       | Hold Down arrow or S  | Hold BRAKE                |
| Pause       | Space or Esc          | Pause button (top right)  |

Online races cannot be paused; the ✕ button leaves the race.

Accelerating raises the score per meter up to ×2 and braking lowers it to
×0.5 (shown as Bonus in the HUD). In online races going faster gets you
to the finish sooner. On touch screens the controls appear only during a
race.

## Project layout

- `client/`: React + Vite + Tailwind front end. The game engine lives in
  `client/src/game/` and does not depend on React.
- `server/`: Express + MongoDB (Mongoose) API for accounts, player stats
  and the global leaderboard, plus Socket.IO multiplayer
  (`server/src/realtime/`, `server/src/race/`). In production it also
  serves the built front end from `client/dist`.

See [CLAUDE.md](CLAUDE.md) for the full specification, architecture rules
and roadmap.
