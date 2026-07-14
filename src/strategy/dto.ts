import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  IsBoolean,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from "class-validator";

export class GenerateStrategyDto {
  @ApiProperty({ example: "BTC" })
  @IsString()
  symbol!: string;

  @ApiProperty({ example: "4h" })
  @IsString()
  timeframe!: string;

  @ApiPropertyOptional({ default: 1000 })
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(60)
  @Max(5000)
  limit?: number;

  @ApiPropertyOptional({ description: "How many finalists to keep", default: 5 })
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(20)
  topN?: number;

  @ApiPropertyOptional({ description: "Risk profile applied to every candidate" })
  @IsOptional()
  @IsObject()
  risk?: Record<string, number>;

  @ApiPropertyOptional({ description: "Persist the finalists to the library", default: true })
  @IsOptional()
  @IsBoolean()
  persist?: boolean;
}

export class CreateVersionDto {
  @ApiProperty({ description: "Rule spec { entry, exit }" })
  @IsObject()
  ruleSpec!: Record<string, unknown>;

  @ApiPropertyOptional({ description: "Risk params { stopLossPct, atrMult, ... }" })
  @IsOptional()
  @IsObject()
  riskParams?: Record<string, number>;
}

export class CloneStrategyDto {
  @ApiPropertyOptional({ description: "Name for the clone" })
  @IsOptional()
  @IsString()
  name?: string;
}
