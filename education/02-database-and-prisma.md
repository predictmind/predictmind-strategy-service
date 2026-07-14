# 2. The Database and Prisma

A **database** is a giant, super-organised box of drawers where we keep
information so it survives even after the program stops. **Prisma** is our friendly
translator: we describe the drawers in a file called `schema.prisma`, and Prisma
builds the real database tables and gives our TypeScript code safe functions to
read and write them.

This service keeps its drawers in its **own schema** called `strategy`. A *schema*
here is like a labelled shelf inside the shared PostgreSQL cupboard — the auth,
market, backtest, news, and strategy services each get their own shelf so nobody
knocks over anyone else's cups.

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")   // e.g. ...?schema=strategy
}
```

- **What:** we read the database address from an **environment variable** named
  `DATABASE_URL` instead of typing it into the code.
- **Why:** the address (and password!) is different on your laptop, in Docker, and
  in the cloud. Secrets never belong in code. This is the "portable config"
  contract every PredictMind service follows.

## Two tables, one relationship

We store two kinds of thing: a **Strategy** (the idea) and its **StrategyVersions**
(each saved snapshot of that idea's rules). One strategy has *many* versions — like
a document that has many "Save" points in its history.

### The status enum

```prisma
enum StrategyStatus {
  DRAFT      // just made, not proven
  TESTING    // looks promising (beat Buy & Hold out-of-sample)
  VALIDATED  // a human confirmed it's good
  ARCHIVED   // retired, hidden from the leaderboard
}
```

- **What:** an **enum** is a short list of the *only* allowed words for a field.
- **Why:** it stops typos and nonsense. `status` can never accidentally become
  `"tsting"` or `"banana"` — the database itself refuses anything off the list.

### The Strategy table

```prisma
model Strategy {
  id           String         @id @default(uuid()) @db.Uuid
  userId       String?        @db.Uuid
  name         String
  symbol       String
  timeframe    String
  status       StrategyStatus @default(DRAFT)
  predictScore Decimal        @default(0) @db.Decimal(5, 1)
  grade        String         @default("D")
  source       String         @default("generated") // generated | manual | clone
  createdAt    DateTime       @default(now())
  updatedAt    DateTime       @updatedAt

  versions StrategyVersion[]

  @@index([status, predictScore])
  @@index([symbol, timeframe])
  @@map("strategies")
}
```

Line by line:

- **`id ... @default(uuid())`** — every strategy gets a random, unique name tag (a
  **UUID**, e.g. `2c688127-…`). Why not simple counting numbers (1, 2, 3)? Random
  IDs don't leak "how many strategies exist" and never clash if we ever merge
  databases.
- **`userId String?`** — the `?` means "optional / can be empty". A strategy the
  *system* generated has no owner yet; one a *person* built would carry their id.
- **`name`, `symbol`, `timeframe`** — human label, which coin (e.g. `BTC`), and
  which candle size (e.g. `4h`).
- **`predictScore Decimal @db.Decimal(5,1)`** — the 0–100 quality score, stored as
  an exact decimal with one digit after the dot (like `71.6`). Why `Decimal` and
  not a normal `Float`? Floats can get fuzzy (`0.1 + 0.2` isn't exactly `0.3` on a
  computer). For a number people compare and rank on, we want it exact.
- **`grade`** — the letter version of the score (`A+ … D`), handy for a quick glance.
- **`source`** — where it came from: `generated`, `manual`, or `clone`. Just a
  breadcrumb so we know a strategy's origin.
- **`createdAt` / `updatedAt`** — timestamps the database fills in automatically;
  `updatedAt` re-stamps itself every time the row changes.
- **`versions StrategyVersion[]`** — the link: "this strategy has a list of
  versions". This isn't a real column; it's Prisma's way of describing the
  relationship so we can fetch a strategy *with* its history in one go.
- **`@@index(...)`** — an **index** is like the tabbed dividers in a phone book: it
  makes searching fast. We add one for "leaderboard" queries (`status` +
  `predictScore`) and one for "find by coin/timeframe". Without indexes the
  database would read *every* row every time — fine for 10 rows, painful for a
  million.
- **`@@map("strategies")`** — store this under the table name `strategies` (plural),
  while our code calls the model `Strategy` (singular). Cosmetic but tidy.

### The StrategyVersion table

```prisma
model StrategyVersion {
  id            String   @id @default(uuid()) @db.Uuid
  strategyId    String   @db.Uuid
  strategy      Strategy @relation(fields: [strategyId], references: [id], onDelete: Cascade)
  versionNumber Int
  ruleSpec      Json // { entry: {...}, exit: {...} }
  riskParams    Json     @default("{}")
  predictScore  Decimal  @default(0) @db.Decimal(5, 1)
  grade         String   @default("D")
  metrics       Json     @default("{}") // out-of-sample metrics snapshot
  createdAt     DateTime @default(now())

  @@unique([strategyId, versionNumber])
  @@map("strategy_versions")
}
```

- **`strategyId` + `@relation(... onDelete: Cascade)`** — this points back to its
  parent strategy. **Cascade** means "if the parent strategy is deleted, delete its
  versions too" — no orphaned snapshots left lying around.
- **`versionNumber Int`** — 1, 2, 3… the save-point number.
- **`@@unique([strategyId, versionNumber])`** — a **rule** the database enforces:
  the *same* strategy can't have two "version 2"s. This quietly protects us from
  bugs that would try to create a duplicate.
- **`ruleSpec Json`** and **`riskParams Json`** — here's the interesting choice.

## Why store the rules as JSON?

The design doc first imagined separate columns: one for entry rules, one for exit,
one for stop-loss, one for take-profit, one for position size. We chose instead to
store the whole **rule spec** as a single **JSON** blob (`{ entry: {...}, exit:
{...} }`) plus a small `riskParams` JSON.

- **What is JSON?** A simple text way to write nested data — lists and
  labelled boxes — that both humans and computers can read.
- **Why JSON here?**
  1. **It already exists in that shape.** The backtest engine reads and writes rule
     specs as exactly this JSON. Storing it the same way means **zero translation**
     — what we save is what the engine runs. Fewer conversions = fewer bugs.
  2. **Flexibility.** When we invent a new kind of rule (a new indicator or signal),
     we don't have to add a new database column and migrate every row — the JSON
     just carries the extra field.
- **What's the downside (and why it's OK)?** You can't easily ask the database
  "find every strategy whose stop-loss is 3%" because that value lives *inside* the
  JSON. That's fine: we search by the things that *are* columns (status, score,
  symbol), and we read the rules only after we've picked a strategy.

- **`metrics Json`** — a frozen snapshot of how this version scored **out-of-sample**
  (net profit, drawdown, Sharpe…). We keep it on the version so the history shows
  not just *what the rules were* but *how well they did* at the time.

## How these tables get created

Prisma turns this file into real tables. For quick local work we run
`prisma db push` (and `prisma migrate deploy` for production). **Important:** the
tables must exist **before** the service tries to use them — more on that ordering
in [lesson 6](06-running-and-testing.md).

Next: how we actually phone the backtest service —
[03-talking-to-the-backtest-service.md](03-talking-to-the-backtest-service.md).
