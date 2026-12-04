import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { env } from './env.js';
import { logger } from './logger.js';

let memoryReplSet: MongoMemoryReplSet | null = null;
let transactionsSupported = true;

export function isTransactionSupported(): boolean {
  return transactionsSupported;
}

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) return;

  mongoose.set('strictQuery', true);

  let uri = env.MONGODB_URI;

  if (env.USE_IN_MEMORY_DB || env.NODE_ENV === 'test') {
    memoryReplSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    uri = memoryReplSet.getUri();
    transactionsSupported = true;
    logger.info('Connected to in-memory MongoDB replica set');
  }

  await mongoose.connect(uri, {
    maxPoolSize: env.MONGODB_POOL_SIZE,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 20000,
  });

  if (!env.USE_IN_MEMORY_DB && env.NODE_ENV !== 'test') {
    try {
      const admin = mongoose.connection.db?.admin();
      const status = await admin?.command({ hello: 1 });
      transactionsSupported = Boolean(status?.setName || status?.msg === 'isdbgrid');
    } catch {
      transactionsSupported = false;
    }
  }

  logger.info({ poolSize: env.MONGODB_POOL_SIZE, transactionsSupported }, 'MongoDB connected');
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryReplSet) {
    await memoryReplSet.stop();
    memoryReplSet = null;
  }
}

export function isDatabaseReady(): boolean {
  return mongoose.connection.readyState === 1;
}
