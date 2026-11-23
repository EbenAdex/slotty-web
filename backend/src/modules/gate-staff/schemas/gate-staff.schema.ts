import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

/**
 * Scan-only access granted by a host to a user. Scope is either all of the
 * host's events or an explicit list. Revoking sets isActive=false.
 */
@Schema({ collection: 'gate_staff', timestamps: true })
export class GateStaff {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  hostId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ trim: true, maxlength: 80 })
  label?: string;

  @Prop({ default: false })
  allEvents!: boolean;

  @Prop({ type: [{ type: Types.ObjectId, ref: 'Event' }], default: [] })
  eventIds!: Types.ObjectId[];

  @Prop({ default: true })
  isActive!: boolean;

  createdAt!: Date;
}

export type GateStaffDocument = HydratedDocument<GateStaff>;
export const GateStaffSchema = SchemaFactory.createForClass(GateStaff);
GateStaffSchema.index({ hostId: 1, userId: 1 }, { unique: true });
GateStaffSchema.index({ userId: 1, isActive: 1 });
