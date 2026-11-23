import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { CapacityRequestStatus } from '../../../common/enums';

@Schema({ collection: 'capacity_requests', timestamps: true })
export class CapacityRequest {
  @Prop({ type: Types.ObjectId, ref: 'Event', required: true }) eventId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'TicketType', required: true }) ticketTypeId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) hostId!: Types.ObjectId;
  /** Snapshot when the request was made. */
  @Prop({ required: true }) currentCapacity!: number;
  @Prop({ required: true }) soldAtRequest!: number;
  @Prop({ required: true, min: 1 }) requestedCapacity!: number;
  @Prop({ required: true, maxlength: 1000 }) reason!: string;
  @Prop({ type: String, enum: CapacityRequestStatus, default: CapacityRequestStatus.Pending })
  status!: CapacityRequestStatus;
  /** May differ from requestedCapacity ("approve a different number"). */
  @Prop({ type: Number }) approvedCapacity?: number | null;
  @Prop({ type: Types.ObjectId, ref: 'User' }) decidedBy?: Types.ObjectId | null;
  @Prop({ type: String, maxlength: 1000 }) decisionNote?: string | null;
  @Prop({ type: Date }) decidedAt?: Date | null;
  createdAt!: Date;
}

export type CapacityRequestDocument = HydratedDocument<CapacityRequest>;
export const CapacityRequestSchema = SchemaFactory.createForClass(CapacityRequest);
CapacityRequestSchema.index({ status: 1, createdAt: 1 });
CapacityRequestSchema.index({ hostId: 1, createdAt: -1 });
// At most one pending request per ticket type.
CapacityRequestSchema.index(
  { ticketTypeId: 1 },
  { unique: true, partialFilterExpression: { status: CapacityRequestStatus.Pending } },
);
