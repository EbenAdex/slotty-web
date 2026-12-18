import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, SortOrder, Types } from 'mongoose';
import { EventStatus, NotificationChannel, PUBLIC_EVENT_STATUSES, RefundPolicyType, TicketStatus } from '../../common/enums';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PaginationMeta } from '../../common/dto/api-response';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { escapeRegex, slugify, uniqueSlug } from '../../common/utils/misc.util';
import { AppConfig } from '../../config/configuration';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { CategoriesService } from '../categories/categories.module';
import { Category, CategoryDocument } from '../categories/schemas/category.schema';
import { toPublicHostProfile } from '../hosts/dto/host.dto';
import { HostsService } from '../hosts/hosts.service';
import { HostProfileDocument } from '../hosts/schemas/host-profile.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate, formatLagosDate } from '../notifications/templates';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { SiteContentService } from '../site-content/site-content.module';
import { toHostTicketType, toPublicTicketType } from '../ticket-types/dto/ticket-type.dto';
import { TicketTypeDocument } from '../ticket-types/schemas/ticket-type.schema';
import { TicketTypesService } from '../ticket-types/ticket-types.service';
import { Ticket } from '../tickets/schemas/ticket.schema';
import { UploadsService } from '../uploads/uploads.module';
import { User } from '../users/schemas/user.schema';
import {
  AdminEventQueryDto,
  CreateEventDto,
  EventDetailDto,
  EventSort,
  EventWhen,
  EventSummaryDto,
  HostEventDto,
  HostEventQueryDto,
  PriceFilter,
  PublicEventQueryDto,
  PublicStatusFilter,
  RefundPolicyResponseDto,
  UpdateEventDto,
} from './dto/event.dto';
import { canTransition } from './event-state';
import { describeRefundPolicy } from './refund-policy.util';
import { Event, EventDocument, RefundPolicy, Venue } from './schemas/event.schema';

/** Copies venue fields out of a Mongoose subdocument (never spread subdocuments: they carry internals). */
function plainVenue(venue: Venue | undefined): Venue {
  return { name: venue?.name, address: venue?.address, city: venue?.city, state: venue?.state, country: venue?.country ?? 'NG', mapUrl: venue?.mapUrl };
}

