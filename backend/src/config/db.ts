import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

let memoryReplSet: { getUri: () => string; stop: () => Promise<boolean | void> } | null = null;
let transactionsSupported = true;
let connectPromise: Promise<void> | null = null;

export function isTransactionSupported(): boolean {
  return transactionsSupported;
}

export function isMissingRemoteDbOnVercel(): boolean {
  return (
    process.env.VERCEL === '1' &&
    !env.USE_IN_MEMORY_DB &&
    (!process.env.MONGODB_URI || env.MONGODB_URI.includes('localhost'))
  );
}

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) return;
  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    mongoose.set('strictQuery', true);

    let uri = env.MONGODB_URI;

    if (env.USE_IN_MEMORY_DB || env.NODE_ENV === 'test') {
      const { MongoMemoryReplSet } = await import('mongodb-memory-server');
      const created = await MongoMemoryReplSet.create({
        replSet: { count: 1, storageEngine: 'wiredTiger' },
      });
      memoryReplSet = created;
      uri = created.getUri();
      transactionsSupported = true;
      logger.info('Connected to in-memory MongoDB replica set');
    }

    await mongoose.connect(uri, {
      maxPoolSize: env.MONGODB_POOL_SIZE,
      minPoolSize: process.env.VERCEL === '1' ? 1 : 2,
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
  })().finally(() => {
    connectPromise = null;
  });

  return connectPromise;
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
