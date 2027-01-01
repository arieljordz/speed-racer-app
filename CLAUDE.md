# CLAUDE.md — Speed Racer

This file defines the project conventions and implementation
requirements for Claude Code. Follow it whenever working in this
repository.

## 1. Project overview

Build **Speed Racer**, a responsive, installable Progressive Web App
(PWA) inspired by classic handheld brick-game racing games.

The game is a cartoon-style arcade racer. Its rules are 2D and top-down;
it is drawn in 3D from behind the car (see §5):

- The player's car stays near the bottom of the play area.
- The road scrolls continuously to create the feeling of forward movement.
- The road has four lanes.
- Enemy vehicles spawn in lanes and move toward the player.
- The player switches lanes left and right to avoid collisions.
- The game becomes progressively faster and more challenging.
- The player earns a score based on distance traveled (see §4).
- A collision ends the current run.

The first release is a polished, playable single-player **Classic**
mode. Prioritize responsive, enjoyable gameplay over accounts,
multiplayer, or elaborate backend features.

## 2. Product goals

1. Make the game playable on desktop, laptop, tablet, and mobile browsers.
2. Support keyboard and touch input with equivalent behavior.
3. Keep gameplay smooth and consistent across different refresh rates
   and device sizes.
4. Make the app installable as a PWA and support offline gameplay after
   the app has been cached.
5. Use a smooth, animated-cartoon visual direction (see §9): gray road,
   clear lane markings, bright grass, and colorful cel-shaded cars. The
   game used pixel art until it was deliberately replaced; do not switch
   back.
6. Keep the game engine independent from React UI components.
7. Keep the initial game usable without signing in or having a network
   connection.

## 3. Technology decisions

Use the following stack unless the repository already contains a
deliberate, documented alternative.

### Frontend

- React
- Vite
- JavaScript (ES modules)
- Tailwind CSS v4 (configured through the `@tailwindcss/vite` plugin)
- Three.js for the 3D view of Classic, multiplayer races and the Garage
  (approved; lazy-loaded, about 145 KB gzipped), with HTML5 Canvas 2D as
  the automatic fallback
- Vite PWA plugin (`vite-plugin-pwa`) for service worker, manifest, and
  offline caching

### Backend

- Node.js
- Express.js
- MongoDB Atlas
- Mongoose

### Tooling

- Node.js 24 LTS (22 LTS minimum)
- Package manager: npm
- Unit tests: Vitest (game engine, systems, storage helpers)
- End-to-end tests: Playwright (gameplay smoke tests, responsive layout,
  offline launch and PWA behavior)
- Linting: oxlint (the Vite React template's default; config in
  `client/.oxlintrc.json`)
- Version control: git

### Deployment

- Frontend and backend: one Render web service (the server also serves
  the built frontend)
- Database: MongoDB Atlas

### Repository layout

`client/` and `server/` are **separate npm projects**, each with its own
`package.json` and no shared dependencies. Do not set up npm
workspaces unless there is a clear need.

Do not introduce TypeScript, a different frontend framework, a separate
game engine, or additional major dependencies without a clear reason and
approval.

## 4. Core MVP requirements

### Game world

- Logical game resolution: **180 × 320** (portrait, 9:16).
- All game logic uses these logical units; scaling to the screen happens
  only at render time (see §5).
- The game is **portrait-first**. On landscape screens, center the
  portrait game area and use the side space for background, HUD, or
  controls. Do not stretch the game world.

### Game screen

- Render a top-down road with four clearly distinguishable lanes.
- Keep the player vehicle near the bottom of the game area.
- Scroll road markings continuously.
- Spawn enemy cars in valid lanes with sensible spacing.
- Prevent enemy cars from spawning directly on top of one another.
- Always leave at least one passable lane; never spawn an unavoidable
  wall of cars.
- Detect collisions reliably.
- Display current score, best score, and current speed or level where
  appropriate.
- Support start, pause, resume, game over, and restart states.

### Player movement

