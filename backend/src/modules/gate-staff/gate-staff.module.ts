import { Body, Controller, Delete, Get, Global, HttpStatus, Injectable, Module, Param, Patch, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsMongoId, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Model, mongo, Types } from 'mongoose';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { EventStatus, NotificationChannel, Role, UserSource } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { AppConfig } from '../../config/configuration';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { AuthService } from '../auth/auth.service';
import { Event, EventDocument } from '../events/schemas/event.schema';
import { HostsService } from '../hosts/hosts.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate } from '../notifications/templates';
import { User } from '../users/schemas/user.schema';
import { UsersService } from '../users/users.service';
import { GateStaff, GateStaffDocument } from './schemas/gate-staff.schema';

export class CreateGateStaffDto {
  @ApiProperty({ example: 'gate1@example.com', description: 'Email or phone of the staff member' })
  @IsString() @IsNotEmpty() @MaxLength(254)
  identifier!: string;

  @ApiPropertyOptional({ example: 'North gate' }) @IsOptional() @IsString() @MaxLength(80) label?: string;
  @ApiPropertyOptional({ default: false, description: 'Scan for all of my events' }) @IsOptional() @IsBoolean() allEvents?: boolean;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(100) @IsMongoId({ each: true }) eventIds?: string[];
}

export class UpdateGateStaffDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) label?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allEvents?: boolean;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(100) @IsMongoId({ each: true }) eventIds?: string[];
}

export class GateStaffDto {
  @ApiProperty() id!: string;
  @ApiProperty() userId!: string;
  @ApiPropertyOptional() name?: string;
  @ApiPropertyOptional({ nullable: true }) email?: string | null;
  @ApiPropertyOptional({ nullable: true }) phone?: string | null;
  @ApiPropertyOptional() label?: string;
  @ApiProperty() allEvents!: boolean;
  @ApiProperty({ type: [String] }) eventIds!: string[];
  @ApiProperty() isActive!: boolean;
  @ApiProperty() createdAt!: Date;
}

export class GateAssignmentDto {
  @ApiProperty() eventId!: string;
  @ApiProperty() title!: string;
  @ApiProperty() startAt!: Date;
  @ApiProperty() endAt!: Date;
  @ApiPropertyOptional() venueName?: string;
  @ApiProperty({ description: 'Host user id' }) hostId!: string;
  @ApiProperty({ enum: ['HOST', 'GATE_STAFF'] }) access!: 'HOST' | 'GATE_STAFF';
}

/** Statuses during which check-in is allowed. */
const SCANNABLE_STATUSES = [EventStatus.Published, EventStatus.SoldOut, EventStatus.Ended];

@Injectable()
export class GateAccessService {
  constructor(
    @InjectModel(GateStaff.name) private readonly gateStaffModel: Model<GateStaff>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
  ) {}

  /**
   * Who may scan for an event: its host, or ACTIVE gate staff of that host
   * whose scope covers the event. Returns the event or throws 404/403.
   */
  async assertCanScan(user: AuthUser, eventId: string): Promise<EventDocument> {
    const event = await this.eventModel.findById(eventId).exec();
    if (!event) throw AppException.notFound('Event');
    if (String(event.hostId) !== user.id) {
      const staff = await this.gateStaffModel
        .findOne({
          userId: new Types.ObjectId(user.id),
          hostId: event.hostId,
          isActive: true,
          $or: [{ allEvents: true }, { eventIds: event._id }],
        })
        .lean()
        .exec();
      if (!staff) throw AppException.forbidden('You are not assigned to scan tickets for this event');
    }
    if (!SCANNABLE_STATUSES.includes(event.status)) {
      throw AppException.unprocessable(ErrorCode.EventNotSellable, `Check-in is closed: event is ${event.status}`);
    }
    return event;
  }

