import { Module } from "@nestjs/common";
import { HealthController } from "./health/health.controller";
import { StrategyController } from "./strategy/strategy.controller";

@Module({
  imports: [],
  controllers: [HealthController, StrategyController],
  providers: [],
})
export class AppModule {}