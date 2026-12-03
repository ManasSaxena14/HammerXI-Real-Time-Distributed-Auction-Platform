# HammerXI

Real-time cricket player auction platform built with TypeScript, React, NestJS, PostgreSQL and Redis.

[![CI](https://github.com/ManasSaxena14/HammerXI-Real-Time-Distributed-Cricket-Auction-Platform/actions/workflows/ci.yml/badge.svg)](https://github.com/ManasSaxena14/HammerXI-Real-Time-Distributed-Cricket-Auction-Platform/actions/workflows/ci.yml)

> In active development. Accounts, organisations, auction setup, live bidding in two formats with
> auto-bid, crash recovery, multi-node deployment behind Nginx and reports are in place.

## Features

**Accounts**

- Sign-up, sign-in, Google sign-in and password reset through Neon Auth, with six-digit email codes
- The API verifies Neon's short-lived Ed25519 JWTs against its published keys; no session state is
  shared between the identity provider and the API
- Users are provisioned on their first request and kept in step with changes made in Neon
- Signing out everywhere revokes every session at once
- Only verified email addresses can accept invitations

**Organisations**

- Organisations with five roles: owner, organiser, auctioneer, team owner and viewer
- Email invitations, role changes, removal, leaving and ownership transfer
- Tenant isolation enforced in the API and again by PostgreSQL row-level security
- Audit log of membership and role changes

**Auction setup**

- Auctions with configurable purse, squad limits, overseas cap and bid increment bands
- Franchises with colours, logos and an assigned team owner; players with roles, sets and base prices
- Presets that create a full auction (teams, purses and player pool) in one transaction
- Idempotent CSV import: re-importing a file changes nothing, edited rows are updated in place,
  bad rows are reported by line number
- Double-entry purse ledger with holds, releases and settlements; PostgreSQL rejects any transaction
  whose legs do not sum to zero or that would overdraw a purse, and ledger rows can only be appended
- Property tests (fast-check) throw random operation and bid sequences at the ledger and the live
  rules to prove the books always balance and no purse, squad or overseas limit can be exceeded
- Optimistic concurrency on auction edits, row locks that serialise structural writes, keyset
  pagination over the pool, and a Redis cache-aside overview with generation-based invalidation

**Live auction**

- Every bid is judged by one Redis Lua script: price, increment, purse, squad and overseas limits are
  checked and applied atomically, so simultaneous bids are strictly ordered and exactly one wins
- Server-owned clock: lots close on Redis time with a soft close that extends the clock after each
  bid; any API node can bring the hammer down, and only one ever does
- Idempotent bids: a retried request is answered from its first result, never applied twice
- Socket.IO room with sequence-numbered events, bid deltas and snapshot resync on any gap, clock
  offset estimation, and connection state shown to every bidder
- Sales settle into PostgreSQL once, with a balanced ledger entry; a running auction is rebuilt from
  PostgreSQL if Redis loses its state
- Auctioneer controls for next lot, sold, unsold, pause, resume and end; team owners bid from phones
  with a pinned bid bar, keyboard bidding on desktop, and a 3D sale moment with sound

**Durability and recovery**

- Every event (lot opened, bid, sale, unsold, pause, resume, end, undo) is appended to a Redis stream
  and copied into an append-only PostgreSQL event log by a worker. Consumer groups give each entry to
  one node, unacknowledged entries are claimed again after a pause, and an entry that keeps failing
  moves to a dead-letter stream instead of blocking the rest
- Persistence is idempotent: the log is unique on (auction, sequence number), and a sale or an undo
  only takes effect while the player is in the right state, so replays never charge a purse twice
- A pure replay function rebuilds an auction's state from its events, starting from the latest saved
  snapshot. After Redis loses everything, the room is rebuilt from PostgreSQL, comes back paused with
  its price and leader intact, and waits for the auctioneer to confirm
- The auctioneer can undo the latest sale or unsold call while nothing has happened since
- A reconcile check compares the live room, the replayed log and the ledger, and reports any drift

**Formats, auto-bid and reports**

- Two bidding formats behind one strategy interface: open ascending bids, where each bid adds time
  to the clock, and sealed bids, where each team puts in one hidden bid it can revise until the
  clock runs out. The highest sealed bid wins at its own price, and the earlier of two equal bids
  wins. The room sees how many teams have bid, never the amounts
- Sealed bids are events like any other: they survive a total loss of Redis and are rebuilt by the
  same replay that restores open lots
- Auto-bid (proxy bidding): a team sets a ceiling for the open lot and the server answers each rival
  bid one step at a time, up to it, through the same atomic script as a human bid. Two ceilings
  settle one step above the lower, as they would in a live room. Only the team sees its ceiling, and
  closing the lot clears every ceiling
- A projector view for a big screen: the player, price, clock and every team's purse, sized to be
  read across a hall, with no controls
- A results dashboard for organisers: purse used by each team, the biggest buys, squads by role and
  the unsold list. It updates while the auction runs, exports to a spreadsheet (CSV, with formula
  injection blocked) and prints to PDF
- End-to-end tests run a complete auction from setup to the final report

**Home and creating auctions**

- Signing in lands on featured auctions, each a ready-made league with its teams, size and a one-click
  start, followed by announced leagues marked coming soon and the leagues you belong to
- A Create auction button in the top bar opens one page: pick a ready-made starting point or start from
  scratch, name it, and choose a league, or create one on the spot
- Featured status, order and coming-soon entries are plain data in a preset's `preset.json` and an
  `upcoming.json`, so adding a league needs no code

**Ratings and statistics**

- Players can carry career statistics, a bowling style (pace or spin) and a rating out of 100 within
  their own profile: batters, wicket-keepers, all-rounders, fast bowlers and spinners are each
  ranked against their own kind, and auction sets follow those profiles, best rated first
- Statistics are counted from ball-by-ball records, super overs excluded, and shown on the live lot
  card and in the player list; ratings combine volume, average, strike rate or economy and career
  length, with small samples pulled toward the middle
- Each player also shows a type: batting hand and bowling type as recorded in public profiles, and a
  playing style worked out from the figures (aggressive, balanced or anchor for batters; wicket-taker,
  economical or balanced for bowlers)
- A preset supplies them in a `stats.json` beside its player list. Match data from
  [Cricsheet](https://cricsheet.org), used under its open data licence

**Running several nodes**

- Any number of API nodes run behind Nginx with no shared memory between them: auction state lives
  in Redis and PostgreSQL, so any node can serve any request for any auction
- Room broadcasts travel over a Redis stream through the Socket.IO Redis Streams adapter, so a bid
  accepted on one node reaches viewers connected to every other
- The live channel is WebSocket-only, which keeps each connection on one node for its life and needs
  no sticky sessions; Nginx balances by least connections, since live sockets are long-lived
- The hammer and the event writer run on every node; the atomic close script and the consumer group
  make sure each lot is closed once and each event written once, so losing a node loses no work
- Graceful shutdown: on `SIGTERM` a node fails its readiness check, waits for the load balancer,
  closes its live connections so clients reconnect elsewhere (with random jitter to spread the
  load), refuses new ones, finishes in-flight requests, flushes pending events, then exits. A hard
  deadline ends the process if anything hangs
- Every response names the node that served it (`X-Served-By`), and every log line carries it
- Tested with two nodes in one test run (a bid crossing nodes; a node shutting down mid-lot while
  the other closes the lot and persists every event), and in CI with three nodes behind a real
  Nginx, one of which is stopped under load

**Platform**

- Rate limiting with a Redis token bucket shared by all API instances
- Transactional email outbox with retries, backoff and safe concurrent workers
- Same-origin checks on every state-changing request, plus strict security headers
- Consistent JSON errors carrying a request ID that matches the server logs

**Interface**

- Dark, high-contrast design built for a live event, with a 3D cricket ball rendered in Three.js
- GSAP headline and ticker motion, sliding tabs, pointer-lit cards and staggered lists
- Heavy pieces load on demand, pause when off-screen and respect reduced-motion settings

## Tech stack

| Layer    | Technology                                                                     |
| -------- | ------------------------------------------------------------------------------ |
| Web      | React 19, React Router, TanStack Query, Tailwind CSS, Radix UI, GSAP, Three.js |
| API      | NestJS on Fastify, Zod, Pino, jose                                             |
| Data     | PostgreSQL with Drizzle and row-level security, Redis                          |
| Identity | Neon Auth (Better Auth), Ed25519 JWTs                                          |
| Quality  | TypeScript, ESLint, Prettier, Vitest                                           |
| Scale    | Nginx, Socket.IO Redis Streams adapter                                         |
| Delivery | GitHub Actions                                                                 |

## Getting started

### Requirements

- Node.js 22.13 or later
- PostgreSQL 15 or later
- Redis 7 or later

On macOS with Homebrew:

```bash
brew install node postgresql@15 redis
brew services start postgresql@15
brew services start redis
```

### Database

Row-level security does not apply to superusers, so create a dedicated role for the app:

```bash
psql -d postgres -c "CREATE ROLE hammerxi LOGIN PASSWORD 'choose-a-password'"
createdb --owner=hammerxi hammerxi
```

### Setup

```bash
npm ci
cp .env.example .env
```

In `.env`, set `DATABASE_URL` to use the `hammerxi` role. Then choose how people sign in.

### Sign-in with Neon Auth

1. Create a free project at [neon.com](https://neon.com) and open **Auth** in the console.
2. Enable Neon Auth, then turn on **Email OTP** so sign-up and password reset use six-digit codes.
   Google sign-in works with Neon's shared credentials in development.
3. Add `http://localhost:5173` (and your production origin later) to the trusted domains.
4. Copy the Auth URL into both `NEON_AUTH_URL` and `VITE_NEON_AUTH_URL`.

### Sign-in offline

Without a Neon project, a local stand-in serves the same endpoints and signs tokens the same way.
Keep the default `http://localhost:4400/neondb/auth` in both variables and run, in its own terminal:

```bash
npm run dev:auth
```

One-time codes are printed in that terminal instead of being emailed.

### Run

```bash
npm run db:migrate
npm run dev
```

The web app runs at http://localhost:5173 and the API at http://127.0.0.1:4000. In development,
emails are printed to the API log, so invitation links can be followed from there.

### Run as a cluster

With [Nginx](https://nginx.org) installed, this builds everything and runs three API nodes on ports
4001 to 4003 behind Nginx on http://localhost:8080, which also serves the built web app:

```bash
npm run build
npm run cluster
```

`npm run cluster -- --nodes 5 --port 9000` changes the shape. The script prints each node's process
ID; stop one with `kill -TERM <pid>` during a live lot and the room carries on from another node.
`npm run cluster:smoke` checks a running cluster: traffic reaches every node, the live channel
upgrades through the proxy, and stopping a node fails no request. The Nginx configuration is in
`deploy/nginx/nginx.conf.template`. Set `APP_ORIGIN` in `.env` to the Nginx address before signing
in, so the sign-in provider accepts it.

## Configuration

| Variable                                         | Required  | Default                 | Description                                                             |
| ------------------------------------------------ | --------- | ----------------------- | ----------------------------------------------------------------------- |
| `DATABASE_URL`                                   | Yes       |                         | PostgreSQL connection string                                            |
| `REDIS_URL`                                      | Yes       |                         | `redis://` or `rediss://` URL                                           |
| `NEON_AUTH_URL`                                  | Yes       |                         | Neon Auth URL; issues the API's tokens                                  |
| `VITE_NEON_AUTH_URL`                             | Web       |                         | The same URL, read by the web app                                       |
| `APP_ORIGIN`                                     | No        | `http://localhost:5173` | Origin of the web app                                                   |
| `EMAIL_TRANSPORT`                                | No        | `log`                   | `log` or `smtp` (`smtp` in production)                                  |
| `SMTP_URL`                                       | With smtp |                         | `smtp://` or `smtps://` URL                                             |
| `EMAIL_FROM`                                     | No        | `HammerXI <no-reply@…>` | Sender address                                                          |
| `REDIS_KEY_PREFIX`                               | No        | `hx:`                   | Namespace for keys on a shared Redis                                    |
| `TRUST_PROXY`                                    | No        | `false`                 | Read client IPs from `X-Forwarded-For`                                  |
| `HOST` / `PORT`                                  | No        | `127.0.0.1` / `4000`    | API address                                                             |
| `LOG_LEVEL`                                      | No        | `info`                  | Pino log level                                                          |
| `DEPENDENCY_TIMEOUT_MS`                          | No        | `2000`                  | Limit for database and Redis calls                                      |
| `LIVE_OPEN_MS` / `LIVE_EXTEND_MS`                | No        | `15000` / `10000`       | Lot clock, and time left after a bid                                    |
| `LIVE_WORKER_INTERVAL_MS` / `LIVE_RETRY_IDLE_MS` | No        | `100` / `3000`          | How often the event writer polls, and the wait before retrying an event |
| `LIVE_MAX_DELIVERIES` / `LIVE_SNAPSHOT_EVERY`    | No        | `5` / `50`              | Attempts before an event is set aside, and events between snapshots     |
| `NODE_ID`                                        | No        | host name and PID       | Names the node in logs and the `X-Served-By` header                     |
| `SHUTDOWN_DRAIN_MS` / `SHUTDOWN_TIMEOUT_MS`      | No        | `1000` / `15000`        | Pause for the load balancer on shutdown, and the hard limit             |

The API refuses to start if the configuration is invalid or unsafe for production.

## API

| Area          | Endpoints                                                                                                                                                                                                                   |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health        | `GET /api/health/live`, `GET /api/health/ready`                                                                                                                                                                             |
| Account       | `GET`/`PATCH /api/me`                                                                                                                                                                                                       |
| Organisations | `GET`/`POST /api/orgs`, `GET`/`PATCH`/`DELETE /api/orgs/:id`, members, invitations, audit events                                                                                                                            |
| Auctions      | `GET`/`POST /api/orgs/:id/auctions`, `GET`/`PATCH`/`DELETE …/auctions/:auctionId`, `POST …/status`, franchises, players, `POST …/players/import`, `GET …/auction-presets`                                                   |
| Live          | `GET …/auctions/:auctionId/live`, `POST …/live/start`, `next`, `sold`, `unsold`, `undo`, `pause`, `resume`, `end`; `GET …/live/events`, `GET …/live/reconcile`; Socket.IO at `/api/live` (`join`, `bid`, `autobid`, `time`) |
| Reports       | `GET …/auctions/:auctionId/report`, `GET …/auctions/:auctionId/report.csv`                                                                                                                                                  |
| Invitations   | `POST /api/invitations/preview`, `POST /api/invitations/accept`                                                                                                                                                             |

Every endpoint except health needs `Authorization: Bearer <Neon Auth JWT>`. Errors share one shape:
`{ "error": { "code", "message", "fields"?, "requestId" } }`.

## Auction presets

Presets live in `apps/api/presets/<id>/` as a `preset.json` (rules and franchises) and a
`players.csv`. The repository ships `sample-league`, with made-up teams and players. Private presets
go in `apps/api/presets/local/`, and their logos in `apps/web/public/presets/<id>/`; both folders are
git-ignored. A player photo is an `Image` column in `players.csv` (an https URL, or a file name
in `apps/web/public/presets/<id>/players/`), or simply a file in that folder named after the player,
such as `virat-kohli.jpg`, or after the player's `Ref`. Players without a photo get an initials
badge. A `sold.mp3` in the preset folder plays when a player is sold; without one, the room
synthesises its own fanfare.

## Scripts

| Command                 | Description                              |
| ----------------------- | ---------------------------------------- |
| `npm run dev`           | Start the web app and API with reload    |
| `npm run dev:auth`      | Run the offline Neon Auth stand-in       |
| `npm run build`         | Build all workspaces                     |
| `npm start`             | Run the built API                        |
| `npm run cluster`       | Run several API nodes behind Nginx       |
| `npm run cluster:smoke` | Check a running cluster through Nginx    |
| `npm run db:migrate`    | Apply database migrations                |
| `npm test`              | Run tests (needs PostgreSQL and Redis)   |
| `npm run check`         | Formatting, lint, types, tests and build |

## Project structure

```text
apps/
  api/        NestJS API, migrations and end-to-end tests
  web/        React client
packages/
  shared/     Validation schemas, roles and types used by both apps
deploy/
  nginx/      Load balancer configuration
scripts/      Local cluster runner and its smoke test
```
