#!/usr/bin/env node
/**
 * Cleanup deprecated JSON storage system
 * Run AFTER verifying the new PostgreSQL system works
 */

const fs = require('fs');
const path = require('path');

const SERVER_DIR = path.join(__dirname, '..');

const DEPRECATED_FILES = [
  // JSON data files
  'data/qr-associations.json',
  'data/memories.json',
  'data/shares.json',
  'data/invites.json',
  'data/object-mappings.json',
  'data/unlocks.json',
  'data/notifications.json',
  'data/url-mappings.json',
  'data/client-logs.json',

  // Old database service (dual-write)
  'services/database.cjs',
];

const ARCHIVE_DIR = path.join(SERVER_DIR, 'archive_deprecated');

function main() {
  console.log('🧹 Cleanup Old Systems');
  console.log('======================\n');

  // Create archive directory
  fs.mkdirSync(ARCHIVE_DIR, { recursive: true });
  fs.mkdirSync(path.join(ARCHIVE_DIR, 'data'), { recursive: true });
  fs.mkdirSync(path.join(ARCHIVE_DIR, 'services'), { recursive: true });

  let archived = 0;
  let notFound = 0;

  for (const relPath of DEPRECATED_FILES) {
    const fullPath = path.join(SERVER_DIR, relPath);
    const archivePath = path.join(ARCHIVE_DIR, relPath);

    if (fs.existsSync(fullPath)) {
      // Move to archive
      fs.renameSync(fullPath, archivePath);
      console.log(`🎁 Archived: ${relPath}`);
      archived++;
    } else {
      console.log(`⏭️  Not found (already removed?): ${relPath}`);
      notFound++;
    }
  }

  // Remove empty data directory if it exists
  const dataDir = path.join(SERVER_DIR, 'data');
  if (fs.existsSync(dataDir)) {
    const remaining = fs.readdirSync(dataDir);
    if (remaining.length === 0) {
      fs.rmdirSync(dataDir);
      console.log('\n🗑️  Removed empty data/ directory');
    } else {
      console.log(`\n⚠️  data/ directory still contains: ${remaining.join(', ')}`);
    }
  }

  console.log('\n✅ Cleanup Summary:');
  console.log(`   Archived: ${archived} files`);
  console.log(`   Not found: ${notFound} files`);
  console.log(`\n📁 Archive location: ${ARCHIVE_DIR}`);
  console.log('\n💡 After verifying everything works, you can delete the archive folder.');
}

main();
