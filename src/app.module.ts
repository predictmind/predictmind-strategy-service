import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { HealthController } from "./health/health.controller";
import { PrismaModule } from "./prisma/prisma.module";
import { StrategyModule } from "./strategy/strategy.module";

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), PrismaModule, StrategyModule],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
