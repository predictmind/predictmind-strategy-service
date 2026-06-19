import { Controller, Get } from "@nestjs/common";

// Strategy generation, library and ranking
@Controller("strategy")
export class StrategyController {
  @Get()
  info(): { service: string; description: string } {
    return {
      service: "strategy",
      description: "Strategy generation, library and ranking",
    };
  }
}