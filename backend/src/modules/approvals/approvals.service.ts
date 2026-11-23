import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, mongo, Types } from 'mongoose';
import { ApprovalStatus, ApprovalType } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { Approval, ApprovalDocument } from './schemas/approval.schema';

export interface ApprovalDecisionContext {
  approval: ApprovalDocument;
  approverId: string;
  note?: string;
}

/** Domain services implement this to apply (or clean up after) a decision. */
export interface ApprovalHandler {
  onApproved(ctx: ApprovalDecisionContext, session: ClientSession): Promise<void>;
  onRejected(ctx: ApprovalDecisionContext, session: ClientSession): Promise<void>;
  /** Side effects to run after the transaction commits (notifications, provider calls). */
  afterDecision?(ctx: ApprovalDecisionContext, approved: boolean): Promise<void>;
}

@Injectable()
export class ApprovalsService {
  private readonly handlers = new Map<ApprovalType, ApprovalHandler>();

  constructor(@InjectModel(Approval.name) private readonly approvalModel: Model<Approval>) {}

  registerHandler(type: ApprovalType, handler: ApprovalHandler): void {
    this.handlers.set(type, handler);
  }

  handlerFor(type: ApprovalType): ApprovalHandler {
    const handler = this.handlers.get(type);
    if (!handler) throw new Error(`No approval handler for ${type}`);
    return handler;
  }

  async create(
    input: {
      type: ApprovalType;
      targetType: string;
      targetId: Types.ObjectId;
      requestedBy: string | Types.ObjectId;
      summary: Record<string, unknown>;
      encryptedPayload?: string;
    },
    session?: ClientSession,
  ): Promise<ApprovalDocument> {
    try {
      const [doc] = await this.approvalModel.create(
        [
          {
            type: input.type,
            targetType: input.targetType,
            targetId: input.targetId,
            requestedBy: new Types.ObjectId(String(input.requestedBy)),
            summary: input.summary,
            encryptedPayload: input.encryptedPayload ?? null,
          },
        ],
        { session },
      );
      return doc;
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw AppException.conflict(ErrorCode.Conflict, 'There is already a pending approval for this item');
      }
      throw error;
    }
  }

  /**
   * Moves a pending approval to its final state exactly once (compare-and-set
   * on status). The requester can never approve their own request.
   */
  async claimDecision(
    approvalId: string,
    approverId: string,
    approve: boolean,
    note: string | undefined,
    session: ClientSession,
  ): Promise<ApprovalDocument> {
    const approval = await this.approvalModel.findById(approvalId).select('+encryptedPayload').session(session).exec();
    if (!approval) throw AppException.notFound('Approval');
    if (approval.status !== ApprovalStatus.Pending) throw AppException.conflict(ErrorCode.Conflict, 'This approval has already been decided');
    if (String(approval.requestedBy) === approverId) {
      throw new AppException(ErrorCode.SelfApprovalNotAllowed, 'A second person must approve this action', HttpStatus.FORBIDDEN);
    }
    const updated = await this.approvalModel
      .findOneAndUpdate(
        { _id: approval._id, status: ApprovalStatus.Pending },
        {
          $set: {
            status: approve ? ApprovalStatus.Approved : ApprovalStatus.Rejected,
            decidedBy: new Types.ObjectId(approverId),
            decidedAt: new Date(),
            note: note ?? null,
          },
        },
        { new: true, session },
      )
      .select('+encryptedPayload')
      .exec();
    if (!updated) throw AppException.conflict(ErrorCode.Conflict, 'This approval has already been decided');
    return updated;
  }

  async list(filter: FilterQuery<Approval>, skip: number, limit: number): Promise<{ items: ApprovalDocument[]; total: number }> {
    const [items, total] = await Promise.all([
      this.approvalModel.find(filter).sort({ createdAt: 1 }).skip(skip).limit(limit).exec(),
      this.approvalModel.countDocuments(filter),
    ]);
    return { items, total };
  }

  countPending(type?: ApprovalType): Promise<number> {
    return this.approvalModel.countDocuments({ status: ApprovalStatus.Pending, ...(type ? { type } : {}) });
  }
}
