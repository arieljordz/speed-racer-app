# Deploying Speed Racer

**Live:** https://speed-racer-app.onrender.com (game, API and multiplayer).

Two free-tier services, set up in this order:

1. **MongoDB Atlas**: the database.
2. **Render**: one web service that serves the game, the API and
   multiplayer from one address, configured by [`render.yaml`](render.yaml).

Push the repository to GitHub first. Render deploys from it and redeploys
on every push to the main branch.

The game also works with no server at all: build `client/` without
`VITE_API_URL` and host `client/dist` anywhere. That is a fully offline
game with no sign-in or global leaderboard
([`client/vercel.json`](client/vercel.json) does this on Vercel).

## 1. MongoDB Atlas

1. Create a free **M0** cluster.
2. **Database Access** → add a database user with a long generated
   password and the role *Read and write to any database* (or, under
   *Specific privileges*, `readWrite` on `retro-racing` only).
3. **Network Access** → add `0.0.0.0/0`. Render's free tier has no fixed
   outgoing IP addresses, so the database relies on the user's password.
4. **Connect → Drivers** → copy the connection string. Put the password
   in and add the database name before the `?`:

   ```text
   mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/retro-racing?retryWrites=true&w=majority
   ```

   If the password has special characters (`@ : / ? # %`), URL-encode
   them.

The API creates its collections and indexes on first start.

## 2. Render

Either **New → Blueprint** (Render reads `render.yaml` and asks for
`MONGODB_URI` and `CORS_ORIGINS`), or **New → Web Service** with:

| Setting           | Value |
| ----------------- | ----- |
| Language          | Node |
| Branch            | `main` |
| Root Directory    | *(leave blank: the build needs both folders)* |
| Build Command     | `npm ci --include=dev --prefix client && VITE_API_URL=/ npm run build --prefix client && npm ci --omit=dev --prefix server` |
| Start Command     | `npm start --prefix server` |
| Health Check Path | `/api/health` |
| Instances         | 1 (races live in memory) |

`--include=dev` matters: with `NODE_ENV=production` npm skips dev
dependencies, and the build fails with "vite: not found".

Environment variables: `NODE_ENV=production`, `NODE_VERSION=24`,
`MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGINS` and `TRUST_PROXY=1` (see the
table below).

1. `CORS_ORIGINS` is the service's **own** address, for example
   `https://speed-racer-app.onrender.com`. Enter the address you expect from
   the service name, then compare it with the real one after the first
   deploy and correct it if they differ. While it is wrong the pages work,
   but multiplayer cannot connect.
2. Deploy and wait for the health check to pass. The log should say
   `Speed Racer API and game listening`. If it says only `API`, there was
   no frontend build: check the Build Command and that Root Directory is
   blank.
3. If the deploy fails or `/api/health` shows
   `{"status":"unavailable"}`, open **Logs**. The usual causes are a wrong
   Atlas password or a missing Network Access entry.

The free tier sleeps after 15 minutes without traffic and takes about a
minute to wake. A first-time visitor waits for that; anyone who has
visited before starts at once from the offline cache, and the game wakes
the server in the background. If that takes more than 4 seconds, or fails,
a notice by the game says so and the game keeps trying by itself. Every deploy restarts the server, which ends
races in progress.

### Visitor limits

The API limits requests per visitor. In production it reads the visitor's
address from `cf-connecting-ip`, which Cloudflare (in front of every Render
service) sets itself. `TRUST_PROXY` only matters if that header is missing:
on this service, counting proxies gave the addresses of Render's own
internal proxies, so visitors shared limits.

If you move to a host without Cloudflare, change `visitorIpHeader` in
`server/src/config/env.js`: elsewhere a visitor could fake this header.

To check it, request `/api/leaderboard` several times and compare the `pk`
part of the `RateLimit-Policy` response header, which stands for the address
counted. It must stay the same on every request from one visitor, also when
the request sends a made-up `X-Forwarded-For`, and differ on another network.

## 3. Check the live site

- [ ] The menu shows **Sign in** and **Multiplayer** (if not,
      `VITE_API_URL=/` was missing from the Build Command).
- [ ] Create an account, play a run: the game-over screen shows a global
      rank, and **High scores → Global** lists it.
- [ ] Reload: you stay signed in.
- [ ] `/some/page` opens the game; `/api/nope`, `/nope.png` and `/.env`
      return 404. (Render itself answers some broken addresses, such as
      `/%E0%A4%A`, with a 520 or 400 before they reach the app.)
