# 7. Glossary — Every Tricky Word

A quick dictionary for this service. If a word here is about backtesting itself
(Sharpe, drawdown, PredictScore, out-of-sample…), the **backtest service**
glossary explains it in more depth — this one focuses on the **library, versioning,
and plumbing** words.

- **API** — the set of "doors" (URLs) a program offers so others can ask it to do
  things. Ours live under `/api/v1/strategies/...`.

- **Archive (soft delete)** — hiding a strategy by flipping its status to
  `ARCHIVED` instead of deleting it. Reversible; keeps the history.

- **Clamp** — forcing a number to stay inside a range. `Math.min(Math.max(n,1),100)`
  keeps `n` between 1 and 100.

- **Client** — a helper whose job is to *call* another service. Our
  `BacktestClientService` calls the backtest service.

- **Clone** — copying a strategy into a fresh `DRAFT` so you can experiment without
  touching the original. Like "Save As".

- **Controller** — the file that defines the doors (routes) and hands each request
  to the brain (service). Holds no real logic.

- **Decimal** — an exact number type (e.g. `71.6`) used for scores, so comparisons
  and ranking are precise (unlike fuzzy floating-point).

- **Dependency Injection (DI)** — the app *hands* a class the helpers it needs
  instead of the class building them itself. Makes testing with fakes easy.

- **DTO (Data Transfer Object)** — a class describing the shape of incoming data,
  with validation decorators that reject bad input automatically.

- **East-west call** — one of *our* services calling another *inside* our private
  network (strategy → backtest), versus north-south (a person → us via the gateway).

- **Enum** — a fixed list of allowed values for a field. Our `StrategyStatus` is
  `DRAFT | TESTING | VALIDATED | ARCHIVED`.

- **fetch** — the built-in function for making an HTTP request to another service.

- **Grade** — the letter form of a PredictScore (`A+ … D`) for a quick glance.

- **Image (Docker)** — the sealed "lunchbox" containing the app + its needs, so it
  runs the same everywhere. A running image is a **container**.

- **Index (database)** — tabbed dividers that make searching a table fast. We index
  `(status, predictScore)` and `(symbol, timeframe)`.

- **JSON** — a simple text format for nested data. We store each strategy's
  `ruleSpec` and `riskParams` as JSON because that's exactly the shape the backtest
  engine uses.

- **Migration / `db push`** — turning the `schema.prisma` file into real database
  tables. `db push` is the quick dev way; `migrate deploy` is the production way.
  Run as a **separate deploy step**, not inside the running app container.

- **Module** — a NestJS box that groups related controllers and providers.

- **NotFoundException / ServiceUnavailableException** — NestJS helpers that turn a
  problem into the right HTTP reply (404 = not found, 503 = a service I depend on
  isn't answering).

- **Persist** — to save something to the database so it survives a restart. Our
  `generate` can skip persisting with `persist: false`.

- **PredictScore** — the single 0–100 quality score the backtest service computes;
  we store it and rank the library by it. (Full recipe: backtest service notes.)

- **Prisma** — our database translator: describe tables in `schema.prisma`, get safe
  TypeScript functions to read/write them.

- **Rankings / leaderboard** — the list of non-archived strategies sorted best
  PredictScore first.

- **Rule spec** — the JSON that describes a strategy's entry and exit conditions;
  what the backtest engine actually runs.

- **Schema (database)** — a labelled shelf inside one PostgreSQL database. This
  service uses the `strategy` schema so its tables don't mix with other services'.

- **Soft delete** — see *Archive*.

- **Status** — where a strategy is in its life: `DRAFT` (new), `TESTING`
  (promising — beat Buy & Hold out-of-sample), `VALIDATED` (a human confirmed it),
  `ARCHIVED` (retired).

- **Timeout / AbortController** — a self-imposed time limit on a call (60s here). If
  the other service hangs, we abort instead of waiting forever.

- **UUID** — a random, globally-unique id (e.g. `2c688127-…`) used instead of
  counting numbers 1, 2, 3.

- **Validation** — checking incoming data is safe and correct *at the door* (via
  DTOs) before any real work runs.

- **Version / versioning (S10.4)** — keeping a numbered history of a strategy's
  rules. Each change adds a new `StrategyVersion` (1, 2, 3…) instead of overwriting,
  so you can always see how a strategy evolved.

Back to the [README index](README.md).
