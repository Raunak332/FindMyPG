import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination.util';
import { ADMIN_USER_LIST_SIZE } from '../../common/constants';

export class AdminUserListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ default: 'createdAt,desc' })
  @IsOptional()
  @IsString()
  sort?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  userId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page must be an integer' })
  @Min(0, { message: 'page must be non-negative' })
  declare page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'size must be an integer' })
  @Min(ADMIN_USER_LIST_SIZE.min)
  @Max(ADMIN_USER_LIST_SIZE.max)
  declare size?: number;
}
