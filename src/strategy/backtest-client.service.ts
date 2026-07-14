import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

/** One generated strategy as returned by the backtest service. */
export interface GeneratedStrategy {
  label: string;
  spec: { entry: unknown; exit: unknown };
  train: Record<string, number>;
  test: Record<string, number>;
  beatsBuyHoldOutOfSample: boolean;
  predictScore: { score: number; grade: string; confidence: number; factors: Record<string, number> };
}

export interface GenerateResponse {
  symbol: string;
  timeframe: string;
  evaluated: number;
  trainCandles: number;
  testCandles: number;
  strategies: GeneratedStrategy[];
}

/**
 * Calls the backtest service's generator (east-west). The heavy search/backtest
 * work lives there; this service stores and serves the results.
 */
@Injectable()
export class BacktestClientService {
  private readonly logger = new Logger(BacktestClientService.name);

  constructor(private readonly config: ConfigService) {}

  async generate(
    symbol: string,
    timeframe: string,
    limit: number,
    extra: Record<string, unknown> = {},
  ): Promise<GenerateResponse> {
    const baseUrl = this.config.get<string>(
      "BACKTEST_SERVICE_URL",
      "http://localhost:3006",
    );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60_000);
    try {
      const res = await fetch(`${baseUrl}/api/v1/backtests/generate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ symbol, timeframe, limit, ...extra }),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`backtest service returned ${res.status}`);
      }
      return (await res.json()) as GenerateResponse;
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      this.logger.error(`Generate failed: ${message}`);
      throw new ServiceUnavailableException(`Strategy generation failed: ${message}`);
    } finally {
      clearTimeout(timer);
    }
  }
}
