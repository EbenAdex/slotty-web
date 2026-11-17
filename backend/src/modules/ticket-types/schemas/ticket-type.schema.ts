import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

/**
 * Ticket inventory. `capacity` is the approved hard limit. `soldCount` and
 * `reservedCount` are ONLY changed by InventoryService through conditional
 * atomic updates inside transactions, and a collection-level validator
 * (see DatabaseBootstrapService) rejects any write where
 * soldCount + reservedCount > capacity.
 */
@Schema({ collection: 'ticket_types', timestamps: true })
export class TicketType {
  @Prop({ type: Types.ObjectId, ref: 'Event', required: true })
  eventId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 80 })
  name!: string;

  @Prop({ trim: true, maxlength: 500 })
  description?: string;

  /** Minor units (kobo). 0 means free. */
  @Prop({ required: true, min: 0 })
  priceMinor!: number;

  @Prop({ default: 'NGN' })
  currency!: string;

  @Prop({ required: true, min: 0 })
  capacity!: number;

  @Prop({ default: 0, min: 0 })
  soldCount!: number;

  @Prop({ default: 0, min: 0 })
  reservedCount!: number;

  @Prop({ type: Date })
  salesStartAt?: Date | null;

  @Prop({ type: Date })
  salesEndAt?: Date | null;

  @Prop({ default: 1, min: 1 })
  minPerOrder!: number;

  @Prop({ default: 10, min: 1 })
  maxPerOrder!: number;

  @Prop({ default: true })
  isActive!: boolean;

  @Prop({ default: 0 })
  sortOrder!: number;

  /** Set when the first ticket is sold. From then on capacity changes go through capacity requests. */
  @Prop({ type: Date })
  firstSoldAt?: Date | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export type TicketTypeDocument = HydratedDocument<TicketType>;
export const TicketTypeSchema = SchemaFactory.createForClass(TicketType);
TicketTypeSchema.index({ eventId: 1, sortOrder: 1 });
TicketTypeSchema.index({ eventId: 1, name: 1 }, { unique: true });