Movement is **lane-based**:

- The player car is always in, or moving between, one of the four lanes.
- A move input changes the target lane by one. The car slides to the
  target lane with a short animation (about 100 ms) rather than
  teleporting.
- Collision uses the car's current interpolated position during the
  slide.
- Moving left from the leftmost lane or right from the rightmost lane
  does nothing.
- **Tap** (or key press) moves one lane.
- **Hold** repeats the move after an initial delay of about 250 ms, then
  every 150 ms, until released. Keyboard key-repeat events from the OS
  must be ignored; the input system controls the repeat timing.

Controls:

- Desktop: Left/Right arrow keys and A/D keys.
- Mobile/tablet: on-screen Left and Right controls, shown only during a
  race (a Classic run, paused included, or a multiplayer countdown and
  race until you finish). In portrait their row below the game exists
  only during a race (a whole Classic run; a multiplayer race until the
  results), so menus use the full height; the game resizes once when a
  race starts and ends, never mid-race. Landscape keeps them in side
  columns that are always there.
- Speed controls (always on, in Classic and multiplayer; there is no
  setting): hold Up/W to accelerate and Down/S to brake around the
  automatic cruise speed, or the on-screen GAS and BRAKE buttons. The
  speed eases back to cruise on release; brake wins if both are held;
  pedals never repeat. Portrait touch layout is one row
  `[◀][▶][BRAKE][GAS]`; landscape puts ◀ ▶ on the left and GAS over
  BRAKE on the right. Traffic spacing follows the cruise speed, so
  accelerating is riskier, which is what the higher multiplier pays for.
- Optional swipe controls may be added after button controls work
  reliably. A swipe moves one lane.
- Keyboard and touch input must use the same input abstraction and
  movement rules.

### Difficulty and scoring

- Begin at a fair, accessible speed.
- Increase speed and spawn rate gradually based on distance traveled.
- Cap the maximum speed and spawn rate so the game stays humanly
  playable.
- Avoid sudden, unfair difficulty jumps.
- Scoring formula: **score = floor(Σ meters traveled × speed
  multiplier) + 10 points for each enemy car passed**. The multiplier is
  1 at cruise speed (so a run without the pedals scores one point per
  meter), rises linearly to ×2 at full acceleration and falls to ×0.5 at
  full brake (`SPEED_CONTROL` in `gameConfig.js`, which also defines
  the meters-per-logical-unit conversion). If the formula changes, update
  this section and `server/src/services/scoreValidation.js`.
- Store the guest player's best score locally.
- Do not trust client-submitted scores as authoritative leaderboard
  results.

### Pause and accessibility

- Spacebar and Escape pause/resume when appropriate.
- Pause automatically when the page becomes hidden (`visibilitychange`)
  or the window loses focus. Never resume automatically; the player must
  resume explicitly.
- Provide visible pause and resume controls.
- Do not let game controls trigger browser navigation or page scrolling.
- Ensure buttons have accessible names and visible focus states.
- Respect reduced-motion preferences for nonessential interface
  animation.
- Keep text and controls readable on small screens.

## 5. Responsive design

The game must work at narrow mobile widths through large desktop
screens.

- Use a responsive page layout and a dedicated game viewport.
- Preserve the logical 180 × 320 coordinate system.
- Scale the Canvas to fit the available viewport without distorting the
  game world.
- Handle device pixel ratio so the Canvas remains crisp.
- Recalculate the Canvas size when the container or orientation changes
  (use `ResizeObserver`).
- Keep touch controls reachable without covering important gameplay
  information.
- Account for mobile safe areas where needed.
- Prevent accidental text selection and touch scrolling over the game
  and its controls.
- Do not assume a fixed screen resolution or hard-code one device size.

The art is drawn with Canvas paths, so the Canvas fills the available
space at any (fractional) scale with image smoothing on. Cars, scenery
and road textures are drawn once into cached images at the current
pixel scale (`render/sprites.js`, `render/roadArt.js`) and redrawn only
when the scale changes; keep per-frame path drawing to simple shapes.

