# 📚 PredictMind Strategy Service — Learn It Like You're 10

This service is the platform's **coach and trophy cabinet** for trading ideas.

The backtest service is the *time machine* — it can invent strategies and prove
them against real past prices. But once it hands back a pile of winners, someone
has to **keep them, organise them, give each a new version when it changes, and
put the best ones on a leaderboard**. That "someone" is this service.

These notes are your textbook. Read them in order. Each one explains **what** the
code does, **how** to write it, **why** we did it this way, and what **other
options** existed (and why we picked this one).

> New to *server, API, database, Prisma, module, DTO, Docker*? The auth and market
> service notes teach those from scratch. This folder assumes you've met them and
> focuses on the **strategy library, versioning, and ranking**.

## What this service does

1. **Asks** the backtest service to generate + rank strategies (an "east-west"
   call — one service phoning another inside our private network).
2. **Saves** each finalist into the library as a `Strategy` with its first
   `StrategyVersion`.
3. **Serves** the library: list it, filter it, and show a **leaderboard** ranked
   by **PredictScore** (the single 0–100 quality score).
4. **Versions** a strategy (keep the history each time its rules change) and lets
   you **clone** or **archive** one.

```text
 backtest service            strategy service (port 3005)
 ┌──────────────┐  finalists ┌──────────────────────────────────────┐  saves ┌──────────┐
 │ POST /back-  │ ─────────▶ │ generate → persist → version → rank    │ ─────▶ │ Database │
 │ tests/generate│           └──────────────────────────────────────┘        │(strategy)│
 └──────────────┘                        │ serves                             └────┬─────┘
                                          ▼                                         │
   POST /strategies/generate · GET /strategies · GET /strategies/rankings ─────────┘
   GET /strategies/:id · POST /:id/versions · POST /:id/clone · POST /:id/archive
```

## Read in order

| # | File | What you'll learn |
| --- | --- | --- |
| 1 | [01-what-is-the-strategy-service.md](01-what-is-the-strategy-service.md) | Why a separate service, the "library" idea, and how it talks to backtest |
| 2 | [02-database-and-prisma.md](02-database-and-prisma.md) | The `Strategy` + `StrategyVersion` tables, the status enum, and why we store rules as JSON |
| 3 | [03-talking-to-the-backtest-service.md](03-talking-to-the-backtest-service.md) | The east-west client: `fetch`, timeouts, and failing safely |
| 4 | [04-the-strategy-service-brain.md](04-the-strategy-service-brain.md) | Generate+save, list, rankings, versioning, clone, archive — line by line |
| 5 | [05-controller-and-startup.md](05-controller-and-startup.md) | The routes, a sneaky route-order bug we avoided, DTO validation, and startup |
| 6 | [06-running-and-testing.md](06-running-and-testing.md) | Docker, applying the schema, and the real end-to-end test we ran |
| 7 | [07-glossary.md](07-glossary.md) | A dictionary of every tricky word |

Start with [01-what-is-the-strategy-service.md](01-what-is-the-strategy-service.md). 🚀
