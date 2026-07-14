# 6. Running and Testing It

Code that never runs is just a story. This chapter shows how we package the
service in **Docker**, the exact order that makes it work, the real end-to-end
test we ran, and the little unit tests that guard the brain.

## Docker in one breath

**Docker** puts our app and everything it needs into a sealed lunchbox (an
**image**) that runs the same on any computer. Our `Dockerfile` uses **two stages**:

```dockerfile
FROM node:20-alpine AS builder      # 1. big kitchen: install everything, build
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm install
COPY . .
RUN npm run build

FROM node:20-alpine AS runner       # 2. small lunchbox: only what's needed to run
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm install --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/dist ./dist
EXPOSE 3005
USER node
CMD ["node", "dist/main.js"]
```

- **Why two stages?** The **builder** has all the heavy tools (compilers, dev
  packages) to turn our TypeScript into plain JavaScript. The **runner** copies only
  the finished result (`dist`) and the production packages. The lunchbox we ship
  stays small and has less to attack.
- **`COPY prisma ./prisma`** — the runner needs the schema so the Prisma client
  works. We also copy the already-generated client from the builder
  (`node_modules/.prisma`) and use `--ignore-scripts` so we don't try to regenerate
  it in the runner.
- **`EXPOSE 3005`** — documents the port. Matches `main.ts` and the compose file.
- **`USER node`** — run as a normal, non-root user, not the all-powerful `root`. If
  someone ever broke into the container, they'd have far less power. Every
  PredictMind service follows this same standard.

> **A gotcha this non-root choice causes.** Because the container runs as `node`,
> it *can't* download Prisma's migration engine at runtime (it may not have write
> access to `node_modules`). That's fine — we don't run migrations inside a running
> container. Migrations/schema are a **separate deploy step** (the comment at the
> bottom of the Dockerfile says so). See the ordering below.

## The order that matters

You **cannot** start the service against an empty database and expect it to work.
The tables must exist first. The correct order is:

1. **Bring up the database** (PostgreSQL container).
2. **Apply the schema** to the `strategy` schema:
   `npx prisma db push` (dev) or `prisma migrate deploy` (production).
3. **Bring up the market + backtest services** (this service phones them).
4. **Then** start the strategy service.

Inside the Docker network, addresses are **service names**, not `localhost`:
- the strategy service reaches backtest at **`http://backtest:3006`**
  (`BACKTEST_SERVICE_URL`), and the database at host **`postgres`**.

> **Update — how we actually applied the schema (and why).** We first tried
> `docker exec … npx prisma db push` *inside* the running container. It failed with
> "Can't write to /app/node_modules/@prisma/engines" — exactly the non-root gotcha
> above: `db push` wants to fetch the migration engine and the `node` user can't
> write it. The right fix is to treat schema changes as a **deploy step run from
> outside the container**, against the database's exposed port
> (`localhost:5432`). We ran it from the service folder with the `strategy` schema
> URL, and it created the `strategies` and `strategy_versions` tables. Lesson: don't
> force `root` inside the app container just to migrate — run migrations as their
> own step, like production does.

## The real end-to-end test ✅

With postgres + market + backtest + strategy all up, we exercised every route on
`http://localhost:3005/api/v1` (BTC, 4h candles):

| Route | Result |
| --- | --- |
| `POST /strategies/generate` (limit 1000, topN 5) | Called backtest, **saved 5** finalists, each with version 1 |
| `GET /strategies/rankings?limit=3` | Leaderboard, best first: `macd_cross + btc_up` **71.6 (B, TESTING)** ▶ `ema_cross(9/21) + btc_up` 60.3 (C) ▶ `macd_cross` 58.8 (D) |
| `GET /strategies?status=TESTING` | Only the one promising strategy (the rest were DRAFT) |
| `POST /strategies/:id/versions` | Added **version 2** to the top strategy |
| `GET /strategies/:id` | Returned the strategy with **2 versions** |
| `POST /strategies/:id/clone` | New **DRAFT**, `source: "clone"`, restarted at version 1 |
| `POST /strategies/:id/archive` | Clone's status flipped to **ARCHIVED** (and it left the leaderboard) |

The top strategy started life as `TESTING` (not `DRAFT`) purely because it **beat
Buy & Hold out-of-sample** — the data-first rule from
[lesson 4](04-the-strategy-service-brain.md) at work.

## The unit tests (no database, no network)

`src/strategy/strategy.service.spec.ts` tests the brain in isolation by handing it
**fake** helpers — a pretend Prisma and a pretend backtest client:

```ts
const prisma = makePrisma();          // fake: jest.fn() for each method
const backtest = { generate: jest.fn().mockResolvedValue({ strategies: [candidate] }) };
const svc = new StrategyService(prisma, backtest);
```

- **Why fakes?** Real databases and network calls are slow and flaky. Fakes make the
  tests **fast and reliable**, and let us check exactly *what the brain did* — e.g.
  "did it call `strategy.create` twice for two finalists?" This is possible only
  because of dependency injection ([lesson 4](04-the-strategy-service-brain.md)).
- The five tests confirm: `persist:false` saves nothing, two finalists create two
  strategies, `list` upper-cases the status filter, `addVersion` increments to the
  next number, and `archive` sets `ARCHIVED`.

Run them with `npm test` (in CI, in a clean runner — not on your machine's global
setup). In our workflow the Docker image builds compile the code, and CI runs
lint + tests, so we never rely on a hand-installed setup to prove it works.

Next: the [glossary](07-glossary.md) for any word that tripped you up.