### 3D view

`client/src/game/render3d/` draws the engines in 3D. It only reads them
(`engine.setView`), so speed, hitboxes, scoring and race rules are the
same in 2D and 3D. Settings are in `RENDER3D` in `gameConfig.js`.

- `SceneView` draws Classic; `RaceView` extends it for multiplayer
  (rivals, names, finish line, bumps). `GameCanvas` picks one with its
  `view` prop. `MultiplayerEngine` works out where rivals, names and
  bursts go for both renderers (`placeRivals`, `drawRivalLabels`,
  `drawBumps`), so change them there. `RaceHUD` measures the speedometer
  and passes its corner to `setDialArea`, so names stay clear of it.
- Collisions: `crashMotion.js` says how cars move (pure functions of time,
  visual only) and `CollisionEffects.js` draws the burst, smoke, sparks,
  bolts, loose wheel and skid marks from fixed pools, so nothing is created
  at the moment of impact. Amounts are in `RENDER3D.collision`. In a race
  a car that keeps driving never leaves its real position. At most one
  small flash per `flashGap`. With reduced motion there is only a burst
  and a little smoke.
- A Classic crash lasts `EFFECTS.crashDuration`; a tap or key skips it
  after `crashSkipAfter`. The wreck stays, smoking, behind the game-over
  screen: `SceneView` asks for its own frames then, as the engine has
  stopped.
- `GarageView` turns the racer on a platform (still with reduced motion)
  and makes the main menu's small picture. Each has its own WebGL context,
  given back on close: browsers allow only a few at once.
- `GameCanvas` stacks two canvases: WebGL below, and a 2D canvas on top
  that carries "+10" and rival names in 3D and the whole game in 2D. `data-renderer` on its wrapper says which is in use.
- 2D is used only if 3D cannot start, fails, takes over
  `loadTimeoutMs` to load, or loses its graphics context (a Classic run
  pauses, a race carries on in 2D; 3D returns when the context does). A
  race never waits for 3D to load: it starts in 2D. There is no setting
  for it, so keep both renderers working.
- The fixed, tilted camera (`camera.js`) sees past the point where
  traffic spawns; distance haze hides cars until they are on the road.
- Cars are built in code (`carShapes.js`) from the same `CAR_MODELS` data
  as the 2D art. A new model needs an entry in `HEIGHTS` there too.
- `QualityGovernor` lowers the 3D resolution when frames are slow.
- Playwright draws with the graphics card (`playwright.config.js`); on a
  machine without one the 3D tests are too slow and time out.

## 6. Game engine architecture

Keep the game simulation separate from React rendering and UI state.

Suggested frontend organization:

```text
client/
  public/
    icons/
    sprites/
    sounds/
  src/
    app/
    components/
      GameCanvas.jsx
      GameHUD.jsx
      MobileControls.jsx
      MainMenu.jsx
      PauseOverlay.jsx
      GameOver.jsx
    game/
      engine/
        GameEngine.js
        GameLoop.js
        Collision.js
      entities/
        PlayerCar.js
        EnemyCar.js
        Road.js
      systems/
        InputHandler.js
        ScoreManager.js
        DifficultyManager.js
        SpawnManager.js
      config/
        gameConfig.js
    hooks/
    pages/
    services/
    context/
    assets/
    styles/
    App.jsx
    main.jsx
  tests/
    e2e/
  package.json

server/
  src/
    config/
    models/
    controllers/
    routes/
    middleware/
    server.js
  package.json
```

The PWA manifest is generated by `vite-plugin-pwa` from its config; do
not also maintain a hand-written `manifest.webmanifest`.

This is a suggested structure, not a reason to reorganize an existing
working repository unnecessarily. Inspect the current project before
changing its structure.

### Game loop

- Use `requestAnimationFrame` to drive the loop.
- Update the simulation with a **fixed timestep** (1/60 s) using an
  accumulator, so physics and collisions behave the same at any refresh
  rate and fast cars cannot pass through each other between steps.
