# HammerXI

Real-time cricket player auction platform built with TypeScript, React, NestJS, PostgreSQL and Redis.

[![CI](https://github.com/ManasSaxena14/HammerXI-Real-Time-Distributed-Cricket-Auction-Platform/actions/workflows/ci.yml/badge.svg)](https://github.com/ManasSaxena14/HammerXI-Real-Time-Distributed-Cricket-Auction-Platform/actions/workflows/ci.yml)

> In active development. Accounts, organisations and roles are in place; live auctions come next.

## Features

**Accounts and sessions**

- Email sign-up with verification, sign-in, password reset and password change
- Google sign-in through OpenID Connect with PKCE, state and nonce
- Short-lived access tokens with rotating refresh tokens; a replayed refresh token ends the session
- Device list with remote sign-out; revocation takes effect on every server at once
- Registration cannot be used to discover accounts or to pre-claim someone else's email

**Organisations**

- Organisations with five roles: owner, organiser, auctioneer, team owner and viewer
- Email invitations, role changes, removal, leaving and ownership transfer
- Tenant isolation enforced in the API and again by PostgreSQL row-level security
- Audit log of membership and role changes

**Platform**

- Rate limiting with a Redis token bucket shared by all API instances
- Transactional email outbox with retries, backoff and safe concurrent workers
- Same-origin checks on every state-changing request, plus strict security headers
- Consistent JSON errors carrying a request ID that matches the server logs

## Tech stack

| Layer    | Technology                                                     |
| -------- | -------------------------------------------------------------- |
| Web      | React 19, React Router, TanStack Query, Tailwind CSS, Radix UI |
| API      | NestJS on Fastify, Zod, Pino, jose, Argon2id                   |
| Data     | PostgreSQL with Drizzle and row-level security, Redis          |
| Quality  | TypeScript, ESLint, Prettier, Vitest                           |
| Delivery | GitHub Actions                                                 |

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

In `.env`, set `DATABASE_URL` to use the `hammerxi` role and fill in `JWT_SECRET`
(`openssl rand -base64 48` generates one). Then:

```bash
npm run db:migrate
npm run dev
```

The web app runs at http://localhost:5173 and the API at http://127.0.0.1:4000. In development,
emails are printed to the API log, so verification and invitation links can be followed from there.

## Configuration

| Variable                | Required  | Default                 | Description                             |
| ----------------------- | --------- | ----------------------- | --------------------------------------- |
| `DATABASE_URL`          | Yes       |                         | PostgreSQL connection string            |
| `REDIS_URL`             | Yes       |                         | `redis://` or `rediss://` URL           |
| `JWT_SECRET`            | Yes       |                         | At least 32 characters                  |
| `APP_ORIGIN`            | No        | `http://localhost:5173` | Origin of the web app                   |
| `EMAIL_TRANSPORT`       | No        | `log`                   | `log` or `smtp` (`smtp` in production)  |
| `SMTP_URL`              | With smtp |                         | `smtp://` or `smtps://` URL             |
| `EMAIL_FROM`            | No        | `HammerXI <no-reply@…>` | Sender address                          |
| `GOOGLE_CLIENT_ID`      | No        |                         | Enables Google sign-in, with the secret |
| `GOOGLE_CLIENT_SECRET`  | No        |                         |                                         |
| `REDIS_KEY_PREFIX`      | No        | `hx:`                   | Namespace for keys on a shared Redis    |
| `TRUST_PROXY`           | No        | `false`                 | Read client IPs from `X-Forwarded-For`  |
| `HOST` / `PORT`         | No        | `127.0.0.1` / `4000`    | API address                             |
| `LOG_LEVEL`             | No        | `info`                  | Pino log level                          |
| `DEPENDENCY_TIMEOUT_MS` | No        | `2000`                  | Limit for database and Redis calls      |

The API refuses to start if the configuration is invalid or unsafe for production.

## API

| Area          | Endpoints                                                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health        | `GET /api/health/live`, `GET /api/health/ready`                                                                                                                   |
| Auth          | `POST /api/auth/register`, `verify-email`, `resend-verification`, `login`, `refresh`, `logout`, `forgot-password`, `reset-password`; `GET /api/auth/google/start` |
| Account       | `GET`/`PATCH /api/me`, `POST /api/me/password`, `GET`/`DELETE /api/me/sessions`                                                                                   |
| Organisations | `GET`/`POST /api/orgs`, `GET`/`PATCH`/`DELETE /api/orgs/:id`, members, invitations, audit events                                                                  |
| Invitations   | `POST /api/invitations/preview`, `POST /api/invitations/accept`                                                                                                   |

Errors share one shape: `{ "error": { "code", "message", "fields"?, "requestId" } }`.

## Scripts

| Command              | Description                              |
| -------------------- | ---------------------------------------- |
| `npm run dev`        | Start the web app and API with reload    |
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
