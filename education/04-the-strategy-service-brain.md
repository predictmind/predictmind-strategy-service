# 4. The Strategy Service Brain

This is the most important file: `src/strategy/strategy.service.ts`. It's the
**brain** that ties everything together — it calls the backtest client, saves
results with Prisma, and answers every "list / rank / version / clone / archive"
question. Let's go method by method.

The brain is handed its two helpers when it's built:

```ts
constructor(
  private readonly prisma: PrismaService,        // talks to the database
  private readonly backtest: BacktestClientService, // phones the backtest service
) {}
```

This is **dependency injection**: instead of the brain *making* its own helpers, the
app *hands* them in. That makes testing easy — in the tests we hand in fake helpers
(see [lesson 6](06-running-and-testing.md)).

## 1. `generate` — invent, then save

```ts
async generate(dto) {
  const result = await this.backtest.generate(dto.symbol, dto.timeframe, dto.limit ?? 1000, {
    topN: dto.topN, risk: dto.risk,
  });

  if (dto.persist === false) {
    return { symbol: dto.symbol, timeframe: dto.timeframe, saved: 0, candidates: result.strategies };
  }

  const saved = [];
  for (const s of result.strategies) {
    const status = s.beatsBuyHoldOutOfSample ? "TESTING" : "DRAFT";
    const strategy = await this.prisma.strategy.create({
      data: {
        name: s.label,
        symbol: dto.symbol.toUpperCase(),
        timeframe: dto.timeframe,
        status,
        predictScore: s.predictScore.score,
        grade: s.predictScore.grade,
        source: "generated",
        versions: {
          create: {
            versionNumber: 1,
            ruleSpec: s.spec,
            riskParams: dto.risk ?? {},
            predictScore: s.predictScore.score,
            grade: s.predictScore.grade,
            metrics: s.test,
          },
        },
      },
      include: { versions: true },
    });
    saved.push(strategy);
  }
  return { symbol: dto.symbol, timeframe: dto.timeframe, saved: saved.length, strategies: saved };
}
```

- **Step 1 — ask backtest.** `dto.limit ?? 1000` means "use the limit the caller
  gave, or 1000 if they gave none". (`??` = "use the left side unless it's
  missing".)
- **Step 2 — the `persist: false` escape hatch.** Sometimes you just want to *peek*
  at candidates without cluttering the library. If the caller sets `persist:false`,
  we return the candidates and save nothing (`saved: 0`). Handy for experimenting.
- **Step 3 — save each finalist.** We loop over the finalists and `create` a
  `Strategy` for each. Notice we create the **first version at the same time** with
  Prisma's **nested `create`** — one database call makes both the strategy row *and*
  its `versionNumber: 1` row. Cleaner and safer than two separate writes.
- **The status decision.** If the strategy **beat Buy & Hold out-of-sample**, it's
  promising, so we start it as `TESTING`; otherwise `DRAFT`. This is our
  **data-first** rule in action — a strategy only graduates past "draft" because the
  *numbers* earned it, not because someone liked it.
- **`symbol.toUpperCase()`** — we tidy `btc` → `BTC` so the library is consistent.
- **`include: { versions: true }`** — asks Prisma to send back the new strategy
  *with* its version attached, so the caller sees the whole thing in one reply.

## 2. `list` — the whole library

```ts
list(status?) {
  return this.prisma.strategy.findMany({
    where: status ? { status: status.toUpperCase() } : undefined,
    orderBy: [{ predictScore: "desc" }, { createdAt: "desc" }],
    take: 200,
  });
}
```

- **`where` is optional.** No `status` given → return everything. A `status` given →
  filter to just those (upper-cased so `validated` matches `VALIDATED`).
- **`orderBy`** — best score first, and for ties, newest first.
- **`take: 200`** — a safety cap so we never accidentally dump thousands of rows.

## 3. `rankings` — the leaderboard