- Render once per animation frame; interpolate positions between steps
  if motion looks jittery.
- Clamp the accumulated frame time (for example to 250 ms) after tab
  inactivity to avoid a burst of catch-up steps.
- Keep update and render steps logically separate.
- Cancel animation frames and remove event listeners when the game is
  stopped or the component unmounts.
- Avoid creating new objects or arrays unnecessarily in the hottest parts
  of the frame loop.

### Collision detection

- Start with simple axis-aligned bounding-box collision detection.
- Keep collision dimensions configurable, and allow them to be slightly
  smaller than the visible sprite so near misses feel fair.
- Add collision tests for edge cases.

### Input handling

- Centralize keyboard and touch input in an input system that emits
  game actions (`moveLeft`, `moveRight`, `pause`), not raw events.
- Use Pointer Events for on-screen controls.
- Ignore game keyboard shortcuts while the user is typing in an input,
  textarea, or editable element.
- Handle key-up, pointer-up, pointer-cancel, lost-pointer-capture, and
  window blur so a held control cannot become stuck.
- Prevent default browser behavior only for keys and pointer
  interactions owned by the game.
- Clean up all registered listeners.

## 7. PWA requirements

- Provide a valid web app manifest with app name, short name, theme
  color, background color, start URL, `display: standalone`,
  `orientation: portrait`, and correctly sized icons (including a
  maskable icon).
- Configure the service worker through the Vite PWA plugin.
- Cache the application shell and static game assets required to launch
  the game.
- Ensure the core single-player game can start offline after the first
  successful visit and cache installation.
- Do not make gameplay depend on API availability.
- Use the `prompt` update strategy: tell the user when a new version is
  available and let them reload, rather than interrupting an active game.
- The main menu shows an Install button beside Play only when the game can
  be installed (`pwa/installPrompt.js`): it opens the browser's dialog
  (Chrome, Edge), or shows the Share menu steps on iPhone and iPad. It is
  hidden once installed and in browsers that offer neither.
- Free hosting puts the server to sleep. Every API GET goes through
  `services/serverWake.js`, which retries until the server answers;
  `ServerNotice` shows one message above the game (beside it on wide
  screens), hidden during a run or race. Requests that change data are never retried automatically. Keep the
  API timeout above the server's wake-up time (about a minute), and do not
  add a ping that keeps it awake.
- Test installability and offline behavior in supported browsers.
- Do not claim that first-time use works offline before assets have been
  cached.

## 8. Backend and database scope

The backend is not required for the first playable MVP. Build it only
after local gameplay is stable.

Potential later features:

- Optional user registration and login.
- Persistent player profiles.
- Global leaderboard.
- Car unlocks and player progression.
- Cross-device score synchronization.

Suggested MongoDB collections:

### User

- `username`
- `email`
- `passwordHash`
- `avatar`
- `createdAt`
- `updatedAt`

### Player

- `userId`
- `selectedCar`
- `unlockedCars`
- `totalGames`
- `totalDistance`
- `bestScore`

### Score

- `userId` (optional for guest scores)
- `username` or display name
- `score`
- `distance`
- `gameMode`
- `duration`
- `createdAt`

### GameSettings

- `userId` (optional for local guest settings)
- `soundEnabled`
- `musicEnabled`
- `difficulty`
- `controlType`

Security requirements:

- Hash passwords with a suitable password-hashing library; never store
  plaintext passwords.
- Validate and sanitize API input.
- Use environment variables for secrets and database credentials.
- Configure CORS for known frontend origins.
- Add rate limiting to public authentication and score endpoints. Limits
  count visitors by Cloudflare's `cf-connecting-ip` header in production
  only (`visitorIpHeader` in `server/src/config/env.js`); it can be faked
  on a host without Cloudflare.
- Validate score submissions and apply reasonable anti-abuse checks (for
  example, reject scores that are impossible for the reported duration).
