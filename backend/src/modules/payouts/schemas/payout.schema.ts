import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { PayoutStatus } from '../../../common/enums';

@Schema({ _id: false })
export class PayoutBankSnapshot {
  @Prop({ required: true }) bankName!: string;
  @Prop({ required: true }) accountNumberLast4!: string;
  @Prop({ required: true }) accountName!: string;
}
export const PayoutBankSnapshotSchema = SchemaFactory.createForClass(PayoutBankSnapshot);

@Schema({ collection: 'payouts', timestamps: true })
export class Payout {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) hostId!: Types.ObjectId;
  @Prop({ required: true, unique: true }) reference!: string;
  @Prop({ required: true, min: 1 }) amountMinor!: number;
  @Prop({ default: 'NGN' }) currency!: string;
  @Prop({ type: String, enum: PayoutStatus, default: PayoutStatus.Requested }) status!: PayoutStatus;
  /** True when requested before the default release time (verified hosts only). */
  @Prop({ default: false }) isEarly!: boolean;
  @Prop({ type: PayoutBankSnapshotSchema, required: true }) bank!: PayoutBankSnapshot;
  @Prop({ required: true }) requestedAt!: Date;
  @Prop({ type: Types.ObjectId, ref: 'User' }) approvedBy?: Types.ObjectId | null;
  @Prop({ type: Date }) approvedAt?: Date | null;
  @Prop({ type: Types.ObjectId, ref: 'User' }) rejectedBy?: Types.ObjectId | null;
  @Prop({ type: String, maxlength: 1000 }) decisionNote?: string | null;
  @Prop({ type: String }) providerTransferCode?: string | null;
  @Prop({ type: Date }) paidAt?: Date | null;
  @Prop({ type: String, maxlength: 500 }) failureReason?: string | null;
  createdAt!: Date;
}

export type PayoutDocument = HydratedDocument<Payout>;
export const PayoutSchema = SchemaFactory.createForClass(Payout);
PayoutSchema.index({ hostId: 1, createdAt: -1 });
PayoutSchema.index({ status: 1, createdAt: 1 });
PayoutSchema.index({ providerTransferCode: 1 }, { sparse: true });
