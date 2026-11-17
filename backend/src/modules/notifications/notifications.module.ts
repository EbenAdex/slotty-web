import { Global, Module, Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../../config/configuration';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import {
  DisabledSmsProvider,
  EmailProvider,
  LogEmailProvider,
  LogSmsProvider,
  ResendEmailProvider,
  SmsProvider,
  TermiiSmsProvider,
  UnconfiguredWhatsAppProvider,
  WhatsAppProvider,
} from './providers/notification-providers';

const providers: Provider[] = [
  ResendEmailProvider,
  LogEmailProvider,
  TermiiSmsProvider,
  LogSmsProvider,
  DisabledSmsProvider,
  {
    provide: EmailProvider,
    inject: [ConfigService, ResendEmailProvider, LogEmailProvider],
    useFactory: (config: ConfigService<AppConfig, true>, resend: ResendEmailProvider, log: LogEmailProvider) =>
      config.get('email', { infer: true }).provider === 'resend' ? resend : log,
  },
  {
    provide: SmsProvider,
    inject: [ConfigService, TermiiSmsProvider, LogSmsProvider, DisabledSmsProvider],
    useFactory: (config: ConfigService<AppConfig, true>, termii: TermiiSmsProvider, log: LogSmsProvider, disabled: DisabledSmsProvider) => {
      const provider = config.get('sms', { infer: true }).provider;
      return provider === 'termii' ? termii : provider === 'log' ? log : disabled;
    },
  },
  { provide: WhatsAppProvider, useClass: UnconfiguredWhatsAppProvider },
  NotificationsService,
];

@Global()
@Module({
  controllers: [NotificationsController],
  providers,
  exports: [NotificationsService, EmailProvider, SmsProvider, LogEmailProvider, LogSmsProvider],
})
export class NotificationsModule {}
