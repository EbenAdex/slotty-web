import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminRole, AdminRoleSchema, AdminUser, AdminUserSchema } from '../modules/admin/schemas/admin.schemas';
import { DailyVisitorStat, DailyVisitorStatSchema, VisitorDayMarker, VisitorDayMarkerSchema } from '../modules/analytics/schemas/visitor-stats.schemas';
import { Approval, ApprovalSchema } from '../modules/approvals/schemas/approval.schema';
import { AuditLog, AuditLogSchema, Counter, CounterSchema } from '../modules/audit-logs/schemas/audit-log.schema';
import { OtpCode, OtpCodeSchema } from '../modules/auth/schemas/otp-code.schema';
import { RefreshSession, RefreshSessionSchema } from '../modules/auth/schemas/refresh-session.schema';
import { CapacityRequest, CapacityRequestSchema } from '../modules/capacity-requests/schemas/capacity-request.schema';
import { Category, CategorySchema } from '../modules/categories/schemas/category.schema';
import { Consent, ConsentSchema, DataRequest, DataRequestSchema } from '../modules/consents/schemas/consent.schemas';
import { DataBreach, DataBreachSchema } from '../modules/compliance/breach.schema';
import { Dispute, DisputeSchema } from '../modules/disputes/dispute.schema';
import { SupportTicket, SupportTicketSchema } from '../modules/support/support-ticket.schema';
import { Event, EventSchema } from '../modules/events/schemas/event.schema';
import { GateStaff, GateStaffSchema } from '../modules/gate-staff/schemas/gate-staff.schema';
import { HostProfile, HostProfileSchema } from '../modules/hosts/schemas/host-profile.schema';
import {
  EmailSuppression,
  EmailSuppressionSchema,
  HostMessage,
  HostMessageSchema,
  Notification,
  NotificationSchema,
} from '../modules/notifications/schemas/notification.schemas';
import { Order, OrderSchema } from '../modules/orders/schemas/order.schema';
import { Payment, PaymentSchema, WebhookEvent, WebhookEventSchema } from '../modules/payments/schemas/payment.schema';
import { Payout, PayoutSchema } from '../modules/payouts/schemas/payout.schema';
import { PlatformSetting, PlatformSettingSchema } from '../modules/platform-settings/schemas/platform-setting.schema';
import { Refund, RefundSchema } from '../modules/refunds/schemas/refund.schema';
import { ReportedEvent, ReportedEventSchema } from '../modules/reports/schemas/reported-event.schema';
import { Reservation, ReservationSchema } from '../modules/reservations/schemas/reservation.schema';
import { City, CitySchema, SiteBanner, SiteBannerSchema } from '../modules/site-content/schemas/site-content.schemas';
import { TicketType, TicketTypeSchema } from '../modules/ticket-types/schemas/ticket-type.schema';
import { CheckInLog, CheckInLogSchema, Ticket, TicketSchema } from '../modules/tickets/schemas/ticket.schema';
import { User, UserSchema } from '../modules/users/schemas/user.schema';
import {
  AdminNotification,
  AdminNotificationSchema,
  Director,
  DirectorAttribution,
  DirectorAttributionSchema,
  DirectorCode,
  DirectorCodeSchema,
  DirectorSchema,
} from '../modules/directors/directors.schemas';

/**
 * Registers every Mongoose model once and exposes them globally.
 *
 * Schemas live next to their owning domain module, but registering them
 * centrally avoids circular module imports between closely related domains
 * (orders <-> payments <-> tickets <-> refunds). Business rules still live
 * only in each domain's services.
 */
const MODELS = MongooseModule.forFeature([
  { name: User.name, schema: UserSchema },
  { name: OtpCode.name, schema: OtpCodeSchema },
  { name: RefreshSession.name, schema: RefreshSessionSchema },
  { name: HostProfile.name, schema: HostProfileSchema },
  { name: Dispute.name, schema: DisputeSchema },
  { name: DataBreach.name, schema: DataBreachSchema },
  { name: SupportTicket.name, schema: SupportTicketSchema },
  { name: Category.name, schema: CategorySchema },
  { name: City.name, schema: CitySchema },
  { name: SiteBanner.name, schema: SiteBannerSchema },
  { name: Event.name, schema: EventSchema },
  { name: TicketType.name, schema: TicketTypeSchema },
  { name: Order.name, schema: OrderSchema },
  { name: Reservation.name, schema: ReservationSchema },
  { name: Payment.name, schema: PaymentSchema },
  { name: WebhookEvent.name, schema: WebhookEventSchema },
  { name: Ticket.name, schema: TicketSchema },
  { name: CheckInLog.name, schema: CheckInLogSchema },
  { name: GateStaff.name, schema: GateStaffSchema },
  { name: CapacityRequest.name, schema: CapacityRequestSchema },
  { name: Refund.name, schema: RefundSchema },
  { name: Payout.name, schema: PayoutSchema },
  { name: Approval.name, schema: ApprovalSchema },
  { name: AdminUser.name, schema: AdminUserSchema },
  { name: AdminRole.name, schema: AdminRoleSchema },
  { name: AuditLog.name, schema: AuditLogSchema },
  { name: Counter.name, schema: CounterSchema },
  { name: Consent.name, schema: ConsentSchema },
  { name: DataRequest.name, schema: DataRequestSchema },
  { name: Notification.name, schema: NotificationSchema },
  { name: EmailSuppression.name, schema: EmailSuppressionSchema },
  { name: HostMessage.name, schema: HostMessageSchema },
  { name: PlatformSetting.name, schema: PlatformSettingSchema },
  { name: ReportedEvent.name, schema: ReportedEventSchema },
  { name: DailyVisitorStat.name, schema: DailyVisitorStatSchema },
  { name: VisitorDayMarker.name, schema: VisitorDayMarkerSchema },
  { name: Director.name, schema: DirectorSchema },
  { name: DirectorCode.name, schema: DirectorCodeSchema },
  { name: DirectorAttribution.name, schema: DirectorAttributionSchema },
  { name: AdminNotification.name, schema: AdminNotificationSchema },
]);

@Global()
@Module({ imports: [MODELS], exports: [MODELS] })
export class ModelsModule {}