- [ ] Visitor limits count visitors (see *Visitor limits* above).
- [ ] "Ready to play offline" appears. Turn on airplane mode (or DevTools
      → Network → Offline), reload: the game still starts and plays.
- [ ] Install it: Chrome/Edge install icon; Android *Install app*; iOS
      Safari *Share → Add to Home Screen*. It opens without browser UI.
- [ ] Push a small change, wait for the deploy, reopen the game: it offers
      "A new version is ready" on the menu (never during a run).
- [ ] **Multiplayer**: open the game in two browsers (or a normal and a
      private window), create a room in one and join with the code in the
      other; ready up, start, and check both see each other race. Reload
      one mid-race: it returns to the race.
- [ ] Browser console: no errors, no Content Security Policy warnings.

## Environment variables

### Server (Render, or `server/.env` locally)

| Name               | Required        | Default                                        | Purpose                                         |
| ------------------ | --------------- | ---------------------------------------------- | ----------------------------------------------- |
| `MONGODB_URI`      | Yes             | —                                              | Atlas connection string                         |
| `JWT_SECRET`       | In production   | Insecure dev value                             | Signs sign-in tokens; at least 32 characters    |
| `CORS_ORIGINS`     | In production   | `http://localhost:5173,http://localhost:4173` | The game's own address; also needed for multiplayer |
| `NODE_ENV`         | In production   | `development`                                  | `production` turns on the checks above          |
| `PORT`             | No              | `4000` (Render sets its own)                   | Listening port                                  |
| `JWT_EXPIRES_IN`   | No              | `7d`                                           | How long a sign-in lasts                        |
| `TRUST_PROXY`      | No              | `1` in production, else `0`                    | Proxies in front; a fallback for rate limits    |
| `RATE_LIMIT_AUTH`  | No              | `20` per 15 min                                | Sign-in and sign-up attempts per IP             |
| `RATE_LIMIT_SCORES`| No              | `30` per min                                   | Score posts per IP                              |
| `RATE_LIMIT_READS` | No              | `120` per min                                  | Profile and leaderboard reads per IP            |
| `MP_MIN_PLAYERS`   | No              | `2`                                            | Racers needed to start a private room (1 allows solo testing) |
| `MP_MATCH_SIZE`    | No              | `4`                                            | Racers in a Find race match (1 allows solo testing) |
| `MP_MATCH_TIMEOUT_MS` | No           | `120000`                                       | Matchmaking gives up after this long without a match |
| `MP_ACCEPT_MS`     | No              | `15000`                                        | Time everyone gets to accept a found race       |
| `MP_RECONNECT_GRACE_MS` | No         | `30000`                                        | A dropped player keeps their lobby place this long |
| `MP_FINISH_WINDOW_MS` | No           | `20000`                                        | Time others get to finish after the winner      |

The server refuses to start in production if a required value is missing
or `JWT_SECRET` is too short, and says which.

### Client (set at build time)

| Name           | Required | Purpose                                                                 |
| -------------- | -------- | ----------------------------------------------------------------------- |
| `VITE_API_URL` | No       | `/`: the API is on the same address (production). Unset: offline-only game. A full URL: an API on another address. Also sets the CSP `connect-src`. |

Everything in `VITE_` variables ends up in the public JavaScript: never
put secrets there.

The Build Command sets `VITE_API_URL`, so it does not need to be an
environment variable on Render. Locally, a `client/.env.production` file
applies to every `npm run build`, Playwright's included: with a live
address in it, local builds talk to the live API.

## Security notes

- The production page has a strict Content Security Policy (scripts,
  styles and connections limited to the site itself), plus
  `X-Frame-Options`, `nosniff`, `Referrer-Policy` and `Permissions-Policy`
  headers, set in `server/src/middleware/clientApp.js`. The API keeps its
  own strict headers. Hashed assets are cached for a year; the
  service worker and `index.html` are always revalidated, so updates
  arrive.
- Multiplayer runs on the same Render service and port (Socket.IO,
  WebSocket with HTTP long-polling fallback). Rooms and races live in
  the server's memory: a restart or redeploy ends races in progress, and
  it must stay a **single instance** (more would need a shared adapter
  such as Redis). Socket connections are limited to `CORS_ORIGINS`.
- Rate limits are kept in the API's memory. That is fine for the single
  free instance; if you run more than one instance, move them to a shared
  store such as Redis.
- Score checks reject edited numbers, not a modified game client. Treat
  the leaderboard as a friendly one.
