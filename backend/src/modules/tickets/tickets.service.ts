import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';
import { EventStatus, TicketStatus } from '../../common/enums';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PaginationMeta } from '../../common/dto/api-response';
import { AppException } from '../../common/exceptions/app.exception';
import { randomReadableCode, randomToken } from '../../common/utils/crypto.util';
import { formatNaira } from '../../common/utils/money.util';
import { AppConfig } from '../../config/configuration';
import { Event, EventDocument } from '../events/schemas/event.schema';
import { HostProfile } from '../hosts/schemas/host-profile.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { formatLagosDate, NotificationTemplate } from '../notifications/templates';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { TicketDetailDto, TicketDisplayStatus, TicketDto, TicketHistoryEntryDto } from './dto/ticket.dto';
import { QrTokenService } from './qr-token.service';
import { CheckInLog, Ticket, TicketDocument } from './schemas/ticket.schema';

/** Gmail and most clients handle this many inline images comfortably; the rest stay in the app. */
const MAX_EMAIL_QR_CODES = 20;

@Injectable()
export class TicketsService implements OnModuleInit {
  constructor(
    @InjectModel(Ticket.name) private readonly ticketModel: Model<Ticket>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(CheckInLog.name) private readonly checkInLogModel: Model<CheckInLog>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(HostProfile.name) private readonly profileModel: Model<HostProfile>,
    private readonly qr: QrTokenService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    // QR codes are generated when the email is sent and never stored in the notification record.
    this.notifications.registerEmailEnricher(NotificationTemplate.OrderConfirmed, (variables) => this.orderEmailQrCodes(String(variables.orderReference ?? '')));
  }

  /** Inline QR images for every still-valid ticket of an order (attached to the confirmation email). */
  async orderEmailQrCodes(orderReference: string) {
    const order = orderReference ? await this.orderModel.findOne({ reference: orderReference }, { _id: 1 }).lean().exec() : null;
    if (!order) return {};
    const tickets = await this.ticketModel.find({ orderId: order._id, status: TicketStatus.Valid }).select('+qrNonce').sort({ seq: 1 }).exec();
    const shown = tickets.slice(0, MAX_EMAIL_QR_CODES);
    const attachments = await Promise.all(
      shown.map(async (t) => ({
        filename: `slotty-ticket-${t.publicId}.png`,
        content: (await QRCode.toBuffer(this.qr.build(t.publicId, t.qrNonce), { errorCorrectionLevel: 'M', margin: 2, width: 480 })).toString('base64'),
        contentId: `qr-${t.publicId}`,
      })),
    );
    return {
      attachments,
      variables: {
        qrTickets: shown.map((t) => ({ publicId: t.publicId, ticketTypeName: t.ticketTypeName, contentId: `qr-${t.publicId}` })),
        qrOmitted: tickets.length - shown.length,
      },
    };
  }

  /**
   * Issues one ticket per admission for a paid (or free) order. Runs inside
   * the fulfilment transaction. The unique (orderId, seq) index makes
   * duplicate issuance impossible even if fulfilment were attempted twice.
   */
  async issueForOrder(order: OrderDocument, session: ClientSession): Promise<TicketDocument[]> {
    const docs: Partial<Ticket>[] = [];
    let seq = 0;
    for (const item of order.items) {
      for (let i = 0; i < item.quantity; i++) {
        docs.push({
          publicId: `TKT-${randomReadableCode(12)}`,
          orderId: order._id,
          seq: seq++,
          eventId: order.eventId,
          ticketTypeId: item.ticketTypeId,
          ticketTypeName: item.name,
          ownerUserId: order.userId,
          holderName: order.buyer.name,
          unitPriceMinor: item.unitPriceMinor,
          qrNonce: randomToken(16),
          status: TicketStatus.Valid,
        });
      }
    }
    return this.ticketModel.create(docs, { session, ordered: true });
  }

