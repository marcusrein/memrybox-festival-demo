# Database Backup & Restore Procedures

## Overview

MemryBox uses Railway PostgreSQL as the primary database. Railway provides automatic daily backups that are retained for 7 days on Pro plans.

## Railway Backup Configuration

Railway automatically creates backups of PostgreSQL databases:
- **Frequency**: Daily
- **Retention**: 7 days (Pro plan)
- **Type**: Full database snapshots

## Accessing Backups

### Via Railway Dashboard

1. Go to [Railway Dashboard](https://railway.app/dashboard)
2. Select the MemryBox project
3. Click on the PostgreSQL service
4. Navigate to the "Backups" tab
5. View available backup snapshots with timestamps

### Backup Timestamps

Backups are labeled with their creation timestamp in UTC. Example:
- `2025-12-19T00:00:00Z`
- `2025-12-18T00:00:00Z`

## Restore Procedures

### Option 1: Point-in-Time Restore (Recommended)

Railway supports point-in-time restore which allows restoring to any moment within the backup window.

1. Navigate to PostgreSQL service in Railway
2. Click "Backups" tab
3. Select "Restore to Point in Time"
4. Choose the desired timestamp
5. Railway will create a new PostgreSQL instance with restored data
6. Update `DATABASE_URL` in the app service to point to the new instance

### Option 2: Restore from Snapshot

1. Navigate to PostgreSQL service in Railway
2. Click "Backups" tab
3. Select the snapshot to restore from
4. Click "Restore"
5. Confirm the restore operation

**Warning**: This will overwrite the current database!

### Option 3: Manual Export/Import

For more control or cross-environment migration:

```bash
# Export from Railway (via Railway CLI or direct connection)
pg_dump $DATABASE_URL > backup_$(date +%Y%m%d).sql

# Import to a new database
psql $NEW_DATABASE_URL < backup_20251219.sql
```

## Verification Steps

After a restore, verify data integrity:

1. **Check connection**:
```bash
node -e "
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
pool.query('SELECT NOW()').then(r => console.log('Connected:', r.rows[0])).catch(console.error);
"
```

2. **Verify table counts**:
```sql
SELECT
  'users' as table, COUNT(*) FROM users
UNION ALL SELECT 'memryboxes', COUNT(*) FROM memryboxes
UNION ALL SELECT 'memories', COUNT(*) FROM memories
UNION ALL SELECT 'shares', COUNT(*) FROM shares
UNION ALL SELECT 'invites', COUNT(*) FROM invites;
```

3. **Test API health**:
```bash
curl https://api.memrybox.co/api/health
```

## Media Files (R2)

Database backups do NOT include media files stored in Cloudflare R2. Media backup considerations:

- R2 has built-in durability (99.999999999% durability)
- For additional safety, consider periodic R2-to-R2 or R2-to-S3 replication
- Media references are stored in `memories.storage_id` column

## Emergency Contacts

- Railway Support: support@railway.app
- Cloudflare Support: https://support.cloudflare.com

## Disaster Recovery Runbook

### Scenario: Database Corruption

1. Immediately disable writes: Set app to maintenance mode
2. Identify last good backup from Railway
3. Create new PostgreSQL instance from backup
4. Update `DATABASE_URL` in Railway app service
5. Verify data integrity
6. Resume normal operations

### Scenario: Accidental Deletion

1. Don't panic - backups exist
2. Identify what was deleted and when
3. Use point-in-time restore to moment before deletion
4. Export the deleted data from restored instance
5. Import back to production database

### Scenario: Complete Infrastructure Failure

1. Deploy new PostgreSQL on Railway
2. Restore from most recent backup
3. Verify R2 media is accessible
4. Redeploy app service with new DATABASE_URL
5. Verify all integrations (Vision API, Pinecone, etc.)

## Testing Backups

Recommended: Monthly backup restore test to a non-production environment

1. Create temporary PostgreSQL instance on Railway
2. Restore from production backup
3. Verify data integrity
4. Test critical API endpoints
5. Delete temporary instance

## Related Documentation

- Railway PostgreSQL Docs: https://docs.railway.app/databases/postgresql
- Railway Backups: https://docs.railway.app/databases/backups
