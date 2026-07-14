# 5. The Controller, DTOs, and Startup

The brain from [lesson 4](04-the-strategy-service-brain.md) knows *how* to do
things. The **controller** is the set of **doors** people knock on to ask for them.
It's in `src/strategy/strategy.controller.ts`.

## What a controller does

```ts
@ApiTags("strategies")
@Controller("strategies")
export class StrategyController {
  constructor(private readonly strategies: StrategyService) {}
  ...
}
```

- **`@Controller("strategies")`** — every door in here lives under
  `/strategies`. Combined with the global `api/v1` prefix (below), the full address
  is `/api/v1/strategies/...`.
- **`@ApiTags`** — just groups these routes together nicely in the Swagger docs
  page.
- The controller holds **no logic**. Each door simply calls the matching brain
  method and returns the result. That's on purpose: doors should be thin, so the
  real work stays in one place (easy to test, easy to reuse).

Two example doors:

```ts
@Post("generate")
@HttpCode(HttpStatus.OK)
generate(@Body() dto: GenerateStrategyDto) {
  return this.strategies.generate(dto);
}

@Get()
list(@Query("status") status?: string) {
  return this.strategies.list(status);
}
```

- **`@Post` / `@Get`** — which knock (HTTP method) opens this door.
- **`@Body()`** grabs the JSON someone sent; **`@Query("status")`** grabs
  `?status=…` from the address bar.
- **`@HttpCode(HttpStatus.OK)`** — a POST normally replies "201 Created". Our
  `generate` and `clone` and `archive` aren't always *creating*, so we tell it to
  reply a plain **200 OK** instead. A small politeness so the status code matches
  reality.

## The sneaky route-order bug we avoided ⚠️

Look at the order of these three:

```ts
@Get("rankings")            // 1. specific word
rankings(...) { ... }

@Get(":id")                 // 2. wildcard "any id"
findOne(@Param("id") id) { ... }
```

- **`:id`** is a **wildcard** — it matches *any* word after `/strategies/`. So
  `/strategies/rankings` could be misread as "find the strategy whose id is the word
  `rankings`"!
- **The fix:** register the **specific** route (`rankings`) **before** the wildcard
  (`:id`). NestJS checks routes top to bottom, so the exact match wins first. If we
  had them the other way round, `GET /strategies/rankings` would crash trying to
  look up a strategy called "rankings".
- **Why write it down?** Because it's an easy trap. A future editor might
  alphabetise the methods and reintroduce the bug — this note is the warning sign.

The rest of the doors follow the table in
[lesson 1](01-what-is-the-strategy-service.md): `:id/versions`, `:id/clone`,
`:id/archive`.

## DTOs — checking the mail before we open it

A **DTO** (Data Transfer Object) describes the shape of data someone sends us, and
`class-validator` decorators make NestJS **reject bad data automatically** before
it ever reaches the brain. From `src/strategy/dto.ts`:

```ts
export class GenerateStrategyDto {
  @IsString() symbol!: string;
  @IsString() timeframe!: string;

  @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(60) @Max(5000)
  limit?: number;

  @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1) @Max(20)
  topN?: number;

  @IsOptional() @IsObject() risk?: Record<string, number>;
  @IsOptional() @IsBoolean() persist?: boolean;
}
```

- **`@IsString()`, `@IsInt()`, `@IsObject()`** — "this field must be text / a whole
  number / a box of values". If it isn't, NestJS replies **400 Bad Request** with a
  clear message and the brain never runs.
- **`@Min(60) @Max(5000)`** — sensible fences. Fewer than 60 candles is too little
  history to trust; more than 5000 is a needlessly huge request.
- **`@IsOptional()`** — this field may be missing (it has a default in the brain).
- **`@Transform(… Number(value))`** — if the value arrives as text (`"500"`), turn
  it into a real number first, *then* check it's an integer. This makes the API
  forgiving about query strings, which are always text.

> **Why validate at the door?** So bad or malicious input is stopped at the
> entrance, not deep inside our logic. It's the bouncer checking tickets before the
> concert, not halfway through the show.

## Turning the service on — `main.ts`

```ts
const app = await NestFactory.create(AppModule);
app.setGlobalPrefix("api/v1");
app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
// ...swagger set up at api/docs...
const port = process.env.PORT ?? 3005;
await app.listen(port);
```

- **`setGlobalPrefix("api/v1")`** — sticks `api/v1` in front of every route, so we
  can release an `api/v2` later without breaking old callers.
- **`ValidationPipe({ whitelist: true, transform: true })`** — turns the DTO
  decorators on for the whole app. **`whitelist`** silently strips any extra fields
  a caller sneaks in (only declared fields survive). **`transform`** makes those
  `@Transform` conversions and gives us real DTO objects.
- **Swagger at `api/docs`** — auto-generated, clickable documentation of every
  route, so you can test the service in a browser (see
  [lesson 6](06-running-and-testing.md)).
- **`process.env.PORT ?? 3005`** — listen on the port from the environment, or 3005
  by default. Every PredictMind service reads its port this way so Docker can wire
  them together.

## How the pieces are wired (modules)

NestJS groups related code into **modules**. `StrategyModule` declares the
controller and its two providers:

```ts
@Module({
  controllers: [StrategyController],
  providers: [StrategyService, BacktestClientService],
})
export class StrategyModule {}
```

And `AppModule` pulls everything together — global config, the (global) Prisma
module so any service can reach the database, the strategy feature, and a tiny
`HealthController` at `/api/v1/health` that just answers "I'm ok" so Docker can
check the service is alive.

Next: running it for real — [06-running-and-testing.md](06-running-and-testing.md).
