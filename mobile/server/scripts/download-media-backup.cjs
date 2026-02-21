#!/usr/bin/env node
/**
 * Download media files from R2 storage
 * Usage: node scripts/download-media-backup.cjs
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const BACKUP_DIR = path.join(__dirname, '../backup_taelyn_oud/media');
const SERVER_URL = process.env.SERVER_URL || 'http://localhost:3000';
const USER_ADDRESS = 'marcus.rein@gmail.com';

// From storage_ids.json
const FILES = [
  { storageId: '7f00e25036cdfd26decbab114788c10ab16ca3ac3a6eb16eafdce87546513aff', fileName: 'DSCF7264.JPG' },
  { storageId: '45c6e4adef927a1e0b842daac3304ea3961437c57a0e7629d8ba82394fa9bc25', fileName: 'recording_1765673207751.webm' },
  { storageId: 'abeeb0ca97952ca68926b2bafd3d0539fd0a09b9ff46d8b74ce7e278153f794a', fileName: 'IMG_6592.mov' },
  { storageId: '3c2fe6f797f1100e70424375274fd9309120f4b0bac0ab7a47e236c98845978d', fileName: 'recording_1765676906556.webm' }
];

async function downloadFile(storageId, fileName) {
  return new Promise((resolve, reject) => {
    const url = `${SERVER_URL}/api/mobile/download/${storageId}`;
    const protocol = url.startsWith('https') ? https : http;

    const req = protocol.get(url, {
      headers: { 'X-User-Address': USER_ADDRESS }
    }, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} for ${fileName}`));
        return;
      }

      const filePath = path.join(BACKUP_DIR, fileName);
      const fileStream = fs.createWriteStream(filePath);
      res.pipe(fileStream);

      fileStream.on('finish', () => {
        fileStream.close();
        const stats = fs.statSync(filePath);
        console.log(`✅ ${fileName} (${(stats.size / 1024 / 1024).toFixed(2)} MB)`);
        resolve();
      });
    });

    req.on('error', reject);
  });
}

async function main() {
  console.log('📥 Downloading Media Files from R2');
  console.log('===================================\n');
  console.log(`Server: ${SERVER_URL}`);
  console.log(`User: ${USER_ADDRESS}\n`);

  fs.mkdirSync(BACKUP_DIR, { recursive: true });

  for (const file of FILES) {
    try {
      await downloadFile(file.storageId, file.fileName);
    } catch (error) {
      console.error(`❌ ${file.fileName}: ${error.message}`);
    }
  }

  console.log(`\n📁 Downloaded to: ${BACKUP_DIR}`);
}

main().catch(console.error);
