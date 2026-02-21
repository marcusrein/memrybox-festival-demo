#!/usr/bin/env node
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const db = require('../db/client.cjs');

async function fixIndexingStatus() {
  try {
    // Initialize database connection
    await db.initialize();

    if (!db.isConnected()) {
      console.log('❌ Failed to connect to database');
      process.exit(1);
    }

    console.log('🔍 Checking Marcus\'s birthday gift indexing status...\n');

    const objectId = 'obj_1769546509312_iz748ypp1';

    // Check current status
    const result = await db.query(
      'SELECT id, object_name, user_object_name, indexing_complete, created_at, indexing_email_sent_at FROM memryboxes WHERE id = $1',
      [objectId]
    );

    if (result.rows.length === 0) {
      console.log('❌ MemryBox not found in database');
      await db.close();
      process.exit(1);
    }

    const memrybox = result.rows[0];
    console.log('Current status:', JSON.stringify(memrybox, null, 2));

    if (memrybox.indexing_complete === true) {
      console.log('\n✅ Already marked as indexed - no fix needed');
      await db.close();
      process.exit(0);
    }

    // Update to indexed
    console.log('\n🔧 Updating indexing_complete to true...');
    await db.query(
      'UPDATE memryboxes SET indexing_complete = $1 WHERE id = $2',
      [true, objectId]
    );

    console.log('✅ Successfully updated to indexed');

    // Verify the update
    const verifyResult = await db.query(
      'SELECT id, object_name, indexing_complete, indexing_email_sent_at FROM memryboxes WHERE id = $1',
      [objectId]
    );

    console.log('\nVerified status:', JSON.stringify(verifyResult.rows[0], null, 2));

    await db.close();

  } catch (error) {
    console.error('❌ Error:', error.message);
    await db.close();
    process.exit(1);
  }
}

fixIndexingStatus();
