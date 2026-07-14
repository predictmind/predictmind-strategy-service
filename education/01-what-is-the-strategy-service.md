# 1. What is the Strategy Service?

Imagine a science fair. The **backtest service** is the lab where you run
experiments: you try lots of trading ideas against real past prices and find the
ones that actually worked. Great — but after the fair, where do the winning
projects go? You need a **shelf** to keep them on, a **label** on each so you know
how good it is, and a **notebook** that records every time you tweaked a project.

The **strategy service** is that shelf, label, and notebook. In grown-up words it
is the **strategy library**: it stores strategies, keeps a history of changes
(**versioning**), and shows the best ones on a **leaderboard**.

## Why a separate service at all?

We could have jammed all this into the backtest service. We didn't, for three
reasons:

1. **One job each.** The backtest service's job is *maths* — replay prices, measure
   results. The strategy service's job is *bookkeeping* — store, organise, rank.
   Keeping jobs separate makes each one smaller and easier to understand. This is
   the **microservices** idea: many small programs instead of one giant one.
2. **They change for different reasons.** We improve the *engine* often (new
   indicators, new signals). We improve the *library* rarely. Separate services can
   change and deploy on their own schedule.
3. **Different data.** The backtest service owns "runs and trades". This service
   owns "the saved library". Each keeps its own database schema so neither can mess
   up the other's tables.

> **Was there a simpler option?** Yes — store strategies in a JSON file on disk.
> That works for one laptop but breaks the moment two copies of the app run at
> once (they'd fight over the file) and gives us no fast searching or ranking. A
> database is the right tool once real people use the product.

## The "east-west" call

Our services talk in two directions:

- **North-south** = a *person's* browser talking to us through the gateway.
- **East-west** = one of *our* services quietly phoning another **inside** our
  private Docker network, with no person involved.

When you ask the strategy service to "generate", it makes an **east-west** call to
the backtest service:

```text
you ──▶ strategy service ──(east-west)──▶ backtest service ──▶ market service
                                                (does the heavy maths)
```

The strategy service doesn't re-do any maths. It asks backtest for finalists, then
**saves and ranks** them. Think of a talent-show host (strategy) who asks the
judges (backtest) for scores, then updates the leaderboard — the host never judges
the singing themselves.

## What you can do with it (the endpoints)

| You want to… | You call… |
| --- | --- |
| Invent + save new strategies | `POST /strategies/generate` |
| See the whole library | `GET /strategies` |
| See the leaderboard (best first) | `GET /strategies/rankings` |
| Look at one strategy + its history | `GET /strategies/:id` |
| Save a new version of a strategy | `POST /strategies/:id/versions` |
| Copy a strategy to experiment on | `POST /strategies/:id/clone` |
| Retire a strategy | `POST /strategies/:id/archive` |

Every path starts with `/api/v1/` (the version prefix — see
[lesson 5](05-controller-and-startup.md)). The service listens on **port 3005**.

Next: how we store all this — [02-database-and-prisma.md](02-database-and-prisma.md).
