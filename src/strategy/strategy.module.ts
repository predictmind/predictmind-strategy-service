import { Module } from "@nestjs/common";
import { BacktestClientService } from "./backtest-client.service";
import { StrategyController } from "./strategy.controller";
import { StrategyService } from "./strategy.service";

@Module({
  controllers: [StrategyController],
  providers: [StrategyService, BacktestClientService],
})
export class StrategyModule {}