const LOCKED_STATUSES = [EventStatus.Ended, EventStatus.Cancelled, EventStatus.Suspended];

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(Category.name) private readonly categoryModel: Model<Category>,
    @InjectModel(Ticket.name) private readonly ticketModel: Model<Ticket>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly ticketTypes: TicketTypesService,
    private readonly categories: CategoriesService,
    private readonly siteContent: SiteContentService,
    private readonly hosts: HostsService,
    private readonly uploads: UploadsService,
    private readonly settings: PlatformSettingsService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditLogService,
    private readonly tx: TransactionRunner,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  // ---- Host operations ------------------------------------------------------------

  async create(hostUserId: string, dto: CreateEventDto): Promise<EventDocument> {
    await this.hosts.getByUserId(hostUserId);
    const category = await this.categories.getActive(dto.category);
    const location = await this.resolveLocation(dto.isVirtual, dto.venue?.city);
    this.validateSchedule(dto.startAt, dto.endAt, true);
    this.validateTimezone(dto.timezone);
    this.uploads.assertTrustedImageUrl(dto.bannerUrl, 'bannerUrl');
    dto.gallery?.forEach((url) => this.uploads.assertTrustedImageUrl(url, 'gallery'));
    this.validateRefundPolicy(dto.refundPolicy, dto.startAt);
    this.validateQuestions(dto.customQuestions);
    const fees = await this.settings.get('fees');

    const event = await this.tx.run(async (session) => {
      const [created] = await this.eventModel.create(
        [
          {
            hostId: new Types.ObjectId(hostUserId),
            title: dto.title.trim(),
            slug: uniqueSlug(dto.title),
            description: dto.description,
            categoryId: category._id,
            isVirtual: dto.isVirtual,
            venue: dto.isVirtual ? { country: 'NG' } : { ...dto.venue, city: location?.name, country: 'NG' },
            citySlug: location?.slug ?? null,
            onlineUrl: dto.isVirtual ? dto.onlineUrl : null,
            startAt: dto.startAt,
            endAt: dto.endAt,
            timezone: dto.timezone ?? 'Africa/Lagos',
            bannerUrl: dto.bannerUrl,
            gallery: dto.gallery ?? [],
            refundPolicy: dto.refundPolicy ?? { type: RefundPolicyType.NoRefunds },
            feeBearer: dto.feeBearer ?? fees.defaultFeeBearer,
            customQuestions: (dto.customQuestions ?? []).map((q) => ({ ...q, options: q.options ?? [], required: q.required ?? false })),
            status: EventStatus.Draft,
          },
        ],
        { session },
      );
      await this.ticketTypes.createMany(created, dto.ticketTypes, session);
      return created;
    });
    await this.ticketTypes.refreshEvent(event._id);
    return this.getOwned(hostUserId, event.id);
  }

  async update(hostUserId: string, eventId: string, dto: UpdateEventDto): Promise<EventDocument> {
    const event = await this.getOwned(hostUserId, eventId, true);
    if (LOCKED_STATUSES.includes(event.status)) {
      throw AppException.unprocessable(ErrorCode.EventInvalidTransition, `A ${event.status.toLowerCase()} event cannot be edited`);
    }
    const hasSales = await this.ticketTypes.hasSales(event._id);
    const startAt = dto.startAt ?? event.startAt;
    const endAt = dto.endAt ?? event.endAt;
    if (dto.startAt || dto.endAt) this.validateSchedule(startAt, endAt, true);
    this.validateTimezone(dto.timezone);
    this.uploads.assertTrustedImageUrl(dto.bannerUrl, 'bannerUrl');
    dto.gallery?.forEach((url) => this.uploads.assertTrustedImageUrl(url, 'gallery'));
    if (dto.refundPolicy) this.validateRefundPolicy(dto.refundPolicy, startAt);
    if (dto.customQuestions) this.validateQuestions(dto.customQuestions);
    if (dto.feeBearer && dto.feeBearer !== event.feeBearer && hasSales) {
      throw AppException.unprocessable(ErrorCode.ValidationFailed, 'Who pays the fee cannot change after tickets have been sold');
    }
    const isVirtual = dto.isVirtual ?? event.isVirtual;
    if (dto.isVirtual === true && !dto.onlineUrl && !event.onlineUrl) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, 'onlineUrl is required for virtual events');
    }

    const before = {
      startAt: event.startAt,
      endAt: event.endAt,
      venue: plainVenue(event.venue),
      isVirtual: event.isVirtual,
      onlineUrl: event.onlineUrl,
    };

    if (dto.title) event.title = dto.title.trim();
    if (dto.description) event.description = dto.description;
    if (dto.category) event.categoryId = (await this.categories.getActive(dto.category))._id;
    if (dto.startAt) event.startAt = dto.startAt;
    if (dto.endAt) event.endAt = dto.endAt;
    if (dto.timezone) event.timezone = dto.timezone;
    if (dto.bannerUrl !== undefined) event.bannerUrl = dto.bannerUrl;
    if (dto.gallery) event.gallery = dto.gallery;
    if (dto.refundPolicy) event.refundPolicy = dto.refundPolicy as RefundPolicy;
    if (dto.feeBearer) event.feeBearer = dto.feeBearer;
    if (dto.customQuestions) event.customQuestions = dto.customQuestions.map((q) => ({ ...q, options: q.options ?? [], required: q.required ?? false }));
    event.isVirtual = isVirtual;
    if (isVirtual) {
      if (dto.onlineUrl) event.onlineUrl = dto.onlineUrl;
      event.citySlug = null;
    } else if (dto.venue || dto.isVirtual === false) {
      if (!dto.venue && !event.venue.address) throw AppException.badRequest(ErrorCode.ValidationFailed, 'venue is required for in-person events');
      const location = await this.resolveLocation(false, dto.venue?.city ?? event.venue.city);
      event.venue = { ...plainVenue(event.venue), ...(dto.venue ?? {}), city: location?.name, country: 'NG' };
      event.citySlug = location?.slug ?? null;
      event.onlineUrl = null;
    }
    await event.save();

    const changes = this.describeMaterialChanges(before, event);
    if (changes.length > 0 && hasSales) {
      await this.audit.record({
        actorId: hostUserId,
        actorType: ActorType.User,
        action: AuditAction.EventDetailsChanged,
        targetType: 'Event',
        targetId: event.id,
        before,
        after: { startAt: event.startAt, endAt: event.endAt, venue: plainVenue(event.venue), isVirtual: event.isVirtual },
      });
      await this.notifyTicketHolders(event, changes);
    }
    return this.getOwned(hostUserId, eventId);
  }

  /** Publishes, or sends for review when moderation requires it (open decision 4). */
  async publish(hostUserId: string, eventId: string): Promise<EventDocument> {
    const event = await this.getOwned(hostUserId, eventId);
    if (event.status !== EventStatus.Draft) {
      throw AppException.unprocessable(ErrorCode.EventInvalidTransition, `Only draft events can be published (current: ${event.status})`);
    }
    if (event.startAt <= new Date()) throw AppException.unprocessable(ErrorCode.ValidationFailed, 'The event start time has passed');
    const active = await this.ticketTypes.listForEvent(event._id, true);
    if (active.length === 0) throw AppException.unprocessable(ErrorCode.ValidationFailed, 'Add at least one active ticket type before publishing');
    // Inactive tiers count too: they can be switched on after publishing.
    const all = await this.ticketTypes.listForEvent(event._id);
    if (all.some((t) => t.priceMinor > 0)) await this.assertPaidSalesAllowed(event, true);

    const moderation = await this.settings.get('moderation');
    const profile = await this.hosts.getByUserId(hostUserId);
    const needsReview = moderation.requireApprovalBeforePublish || (moderation.requireApprovalForUnverifiedHosts && !this.hosts.isVerified(profile));
    const target = needsReview ? EventStatus.PendingReview : EventStatus.Published;
    await this.transition(event, target, needsReview ? {} : { publishedAt: new Date() });
    await this.ticketTypes.refreshEvent(event._id);
    return this.getOwned(hostUserId, eventId);
  }

  /**
   * A host must link (and verify) their payout bank account before selling
   * paid tickets, so every escrow balance has a known owner and destination.
   * Drafts may hold paid tiers (checked again at publish); live events may
   * not gain them without one.
   */
  async assertPaidSalesAllowed(event: EventDocument, force = false): Promise<void> {
    if (!force && event.status === EventStatus.Draft) return;
    const recipient = await this.hosts.payoutRecipientFor(event.hostId);
    if (!recipient) {
      throw AppException.unprocessable(
        ErrorCode.PayoutAccountRequired,
        'Link your bank account (Payouts settings) before selling paid tickets. Free events can be published without one.',
      );
    }
  }

  /** Back to draft. Only possible before any ticket is sold or held. */
  async unpublish(hostUserId: string, eventId: string): Promise<EventDocument> {
    const event = await this.getOwned(hostUserId, eventId);
    if (await this.ticketTypes.hasSales(event._id)) {
      throw AppException.unprocessable(ErrorCode.EventInvalidTransition, 'Events with sold or reserved tickets cannot be unpublished. Cancel the event instead.');
    }
    await this.transition(event, EventStatus.Draft, { publishedAt: null });
    return this.getOwned(hostUserId, eventId);
  }

  async listForHost(hostUserId: string, query: HostEventQueryDto): Promise<{ items: EventDocument[]; meta: PaginationMeta }> {
    const filter: FilterQuery<Event> = { hostId: new Types.ObjectId(hostUserId), ...(query.status ? { status: query.status } : {}) };
    const [items, total] = await Promise.all([
      this.eventModel.find(filter).sort({ startAt: query.order === 'asc' ? 1 : -1 }).skip(query.skip).limit(query.limit).exec(),
      this.eventModel.countDocuments(filter),
    ]);
    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  /** Loads an event the caller hosts (404 rather than 403 so ids of others' events are not confirmed). */
  async getOwned(hostUserId: string, eventId: string, withOnlineUrl = false): Promise<EventDocument> {
    const query = this.eventModel.findOne({ _id: eventId, hostId: new Types.ObjectId(hostUserId) });
    if (withOnlineUrl) query.select('+onlineUrl');
    const event = await query.exec();
    if (!event) throw AppException.notFound('Event');
    return event;
  }

  async getById(eventId: string | Types.ObjectId): Promise<EventDocument> {
    const event = await this.eventModel.findById(eventId).exec();
    if (!event) throw AppException.notFound('Event');
    return event;
  }

  // ---- Public ------------------------------------------------------------------------

  async listPublic(query: PublicEventQueryDto): Promise<{ items: EventSummaryDto[]; meta: PaginationMeta }> {
    const now = new Date();
    const when = query.when ?? (query.includePast || query.status || (query.to && query.to < now) ? EventWhen.All : EventWhen.Upcoming);
    // Conditions are ANDed; drafts, events in review and suspended events are never public.
    const and: FilterQuery<Event>[] = [publicWhenFilter(when, now)];
    if (query.status) and.push(publicStatusFilter(query.status, now));
    if (query.city) and.push({ citySlug: slugify(query.city) });
    if (query.category) {
      const category = await this.categoryModel.findOne({ slug: query.category.toLowerCase() }, { _id: 1 }).lean().exec();
      if (!category) return { items: [], meta: buildPaginationMeta(query.page, query.limit, 0) };
      and.push({ categoryId: category._id });
    }
    if (query.from || query.to) {
      and.push({ startAt: { ...(query.from ? { $gte: query.from } : {}), ...(query.to ? { $lte: query.to } : {}) } });
    }
    if (query.price === PriceFilter.Free) and.push({ maxPriceMinor: 0 });
    if (query.price === PriceFilter.Paid) and.push({ maxPriceMinor: { $gt: 0 } });
    if (query.featured) and.push({ isFeatured: true });
    if (query.hostId) and.push({ hostId: new Types.ObjectId(query.hostId) });

    // Upcoming: soonest first. Past / all: most recent first.
    let sort: Record<string, SortOrder | { $meta: 'textScore' }> = when === EventWhen.Upcoming ? { startAt: 1 } : { startAt: -1 };
    let projection: Record<string, unknown> | undefined;
    if (query.q) {
      const q = query.q.trim();
      // Events by hosts whose display or organisation name matches also count.
      const hostIds = await this.hosts.searchHostIds(q, 100);
      const byHost = hostIds.length ? [{ hostId: { $in: hostIds } }] : [];
      if (q.length >= 3) {
        // Text index for words in the title and description.
        and.push(byHost.length ? { $or: [{ $text: { $search: q } }, ...byHost] } : { $text: { $search: q } });
        if (query.sort === EventSort.Relevance || !query.sort) {
          projection = { score: { $meta: 'textScore' } };
          sort = { score: { $meta: 'textScore' }, ...sort };
        }
      } else {
        // Very short queries: title prefix.
        and.push({ $or: [{ title: { $regex: `^${escapeRegex(q)}`, $options: 'i' } }, ...byHost] });
      }
    }
    if (query.sort === EventSort.Newest) sort = { publishedAt: -1 };
    if (query.featured) sort = { featuredRank: 1, startAt: 1 };

    const filter: FilterQuery<Event> = { $and: and };
    const [events, total] = await Promise.all([
      this.eventModel.find(filter, projection).sort(sort).skip(query.skip).limit(query.limit).exec(),
      this.eventModel.countDocuments(filter),
    ]);
    return { items: (await this.toSummaries(events)).map((e) => withEffectiveStatus(e, now)), meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  /** Public event lists for a host's profile page. */
  async publicEventsForHost(hostUserId: Types.ObjectId, limit = 20): Promise<{ upcoming: EventSummaryDto[]; past: EventSummaryDto[]; eventsHostedCount: number }> {
    const now = new Date();
    const [upcoming, past, eventsHostedCount] = await Promise.all([
      this.eventModel.find({ $and: [{ hostId: hostUserId }, publicWhenFilter(EventWhen.Upcoming, now)] }).sort({ startAt: 1 }).limit(limit).exec(),
      this.eventModel.find({ $and: [{ hostId: hostUserId }, publicWhenFilter(EventWhen.Past, now)] }).sort({ startAt: -1 }).limit(limit).exec(),
      this.countHostedEvents([hostUserId]).then((m) => m.get(String(hostUserId)) ?? 0),
    ]);
    const [up, pa] = await Promise.all([this.toSummaries(upcoming), this.toSummaries(past)]);
    return { upcoming: up.map((e) => withEffectiveStatus(e, now)), past: pa.map((e) => withEffectiveStatus(e, now)), eventsHostedCount };
  }

  /** Public events (published, sold out or ended; not cancelled) per host. */
  async countHostedEvents(hostUserIds: Types.ObjectId[]): Promise<Map<string, number>> {
    if (hostUserIds.length === 0) return new Map();
    const rows = await this.eventModel
      .aggregate<{ _id: Types.ObjectId; n: number }>([
        { $match: { hostId: { $in: hostUserIds }, status: { $in: [EventStatus.Published, EventStatus.SoldOut, EventStatus.Ended] } } },
        { $group: { _id: '$hostId', n: { $sum: 1 } } },
      ])
      .exec();
    return new Map(rows.map((r) => [String(r._id), r.n]));
  }

  async getPublicBySlug(slugOrId: string): Promise<EventDetailDto> {
    const filter = Types.ObjectId.isValid(slugOrId) && slugOrId.length === 24 ? { _id: slugOrId } : { slug: slugOrId };
    // Ended and cancelled events stay viewable (with purchases blocked); drafts and suspended events do not.
    const event = await this.eventModel.findOne({ ...filter, status: { $in: [...PUBLIC_EVENT_STATUSES, EventStatus.Cancelled] } }).exec();
    if (!event) throw AppException.notFound('Event');
    const [types, profile, category] = await Promise.all([
      this.ticketTypes.listForEvent(event._id, true),
      this.hosts.getByUserId(event.hostId).catch(() => null),
      this.categoryModel.findById(event.categoryId).exec(),
    ]);
    const detail = this.toDetail(event, types, profile, category);
    return { ...detail, status: withEffectiveStatus(detail, new Date()).status };
  }

  /** Virtual event link, only for people holding a valid or used ticket. */
  async getOnlineAccess(userId: string, eventId: string): Promise<string> {
    const event = await this.eventModel.findById(eventId).select('+onlineUrl').exec();
    if (!event || !event.isVirtual || !event.onlineUrl) throw AppException.notFound('Online event');
    const hasTicket = await this.ticketModel.exists({
      eventId: event._id,
      ownerUserId: new Types.ObjectId(userId),
      status: { $in: [TicketStatus.Valid, TicketStatus.Used] },
    });
    if (!hasTicket) throw AppException.forbidden('Only ticket holders can join this event');
    return event.onlineUrl;
  }

  // ---- Admin -------------------------------------------------------------------------

  async listForAdmin(query: AdminEventQueryDto): Promise<{ items: EventDocument[]; meta: PaginationMeta }> {
    const filter: FilterQuery<Event> = {};
    if (query.status) filter.status = query.status;
    if (query.hostId) filter.hostId = new Types.ObjectId(query.hostId);
    if (query.q) filter.title = { $regex: escapeRegex(query.q.trim()), $options: 'i' };
    const [items, total] = await Promise.all([
      this.eventModel.find(filter).sort({ createdAt: query.order === 'asc' ? 1 : -1 }).skip(query.skip).limit(query.limit).exec(),
      this.eventModel.countDocuments(filter),
    ]);
    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async review(eventId: string, adminId: string, approve: boolean, note?: string): Promise<EventDocument> {
    const event = await this.getById(eventId);
    if (event.status !== EventStatus.PendingReview) {
      throw AppException.unprocessable(ErrorCode.EventInvalidTransition, 'Only events pending review can be approved or rejected');
    }
    await this.transition(event, approve ? EventStatus.Published : EventStatus.Draft, {
      reviewNote: note ?? null,
      ...(approve ? { publishedAt: new Date() } : {}),
    });
    await this.audit.record({
      actorId: adminId,
      actorType: ActorType.Admin,
      action: approve ? AuditAction.EventApproved : AuditAction.EventRejected,
      targetType: 'Event',
      targetId: event.id,
      before: { status: EventStatus.PendingReview },
      after: { status: approve ? EventStatus.Published : EventStatus.Draft, note },
    });
    if (approve) await this.ticketTypes.refreshEvent(event._id);
    await this.notifyHost(event, approve ? 'Approved' : 'Returned for changes', note);
    return this.getById(eventId);
  }

  async setFeatured(eventId: string, adminId: string, isFeatured: boolean, featuredRank = 0): Promise<EventDocument> {
    const event = await this.eventModel.findByIdAndUpdate(eventId, { $set: { isFeatured, featuredRank } }, { new: true }).exec();
    if (!event) throw AppException.notFound('Event');
    await this.audit.record({
      actorId: adminId,
      actorType: ActorType.Admin,
      action: AuditAction.EventFeatured,
      targetType: 'Event',
      targetId: eventId,
      after: { isFeatured, featuredRank },
    });
    return event;
  }

  /**
   * Status change via compare-and-set: fails if another actor changed the
   * status in the meantime.
   */
  async transition(event: EventDocument, to: EventStatus, extra: Record<string, unknown> = {}): Promise<void> {
    if (!canTransition(event.status, to)) {
      throw AppException.unprocessable(ErrorCode.EventInvalidTransition, `Cannot move event from ${event.status} to ${to}`);
    }
    const result = await this.eventModel.updateOne({ _id: event._id, status: event.status }, { $set: { status: to, ...extra } });
    if (result.modifiedCount === 0) throw AppException.conflict(ErrorCode.Conflict, 'The event changed while you were editing it. Reload and try again.');
    event.status = to;
  }

  // ---- Presenters --------------------------------------------------------------------

  async toSummaries(events: EventDocument[]): Promise<EventSummaryDto[]> {
    if (events.length === 0) return [];
    const [profiles, categories] = await Promise.all([
      this.hosts.findByUserIds([...new Set(events.map((e) => String(e.hostId)))].map((id) => new Types.ObjectId(id))),
      this.categoryModel.find({ _id: { $in: events.map((e) => e.categoryId) } }).exec(),
    ]);
    const profileByUser = new Map(profiles.map((p) => [String(p.userId), p]));
    const categoryById = new Map(categories.map((c) => [c.id as string, c]));
    return events.map((e) => this.toSummary(e, profileByUser.get(String(e.hostId)) ?? null, categoryById.get(String(e.categoryId)) ?? null));
  }

  toSummary(event: EventDocument, profile: HostProfileDocument | null, category: CategoryDocument | null): EventSummaryDto {
    return {
      id: event.id,
      slug: event.slug,
      title: event.title,
      bannerUrl: event.bannerUrl,
      startAt: event.startAt,
      endAt: event.endAt,
      timezone: event.timezone,
      isVirtual: event.isVirtual,
      city: event.venue?.city,
      venueName: event.venue?.name,
      category: category ? { id: category.id, name: category.name, slug: category.slug } : undefined,
      minPriceMinor: event.minPriceMinor,
      maxPriceMinor: event.maxPriceMinor,
      currency: event.currency,
      isFree: event.maxPriceMinor === 0,
      status: event.status,
      host: profile ? { hostId: String(profile.userId), displayName: profile.displayName, isVerified: this.hosts.isVerified(profile) } : undefined,
      shareUrl: this.shareUrl(event),
    };
  }

  toDetail(event: EventDocument, types: TicketTypeDocument[], profile: HostProfileDocument | null, category: CategoryDocument | null): EventDetailDto {
    const summary = this.toSummary(event, profile, category);
    const plain = event.description.replace(/\s+/g, ' ').trim();
    const now = new Date();
    return {
      ...summary,
      isPast: event.status === EventStatus.Cancelled || event.status === EventStatus.Ended || event.endAt <= now,
      salesOpen: (event.status === EventStatus.Published || event.status === EventStatus.SoldOut) && event.endAt > now,
      description: event.description,
      gallery: event.gallery,
      venue: plainVenue(event.venue),
      refundPolicy: this.refundPolicySummary(event.refundPolicy),
      feeBearer: event.feeBearer,
      customQuestions: event.customQuestions.map((q) => ({ key: q.key, label: q.label, type: q.type, options: q.options, required: q.required })),
      ticketTypes: types.map((t) => toPublicTicketType(t, event.startAt)),
      hostProfile: profile ? toPublicHostProfile(profile) : undefined,
      seo: {
        title: `${event.title} | Slotty`,
        description: `${formatLagosDate(event.startAt)}${event.venue?.city ? ` · ${event.venue.city}` : ''}. ${plain.slice(0, 140)}`,
        imageUrl: event.bannerUrl,
        url: summary.shareUrl,
      },
    };
  }

  async toHostView(event: EventDocument): Promise<HostEventDto> {
    const [types, profile, category, withUrl] = await Promise.all([
      this.ticketTypes.listForEvent(event._id),
      this.hosts.getByUserId(event.hostId).catch(() => null),
      this.categoryModel.findById(event.categoryId).exec(),
      this.eventModel.findById(event._id, { onlineUrl: 1 }).select('+onlineUrl').lean().exec(),
    ]);
    const { ticketTypes: _publicTypes, ...detail } = this.toDetail(event, types, profile, category);
    const totals = types.reduce(
      (acc, t) => ({ capacity: acc.capacity + t.capacity, sold: acc.sold + t.soldCount, reserved: acc.reserved + t.reservedCount }),
      { capacity: 0, sold: 0, reserved: 0 },
    );
    return {
      ...detail,
      ticketTypes: types.map((t) => toHostTicketType(t, event.startAt)),
      onlineUrl: withUrl?.onlineUrl ?? null,
      reviewNote: event.reviewNote,
      cancellationReason: event.cancellationReason,
      suspensionReason: event.suspensionReason,
      publishedAt: event.publishedAt,
      totals: { ...totals, remaining: Math.max(0, totals.capacity - totals.sold - totals.reserved) },
      createdAt: event.createdAt,
    };
  }

  refundPolicySummary(policy: RefundPolicy): RefundPolicyResponseDto {
    return describeRefundPolicy(policy);
  }

  shareUrl(event: Pick<Event, 'slug'>): string {
    return `${this.config.get('frontendUrl', { infer: true })}/events/${event.slug}`;
  }

  // ---- Internals ---------------------------------------------------------------------

  private async resolveLocation(isVirtual: boolean, city: string | undefined): Promise<{ name: string; slug: string } | null> {
    if (isVirtual) return null;
    if (!city) throw AppException.badRequest(ErrorCode.ValidationFailed, 'venue.city is required for in-person events');
    const found = await this.siteContent.findActiveCity(city);
    if (!found) {
      const available = (await this.siteContent.listCities()).map((c) => c.name);
      throw AppException.badRequest(ErrorCode.ValidationFailed, `Slotty is not live in "${city}" yet`, { availableCities: available });
    }
    return { name: found.name, slug: found.slug };
  }

  private validateSchedule(startAt: Date, endAt: Date, requireFuture: boolean): void {
    if (endAt <= startAt) throw AppException.badRequest(ErrorCode.ValidationFailed, 'End time must be after start time');
    if (requireFuture && startAt <= new Date()) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Start time must be in the future');
    if (endAt.getTime() - startAt.getTime() > 31 * 86_400_000) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, 'Events can last at most 31 days');
    }
  }

  private validateTimezone(tz: string | undefined): void {
    if (!tz) return;
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
    } catch {
      throw AppException.badRequest(ErrorCode.ValidationFailed, 'Unknown time zone');
    }
  }

  private validateRefundPolicy(policy: { type: RefundPolicyType; refundDeadline?: Date } | undefined, startAt: Date): void {
    if (policy?.type === RefundPolicyType.UntilDate && policy.refundDeadline && policy.refundDeadline > startAt) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, 'Refund deadline must be before the event starts');
    }
  }

  private validateQuestions(questions: { key: string }[] | undefined): void {
    if (!questions) return;
    const keys = questions.map((q) => q.key);
    if (new Set(keys).size !== keys.length) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Question keys must be unique');
  }

  private describeMaterialChanges(
    before: { startAt: Date; endAt: Date; venue: Event['venue']; isVirtual: boolean; onlineUrl?: string | null },
    after: EventDocument,
  ): string[] {
    const changes: string[] = [];
    if (before.startAt.getTime() !== after.startAt.getTime() || before.endAt.getTime() !== after.endAt.getTime()) {
      changes.push(`New date and time: ${formatLagosDate(after.startAt)}`);
    }
    if (before.isVirtual !== after.isVirtual) {
      changes.push(after.isVirtual ? 'The event is now online. Use your ticket page to join.' : `The event is now in person at ${after.venue.name ?? ''}`);
    } else if (!after.isVirtual && (before.venue.name !== after.venue.name || before.venue.address !== after.venue.address || before.venue.city !== after.venue.city)) {
      changes.push(`New venue: ${[after.venue.name, after.venue.address, after.venue.city].filter(Boolean).join(', ')}`);
    } else if (after.isVirtual && before.onlineUrl !== after.onlineUrl) {
      changes.push('The online joining link has changed. Use your ticket page to join.');
    }
    return changes;
  }

  /** Emails every distinct ticket holder about a date/venue change (spec 5.3). */
  private async notifyTicketHolders(event: EventDocument, changes: string[]): Promise<void> {
    const holders = await this.ticketModel.aggregate<{ _id: Types.ObjectId }>([
      { $match: { eventId: event._id, status: { $in: [TicketStatus.Valid, TicketStatus.Used] } } },
      { $group: { _id: '$ownerUserId' } },
    ]);
    const users = await this.userModel
      .find({ _id: { $in: holders.map((h) => h._id) }, email: { $type: 'string' } }, { email: 1 })
      .lean()
      .exec();
    const changeKey = `${event.startAt.toISOString()}|${event.venue?.address ?? ''}|${event.isVirtual}`;
    for (const user of users) {
      await this.notifications.queue({
        channel: NotificationChannel.Email,
        to: String(user.email),
        userId: String(user._id),
        template: NotificationTemplate.EventChanged,
        variables: { eventTitle: event.title, changes, ticketsUrl: `${this.config.get('frontendUrl', { infer: true })}/tickets` },
        dedupeKey: `event-changed:${event.id}:${changeKey}:${String(user._id)}`,
      });
    }
    this.logger.log({ msg: 'Queued event change notifications', eventId: event.id, recipients: users.length });
  }

  private async notifyHost(event: EventDocument, decision: string, note?: string): Promise<void> {
    const user = await this.userModel.findById(event.hostId, { email: 1 }).lean().exec();
    if (!user?.email) return;
    await this.notifications.queue({
      channel: NotificationChannel.Email,
      to: String(user.email),
      userId: String(event.hostId),
      template: NotificationTemplate.EventReviewDecision,
      variables: { eventTitle: event.title, decision, note },
    });
  }

  /** Guard used by checkout. */
  assertSellable(event: EventDocument): void {
    if (event.status !== EventStatus.Published && event.status !== EventStatus.SoldOut) {
      throw new AppException(ErrorCode.EventNotSellable, 'Tickets for this event are not on sale', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    if (event.endAt <= new Date()) {
      throw new AppException(ErrorCode.EventNotSellable, 'This event has ended', HttpStatus.UNPROCESSABLE_ENTITY);
    }
  }
}

/** Time window of the public catalogue. Never includes drafts, events in review or suspended events. */
function publicWhenFilter(when: EventWhen, now: Date): FilterQuery<Event> {
  const live = [EventStatus.Published, EventStatus.SoldOut];
  if (when === EventWhen.Upcoming) return { status: { $in: live }, endAt: { $gte: now } };
  const past: FilterQuery<Event>[] = [
    { status: { $in: [EventStatus.Ended, EventStatus.Cancelled] } },
    // Ended but not yet marked ENDED by the maintenance job.
    { status: { $in: live }, endAt: { $lt: now } },
  ];
  if (when === EventWhen.Past) return { $or: past };
  return { status: { $in: [...live, EventStatus.Ended, EventStatus.Cancelled] } };
}

function publicStatusFilter(status: PublicStatusFilter, now: Date): FilterQuery<Event> {
  switch (status) {
    case 'PUBLISHED':
      return { status: EventStatus.Published, endAt: { $gte: now } };
    case 'SOLD_OUT':
      return { status: EventStatus.SoldOut, endAt: { $gte: now } };
    case 'CANCELLED':
      return { status: EventStatus.Cancelled };
    default: // ENDED / COMPLETED
      return { $or: [{ status: EventStatus.Ended }, { status: { $in: [EventStatus.Published, EventStatus.SoldOut] }, endAt: { $lt: now } }] };
  }
}

/** Reports ENDED for events past their end time that the maintenance job has not marked yet. */
function withEffectiveStatus<T extends { status: EventStatus; endAt: Date }>(event: T, now: Date): T {
  const live = event.status === EventStatus.Published || event.status === EventStatus.SoldOut;
  return live && new Date(event.endAt) <= now ? { ...event, status: EventStatus.Ended } : event;
}
