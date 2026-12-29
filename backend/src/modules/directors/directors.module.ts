import { Body, Controller, Get, Global, HttpCode, HttpStatus, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDate, IsEmail, IsIn, IsInt, IsMongoId, IsOptional, IsString, Length, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { ATTRIBUTION_EVENTS, AttributionEvent, DIRECTOR_CODE_PURPOSES, DirectorCodePurpose } from './directors.schemas';
import { DirectorsService } from './directors.service';

const toBool = ({ value }: { value: unknown }) => (value === undefined ? undefined : value === true || value === 'true');

export class ValidateDirectorCodeDto {
  @ApiProperty({ example: 'ADE-2027' }) @IsString() @Length(3, 32) code!: string;
  @ApiProperty({ enum: ['signup', 'checkout'] }) @IsIn(['signup', 'checkout']) context!: 'signup' | 'checkout';
  @ApiPropertyOptional({ description: 'Checkout preview: uses the event fee bearer' }) @IsOptional() @IsMongoId() eventId?: string;
  @ApiPropertyOptional({ description: 'Checkout preview: ticket subtotal in kobo' }) @IsOptional() @IsInt() @Min(0) @Max(100_000_000_000) subtotalMinor?: number;
  @ApiPropertyOptional({ example: 'NGN' }) @IsOptional() @IsString() @MaxLength(3) currency?: string;
}

export class CreateDirectorDto {
  @ApiProperty() @IsString() @Length(2, 120) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiPropertyOptional({ description: "The director's own Slotty user id" }) @IsOptional() @IsMongoId() userId?: string;
}

export class UpdateDirectorDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 120) name?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsEmail() email?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(20) phone?: string | null;
  @ApiPropertyOptional({ description: 'false pauses all their codes and frees one of the 5 slots' }) @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateDirectorCodeDto {
  @ApiProperty() @IsMongoId() directorId!: string;
  @ApiProperty({ example: 'ADE-2027', description: '3-32 letters, digits, - or _ (stored upper case)' }) @IsString() @Length(3, 32) code!: string;
  @ApiProperty({ enum: DIRECTOR_CODE_PURPOSES }) @IsIn(DIRECTOR_CODE_PURPOSES) purpose!: DirectorCodePurpose;
  @ApiPropertyOptional({ default: false, description: 'Codes start paused unless set; use /activate' }) @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional({ description: 'Default: now' }) @IsOptional() @Type(() => Date) @IsDate() startsAt?: Date;
  @ApiPropertyOptional({ nullable: true, description: 'Null: never expires' }) @IsOptional() @ValidateIf((_o, v) => v !== null) @Type(() => Date) @IsDate() expiresAt?: Date | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1) maxUses?: number | null;
  @ApiPropertyOptional({ default: 500 }) @IsOptional() @IsInt() @Min(0) @Max(5000) standardFeeBps?: number;
  @ApiPropertyOptional({ default: 300 }) @IsOptional() @IsInt() @Min(0) @Max(5000) discountedFeeBps?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) label?: string;
}

export class UpdateDirectorCodeDto {
  @ApiPropertyOptional({ description: 'Only while the code has never been used' }) @IsOptional() @IsString() @Length(3, 32) code?: string;
  @ApiPropertyOptional({ enum: DIRECTOR_CODE_PURPOSES }) @IsOptional() @IsIn(DIRECTOR_CODE_PURPOSES) purpose?: DirectorCodePurpose;
  @ApiPropertyOptional() @IsOptional() @Type(() => Date) @IsDate() startsAt?: Date;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @Type(() => Date) @IsDate() expiresAt?: Date | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1) maxUses?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(5000) standardFeeBps?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(5000) discountedFeeBps?: number;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(200) label?: string | null;
}

export class DirectorCodeNoteDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class DirectorCodeQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsMongoId() directorId?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(toBool) @IsBoolean() isActive?: boolean;
}

export class AttributionQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsMongoId() directorId?: string;
  @ApiPropertyOptional({ enum: ATTRIBUTION_EVENTS }) @IsOptional() @IsIn(ATTRIBUTION_EVENTS) eventType?: AttributionEvent;
}

export class AdminNotificationQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @Transform(toBool) @IsBoolean() unread?: boolean;
}

@ApiTags('Director codes')
@Controller('director-codes')
export class DirectorCodesController {
  constructor(private readonly directors: DirectorsService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Check a director code (preview)',
    description:
      'Always 200: { valid: false, reason, message } for unusable codes. For checkout, returns the fee preview. Signup and checkout re-check the code server-side; this preview is never trusted.',
  })
  validate(@Body() dto: ValidateDirectorCodeDto) {
    return this.directors.validate(dto);
  }
}

