# 3. Talking to the Backtest Service

The strategy service is lazy in the best way: it doesn't do the hard maths itself.
When you ask it to "generate", it **phones a friend** — the backtest service — and
asks *it* to search for and rank strategies. This chapter is about that phone call.

The code lives in `src/strategy/backtest-client.service.ts`. A **client** here just
means "the little helper whose whole job is to call another service".

## Describing the answer first (TypeScript interfaces)

```ts
export interface GeneratedStrategy {
  label: string;
  spec: { entry: unknown; exit: unknown };
  train: Record<string, number>;
  test: Record<string, number>;
  beatsBuyHoldOutOfSample: boolean;
  predictScore: { score: number; grade: string; confidence: number; factors: Record<string, number> };
}
```

- **What:** an **interface** is a shape description — it tells TypeScript "an answer
  from backtest looks like *this*". It creates no code that runs; it's a promise we
  make to the compiler so it can catch our mistakes (like reading a field that
  doesn't exist).
- **Reading the fields:** `label` is the human name (`macd_cross + btc_up`); `spec`
  is the rule JSON; `train`/`test` are the metrics from the tune slice and the
  unseen slice; `beatsBuyHoldOutOfSample` is the honest thumbs-up; `predictScore`
  is the 0–100 score with its grade and confidence.
- **`Record<string, number>`** means "a box of number values labelled by text" — a
  flexible bag of metrics whose exact keys we don't need to pin down here.

## The call itself

```ts
async generate(symbol, timeframe, limit, extra = {}) {
  const baseUrl = this.config.get("BACKTEST_SERVICE_URL", "http://localhost:3006");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  try {
    const res = await fetch(`${baseUrl}/api/v1/backtests/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ symbol, timeframe, limit, ...extra }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`backtest service returned ${res.status}`);
    return (await res.json()) as GenerateResponse;
  } catch (error) {
    this.logger.error(`Generate failed: ${message}`);
    throw new ServiceUnavailableException(`Strategy generation failed: ${message}`);
  } finally {
    clearTimeout(timer);
  }
}
```

Let's walk through the important bits.

- **`baseUrl` from config.** We ask `ConfigService` for `BACKTEST_SERVICE_URL`. On
  your laptop that's `http://localhost:3006`; inside Docker it's
  `http://backtest:3006` (the container's name). Same code, different address —
  because we never hard-code it.
- **`AbortController` + `setTimeout(... 60_000)`.** This is a **timeout**. The
  generator can be slow (it backtests dozens of candidates). If backtest hangs, we
  don't want to wait forever, so after **60 seconds** we `abort()` the call. The
  `_` in `60_000` is just a comma for humans — it means 60000 milliseconds.
- **`fetch(...)`** — the built-in way to make an HTTP request. We send a **POST**
  (POST = "here's some data, please do something") with a JSON body describing what
  to generate.
- **`if (!res.ok)`** — `res.ok` is true only for success codes (200–299). Anything
  else (a 404 or 500) means the friend picked up but shouted an error, so we throw.
- **`try / catch / finally`** — `try` runs the risky call; `catch` runs if anything
  went wrong; `finally` **always** runs. We put `clearTimeout(timer)` in `finally`
  so we never leave a stray timer running, success or failure.
- **`ServiceUnavailableException`** — when the call fails we don't crash with a
  scary raw error. NestJS turns this into a tidy **503 Service Unavailable**
  response, which honestly describes the situation: "the thing I depend on isn't
  answering." We also `logger.error(...)` so developers can see why.

> **Why not let the raw error bubble up?** A raw network error would become a
> generic 500 and leak internal details. Translating it into a 503 with a clear
> message is kinder to whoever's calling us and safer (no internals leaked).

> **Was there a fancier option?** We could use a retry library, a circuit breaker,
> or a message queue. For V1 a single call with a timeout is the right amount of
> complexity — simple, predictable, easy to read. We can add resilience later if we
> measure that we need it.

Next: the brain that uses this client to save and rank —
[04-the-strategy-service-brain.md](04-the-strategy-service-brain.md).
