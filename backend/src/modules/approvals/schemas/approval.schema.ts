import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ApprovalStatus, ApprovalType } from '../../../common/enums';

/**
 * Four-eyes control for sensitive operations. The person who requested an
 * action can never be the one who approves it.
 */
@Schema({ collection: 'approvals', timestamps: true })
export class Approval {
  @Prop({ type: String, enum: ApprovalType, required: true }) type!: ApprovalType;
  @Prop({ required: true }) targetType!: string;
  @Prop({ type: Types.ObjectId, required: true }) targetId!: Types.ObjectId;
  /** Non-sensitive summary shown to the approver (e.g. new bank name and last 4 digits). */
  @Prop({ type: Object, default: {} }) summary!: Record<string, unknown>;
  /** Encrypted payload applied on approval (e.g. the new account number). */
  @Prop({ type: String, select: false }) encryptedPayload?: string | null;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) requestedBy!: Types.ObjectId;
  @Prop({ type: String, enum: ApprovalStatus, default: ApprovalStatus.Pending }) status!: ApprovalStatus;
  @Prop({ type: Types.ObjectId, ref: 'User' }) decidedBy?: Types.ObjectId | null;
  @Prop({ type: Date }) decidedAt?: Date | null;
  @Prop({ type: String, maxlength: 1000 }) note?: string | null;
  createdAt!: Date;
}

export type ApprovalDocument = HydratedDocument<Approval>;
export const ApprovalSchema = SchemaFactory.createForClass(Approval);
ApprovalSchema.index({ status: 1, type: 1, createdAt: 1 });
ApprovalSchema.index(
  { type: 1, targetId: 1 },
  { unique: true, partialFilterExpression: { status: ApprovalStatus.Pending } },
);
