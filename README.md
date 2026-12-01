# HammerXI

Real-time cricket player auction platform built with TypeScript, React, NestJS, PostgreSQL and Redis.

[![CI](https://github.com/ManasSaxena14/HammerXI-Real-Time-Distributed-Cricket-Auction-Platform/actions/workflows/ci.yml/badge.svg)](https://github.com/ManasSaxena14/HammerXI-Real-Time-Distributed-Cricket-Auction-Platform/actions/workflows/ci.yml)

> In active development. The current release provides the application foundation: validated
> configuration, structured logging, database migrations, health checks and a status page.

## Tech stack

| Layer    | Technology                           |
| -------- | ------------------------------------ |
| Web      | React 19, Vite, Tailwind CSS         |
| API      | NestJS on Fastify, Zod, Pino         |
| Data     | PostgreSQL with Drizzle, Redis       |
| Quality  | TypeScript, ESLint, Prettier, Vitest |
| Delivery | GitHub Actions                       |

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

### Setup

```bash
npm ci
cp .env.example .env
createdb hammerxi
```

If your PostgreSQL server requires a password, add it to `DATABASE_URL` in `.env`.

```bash
npm run db:migrate
npm run dev
```

The web app runs at http://localhost:5173 and the API at http://127.0.0.1:4000.

## Configuration

| Variable                | Required | Default       | Description                         |
| ----------------------- | -------- | ------------- | ----------------------------------- |
| `DATABASE_URL`          | Yes      |               | PostgreSQL connection string        |
| `REDIS_URL`             | Yes      |               | `redis://` or `rediss://` URL       |
| `NODE_ENV`              | No       | `development` | `development`, `test`, `production` |
| `HOST`                  | No       | `127.0.0.1`   | Address the API listens on          |
| `PORT`                  | No       | `4000`        | API port                            |
| `LOG_LEVEL`             | No       | `info`        | Pino log level                      |
| `DEPENDENCY_TIMEOUT_MS` | No       | `2000`        | Limit for database and Redis calls  |

The API refuses to start if the configuration is invalid.

## API

| Endpoint                | Purpose                                                        |
| ----------------------- | -------------------------------------------------------------- |
| `GET /api/health/live`  | Liveness: the process is serving requests                      |
| `GET /api/health/ready` | Readiness: `200` when PostgreSQL and Redis respond, else `503` |

Every response carries an `x-request-id` header that matches the server logs.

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
  api/        NestJS API and database migrations
  web/        React client
packages/
  shared/     Schemas and types used by both apps
```
