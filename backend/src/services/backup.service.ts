import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import { env } from '../config/env.js';

function deriveBackupKey(passphrase: string): Buffer {
  return crypto.createHash('sha256').update(passphrase).digest();
}

export async function createEncryptedDatabaseBackup(
  outputDir = env.BACKUP_DIR,
  passphrase = process.env.BACKUP_ENCRYPTION_KEY || env.FIELD_ENCRYPTION_KEY,
): Promise<{ filePath: string; collections: Record<string, number> }> {
  const db = mongoose.connection.db;
  if (!db) throw new Error('Database not connected');

  const resolvedDir = path.resolve(outputDir);
  await fs.promises.mkdir(resolvedDir, { recursive: true });

  const collectionsInfo = await db.listCollections().toArray();
  const dump: Record<string, unknown[]> = {};
  const counts: Record<string, number> = {};

  for (const col of collectionsInfo) {
    if (col.name.startsWith('system.')) continue;
    const docs = await db.collection(col.name).find({}).toArray();
    dump[col.name] = docs;
    counts[col.name] = docs.length;
  }

  const payloadJson = JSON.stringify({
    exportedAt: new Date().toISOString(),
    collections: dump,
  });
  const compressed = zlib.gzipSync(Buffer.from(payloadJson, 'utf8'));

  const key = deriveBackupKey(passphrase);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const envelope = Buffer.concat([iv, authTag, encrypted]);
  const filename = `maison-lumiere-backup-${Date.now()}.enc`;
  const filePath = path.join(resolvedDir, filename);
  await fs.promises.writeFile(filePath, envelope);

  return { filePath, collections: counts };
}

export async function restoreEncryptedDatabaseBackup(
  backupFilePath: string,
  passphrase = process.env.BACKUP_ENCRYPTION_KEY || env.FIELD_ENCRYPTION_KEY,
): Promise<Record<string, number>> {
  const db = mongoose.connection.db;
  if (!db) throw new Error('Database not connected');

  const envelope = await fs.promises.readFile(backupFilePath);
  if (envelope.length < 28) throw new Error('Corrupt backup archive');

  const iv = envelope.subarray(0, 12);
  const authTag = envelope.subarray(12, 28);
  const encrypted = envelope.subarray(28);

  const key = deriveBackupKey(passphrase);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  const compressed = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  const json = zlib.gunzipSync(compressed).toString('utf8');
  const parsed = JSON.parse(json) as {
    collections: Record<string, Array<Record<string, unknown>>>;
  };

  const restored: Record<string, number> = {};
  for (const [colName, docs] of Object.entries(parsed.collections)) {
    const col = db.collection(colName);
    await col.deleteMany({});
    if (docs.length > 0) {
      await col.insertMany(docs);
    }
    restored[colName] = docs.length;
  }

  return restored;
}
