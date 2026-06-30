import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

export class PaginationQueryDto {
  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page must be an integer' })
  @Min(0, { message: 'page must be non-negative' })
  page?: number = 0;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'size must be an integer' })
  size?: number;
}

export function resolvePagination(
  page: number | undefined,
  size: number | undefined,
  sizeLimits: { min: number; max: number; default: number },
): { page: number; size: number; skip: number } {
  const resolvedPage = page !== undefined ? Number(page) : 0;
  const resolvedSize = size !== undefined ? Number(size) : sizeLimits.default;

  if (
    !Number.isInteger(resolvedPage) ||
    resolvedPage < 0 ||
    !Number.isInteger(resolvedSize) ||
    resolvedSize < sizeLimits.min ||
    resolvedSize > sizeLimits.max
  ) {
    return { page: resolvedPage, size: resolvedSize, skip: 0 };
  }

  return {
    page: resolvedPage,
    size: resolvedSize,
    skip: resolvedPage * resolvedSize,
  };
}

export function buildPageResponse<T>(
  content: T[],
  page: number,
  size: number,
  totalElements: number,
) {
  const totalPages =
    totalElements === 0 ? 0 : Math.ceil(totalElements / size);

  return {
    content,
    page,
    size,
    totalElements,
    totalPages,
  };
}