  /** A buyer's tickets. Tickets are never deleted, so past events stay in the history. */
  async listMine(userId: string, page: number, limit: number, when: 'upcoming' | 'past' | 'all' = 'all'): Promise<{ items: TicketDto[]; meta: PaginationMeta }> {
    const owner = new Types.ObjectId(userId);
    const filter: Record<string, unknown> = { ownerUserId: owner };
    if (when !== 'all') {
      // Only this user's events, so the lookup stays small however many events exist.
      const eventIds = await this.ticketModel.distinct('eventId', { ownerUserId: owner });
      const now = new Date();
      const match =
        when === 'upcoming'
          ? { _id: { $in: eventIds }, endAt: { $gte: now }, status: { $ne: EventStatus.Cancelled } }
          : { _id: { $in: eventIds }, $or: [{ endAt: { $lt: now } }, { status: EventStatus.Cancelled }] };
      const events = await this.eventModel.find(match, { _id: 1 }).lean().exec();
      filter.eventId = { $in: events.map((e) => e._id) };
    }
    const [tickets, total] = await Promise.all([
      this.ticketModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).exec(),
      this.ticketModel.countDocuments(filter),
    ]);
    return { items: await this.present(tickets), meta: buildPaginationMeta(page, limit, total) };
  }

  async getMine(userId: string, publicId: string): Promise<TicketDocument> {
    const ticket = await this.ticketModel.findOne({ publicId, ownerUserId: new Types.ObjectId(userId) }).select('+qrNonce').exec();
    if (!ticket) throw AppException.notFound('Ticket');
    return ticket;
  }

  async getDetail(userId: string, publicId: string): Promise<TicketDetailDto> {
    const ticket = await this.getMine(userId, publicId);
    const [dto] = await this.present([ticket]);
    const qrPayload = this.qr.build(ticket.publicId, ticket.qrNonce);
    return { ...dto, qrPayload, qrImageDataUrl: await QRCode.toDataURL(qrPayload, { errorCorrectionLevel: 'M', margin: 2, width: 360 }) };
  }

  async qrPng(userId: string, publicId: string): Promise<Buffer> {
    const ticket = await this.getMine(userId, publicId);
    return QRCode.toBuffer(this.qr.build(ticket.publicId, ticket.qrNonce), { errorCorrectionLevel: 'M', margin: 2, width: 512 });
  }

  async history(userId: string, publicId: string): Promise<TicketHistoryEntryDto[]> {
    const ticket = await this.getMine(userId, publicId);
    const logs = await this.checkInLogModel.find({ ticketId: ticket._id }).sort({ scannedAt: 1 }).lean().exec();
    return logs.map((l) => ({ result: l.result, scannedAt: l.scannedAt, offline: l.offline }));
  }

  /** Printable A6 ticket. No QR for tickets that are no longer admissible. */
  async pdf(userId: string, publicId: string): Promise<Buffer> {
    const ticket = await this.getMine(userId, publicId);
    const event = await this.eventModel.findById(ticket.eventId).exec();
    if (!event) throw AppException.notFound('Event');
    const admissible = ticket.status === TicketStatus.Valid;
    const qrPng = admissible ? await QRCode.toBuffer(this.qr.build(ticket.publicId, ticket.qrNonce), { margin: 1, width: 600 }) : null;

    const doc = new PDFDocument({ size: 'A6', margin: 24, info: { Title: `${event.title} ticket`, Author: 'Slotty' } });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });
    doc.fontSize(16).text(event.title, { align: 'center' });
    doc.moveDown(0.3).fontSize(9).text(formatLagosDate(event.startAt), { align: 'center' });
    doc.text(event.isVirtual ? 'Online event' : [event.venue.name, event.venue.address, event.venue.city].filter(Boolean).join(', '), { align: 'center' });
    doc.moveDown(0.6);
    if (qrPng) {
      doc.image(qrPng, (doc.page.width - 170) / 2, doc.y, { width: 170 });
      doc.moveDown(10.5);
    } else {
      doc.moveDown(1).fontSize(14).fillColor('#b00020').text(`NOT VALID (${ticket.status})`, { align: 'center' }).fillColor('#000');
      doc.moveDown(1);
    }
    doc.fontSize(10).text(`${ticket.ticketTypeName} · ${ticket.unitPriceMinor === 0 ? 'Free' : formatNaira(ticket.unitPriceMinor)}`, { align: 'center' });
    doc.text(`Holder: ${ticket.holderName}`, { align: 'center' });
    doc.fontSize(8).text(`Ticket ${ticket.publicId}`, { align: 'center' });
    doc.moveDown(0.5).fontSize(7).fillColor('#555').text('One entry per QR code. Do not share this ticket.', { align: 'center' });
    doc.end();
    return done;
  }

  /** iCalendar file for "add to calendar". */
  async calendar(userId: string, publicId: string): Promise<string> {
    const ticket = await this.getMine(userId, publicId);
    const event = await this.eventModel.findById(ticket.eventId).exec();
    if (!event) throw AppException.notFound('Event');
    const fmt = (d: Date): string => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const esc = (s: string): string => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const location = event.isVirtual ? 'Online' : [event.venue.name, event.venue.address, event.venue.city].filter(Boolean).join(', ');
    const url = `${this.config.get('frontendUrl', { infer: true })}/events/${event.slug}`;
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SlottyAfrica Limited//Slotty//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${ticket.publicId}@slotty.africa`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${fmt(event.startAt)}`,
      `DTEND:${fmt(event.endAt)}`,
      `SUMMARY:${esc(event.title)}`,
      `LOCATION:${esc(location)}`,
      `URL:${url}`,
      `DESCRIPTION:${esc(`Ticket ${ticket.publicId} (${ticket.ticketTypeName}). ${url}`)}`,
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n');
  }

  async present(tickets: TicketDocument[]): Promise<TicketDto[]> {
    if (tickets.length === 0) return [];
    const events = await this.eventModel.find({ _id: { $in: [...new Set(tickets.map((t) => String(t.eventId)))] } }).exec();
    const orders = await this.orderModel.find({ _id: { $in: tickets.map((t) => t.orderId) } }, { reference: 1 }).lean().exec();
    const profiles = await this.profileModel
      .find({ userId: { $in: [...new Set(events.map((e) => String(e.hostId)))].map((id) => new Types.ObjectId(id)) } }, { userId: 1, displayName: 1, organisationName: 1 })
      .lean()
      .exec();
    const eventById = new Map(events.map((e) => [e.id as string, e]));
    const refById = new Map(orders.map((o) => [String(o._id), o.reference]));
    const hostByUser = new Map(profiles.map((p) => [String(p.userId), { hostId: String(p.userId), displayName: p.displayName, organisationName: p.organisationName }]));
    const now = new Date();
    return tickets.map((t) => {
      const event = eventById.get(String(t.eventId));
      return this.toDto(t, event, refById.get(String(t.orderId)) ?? '', event ? (hostByUser.get(String(event.hostId)) ?? null) : null, now);
    });
  }

  private toDto(
    t: TicketDocument,
    event: EventDocument | undefined,
    orderReference: string,
    host: TicketDto['host'] = null,
    now = new Date(),
  ): TicketDto {
    const live = event && (event.status === EventStatus.Published || event.status === EventStatus.SoldOut);
    const eventStatus = event ? (live && event.endAt <= now ? EventStatus.Ended : event.status) : EventStatus.Ended;
    const over = !event || eventStatus === EventStatus.Ended || event.endAt <= now;
    let displayStatus: TicketDisplayStatus;
    if (t.status === TicketStatus.Used) displayStatus = 'CHECKED_IN';
    else if (t.status === TicketStatus.Refunded) displayStatus = 'REFUNDED';
    else if (t.status === TicketStatus.Cancelled) displayStatus = event?.status === EventStatus.Cancelled ? 'EVENT_CANCELLED' : 'CANCELLED';
    else if (event?.status === EventStatus.Cancelled) displayStatus = 'EVENT_CANCELLED';
    else displayStatus = over ? 'EXPIRED' : 'UPCOMING';
    return {
      displayStatus,
      attended: t.status === TicketStatus.Used,
      eventSlug: event?.slug ?? '',
      eventTitle: event?.title ?? '',
      startAt: event?.startAt as Date,
      endAt: event?.endAt as Date,
      eventStatus,
      host,
      id: t.publicId,
      orderReference,
      ticketTypeName: t.ticketTypeName,
      holderName: t.holderName,
      unitPriceMinor: t.unitPriceMinor,
      status: t.status,
      usedAt: t.usedAt,
      issuedAt: t.createdAt,
      event: event
        ? {
            id: event.id,
            title: event.title,
            slug: event.slug,
            bannerUrl: event.bannerUrl,
            startAt: event.startAt,
            endAt: event.endAt,
            timezone: event.timezone,
            isVirtual: event.isVirtual,
            venueName: event.venue?.name,
            venueAddress: event.venue?.address,
            city: event.venue?.city,
            mapUrl: event.venue?.mapUrl,
          }
        : ({ id: String(t.eventId) } as TicketDto['event']),
    };
  }
}
