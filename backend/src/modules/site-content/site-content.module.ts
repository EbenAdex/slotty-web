import { Body, Controller, Delete, Get, Global, HttpStatus, Injectable, Logger, Module, OnApplicationBootstrap, Param, Patch, Post } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsDate, IsInt, IsOptional, IsString, IsUrl, Length, MaxLength, Min } from 'class-validator';
import { Model, mongo } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { slugify } from '../../common/utils/misc.util';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { City, CityDocument, SiteBanner, SiteBannerDocument } from './schemas/site-content.schemas';

/** Launch cities (open decision 6); editable in the admin panel. */
const DEFAULT_CITIES: [string, string][] = [
  ['Lagos', 'Lagos'],
  ['Abuja', 'FCT'],
  ['Port Harcourt', 'Rivers'],
  ['Ibadan', 'Oyo'],
  ['Enugu', 'Enugu'],
  ['Benin City', 'Edo'],
  ['Kano', 'Kano'],
];

export class CityDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'Lagos' }) name!: string;
  @ApiProperty({ example: 'lagos' }) slug!: string;
  @ApiPropertyOptional() state?: string;
  @ApiProperty({ example: 'NG' }) country!: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() sortOrder!: number;
}

export class CreateCityDto {
  @ApiProperty() @IsString() @Length(2, 80) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) state?: string;
  @ApiPropertyOptional({ default: 'NG' }) @IsOptional() @IsString() @Length(2, 2) country?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateCityDto extends PartialType(CreateCityDto) {}

export class BannerDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiPropertyOptional() subtitle?: string;
  @ApiProperty() imageUrl!: string;
  @ApiPropertyOptional() linkUrl?: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() sortOrder!: number;
  @ApiPropertyOptional({ nullable: true }) startsAt?: Date | null;
  @ApiPropertyOptional({ nullable: true }) endsAt?: Date | null;
}

export class CreateBannerDto {
  @ApiProperty() @IsString() @Length(2, 120) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) subtitle?: string;
  @ApiProperty() @IsUrl({ protocols: ['https'], require_protocol: true }) imageUrl!: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ protocols: ['https'], require_protocol: true }) linkUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Date) @IsDate() startsAt?: Date;
  @ApiPropertyOptional() @IsOptional() @Type(() => Date) @IsDate() endsAt?: Date;
}
export class UpdateBannerDto extends PartialType(CreateBannerDto) {}

const cityDto = (c: CityDocument): CityDto => ({ id: c.id, name: c.name, slug: c.slug, state: c.state, country: c.country, isActive: c.isActive, sortOrder: c.sortOrder });
const bannerDto = (b: SiteBannerDocument): BannerDto => ({
  id: b.id,
  title: b.title,
  subtitle: b.subtitle,
  imageUrl: b.imageUrl,
  linkUrl: b.linkUrl,
  isActive: b.isActive,
  sortOrder: b.sortOrder,
  startsAt: b.startsAt,
  endsAt: b.endsAt,
});

@Injectable()
export class SiteContentService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SiteContentService.name);

  constructor(
    @InjectModel(City.name) private readonly cityModel: Model<City>,
    @InjectModel(SiteBanner.name) private readonly bannerModel: Model<SiteBanner>,
    private readonly audit: AuditLogService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if ((await this.cityModel.estimatedDocumentCount()) > 0) return;
    await this.cityModel
      .insertMany(DEFAULT_CITIES.map(([name, state], i) => ({ name, state, slug: slugify(name), sortOrder: i })), { ordered: false })
      .catch((e: unknown) => this.logger.debug(`City seed skipped: ${(e as Error).message}`));
  }

  listCities(includeInactive = false): Promise<CityDocument[]> {
    return this.cityModel.find(includeInactive ? {} : { isActive: true }).sort({ sortOrder: 1, name: 1 }).exec();
  }

  async findActiveCity(nameOrSlug: string): Promise<CityDocument | null> {
    return this.cityModel.findOne({ slug: slugify(nameOrSlug), isActive: true }).exec();
  }

  async createCity(dto: CreateCityDto, actorId: string): Promise<CityDocument> {
    try {
      const city = await this.cityModel.create({ ...dto, slug: slugify(dto.name) });
      await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.ContentChanged, targetType: 'City', targetId: city.id, after: { ...dto } });
      return city;
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) throw AppException.conflict(ErrorCode.Conflict, 'City already exists');
      throw error;
    }
  }

  async updateCity(id: string, dto: UpdateCityDto, actorId: string): Promise<CityDocument> {
    // Slug is intentionally immutable: events reference it for filtering.
    const city = await this.cityModel.findByIdAndUpdate(id, { $set: dto }, { new: true }).exec();
    if (!city) throw AppException.notFound('City');
    await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.ContentChanged, targetType: 'City', targetId: id, after: { ...dto } });
    return city;
  }

  /**
   * Cities that events use are deactivated rather than deleted, so event
   * pages, filters and shared links keep working. Unused cities are deleted.
   */
  async removeCity(id: string, actorId: string): Promise<{ deleted: boolean }> {
    const city = await this.cityModel.findById(id).exec();
    if (!city) throw AppException.notFound('City');
    const inUse = !!(await this.cityModel.db.collection('events').findOne({ citySlug: city.slug }, { projection: { _id: 1 } }));
    if (inUse) await this.cityModel.updateOne({ _id: city._id }, { $set: { isActive: false } });
    else await this.cityModel.deleteOne({ _id: city._id });
    await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.ContentChanged, targetType: 'City', targetId: id, metadata: { name: city.name, removed: !inUse, deactivated: inUse } });
    return { deleted: !inUse };
  }

  listActiveBanners(now = new Date()): Promise<SiteBannerDocument[]> {
    return this.bannerModel
      .find({
        isActive: true,
        $and: [
          { $or: [{ startsAt: null }, { startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
          { $or: [{ endsAt: null }, { endsAt: { $exists: false } }, { endsAt: { $gt: now } }] },
        ],
      })
      .sort({ sortOrder: 1 })
      .exec();
  }

  listAllBanners(): Promise<SiteBannerDocument[]> {
    return this.bannerModel.find().sort({ sortOrder: 1 }).exec();
  }

  async createBanner(dto: CreateBannerDto, actorId: string): Promise<SiteBannerDocument> {
    const banner = await this.bannerModel.create(dto);
    await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.ContentChanged, targetType: 'SiteBanner', targetId: banner.id, after: { ...dto } });
    return banner;
  }

  async updateBanner(id: string, dto: UpdateBannerDto, actorId: string): Promise<SiteBannerDocument> {
    const banner = await this.bannerModel.findByIdAndUpdate(id, { $set: dto }, { new: true }).exec();
    if (!banner) throw AppException.notFound('Banner');
    await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.ContentChanged, targetType: 'SiteBanner', targetId: id, after: { ...dto } });
    return banner;
  }

  async deleteBanner(id: string, actorId: string): Promise<void> {
    const res = await this.bannerModel.deleteOne({ _id: id });
    if (res.deletedCount === 0) throw AppException.notFound('Banner');
    await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.ContentChanged, targetType: 'SiteBanner', targetId: id, metadata: { deleted: true } });
  }
}

