import { Global, Module } from '@nestjs/common';
import { EventAvailabilityService } from './event-availability.service';
import { InventoryService } from './inventory.service';
import { TicketTypesService } from './ticket-types.service';

/** Host-facing ticket type routes live in EventsModule (nested under /host/events/:id). */
@Global()
@Module({
  providers: [TicketTypesService, InventoryService, EventAvailabilityService],
  exports: [TicketTypesService, InventoryService, EventAvailabilityService],
})
export class TicketTypesModule {}
