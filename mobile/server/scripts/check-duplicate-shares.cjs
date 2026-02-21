#!/usr/bin/env node
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const db = require('../db/client.cjs');

async function checkDuplicateShares() {
  try {
    await db.initialize();

    const qrId = 'obj_1769546509312_iz748ypp1';

    // Check invites table
    const invites = await db.query(`
      SELECT i.*, s.id as share_id, s.shared_with as share_shared_with, s.memrybox_id
      FROM invites i
      LEFT JOIN shares s ON i.share_id = s.id
      WHERE s.memrybox_id = $1
      ORDER BY i.created_at DESC
    `, [qrId]);

    console.log('Invites for Marcus\'s birthday gift:');
    console.log(JSON.stringify(invites.rows, null, 2));

    // Check the full JOIN query that getSharesForMemryBox uses
    const sharesResult = await db.query(`
      SELECT s.*, u.address as owner_address, i.email as invite_email,
             recipient.id as recipient_user_id,
             unlock.unlocked_at as first_viewed_at
      FROM shares s
      LEFT JOIN users u ON s.owner_id = u.id
      LEFT JOIN invites i ON i.share_id = s.id
      LEFT JOIN users recipient ON LOWER(s.shared_with) = LOWER(recipient.address) OR LOWER(s.shared_with) = LOWER(recipient.email)
      LEFT JOIN unlocks unlock ON unlock.user_id = recipient.id AND unlock.memrybox_id = s.memrybox_id
      WHERE s.memrybox_id = $1 AND s.status NOT IN ('revoked', 'left')
      ORDER BY s.created_at DESC
    `, [qrId]);

    console.log('\nFull shares query result (as getSharesForMemryBox returns):');
    console.log(JSON.stringify(sharesResult.rows, null, 2));

    // Check ALL shares including revoked
    const allShares = await db.query(`
      SELECT s.id, s.status, s.shared_with, s.role, s.created_at, i.email as invite_email
      FROM shares s
      LEFT JOIN invites i ON i.share_id = s.id
      WHERE s.memrybox_id = $1
      ORDER BY s.created_at DESC
    `, [qrId]);

    console.log('\nALL shares (including revoked):');
    console.log(JSON.stringify(allShares.rows, null, 2));

    await db.close();
  } catch (error) {
    console.error('Error:', error.message);
    await db.close();
    process.exit(1);
  }
}

checkDuplicateShares();