@ApiTags('Site content')
@Public()
@Controller()
export class SiteContentController {
  constructor(private readonly content: SiteContentService) {}

  @Get('cities')
  @ApiOperation({ summary: 'List active cities' })
  @ApiEnvelope(CityDto, { isArray: true })
  async cities(): Promise<CityDto[]> {
    return (await this.content.listCities()).map(cityDto);
  }

  @Get('banners')
  @ApiOperation({ summary: 'Active homepage banners' })
  @ApiEnvelope(BannerDto, { isArray: true })
  async banners(): Promise<BannerDto[]> {
    return (await this.content.listActiveBanners()).map(bannerDto);
  }
}

@ApiTags('Admin - Site content')
@Controller('admin')
export class AdminSiteContentController {
  constructor(private readonly content: SiteContentService) {}

  @AdminPermissions(Permission.ContentManage)
  @Get('cities')
  @ApiOperation({ summary: 'List all cities' })
  @ApiEnvelope(CityDto, { isArray: true })
  async cities(): Promise<CityDto[]> {
    return (await this.content.listCities(true)).map(cityDto);
  }

  @AdminPermissions(Permission.ContentManage)
  @Post('cities')
  @ApiOperation({ summary: 'Add a city' })
  @ApiEnvelope(CityDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.CONFLICT)
  async createCity(@CurrentUser() user: AuthUser, @Body() dto: CreateCityDto): Promise<CityDto> {
    return cityDto(await this.content.createCity(dto, user.id));
  }

  @AdminPermissions(Permission.ContentManage)
  @Patch('cities/:id')
  @ApiOperation({ summary: 'Update a city' })
  @ApiEnvelope(CityDto)
  async updateCity(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateCityDto): Promise<CityDto> {
    return cityDto(await this.content.updateCity(id, dto, user.id));
  }

  @AdminPermissions(Permission.ContentManage)
  @Delete('cities/:id')
  @ApiOperation({ summary: 'Delete a city (deactivates it instead if any event uses it)' })
  @ApiEnvelope(null)
  @ApiErrors(HttpStatus.NOT_FOUND)
  async removeCity(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string): Promise<null> {
    await this.content.removeCity(id, user.id);
    return null;
  }

  @AdminPermissions(Permission.ContentManage)
  @Get('banners')
  @ApiOperation({ summary: 'List all banners' })
  @ApiEnvelope(BannerDto, { isArray: true })
  async banners(): Promise<BannerDto[]> {
    return (await this.content.listAllBanners()).map(bannerDto);
  }

  @AdminPermissions(Permission.ContentManage)
  @Post('banners')
  @ApiOperation({ summary: 'Create a banner' })
  @ApiEnvelope(BannerDto, { status: HttpStatus.CREATED })
  async createBanner(@CurrentUser() user: AuthUser, @Body() dto: CreateBannerDto): Promise<BannerDto> {
    return bannerDto(await this.content.createBanner(dto, user.id));
  }

  @AdminPermissions(Permission.ContentManage)
  @Patch('banners/:id')
  @ApiOperation({ summary: 'Update a banner' })
  @ApiEnvelope(BannerDto)
  async updateBanner(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateBannerDto): Promise<BannerDto> {
    return bannerDto(await this.content.updateBanner(id, dto, user.id));
  }

  @AdminPermissions(Permission.ContentManage)
  @Delete('banners/:id')
  @ApiOperation({ summary: 'Delete a banner' })
  @ApiEnvelope(null)
  async deleteBanner(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string): Promise<null> {
    await this.content.deleteBanner(id, user.id);
    return null;
  }
}

@Global()
@Module({
  controllers: [SiteContentController, AdminSiteContentController],
  providers: [SiteContentService],
  exports: [SiteContentService],
})
export class SiteContentModule {}
