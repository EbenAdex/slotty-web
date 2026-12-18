import { Global, Module } from '@nestjs/common';
import { AdminEventsController, HostEventsController, PublicEventsController } from './events.controller';
import { PublicHostsController } from './public-hosts.controller';
import { EventsService } from './events.service';

@Global()
@Module({
  controllers: [PublicEventsController, HostEventsController, AdminEventsController, PublicHostsController],
  providers: [EventsService],
  exports: [EventsService],
})
export class EventsModule {}
