import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export enum ActorType {
  User = 'USER',
  Admin = 'ADMIN',
  System = 'SYSTEM',
}

/**
 * Append-only audit trail.
 *
 * Tamper resistance:
 *  - `seq` comes from an atomic counter, so a deleted entry leaves a visible gap.
 *  - `signature` is an HMAC over the entry's content, so an edited entry fails verification.
 *  - Mongoose middleware below rejects any update or delete issued through the app.
 *  - In production the application's DB user should only have `insert`/`find` on
 *    this collection (see README), so even a compromised app cannot rewrite history.
 */
// minimize:false keeps empty objects exactly as signed.
@Schema({ collection: 'audit_logs', timestamps: { createdAt: true, updatedAt: false }, minimize: false })
export class AuditLog {
  @Prop({ required: true, unique: true }) seq!: number;
  @Prop({ type: Types.ObjectId, ref: 'User' }) actorId?: Types.ObjectId | null;
  @Prop({ type: String, enum: ActorType, required: true }) actorType!: ActorType;
  @Prop({ required: true }) action!: string;
  @Prop({ required: true }) targetType!: string;
  @Prop({ type: String }) targetId?: string | null;
  @Prop({ type: Object }) before?: Record<string, unknown> | null;
  @Prop({ type: Object }) after?: Record<string, unknown> | null;
  @Prop({ type: Object }) metadata?: Record<string, unknown> | null;
  @Prop({ type: String }) ip?: string | null;
  @Prop({ type: String }) userAgent?: string | null;
  @Prop({ type: String }) correlationId?: string | null;
  @Prop({ required: true }) signature!: string;
  createdAt!: Date;
}

export type AuditLogDocument = HydratedDocument<AuditLog>;
export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ actorId: 1, createdAt: -1 });
AuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
AuditLogSchema.index({ action: 1, createdAt: -1 });
AuditLogSchema.index({ createdAt: -1 });

const rejectMutation = function (): never {
  throw new Error('Audit logs are append-only');
};
for (const op of [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'replaceOne',
  'findOneAndReplace',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
] as const) {
  AuditLogSchema.pre(op, rejectMutation);
}

/** Atomic sequence counters (audit log sequence numbers). */
@Schema({ collection: 'counters' })
export class Counter {
  @Prop({ type: String, required: true }) _id!: string;
  @Prop({ required: true, default: 0 }) seq!: number;
}
export type CounterDocument = HydratedDocument<Counter>;
export const CounterSchema = SchemaFactory.createForClass(Counter);
