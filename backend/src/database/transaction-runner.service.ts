import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection } from 'mongoose';

/**
 * Runs a unit of work inside a MongoDB multi-document transaction.
 *
 * - Uses the driver's `withTransaction`, which retries the WHOLE callback on
 *   TransientTransactionError (e.g. WriteConflict when two buyers race for the
 *   same ticket type) and retries commit on UnknownTransactionCommitResult.
 *   Because of these retries, callbacks must not perform external side effects
 *   (emails, HTTP calls, queue jobs); do those after `run` resolves.
 * - Snapshot read concern + majority write concern: reads inside the
 *   transaction see one consistent point in time and committed writes survive
 *   a primary failover.
 * - Domain errors thrown by the callback abort the transaction and propagate.
 */
@Injectable()
export class TransactionRunner {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  async run<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
    const session = await this.connection.startSession();
    try {
      let result: T | undefined;
      let completed = false;
      await session.withTransaction(
        async () => {
          completed = false;
          result = await work(session);
          completed = true;
        },
        { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' },
      );
      if (!completed) throw new Error('Transaction callback did not complete');
      return result as T;
    } finally {
      await session.endSession();
    }
  }
}