```ts
rankings(limit = 20) {
  return this.prisma.strategy.findMany({
    where: { status: { not: "ARCHIVED" } },
    orderBy: { predictScore: "desc" },
    take: Math.min(Math.max(limit, 1), 100),
  });
}
```

- **`status: { not: "ARCHIVED" }`** — retired strategies don't belong on a
  leaderboard, so we hide them.
- **`Math.min(Math.max(limit, 1), 100)`** — a **clamp**. Read it inside-out:
  `Math.max(limit, 1)` forces at least 1; `Math.min(…, 100)` caps it at 100. So no
  matter what number the caller sends (0, -5, or 999999), we return between 1 and
  100 rows. This protects the database from a silly request.

## 4. `findOne` — one strategy + its history

```ts
async findOne(id) {
  const strategy = await this.prisma.strategy.findUnique({
    where: { id },
    include: { versions: { orderBy: { versionNumber: "asc" } } },
  });
  if (!strategy) throw new NotFoundException(`Strategy ${id} not found`);
  return strategy;
}
```

- Fetches one strategy **with all its versions**, oldest version first, so you can
  read its history top to bottom.
- If the id doesn't exist we throw **`NotFoundException`** → NestJS turns it into a
  clean **404**. We reuse this method everywhere we need "get it or 404", so the
  behaviour is consistent.

## 5. `addVersion` — the heart of versioning (S10.4)

```ts
async addVersion(id, dto) {
  await this.findOne(id); // 404 if the strategy doesn't exist
  const last = await this.prisma.strategyVersion.findFirst({
    where: { strategyId: id },
    orderBy: { versionNumber: "desc" },
    select: { versionNumber: true },
  });
  const versionNumber = (last?.versionNumber ?? 0) + 1;
  return this.prisma.strategyVersion.create({
    data: { strategyId: id, versionNumber, ruleSpec: dto.ruleSpec, riskParams: dto.riskParams ?? {} },
  });
}
```

- **Why keep old versions instead of overwriting?** Because a strategy *evolves*.
  If version 3 turns out worse than version 2, we can look back and see exactly what
  changed. Overwriting would erase that history — the same reason a word processor
  keeps an undo trail.
- **Finding the next number.** We fetch the **highest** existing `versionNumber`
  (`orderBy desc`, take the first) and add 1. `last?.versionNumber ?? 0` reads as
  "the last version's number, or 0 if there are none" — so the very first version is
  1.
- The unique rule from [lesson 2](02-database-and-prisma.md) guarantees we can never
  create two versions with the same number, even if two requests race.

## 6. `clone` — copy to experiment (S11.3)

```ts
async clone(id, name?) {
  const source = await this.findOne(id);
  const latest = source.versions[source.versions.length - 1];
  return this.prisma.strategy.create({
    data: {
      name: name ?? `${source.name} (copy)`,
      symbol: source.symbol,
      timeframe: source.timeframe,
      status: "DRAFT",
      predictScore: source.predictScore,
      grade: source.grade,
      source: "clone",
      versions: latest ? { create: { versionNumber: 1, ...copyOf(latest) } } : undefined,
    },
    include: { versions: true },
  });
}
```

- **Why clone?** So you can tinker with a promising strategy **without touching the
  original**. Like "Save As" on a document.
- The copy always starts as a fresh **`DRAFT`** with `source: "clone"`, and its
  history restarts at version 1 (copying the original's latest rules). It has to
  re-earn any higher status on its own merits.
- `name ?? "${source.name} (copy)"` — use the name you gave, or auto-name it
  `"… (copy)"`.

## 7. `archive` — retire it (S11.3)

```ts
async archive(id) {
  await this.findOne(id);
  return this.prisma.strategy.update({ where: { id }, data: { status: "ARCHIVED" } });
}
```

- **Why not `delete`?** Deleting throws away history for good. Archiving just flips
  the status so the strategy vanishes from the leaderboard but is still there if we
  ever want to look back. This is a **soft delete** — safer and reversible.

Next: the doors these methods hide behind —
[05-controller-and-startup.md](05-controller-and-startup.md).
