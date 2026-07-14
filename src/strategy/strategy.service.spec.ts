import { StrategyService } from "./strategy.service";

// Lightweight fakes for the two dependencies (no DB / no network).
function makePrisma() {
  return {
    strategy: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: "new" }),
      update: jest.fn().mockResolvedValue({ id: "s1", status: "ARCHIVED" }),
    },
    strategyVersion: {
      findFirst: jest.fn().mockResolvedValue({ versionNumber: 2 }),
      create: jest.fn().mockResolvedValue({ id: "v3", versionNumber: 3 }),
    },
  };
}

const candidate = {
  label: "rsi_reversion(30/70)",
  spec: { entry: {}, exit: {} },
  train: {},
  test: { netProfitPct: 5 },
  beatsBuyHoldOutOfSample: true,
  predictScore: { score: 72, grade: "B", confidence: 50, factors: {} },
};

describe("StrategyService", () => {
  it("generate with persist:false returns candidates without saving", async () => {
    const prisma = makePrisma();
    const backtest = { generate: jest.fn().mockResolvedValue({ strategies: [candidate] }) };
    const svc = new StrategyService(prisma as never, backtest as never);

    const result = await svc.generate({ symbol: "BTC", timeframe: "4h", persist: false });
    expect(result.saved).toBe(0);
    expect(prisma.strategy.create).not.toHaveBeenCalled();
    expect(backtest.generate).toHaveBeenCalled();
  });

  it("generate persists each finalist as a strategy + version", async () => {
    const prisma = makePrisma();
    const backtest = { generate: jest.fn().mockResolvedValue({ strategies: [candidate, candidate] }) };
    const svc = new StrategyService(prisma as never, backtest as never);

    const result = await svc.generate({ symbol: "BTC", timeframe: "4h" });
    expect(result.saved).toBe(2);
    expect(prisma.strategy.create).toHaveBeenCalledTimes(2);
  });

  it("list filters by status when provided", async () => {
    const prisma = makePrisma();
    const svc = new StrategyService(prisma as never, {} as never);
    await svc.list("validated");
    expect(prisma.strategy.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "VALIDATED" } }),
    );
  });

  it("addVersion increments the version number", async () => {
    const prisma = makePrisma();
    prisma.strategy.findUnique.mockResolvedValue({ id: "s1", versions: [] });
    const svc = new StrategyService(prisma as never, {} as never);
    await svc.addVersion("s1", { ruleSpec: { entry: {}, exit: {} } });
    expect(prisma.strategyVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ versionNumber: 3 }) }),
    );
  });

  it("archive sets status to ARCHIVED", async () => {
    const prisma = makePrisma();
    prisma.strategy.findUnique.mockResolvedValue({ id: "s1", versions: [] });
    const svc = new StrategyService(prisma as never, {} as never);
    await svc.archive("s1");
    expect(prisma.strategy.update).toHaveBeenCalledWith({
      where: { id: "s1" },
      data: { status: "ARCHIVED" },
    });
  });
});
