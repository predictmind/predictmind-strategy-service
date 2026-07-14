import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { CloneStrategyDto, CreateVersionDto, GenerateStrategyDto } from "./dto";
import { StrategyService } from "./strategy.service";

@ApiTags("strategies")
@Controller("strategies")
export class StrategyController {
  constructor(private readonly strategies: StrategyService) {}

  @Post("generate")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Generate, rank (PredictScore) and save strategies to the library" })
  generate(@Body() dto: GenerateStrategyDto) {
    return this.strategies.generate(dto);
  }

  @Get()
  @ApiOperation({ summary: "List the strategy library (optionally by status)" })
  list(@Query("status") status?: string) {
    return this.strategies.list(status);
  }

  // Registered before ":id" so "rankings" isn't treated as an id.
  @Get("rankings")
  @ApiOperation({ summary: "Ranked leaderboard by PredictScore (non-archived)" })
  rankings(@Query("limit") limit?: string) {
    return this.strategies.rankings(limit ? Number(limit) : 20);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a strategy and all its versions" })
  findOne(@Param("id") id: string) {
    return this.strategies.findOne(id);
  }

  @Post(":id/versions")
  @ApiOperation({ summary: "Add a new version to a strategy (versioning)" })
  addVersion(@Param("id") id: string, @Body() dto: CreateVersionDto) {
    return this.strategies.addVersion(id, dto);
  }

  @Post(":id/clone")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Clone a strategy into a new draft" })
  clone(@Param("id") id: string, @Body() dto: CloneStrategyDto) {
    return this.strategies.clone(id, dto.name);
  }

  @Post(":id/archive")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Archive a strategy" })
  archive(@Param("id") id: string) {
    return this.strategies.archive(id);
  }
}
