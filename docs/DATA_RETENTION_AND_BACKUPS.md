# Data Retention, Encryption & Backup/Restore Policy

## 1. Encryption at Rest & In Transit
- **Transport:** Production MongoDB connections require TLS (`mongodb+srv://...` or `?tls=true`) and IP allowlisting restricted strictly to backend VPC CIDR / NAT egress IPs.
- **Database Credentials:** Least-privilege DB user granted `readWrite` on the `maison_lumiere` database only (no `clusterAdmin` or `userAdminAnyDatabase`).
- **Field Encryption:** Sensitive optional profile fields (such as saved delivery phone numbers) are encrypted with AES-256-GCM (`FIELD_ENCRYPTION_KEY`) prior to persistence.

## 2. Retention & Deletion Policy
- **Refresh Sessions:** Automatically purged via MongoDB TTL index on `expiresAt` (7 days).
- **Webhook Events:** Retained for 90 days for reconciliation & dispute evidence.
- **Audit Logs:** Retained for 365+ days in immutable append-only collection (contains actor IDs, actions, and resource IDs; zero secrets, passwords, or card data).
- **User Account Deletion (`DELETE /api/v1/account`):** Immediately anonymizes email/name, deletes cart, clears saved addresses & wishlist, revokes all refresh token families, and marks account deleted.

## 3. Automated Daily Backups & Restore Procedure
- **Schedule:** Daily at 02:00 UTC via cron / Kubernetes CronJob / cloud managed snapshot:
  ```bash
  mongodump --uri="$MONGODB_URI" --archive --gzip | \
    openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_ENCRYPTION_KEY -out "backup-$(date +%F).archive.gz.enc"
  ```
  Upload encrypted archive to isolated S3/GCS bucket with Object Lock / versioning in a separate AWS/GCP account.
- **Tested Application-Level Encrypted Backup/Restore:** Verified in `backend/tests/performance-backup.test.ts` using `createEncryptedDatabaseBackup` and `restoreEncryptedDatabaseBackup` (gzip + AES-256-GCM).
