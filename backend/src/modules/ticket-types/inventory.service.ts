import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { TicketType } from './schemas/ticket-type.schema';

/** Raised when stock is no longer available for a sale that has no reservation. */
export class InventoryUnavailableError extends Error {
  constructor(readonly ticketTypeId: string) {
    super(`No inventory left for ticket type ${ticketTypeId}`);
  }
}

export interface InventoryLine {
  ticketTypeId: Types.ObjectId;
  quantity: number;
}

/**
 * THE ONLY place ticket counters change. Spec section 6 (hard limit).
 *
 * Concurrency strategy (MongoDB instead of SQL row locks):
 *  1. Every change is a single conditional update whose filter encodes the
 *     invariant, e.g. `soldCount + reservedCount + qty <= capacity`. MongoDB
 *     evaluates filter and update atomically per document, so two buyers can
 *     never both pass the check for the last ticket.
 *  2. Callers run inside a transaction (TransactionRunner), so a multi-line
 *     order either reserves every line or none, together with the order and
 *     reservation documents. Concurrent transactions touching the same ticket
 *     type get a WriteConflict and are retried from scratch against fresh data.
 *  3. A collection validator rejects any write that would break the
 *     invariant, as a last line of defence against bugs.
 *  4. `matchedCount === 0` is the failure signal; we never read-then-write.
 */
@Injectable()
export class InventoryService {
  constructor(@InjectModel(TicketType.name) private readonly ticketTypeModel: Model<TicketType>) {}

  /** Holds tickets for checkout. Throws CAPACITY_EXCEEDED (409) if any line does not fit. */
  async reserve(lines: InventoryLine[], session: ClientSession): Promise<void> {
    for (const line of this.ordered(lines)) {
      const result = await this.ticketTypeModel.updateOne(
        {
          _id: line.ticketTypeId,
          isActive: true,
          $expr: { $lte: [{ $add: ['$soldCount', '$reservedCount', line.quantity] }, '$capacity'] },
        },
        { $inc: { reservedCount: line.quantity } },
        { session },
      );
      if (result.matchedCount === 0) await this.throwCapacityExceeded(line, session);
    }
  }

  /** Gives reserved tickets back (expiry, failure, cancellation). */
  async release(lines: InventoryLine[], session: ClientSession): Promise<void> {
    for (const line of this.ordered(lines)) {
      const result = await this.ticketTypeModel.updateOne(
        { _id: line.ticketTypeId, reservedCount: { $gte: line.quantity } },
        { $inc: { reservedCount: -line.quantity } },
        { session },
      );
      if (result.matchedCount === 0) throw this.integrityError('release', line);
    }
  }

  /** Moves reserved tickets to sold when payment is confirmed. */
  async convertReservedToSold(lines: InventoryLine[], session: ClientSession, now = new Date()): Promise<void> {
    for (const line of this.ordered(lines)) {
      const result = await this.ticketTypeModel.updateOne(
        { _id: line.ticketTypeId, reservedCount: { $gte: line.quantity } },
        [
          {
            $set: {
              reservedCount: { $subtract: ['$reservedCount', line.quantity] },
              soldCount: { $add: ['$soldCount', line.quantity] },
              firstSoldAt: { $ifNull: ['$firstSoldAt', now] },
            },
          },
        ],
        { session },
      );
      if (result.matchedCount === 0) throw this.integrityError('convert', line);
    }
  }

  /**
   * Sells directly without a live reservation: used when a payment arrives
   * after its reservation expired. Same hard-limit condition as reserve.
   * Throws InventoryUnavailableError so the transaction (including any lines
   * already incremented) is aborted; the caller then refunds.
   */
  async sellWithoutReservation(lines: InventoryLine[], session: ClientSession, now = new Date()): Promise<void> {
    for (const line of this.ordered(lines)) {
      const result = await this.ticketTypeModel.updateOne(
        { _id: line.ticketTypeId, $expr: { $lte: [{ $add: ['$soldCount', '$reservedCount', line.quantity] }, '$capacity'] } },
        [{ $set: { soldCount: { $add: ['$soldCount', line.quantity] }, firstSoldAt: { $ifNull: ['$firstSoldAt', now] } } }],
        { session },
      );
      if (result.matchedCount === 0) throw new InventoryUnavailableError(String(line.ticketTypeId));
    }
  }

  /** Returns sold tickets to inventory (refund or cancellation of issued tickets). */
  async returnSold(lines: InventoryLine[], session: ClientSession): Promise<void> {
    for (const line of this.ordered(lines)) {
      const result = await this.ticketTypeModel.updateOne(
        { _id: line.ticketTypeId, soldCount: { $gte: line.quantity } },
        { $inc: { soldCount: -line.quantity } },
        { session },
      );
      if (result.matchedCount === 0) throw this.integrityError('returnSold', line);
    }
  }

  /**
   * Raises capacity (approved capacity request). Lowering below what is sold
   * or held is impossible because of the filter.
   */
  async setCapacity(ticketTypeId: Types.ObjectId, newCapacity: number, session: ClientSession): Promise<boolean> {
    const result = await this.ticketTypeModel.updateOne(
      { _id: ticketTypeId, $expr: { $lte: [{ $add: ['$soldCount', '$reservedCount'] }, newCapacity] } },
      { $set: { capacity: newCapacity } },
      { session },
    );
    return result.matchedCount === 1;
  }

  /** Merges duplicate lines and sorts by id so concurrent transactions touch documents in the same order. */
  private ordered(lines: InventoryLine[]): InventoryLine[] {
    const merged = new Map<string, InventoryLine>();
    for (const line of lines) {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) throw new Error('Inventory quantity must be a positive integer');
      const key = String(line.ticketTypeId);
      const existing = merged.get(key);
      merged.set(key, { ticketTypeId: line.ticketTypeId, quantity: (existing?.quantity ?? 0) + line.quantity });
    }
    return [...merged.values()].sort((a, b) => String(a.ticketTypeId).localeCompare(String(b.ticketTypeId)));
  }

  private async throwCapacityExceeded(line: InventoryLine, session: ClientSession): Promise<never> {
    const tt = await this.ticketTypeModel.findById(line.ticketTypeId, { name: 1, capacity: 1, soldCount: 1, reservedCount: 1, isActive: 1 }).session(session).lean().exec();
    if (!tt || !tt.isActive) {
      throw AppException.conflict(ErrorCode.TicketTypeNotOnSale, 'This ticket type is no longer on sale', { ticketTypeId: String(line.ticketTypeId) });
    }
    const remaining = Math.max(0, tt.capacity - tt.soldCount - tt.reservedCount);
    throw new AppException(
      ErrorCode.CapacityExceeded,
      remaining === 0 ? `${tt.name} is sold out` : `Only ${remaining} ${tt.name} ticket(s) left`,
      HttpStatus.CONFLICT,
      { details: { ticketTypeId: String(line.ticketTypeId), requested: line.quantity, remaining } },
    );
  }

  private integrityError(operation: string, line: InventoryLine): Error {
    // Indicates a bookkeeping bug: abort loudly rather than corrupt counters.
    return new Error(`Inventory integrity violation during ${operation} for ticket type ${String(line.ticketTypeId)} (qty ${line.quantity})`);
  }
}