- Never expose database credentials or JWT secrets in frontend code.
- The server checks scores against its own copy of the game rules in
  `server/src/config/gameRules.js`. When speed, scoring or traffic
  values change in `gameConfig.js`, or racers are added to
  `client/src/game/config/racers.js`, update that file too;
  `server/test/gameRules.test.js` fails until they match. Racer IDs are
  saved and synced (`Player.selectedCar`), so never rename or reuse one.
- Do not add authentication to the MVP unless requested.

### Multiplayer

Real-time races over Socket.IO on the API's port. A race holds one racer
per lane (`laneCount`, so 4 today; `maxPlayers` in `server/src/config/env.js`
is capped at it), so adding a lane raises the player limit.
Optional like every online feature: shown only when `VITE_API_URL` is
set, and `socket.io-client` is lazy-loaded so Classic mode never needs it.

- **Shared simulation.** `server/src/race/raceSim.js` and
  `client/src/game/multiplayer/raceSim.js` are the same file, byte for
  byte (`server/test/raceSim.test.js` checks). Edit one and copy it over
  the other. It must stay deterministic: no `Math.random`, clocks or
  trigonometry; traffic comes from a seeded PRNG. Its `RACE_RULES` mirror
  `gameConfig.js` (checked by `client/src/game/multiplayer/multiplayer.test.js`).
- **Server authority.** Clients send only lane changes
  (`player_input`: `{ seq, tick, dir }`) and pedal changes
  (`player_pedal`: `{ seq, tick, pedal }`, sent only on change; pedals do
  nothing while stalled). `RaceSession` runs every racer, applies late
  inputs by rewinding up to `maxRewindTicks`, and alone decides crashes,
  finishes and rankings. Never accept positions, times or results from a
  client. The client predicts its own car with the same code and
  re-syncs from `player_state_sync`.
- **Race rules.** Sprint to `raceDistance` (1500 m); a crash stalls the
  car instead of ending the race. Racers start side by side, one per lane
  in room order (`startLaneFor`). Rivals are solid cars drawn offset by
  distance × `relativeSpeed`, and can bump you: both cars keep
  `bumpSpeedFactor` of their speed (no stall), and a car that changed lane
  into a rival bounces back. After a crash or bump a car is protected for
  `ghostTime` (2 s) and blinks. Only a new contact bumps: cars that passed
  through each other while protected, or were just bumped, must separate
  before they can bump again (`touchingPairs`).
- **Bumps are decided late, on purpose.** `RaceSession.checkBumps` only
  looks at ticks older than `maxRewindTicks` (settled: no late input can
  move a car there any more), in room order, and adds each bump to both
  timelines as an event (`addBump`), which replays them like a late input.
  Clients never predict bumps; the server re-syncs bumped players at once,
  so a bump lands about 0.3 s after contact. Timelines keep `historyTicks`
  of states for this. Bumps are shown in results but not saved. Clients
  see a bump as a spark burst between the two cars (`drawBump` in 2D, from the
  bump counts in snapshots, so bumps between rivals show too), plus a
  sound, a short vibration and a light screen shake when it is their own
  car (no shake with reduced motion).
- **Rate limit and the clock.** `time_sync` shares each player's action
  limit, so the client re-measures its clock once per accept phase, not on
  every `matchmaking_found` (it is sent again on each accept), and with few
  round trips, so the last player to join can still accept at once.
- **Matchmaking.** Find race fills a public room to `matchSize` (4;
  `MP_MATCH_SIZE`), then everyone has `acceptMs` (15 s) to accept
  (`accept_match` / `decline_match`); the countdown starts only when all
  have. Declining, cancelling or not answering removes that player, and
  the rest keep searching (`matchmaking_resumed`); the next full room
  asks everyone again. A full room asking for accepts takes no one new.
- **State.** Rooms, matchmaking and races live in server memory (single
  instance); finished races go to the `Race` collection and signed-in
  players' `Player.multiplayer` stats. Never store per-tick positions.
