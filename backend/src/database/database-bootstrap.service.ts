import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

/**
 * Database-level invariant for ticket inventory. Even if application code had
 * a bug, MongoDB itself rejects any write that would leave a ticket type with
 * sold + reserved above capacity or with negative counters.
 */
export const TICKET_TYPE_INVENTORY_VALIDATOR = {
  $and: [
    { soldCount: { $gte: 0 } },
    { reservedCount: { $gte: 0 } },
    { capacity: { $gte: 0 } },
    { $expr: { $lte: [{ $add: ['$soldCount', '$reservedCount'] }, '$capacity'] } },
  ],
};

@Injectable()
export class DatabaseBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseBootstrapService.name);

  constructor(@InjectConnection() private readonly connection: Connection) {}

  async onModuleInit(): Promise<void> {
    await this.assertTransactionsSupported();
    await this.ensureInventoryValidator();
  }

  /**
   * Ticket inventory correctness depends on multi-document transactions,
   * which require a replica set or sharded cluster. A standalone mongod would
   * silently lose those guarantees, so the application refuses to start.
   */
  private async assertTransactionsSupported(): Promise<void> {
    const db = this.connection.db;
    if (!db) throw new Error('MongoDB connection is not ready');
    const hello = (await db.admin().command({ hello: 1 })) as {
      setName?: string;
      msg?: string;
      logicalSessionTimeoutMinutes?: number;
    };
    const isReplicaSet = typeof hello.setName === 'string';
    const isMongos = hello.msg === 'isdbgrid';
    if ((!isReplicaSet && !isMongos) || hello.logicalSessionTimeoutMinutes === undefined) {
      throw new Error(
        'MongoDB transactions are unavailable: connect to a replica set (a single-node replica set is fine for development). ' +
          'Slotty will not run without transactions because ticket capacity could be oversold.',
      );
    }
    this.logger.log(`MongoDB transactions available (${isReplicaSet ? `replica set "${hello.setName}"` : 'sharded cluster'})`);
  }

  /**
   * Mongoose may auto-create the collection concurrently, so this tolerates
   * both orders: collMod if it exists, otherwise create (and collMod if the
   * create lost the race).
   */
  private async ensureInventoryValidator(): Promise<void> {
    const db = this.connection.db;
    if (!db) return;
    const options = { validator: TICKET_TYPE_INVENTORY_VALIDATOR, validationLevel: 'strict', validationAction: 'error' } as const;
    const collMod = () => db.command({ collMod: 'ticket_types', ...options });
    try {
      await collMod();
    } catch (error) {
      if ((error as { code?: number }).code !== 26 /* NamespaceNotFound */) throw error;
      try {
        await db.createCollection('ticket_types', options);
      } catch (createError) {
        if ((createError as { code?: number }).code !== 48 /* NamespaceExists */) throw createError;
        await collMod();
      }
    }
  }
}
