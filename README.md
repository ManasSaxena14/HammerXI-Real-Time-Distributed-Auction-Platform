# HammerXI

Real-time cricket player auction platform built with TypeScript, React, NestJS, PostgreSQL and Redis.

[![CI](https://github.com/ManasSaxena14/HammerXI-Real-Time-Distributed-Cricket-Auction-Platform/actions/workflows/ci.yml/badge.svg)](https://github.com/ManasSaxena14/HammerXI-Real-Time-Distributed-Cricket-Auction-Platform/actions/workflows/ci.yml)

> In active development. Accounts, organisations and auction setup are in place; live bidding comes next.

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
- Double-entry purse ledger; PostgreSQL rejects any transaction whose legs do not sum to zero, and
  ledger rows can only be appended
- Optimistic concurrency on auction edits, row locks that serialise structural writes, keyset
  pagination over the pool, and a Redis cache-aside overview with generation-based invalidation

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

## Configuration

| Variable                | Required  | Default                 | Description                            |
| ----------------------- | --------- | ----------------------- | -------------------------------------- |
| `DATABASE_URL`          | Yes       |                         | PostgreSQL connection string           |
| `REDIS_URL`             | Yes       |                         | `redis://` or `rediss://` URL          |
| `NEON_AUTH_URL`         | Yes       |                         | Neon Auth URL; issues the API's tokens |
| `VITE_NEON_AUTH_URL`    | Web       |                         | The same URL, read by the web app      |
| `APP_ORIGIN`            | No        | `http://localhost:5173` | Origin of the web app                  |
| `EMAIL_TRANSPORT`       | No        | `log`                   | `log` or `smtp` (`smtp` in production) |
| `SMTP_URL`              | With smtp |                         | `smtp://` or `smtps://` URL            |
| `EMAIL_FROM`            | No        | `HammerXI <no-reply@…>` | Sender address                         |
| `REDIS_KEY_PREFIX`      | No        | `hx:`                   | Namespace for keys on a shared Redis   |
| `TRUST_PROXY`           | No        | `false`                 | Read client IPs from `X-Forwarded-For` |
| `HOST` / `PORT`         | No        | `127.0.0.1` / `4000`    | API address                            |
| `LOG_LEVEL`             | No        | `info`                  | Pino log level                         |
| `DEPENDENCY_TIMEOUT_MS` | No        | `2000`                  | Limit for database and Redis calls     |

The API refuses to start if the configuration is invalid or unsafe for production.

## API

| Area          | Endpoints                                                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health        | `GET /api/health/live`, `GET /api/health/ready`                                                                                                                           |
| Account       | `GET`/`PATCH /api/me`                                                                                                                                                     |
| Organisations | `GET`/`POST /api/orgs`, `GET`/`PATCH`/`DELETE /api/orgs/:id`, members, invitations, audit events                                                                          |
| Auctions      | `GET`/`POST /api/orgs/:id/auctions`, `GET`/`PATCH`/`DELETE …/auctions/:auctionId`, `POST …/status`, franchises, players, `POST …/players/import`, `GET …/auction-presets` |
| Invitations   | `POST /api/invitations/preview`, `POST /api/invitations/accept`                                                                                                           |

Every endpoint except health needs `Authorization: Bearer <Neon Auth JWT>`. Errors share one shape:
`{ "error": { "code", "message", "fields"?, "requestId" } }`.

## Auction presets

Presets live in `apps/api/presets/<id>/` as a `preset.json` (rules and franchises) and a
`players.csv`. The repository ships `sample-league`, with made-up teams and players. Private presets
go in `apps/api/presets/local/`, and their logos in `apps/web/public/presets/<id>/`; both folders are
git-ignored.

## Scripts

| Command              | Description                              |
| -------------------- | ---------------------------------------- |
| `npm run dev`        | Start the web app and API with reload    |
| `npm run dev:auth`   | Run the offline Neon Auth stand-in       |
| `npm run build`      | Build all workspaces                     |
| `npm start`          | Run the built API                        |
| `npm run db:migrate` | Apply database migrations                |
| `npm test`           | Run tests (needs PostgreSQL and Redis)   |
| `npm run check`      | Formatting, lint, types, tests and build |

## Project structure

```text
apps/
  api/        NestJS API, migrations and end-to-end tests
  web/        React client
packages/
  shared/     Validation schemas, roles and types used by both apps
```