- **Identity.** A random per-tab player token (session storage) maps to a
  public id; only the public id is ever sent to other players. It is how
  reconnection restores the room and race.
- Event names and payloads are in `server/src/realtime/MultiplayerServer.js`
  (validated with zod in `realtime/schemas.js`); every action is
  rate-limited per player.

For guest mode, store settings and best score in `localStorage` under a
versioned key (for example `retro-racing:v1`). Handle missing, invalid,
or outdated stored data safely, and fall back to defaults when storage
is unavailable. The game was renamed from Retro Racing to Speed Racer;
storage keys keep the `retro-racing:` prefix on purpose, because
renaming them would wipe every player's saved progress. Package, database
and deployment names also keep the old name.

## 9. Visual and interaction direction

Game art uses a smooth, cel-shaded cartoon style, like an animated show:

- Cars: bold dark outline, flat body color, one shade tone, one glossy
  highlight, soft drop shadow, seen straight from above. Cars have no
  faces; personality comes from shape, color, livery and motion. Each
  model is data in `CAR_MODELS` (`render/sprites.js`).
- Road: speckled asphalt, rounded red/white kerbs, high-contrast lane
  dashes, two-tone grass with flowers, round trees, bushes and rocks.
- Motion is visual only and never moves hitboxes: tyre treads always
  turn; body bob, lean into lane changes, speed streaks and exhaust
  puffs are off when the player prefers reduced motion.
- Dark surrounding page background around the game area.
- Bright, distinguishable player and enemy vehicles. Selectable racers
  carry a white roof roundel that traffic never has.
- Menus and HUD mix the two styles: cartoon shapes (navy panels, thick
  ink outlines, a solid "3D" bottom edge that buttons sink into when
  pressed) with arcade energy (Bungee caps, big numbers). The design
  tokens (colors, fonts, animations) are in `@theme` in `src/index.css`,
  with the shared classes beside them (`menu-button`, `icon-button`,
  `panel-card`, `hud-chip`, `screen-title`, ...). Use these instead of
  raw colors so every screen stays consistent.
- Fonts: Bungee (display: titles, numbers, buttons) and Rubik (body),
  both SIL OFL, self-hosted through `@fontsource` (Latin subset, woff2
  precached), so they work offline and need no CSP change.
- Icons are hand-drawn inline SVGs in `components/icons.jsx`; there is no
  icon library. Icon-only buttons always have an `aria-label`.
- HUD: score and best top-left, pause top-right, speedometer (and the
  bonus multiplier) bottom-left below the car, so the road ahead stays
  clear. The race HUD shows position, timer and a track bar with a bead
  per racer. HUD pieces look like solid molded plastic, made with CSS and
  inline SVG only (no 3D library): `hud-chip`, `hud-button`,
  `hud-number` (extruded; big numbers only), `hud-badge`, `hud-groove`
  and `hud-bead` in `src/index.css`. The speed dial is wide and low to
  fit below the car. Below 280px of game width the HUD tightens
  (`@max-[280px]`) so the race's top row still fits. HUD motion (needle
  easing, score pop, badge press) is off with reduced motion.
- Clear start, pause, and game-over overlays.
- Responsive menus and large touch targets everywhere (at least 48 × 48
  CSS pixels; the layout e2e test checks the main menu).

Do not use copyrighted game assets, logos, or copied artwork. Prefer
original, generated, or properly licensed assets, and record the source
and license of any third-party asset. If sprites are not yet available,
keep drawing them in code behind `drawCar`/`drawRacer`, so illustrated
assets can replace them later without changing game logic.

Sound should be optional and have independent sound/music settings. Do
not autoplay audio before a user interaction.

## 10. Code quality and implementation rules

- Inspect the repository and its existing conventions before editing.
- Preserve working functionality; avoid unrelated rewrites.
- Use clear, descriptive names and small, focused modules.
- Keep game configuration values in `gameConfig.js` rather than
  scattering magic numbers.
