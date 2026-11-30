import { IsOptional, IsInt, Min, IsString, IsEnum, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { FilterOperator, FilterRule, PageQuery } from '@/src/shared/domain/pagination';

export class FilterRuleDto implements FilterRule {
  @IsString()
  field: string;

  @IsEnum(FilterOperator)
  operator: FilterOperator;

  @IsOptional()
  value?: unknown;
}

export class QueryDto implements PageQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;

  @IsOptional()
  @IsString()
  sortField?: string;

  @IsOptional()
  @IsEnum(['ASC', 'DESC'])
  order?: 'ASC' | 'DESC';

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FilterRuleDto)
  filters?: FilterRuleDto[];
}