@ApiTags('Admin - Directors')
@Controller('admin')
export class AdminDirectorsController {
  constructor(private readonly directors: DirectorsService) {}

  @AdminPermissions(Permission.DirectorsManage)
  @Get('directors')
  @ApiOperation({ summary: 'Directors (max 5 active) with code counts and attribution totals' })
  listDirectors() {
    return this.directors.listDirectors();
  }

  @AdminPermissions(Permission.DirectorsManage)
  @Post('directors')
  @ApiOperation({ summary: 'Add a director (max 5 active)' })
  async createDirector(@CurrentUser() user: AuthUser, @Body() dto: CreateDirectorDto) {
    const d = await this.directors.createDirector(dto, user.id);
    return { id: d.id as string, name: d.name, email: d.email ?? null, phone: d.phone ?? null, isActive: d.isActive };
  }

  @AdminPermissions(Permission.DirectorsManage)
  @Patch('directors/:id')
  @ApiOperation({ summary: 'Edit or deactivate a director (deactivating pauses their codes)' })
  async updateDirector(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateDirectorDto) {
    const d = await this.directors.updateDirector(id, dto, user.id);
    return { id: d.id as string, name: d.name, email: d.email ?? null, phone: d.phone ?? null, isActive: d.isActive };
  }

  @AdminPermissions(Permission.DirectorsManage)
  @Get('director-codes')
  @ApiOperation({ summary: 'Director codes', description: 'status: LIVE, SCHEDULED, PAUSED, EXPIRED or EXHAUSTED' })
  listCodes(@Query() query: DirectorCodeQueryDto) {
    return this.directors.listCodes(query);
  }

  @AdminPermissions(Permission.DirectorsManage)
  @Get('director-codes/attributions')
  @ApiOperation({ summary: 'Who each director brought in, and checkout fee savings' })
  async attributions(@Query() query: AttributionQueryDto) {
    const { items, total } = await this.directors.listAttributions(query, query.skip, query.limit);
    return ApiResult.paginated(items, buildPaginationMeta(query.page, query.limit, total));
  }

  @AdminPermissions(Permission.DirectorsManage)
  @Post('director-codes')
  @ApiOperation({ summary: 'Create (and optionally schedule) a director code' })
  createCode(@CurrentUser() user: AuthUser, @Body() dto: CreateDirectorCodeDto) {
    return this.directors.createCode(dto, user.id);
  }

  @AdminPermissions(Permission.DirectorsManage)
  @Patch('director-codes/:id')
  @ApiOperation({ summary: 'Edit a director code' })
  updateCode(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateDirectorCodeDto) {
    return this.directors.updateCode(id, dto, user.id);
  }

  @AdminPermissions(Permission.DirectorsManage)
  @Post('director-codes/:id/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Activate a director code (new uses allowed within its window)' })
  activate(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: DirectorCodeNoteDto) {
    return this.directors.setActive(id, true, user.id, dto.note);
  }

  @AdminPermissions(Permission.DirectorsManage)
  @Post('director-codes/:id/deactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pause a director code: no new uses from now; past attributions stay' })
  deactivate(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: DirectorCodeNoteDto) {
    return this.directors.setActive(id, false, user.id, dto.note);
  }

  @AdminPermissions(Permission.DashboardRead)
  @Get('notifications')
  @ApiOperation({ summary: 'Admin notifications (e.g. director attributions), newest first' })
  async notifications(@Query() query: AdminNotificationQueryDto) {
    const { items, total, unread } = await this.directors.listNotifications(!!query.unread, query.skip, query.limit);
    return ApiResult.paginated(items, { ...buildPaginationMeta(query.page, query.limit, total), unread } as ReturnType<typeof buildPaginationMeta>);
  }

  @AdminPermissions(Permission.DashboardRead)
  @Post('notifications/:id/read')
  @HttpCode(HttpStatus.OK)
  @ApiEnvelope(null)
  async markRead(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string): Promise<ApiResult<null>> {
    await this.directors.markNotificationRead(id, user.id);
    return new ApiResult(null, 'Marked as read');
  }
}

@Global()
@Module({ controllers: [DirectorCodesController, AdminDirectorsController], providers: [DirectorsService], exports: [DirectorsService] })
export class DirectorsModule {}