- Keep React state updates out of the per-frame loop. Do not use React
  state for values that change every animation frame; push HUD values to
  React only when they change, or at a throttled rate.
- Avoid unnecessary dependencies.
- Handle errors explicitly and provide useful user-facing messages.
- Keep secrets in `.env` files and provide `.env.example` with
  placeholder values only.
- Never commit real credentials, tokens, private keys, or production
  secrets.
- Add comments for non-obvious game math and architectural decisions,
  not for every line.
- Keep documentation, this file, and setup instructions current.

## 11. Testing requirements

Add tests as the project grows. Engine and system tests (Vitest) must
not depend on a real Canvas or browser; keep logic testable without
rendering.

At minimum, verify:

- Lane changes left and right, and no movement past the outer lanes.
- Tap and hold behavior, including hold-repeat timing.
- Keyboard and touch input mapping to the same actions.
- Enemy spawn lane validity, spawn spacing, and that a passable lane
  always exists.
- Collision detection, including edge-contact behavior.
- Score formula and difficulty progression, including caps.
- Fixed-timestep behavior at different frame rates.
- Pause/resume, auto-pause on visibility change, and restart state
  transitions.
- Game loop cleanup on unmount.
- Responsive Canvas resizing and device-pixel-ratio handling.
- Local best-score persistence and invalid-storage recovery.
- Offline launch after initial caching (Playwright).

Manually test:

- Desktop keyboard controls.
- Mobile touch controls.
- Tablet layout.
- Portrait and landscape orientations.
- Different browser sizes and refresh rates (60 Hz and 120 Hz+).
- Offline gameplay after the initial online visit.
- PWA installation and update behavior.

## 12. Commands

Keep this section current as scripts are added.

```text
# client/ (scaffolded)
npm install
npm run dev          # Vite dev server on http://localhost:5173 (offline only)
npm run dev:online   # same, with VITE_API_URL=http://localhost:4000 (.env.online)
npm run build        # production build
npm run preview      # serve the production build (use for PWA/offline checks)
npm test             # Vitest, single run
npm run test:watch   # Vitest, watch mode
npm run test:e2e     # Playwright (builds, then tests the production preview)
npm run lint         # oxlint
npm run icons        # regenerate PWA icons in public/icons/ (headless Chromium)

# First Playwright run on a machine:
npx playwright install chromium

# server/
npm install
npm run dev:memory   # API on :4000 with a throwaway in-memory MongoDB
npm run dev          # API on :4000 using MONGODB_URI from server/.env (watch mode)
npm start            # production start
npm test             # Vitest + supertest + in-memory MongoDB
npm run lint         # oxlint
```

Online features are optional. The client only shows accounts and the
global leaderboard when `VITE_API_URL` is set at build time; see
`client/.env.example` and `server/.env.example`. The in-memory MongoDB
version is pinned in `server/package.json` (`config.mongodbMemoryServer`)
because newer Windows builds of `mongod` failed to start on this machine.

The Claude desktop app's browser preview can start the client from
`.claude/launch.json`: `client` (dev server), `client-preview`
(production build on port 4173, which has the service worker; run
`npm run build` first), `client-online` (dev server talking to the local
API) and `api-memory` (the API with an in-memory database).

The service worker is only active in the production build, so test PWA
and offline behavior with `npm run build` then `npm run preview`.

To try multiplayer locally, start `api-memory` and `client-online`,
then open the game in two tabs (each tab is its own player). Set
`MP_MIN_PLAYERS=1` (private rooms) and `MP_MATCH_SIZE=1` (Find race)
in `server/.env` to race alone.

Playwright runs every test on five device profiles (desktop, phone
portrait and landscape, small phone, tablet). Stop any server already on
port 4173 first, or Playwright reuses it and tests a stale build.
Tests run one at a time (`workers: 1` in `playwright.config.js`) so the PC
stays responsive; keep it that way. For a shorter run, pick one device or
file: `npm run test:e2e -- --project=desktop` or
`npm run test:e2e -- tests/e2e/controls.spec.js`.