  async assignmentsFor(user: AuthUser): Promise<GateAssignmentDto[]> {
    const staff = await this.gateStaffModel.find({ userId: new Types.ObjectId(user.id), isActive: true }).lean().exec();
    const recent = new Date(Date.now() - 2 * 86_400_000);
    const or: Record<string, unknown>[] = [{ hostId: new Types.ObjectId(user.id) }];
    for (const s of staff) or.push(s.allEvents ? { hostId: s.hostId } : { hostId: s.hostId, _id: { $in: s.eventIds } });
    const events = await this.eventModel
      .find({ $or: or, status: { $in: SCANNABLE_STATUSES }, endAt: { $gte: recent } })
      .sort({ startAt: 1 })
      .limit(100)
      .exec();
    return events.map((e) => ({
      eventId: e.id,
      title: e.title,
      startAt: e.startAt,
      endAt: e.endAt,
      venueName: e.venue?.name,
      hostId: String(e.hostId),
      access: String(e.hostId) === user.id ? 'HOST' : 'GATE_STAFF',
    }));
  }
}

@Injectable()
export class GateStaffService {
  constructor(
    @InjectModel(GateStaff.name) private readonly gateStaffModel: Model<GateStaff>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly users: UsersService,
    private readonly auth: AuthService,
    private readonly hosts: HostsService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditLogService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /** Grants scan-only access. Creates a (passwordless) account for the person if needed. */
  async create(hostId: string, dto: CreateGateStaffDto): Promise<GateStaffDocument> {
    const parsed = this.auth.parseIdentifier(dto.identifier);
    const eventIds = await this.ownedEventIds(hostId, dto.eventIds ?? []);
    if (!dto.allEvents && eventIds.length === 0) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Choose events or set allEvents');
    const { user } = await this.users.findOrCreate({ email: parsed.email, phone: parsed.phone }, UserSource.GateStaffInvite);
    if (user.id === hostId) throw AppException.badRequest(ErrorCode.ValidationFailed, 'You can already scan your own events');
    let staff: GateStaffDocument;
    try {
      staff = await this.gateStaffModel.create({ hostId: new Types.ObjectId(hostId), userId: user._id, label: dto.label, allEvents: !!dto.allEvents, eventIds });
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw AppException.conflict(ErrorCode.Conflict, 'This person is already on your gate staff. Update their access instead.');
      }
      throw error;
    }
    await this.users.addRole(user._id, Role.GateStaff);
    await this.audit.record({ actorId: hostId, actorType: ActorType.User, action: AuditAction.GateStaffGranted, targetType: 'GateStaff', targetId: staff.id, after: { userId: user.id, allEvents: staff.allEvents, eventIds } });
    const profile = await this.hosts.getByUserId(hostId);
    if (user.email) {
      await this.notifications.queue({
        channel: NotificationChannel.Email,
        to: user.email,
        userId: user.id,
        template: NotificationTemplate.GateStaffInvite,
        variables: { hostName: profile.displayName, scannerUrl: `${this.config.get('frontendUrl', { infer: true })}/scanner` },
      });
    }
    return staff;
  }

  list(hostId: string): Promise<GateStaffDocument[]> {
    return this.gateStaffModel.find({ hostId: new Types.ObjectId(hostId) }).sort({ createdAt: -1 }).exec();
  }

  async update(hostId: string, staffId: string, dto: UpdateGateStaffDto): Promise<GateStaffDocument> {
    const set: Record<string, unknown> = {};
    if (dto.label !== undefined) set.label = dto.label;
    if (dto.allEvents !== undefined) set.allEvents = dto.allEvents;
    if (dto.eventIds) set.eventIds = await this.ownedEventIds(hostId, dto.eventIds);
    const staff = await this.gateStaffModel.findOneAndUpdate({ _id: staffId, hostId: new Types.ObjectId(hostId) }, { $set: set }, { new: true }).exec();
    if (!staff) throw AppException.notFound('Gate staff');
    return staff;
  }

