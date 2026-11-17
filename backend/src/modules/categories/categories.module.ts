import { Body, Controller, Delete, Get, Global, HttpStatus, Injectable, Logger, Module, OnApplicationBootstrap, Param, Patch, Post } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiProperty, ApiPropertyOptional, ApiTags, ApiOperation, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Length, MaxLength, Min } from 'class-validator';
import { Model, mongo, Types } from 'mongoose';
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
import { Event } from '../events/schemas/event.schema';
import { Category, CategoryDocument } from './schemas/category.schema';

/** Launch categories (open decision 6); editable in the admin panel. */
const DEFAULT_CATEGORIES = ['Music', 'Nightlife', 'Tech', 'Arts', 'Food & Drink', 'Business', 'Sports', 'Faith', 'Comedy', 'Community'];

export class CategoryDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'Food & Drink' }) name!: string;
  @ApiProperty({ example: 'food-drink' }) slug!: string;
  @ApiPropertyOptional() description?: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() sortOrder!: number;
}

export class CreateCategoryDto {
  @ApiProperty() @IsString() @Length(2, 60) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {}

const toDto = (c: CategoryDocument): CategoryDto => ({
  id: c.id,
  name: c.name,
  slug: c.slug,
  description: c.description,
  isActive: c.isActive,
  sortOrder: c.sortOrder,
});

@Injectable()
export class CategoriesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CategoriesService.name);

  constructor(
    @InjectModel(Category.name) private readonly categoryModel: Model<Category>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    private readonly audit: AuditLogService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if ((await this.categoryModel.estimatedDocumentCount()) > 0) return;
    await this.categoryModel
      .insertMany(DEFAULT_CATEGORIES.map((name, i) => ({ name, slug: slugify(name), sortOrder: i })), { ordered: false })
      .catch((e: unknown) => this.logger.debug(`Category seed skipped: ${(e as Error).message}`));
  }

  listActive(): Promise<CategoryDocument[]> {
    return this.categoryModel.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).exec();
  }

  listAll(): Promise<CategoryDocument[]> {
    return this.categoryModel.find().sort({ sortOrder: 1, name: 1 }).exec();
  }

  async getActive(idOrSlug: string): Promise<CategoryDocument> {
    const filter = Types.ObjectId.isValid(idOrSlug) && idOrSlug.length === 24 ? { _id: idOrSlug } : { slug: idOrSlug };
    const category = await this.categoryModel.findOne({ ...filter, isActive: true }).exec();
    if (!category) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Unknown or inactive category');
    return category;
  }

  async create(dto: CreateCategoryDto, actorId: string): Promise<CategoryDocument> {
    try {
      const category = await this.categoryModel.create({ ...dto, slug: slugify(dto.name) });
      await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.ContentChanged, targetType: 'Category', targetId: category.id, after: { ...dto } });
      return category;
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) throw AppException.conflict(ErrorCode.Conflict, 'A category with this name exists');
      throw error;
    }
  }

  async update(id: string, dto: UpdateCategoryDto, actorId: string): Promise<CategoryDocument> {
    const category = await this.categoryModel
      .findByIdAndUpdate(id, { $set: { ...dto, ...(dto.name ? { slug: slugify(dto.name) } : {}) } }, { new: true })
      .exec();
    if (!category) throw AppException.notFound('Category');
    await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.ContentChanged, targetType: 'Category', targetId: id, after: { ...dto } });
    return category;
  }

  /** Categories in use are deactivated rather than deleted, so events keep a valid reference. */
  async remove(id: string, actorId: string): Promise<void> {
    const inUse = await this.eventModel.exists({ categoryId: new Types.ObjectId(id) });
    if (inUse) {
      await this.categoryModel.updateOne({ _id: id }, { $set: { isActive: false } });
    } else {
      await this.categoryModel.deleteOne({ _id: id });
    }
    await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.ContentChanged, targetType: 'Category', targetId: id, metadata: { removed: !inUse, deactivated: !!inUse } });
  }
}

@ApiTags('Categories')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List active event categories' })
  @ApiEnvelope(CategoryDto, { isArray: true })
  async list(): Promise<CategoryDto[]> {
    return (await this.categories.listActive()).map(toDto);
  }
}

@ApiTags('Admin - Site content')
@Controller('admin/categories')
export class AdminCategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @AdminPermissions(Permission.ContentManage)
  @Get()
  @ApiOperation({ summary: 'List all categories (including inactive)' })
  @ApiEnvelope(CategoryDto, { isArray: true })
  async list(): Promise<CategoryDto[]> {
    return (await this.categories.listAll()).map(toDto);
  }

  @AdminPermissions(Permission.ContentManage)
  @Post()
  @ApiOperation({ summary: 'Create category' })
  @ApiEnvelope(CategoryDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.CONFLICT)
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateCategoryDto): Promise<CategoryDto> {
    return toDto(await this.categories.create(dto, user.id));
  }

  @AdminPermissions(Permission.ContentManage)
  @Patch(':id')
  @ApiOperation({ summary: 'Update category' })
  @ApiEnvelope(CategoryDto)
  async update(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateCategoryDto): Promise<CategoryDto> {
    return toDto(await this.categories.update(id, dto, user.id));
  }

  @AdminPermissions(Permission.ContentManage)
  @Delete(':id')
  @ApiOperation({ summary: 'Delete category (deactivates if in use)' })
  @ApiEnvelope(null)
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string): Promise<null> {
    await this.categories.remove(id, user.id);
    return null;
  }
}

@Global()
@Module({ controllers: [CategoriesController, AdminCategoriesController], providers: [CategoriesService], exports: [CategoriesService] })
export class CategoriesModule {}
