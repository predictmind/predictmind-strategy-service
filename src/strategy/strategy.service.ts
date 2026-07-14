import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, StrategyStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { BacktestClientService } from "./backtest-client.service";
import { CreateVersionDto, GenerateStrategyDto } from "./dto";

@Injectable()
export class StrategyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly backtest: BacktestClientService,
  ) {}

  /**
   * Ask the backtest service to generate + rank strategies, then persist each
   * finalist as a Strategy with its first version. Returns the saved strategies.
   */
  async generate(dto: GenerateStrategyDto) {
    const result = await this.backtest.generate(dto.symbol, dto.timeframe, dto.limit ?? 1000, {
      topN: dto.topN,
      risk: dto.risk,
    });

    if (dto.persist === false) {
      return { symbol: dto.symbol, timeframe: dto.timeframe, saved: 0, candidates: result.strategies };
    }

    const saved = [];
    for (const s of result.strategies) {
      const status: StrategyStatus = s.beatsBuyHoldOutOfSample ? "TESTING" : "DRAFT";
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
              ruleSpec: s.spec as unknown as Prisma.InputJsonValue,
              riskParams: (dto.risk ?? {}) as Prisma.InputJsonValue,
              predictScore: s.predictScore.score,
              grade: s.predictScore.grade,
              metrics: s.test as unknown as Prisma.InputJsonValue,
            },
          },
        },
        include: { versions: true },
      });
      saved.push(strategy);
    }
    return { symbol: dto.symbol, timeframe: dto.timeframe, saved: saved.length, strategies: saved };
  }

  /** The strategy library, newest-scored first. Optionally filter by status. */
  list(status?: string) {
    return this.prisma.strategy.findMany({
      where: status ? { status: status.toUpperCase() as StrategyStatus } : undefined,
      orderBy: [{ predictScore: "desc" }, { createdAt: "desc" }],
      take: 200,
    });
  }

  /** Ranked leaderboard: non-archived strategies, best PredictScore first. */
  rankings(limit = 20) {
    return this.prisma.strategy.findMany({
      where: { status: { not: "ARCHIVED" } },
      orderBy: { predictScore: "desc" },
      take: Math.min(Math.max(limit, 1), 100),
    });
  }

  async findOne(id: string) {
    const strategy = await this.prisma.strategy.findUnique({
      where: { id },
      include: { versions: { orderBy: { versionNumber: "asc" } } },
    });
    if (!strategy) throw new NotFoundException(`Strategy ${id} not found`);
    return strategy;
  }

  /** Add a new version to a strategy (S10.4 versioning). */
  async addVersion(id: string, dto: CreateVersionDto) {
    await this.findOne(id);
    const last = await this.prisma.strategyVersion.findFirst({
      where: { strategyId: id },
      orderBy: { versionNumber: "desc" },
      select: { versionNumber: true },
    });
    const versionNumber = (last?.versionNumber ?? 0) + 1;
    return this.prisma.strategyVersion.create({
      data: {
        strategyId: id,
        versionNumber,
        ruleSpec: dto.ruleSpec as Prisma.InputJsonValue,
        riskParams: (dto.riskParams ?? {}) as Prisma.InputJsonValue,
      },
    });
  }

  /** Clone a strategy (and its latest version) into a new DRAFT (S11.3). */
  async clone(id: string, name?: string) {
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
        versions: latest
          ? {
              create: {
                versionNumber: 1,
                ruleSpec: latest.ruleSpec as Prisma.InputJsonValue,
                riskParams: latest.riskParams as Prisma.InputJsonValue,
                predictScore: latest.predictScore,
                grade: latest.grade,
                metrics: latest.metrics as Prisma.InputJsonValue,
              },
            }
          : undefined,
      },
      include: { versions: true },
    });
  }

  /** Archive a strategy (S11.3). */
  async archive(id: string) {
    await this.findOne(id);
    return this.prisma.strategy.update({ where: { id }, data: { status: "ARCHIVED" } });
  }
}
