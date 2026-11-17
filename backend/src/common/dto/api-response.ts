import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/**
 * Explicit result wrapper for controllers that need a custom message or
 * pagination meta. Plain return values are wrapped with message "OK".
 */
export class ApiResult<T> {
  constructor(
    public readonly data: T,
    public readonly message = 'OK',
    public readonly meta?: Record<string, unknown> | PaginationMeta,
  ) {}

  static paginated<T>(items: T[], meta: PaginationMeta, message = 'OK'): ApiResult<T[]> {
    return new ApiResult(items, message, meta);
  }
}

export class PaginationMetaDto implements PaginationMeta {
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) limit!: number;
  @ApiProperty({ example: 135 }) total!: number;
  @ApiProperty({ example: 7 }) totalPages!: number;
}

export class ErrorBodyDto {
  @ApiProperty({ example: 'CAPACITY_EXCEEDED' }) code!: string;
  @ApiPropertyOptional({ description: 'Field errors or extra context', type: Object }) details?: unknown;
}

export class ErrorResponseDto {
  @ApiProperty({ example: false }) success!: boolean;
  @ApiProperty({ example: 'Not enough tickets left for Regular' }) message!: string;
  @ApiProperty({ type: ErrorBodyDto }) error!: ErrorBodyDto;
  @ApiProperty({ example: '6f1c2a0e-9a51-4c7e-9a7b-0f6b8f0b2d11' }) correlationId!: string;
}

export class MessageResponseDto {
  @ApiProperty({ example: true }) success!: boolean;
  @ApiProperty({ example: 'OK' }) message!: string;
  @ApiProperty({ type: Object, nullable: true, example: null }) data!: null;
}