Deployment: `render.yaml` (Render Blueprint, one web service). In
production the server also serves `client/dist`
(`server/src/middleware/clientApp.js`) when a build exists; in development,
or without a build, it is API-only. The client is built with
`VITE_API_URL=/`, so it calls `/api` on its own address. Page addresses
return `index.html`; unknown API addresses, missing files, dotfiles and
malformed addresses must stay real 404s. Setup steps and all environment
variables are in `DEPLOYMENT.md`; keep it current when `render.yaml`
changes. `client/vercel.json` is only for hosting the offline-only game.
The production Content Security Policy is in two places, and the browser
applies both: `client/vite.config.js` (in `index.html`) and
`clientApp.js` (a header). If the app starts loading anything from another
origin, update both.

## 13. Development workflow for Claude Code

For each task:

1. Inspect the current repository, relevant files, package scripts, and
   existing implementation.
2. Identify the smallest coherent change that satisfies the request.
3. Briefly state the intended approach before making substantial
   changes.
4. Implement the change using the existing project conventions.
5. Run relevant tests, linting, and build commands when available.
6. Fix regressions caused by the change.
7. Summarize files changed, behavior added, commands run, and any
   remaining issues.
8. If blocked by missing credentials, assets, or user decisions, explain
   exactly what is needed. Do not invent values or claim an integration
   works without testing it.

Do not mark a phase complete merely because files were created. Verify
that the feature runs and behaves as intended.

## 14. Recommended implementation order

### Phase 1 — Playable foundation

- Initialize git if the repository is not yet a git repository.
- Create the Vite React application in `client/` if it does not exist.
- Set up Tailwind, ESLint, and Vitest.
- Create the responsive game page and Canvas with the 180 × 320 logical
  resolution.
- Draw the road and its lanes.
- Draw the player car.
- Implement the fixed-timestep game loop.
- Implement lane-based left/right keyboard controls.
- Add mobile touch buttons with tap and hold behavior.

### Phase 2 — Core racing mechanics

- Add enemy vehicle spawning.
- Add enemy movement and cleanup.
- Add collision detection.
- Add score and distance tracking.
- Add progressive difficulty.
- Add game-over and restart behavior.
- Add pause/resume, including auto-pause.

### Phase 3 — Game experience

- Add main menu and instructions.
- Add HUD and best score.
- Add sound effects and settings.
- Improve sprites, animations, and visual feedback.
- Tune difficulty and gameplay feel.

### Phase 4 — PWA

- Configure manifest and icons.
- Configure service worker and asset caching.
- Add Playwright and offline tests.
- Verify installability.
- Verify offline gameplay and update handling.

### Phase 5 — Backend (after MVP)

- Add Express API and MongoDB connection.
- Add optional accounts and player profiles.
- Add leaderboard and score persistence.
- Add validation, security controls, and tests.

### Phase 6 — Release

- Test desktop, tablet, and mobile.
- Optimize performance and asset size.
- Deploy frontend and backend.
- Document environment variables and deployment steps.
- Verify the production PWA and offline behavior.

## 15. Definition of done for the first MVP

The MVP is complete only when:

- A player can start a game from a clear start screen.
- The road scrolls continuously across supported screen sizes.
- The player can change lanes using keyboard and touch controls,
  including tap and hold.
- Enemy vehicles spawn and move correctly, always leaving a passable
  lane.
- Collisions end the run.
- Score increases according to the documented scoring formula.
- Difficulty increases progressively and is capped.
- Pause, auto-pause, resume, game over, and restart work.
- Best score persists locally.
- The layout is usable on desktop, tablet, and mobile.
- Unit tests and lint pass, and the production build succeeds.
- PWA installation and offline launch after initial caching are
  verified.

**Guiding principle:** Build a small, reliable, enjoyable arcade racer
first. Add persistence, accounts, customization, and online features
only after the core game is fun and stable.
