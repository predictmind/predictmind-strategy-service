# predictmind-strategy-service

PredictMind **strategy** microservice — strategy generation, versioning, library and ranking.

Part of the PredictMind platform (microservices architecture). Product and
architecture documentation lives in the private
[`predictmind/app`](https://github.com/predictmind/app) repository. Beginner-friendly
walkthroughs are in [`education/`](education/README.md).

## What it does

Asks the [backtest service](https://github.com/predictmind/predictmind-backtest-service)
to generate and rank strategies (east-west call), then **persists** each finalist
as a `Strategy` with a first `StrategyVersion`, and **serves** the library:
listing, a PredictScore leaderboard, per-strategy version history, cloning, and
archiving.

## Tech stack

- NestJS + TypeScript
- Prisma → PostgreSQL (own `strategy` schema)
- Calls the backtest service via `BACKTEST_SERVICE_URL`
- Default port `3005` (overridable via `PORT`), routed by the gateway under `/api/v1/strategies`

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/v1/strategies/generate` | Generate, rank (PredictScore) and save strategies (`{ symbol, timeframe, limit?, topN?, risk?, persist? }`) |
| GET | `/api/v1/strategies` | List the library (optional `?status=`) |
| GET | `/api/v1/strategies/rankings` | Leaderboard by PredictScore, non-archived (optional `?limit=`) |
| GET | `/api/v1/strategies/:id` | Get a strategy with all its versions |
| POST | `/api/v1/strategies/:id/versions` | Add a new version (`{ ruleSpec, riskParams? }`) |
| POST | `/api/v1/strategies/:id/clone` | Clone a strategy into a new draft (`{ name? }`) |
| POST | `/api/v1/strategies/:id/archive` | Archive a strategy |
| GET | `/api/v1/health` | Health check |

Statuses: `DRAFT · TESTING · VALIDATED · ARCHIVED`.

## Getting started

```bash
cp .env.example .env          # set DATABASE_URL (schema=strategy) and BACKTEST_SERVICE_URL
npm install                   # also runs `prisma generate`
npm run prisma:migrate        # create tables (needs Postgres)
npm run start:dev
```

Interactive API docs (Swagger UI): `http://localhost:3005/api/docs`.

### Run with Docker (recommended)

The whole stack (this service + Postgres + siblings) runs via the compose file in
[`predictmind-infra`](https://github.com/predictmind/predictmind-infra):

```bash
docker compose up --build postgres market backtest strategy
```

Inside the compose network the service reaches the database at host `postgres` and
the backtest service at `http://backtest:3006`. On a fresh database, apply the
schema before first use (`prisma migrate deploy` / `prisma db push`) — run it as a
separate deploy step, not inside the running container.

## Quality & security

CI (lint + test + build), CodeQL code scanning, and Dependabot run on every push and PR.

## License

Proprietary — © PredictMind. All rights reserved.
