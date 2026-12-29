import { DirectorsModule } from './modules/directors/directors.module';
import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Request } from 'express';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor';
import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware';
import { RedisThrottlerStorage } from './common/throttling/redis-throttler.storage';
import { AppConfig, loadConfiguration } from './config/configuration';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health/health.controller';
import { JobsModule } from './jobs/jobs.module';
import { RedisConnectionFactory } from './jobs/redis-connection.factory';
import { AdminModule } from './modules/admin/admin.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { ApprovalsModule } from './modules/approvals/approvals.module';
import { AuditLogsModule } from './modules/audit-logs/audit-logs.module';
import { AuthModule } from './modules/auth/auth.module';
import { CapacityRequestsModule } from './modules/capacity-requests/capacity-requests.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { CheckInModule } from './modules/check-in/check-in.module';
import { ConsentsModule } from './modules/consents/consents.module';
import { EventsModule } from './modules/events/events.module';
import { GateStaffModule } from './modules/gate-staff/gate-staff.module';
import { HostsModule } from './modules/hosts/hosts.module';
import { HostDashboardModule } from './modules/host-dashboard/host-dashboard.module';
import { DisputesModule } from './modules/disputes/disputes.module';
import { BreachesModule } from './modules/compliance/breaches.module';
import { SupportModule } from './modules/support/support.module';
import { EventLifecycleModule } from './modules/event-lifecycle/event-lifecycle.module';
import { MaintenanceModule } from './modules/maintenance/maintenance.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PayoutsModule } from './modules/payouts/payouts.module';
import { PlatformSettingsModule } from './modules/platform-settings/platform-settings.module';
import { RefundsModule } from './modules/refunds/refunds.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ReservationsModule } from './modules/reservations/reservations.service';
import { PaymentProviderModule } from './modules/payments/provider/payment-provider.module';
import { SiteContentModule } from './modules/site-content/site-content.module';
import { TicketTypesModule } from './modules/ticket-types/ticket-types.module';
import { TicketsModule } from './modules/tickets/tickets.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { UsersModule } from './modules/users/users.module';

// Validated once, at import time, so a bad environment fails before anything connects.
const appConfig = loadConfiguration();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => appConfig] }),
    JwtModule.register({ global: true }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService, RedisConnectionFactory],
      useFactory: (config: ConfigService<AppConfig, true>, redis: RedisConnectionFactory) => ({
        // Default for every route; sensitive routes set tighter limits with @Throttle.
        throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
        skipIf: () => !config.get('rateLimitEnabled', { infer: true }),
        storage: config.get('queueDriver', { infer: true }) === 'bullmq' ? new RedisThrottlerStorage(redis.create('throttler')) : undefined,
        getTracker: (req: Record<string, unknown>) => String((req as unknown as Request).ip ?? 'unknown'),
      }),
    }),
    DatabaseModule,
    JobsModule.forRoot(appConfig.queueDriver),
    AuditLogsModule,
    PlatformSettingsModule,
    NotificationsModule,
    UsersModule,
    AuthModule,
    AdminModule,
    ApprovalsModule,
    HostsModule,
    CategoriesModule,
    SiteContentModule,
    EventsModule,
    TicketTypesModule,
    ReservationsModule,
    PaymentProviderModule,
    OrdersModule,
    PaymentsModule,
    TicketsModule,
    CheckInModule,
    GateStaffModule,
    CapacityRequestsModule,
    RefundsModule,
    PayoutsModule,
    ReportsModule,
    ConsentsModule,
    AnalyticsModule,
    UploadsModule,
    DirectorsModule,
    MaintenanceModule,
    HostDashboardModule,
    DisputesModule,
    BreachesModule,
    SupportModule,
    EventLifecycleModule,
  ],
  controllers: [HealthController],
  providers: [
    // Order matters: rate limiting runs before authentication work.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes({ path: '{*splat}', method: RequestMethod.ALL });
  }
}