  /** Revocation takes effect on the next scan (access is checked per request). */
  async revoke(hostId: string, staffId: string): Promise<void> {
    const staff = await this.gateStaffModel.findOneAndUpdate({ _id: staffId, hostId: new Types.ObjectId(hostId) }, { $set: { isActive: false } }, { new: true }).exec();
    if (!staff) throw AppException.notFound('Gate staff');
    const stillStaff = await this.gateStaffModel.exists({ userId: staff.userId, isActive: true });
    if (!stillStaff) await this.users.removeRole(staff.userId, Role.GateStaff);
    await this.audit.record({ actorId: hostId, actorType: ActorType.User, action: AuditAction.GateStaffRevoked, targetType: 'GateStaff', targetId: staff.id });
  }

  async present(staff: GateStaffDocument[]): Promise<GateStaffDto[]> {
    const users = await this.userModel.find({ _id: { $in: staff.map((s) => s.userId) } }, { fullName: 1, email: 1, phone: 1 }).lean().exec();
    const byId = new Map(users.map((u) => [String(u._id), u]));
    return staff.map((s) => {
      const u = byId.get(String(s.userId));
      return {
        id: s.id,
        userId: String(s.userId),
        name: u?.fullName,
        email: u?.email ?? null,
        phone: u?.phone ?? null,
        label: s.label,
        allEvents: s.allEvents,
        eventIds: s.eventIds.map(String),
        isActive: s.isActive,
        createdAt: s.createdAt,
      };
    });
  }

  private async ownedEventIds(hostId: string, ids: string[]): Promise<Types.ObjectId[]> {
    if (ids.length === 0) return [];
    const events = await this.eventModel.find({ _id: { $in: ids }, hostId: new Types.ObjectId(hostId) }, { _id: 1 }).lean().exec();
    if (events.length !== new Set(ids).size) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Some events do not belong to you');
    return events.map((e) => e._id);
  }
}

@ApiTags('Host - Gate staff')
@Roles(Role.Host)
@Controller('host/gate-staff')
export class HostGateStaffController {
  constructor(private readonly gateStaff: GateStaffService) {}

  @Post()
  @ApiOperation({ summary: 'Add gate staff (scan-only access to my events)' })
  @ApiEnvelope(GateStaffDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.CONFLICT)
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateGateStaffDto): Promise<GateStaffDto> {
    const [presented] = await this.gateStaff.present([await this.gateStaff.create(user.id, dto)]);
    return presented;
  }

  @Get()
  @ApiOperation({ summary: 'List my gate staff' })
  @ApiEnvelope(GateStaffDto, { isArray: true })
  async list(@CurrentUser() user: AuthUser): Promise<GateStaffDto[]> {
    return this.gateStaff.present(await this.gateStaff.list(user.id));
  }

  @Patch(':staffId')
  @ApiOperation({ summary: 'Change gate staff scope' })
  @ApiEnvelope(GateStaffDto)
  async update(@CurrentUser() user: AuthUser, @Param('staffId', ParseObjectIdPipe) staffId: string, @Body() dto: UpdateGateStaffDto): Promise<GateStaffDto> {
    const [presented] = await this.gateStaff.present([await this.gateStaff.update(user.id, staffId, dto)]);
    return presented;
  }

  @Delete(':staffId')
  @ApiOperation({ summary: 'Revoke gate staff access' })
  @ApiEnvelope(null)
  async revoke(@CurrentUser() user: AuthUser, @Param('staffId', ParseObjectIdPipe) staffId: string): Promise<null> {
    await this.gateStaff.revoke(user.id, staffId);
    return null;
  }
}

@ApiTags('Check-in')
@Roles(Role.Host, Role.GateStaff)
@Controller('gate')
export class GateAssignmentsController {
  constructor(private readonly access: GateAccessService) {}

  @Get('assignments')
  @ApiOperation({ summary: 'Events I can scan tickets for' })
  @ApiEnvelope(GateAssignmentDto, { isArray: true })
  assignments(@CurrentUser() user: AuthUser): Promise<GateAssignmentDto[]> {
    return this.access.assignmentsFor(user);
  }
}

@Global()
@Module({
  controllers: [HostGateStaffController, GateAssignmentsController],
  providers: [GateStaffService, GateAccessService],
  exports: [GateAccessService],
})
export class GateStaffModule {}
