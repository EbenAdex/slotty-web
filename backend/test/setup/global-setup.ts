import { MongoMemoryReplSet } from 'mongodb-memory-server';

/**
 * Starts ONE real MongoDB replica set for the whole integration run.
 * A replica set (not a standalone mongod) is required: the code under test
 * uses multi-document transactions, exactly as in production.
 */
export default async function globalSetup(): Promise<void> {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  (globalThis as unknown as { __MONGO_REPLSET__: MongoMemoryReplSet }).__MONGO_REPLSET__ = replSet;
  // Worker processes inherit this environment.
  process.env.TEST_MONGODB_BASE_URI = replSet.getUri();
}
