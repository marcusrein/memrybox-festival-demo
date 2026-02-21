#!/usr/bin/env node

/**
 * Data Persistence and Backup Recovery Tests
 * Tests the BackupService functionality for Anvil restart resilience
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// ES module __dirname equivalent
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Import the BackupService - need to handle CommonJS import
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

let testResults = {
  passed: 0,
  failed: 0,
  tests: []
};

// Helper functions
function assert(condition, message) {
  if (condition) {
    console.log(`✅ ${message}`);
    testResults.passed++;
    testResults.tests.push({ name: message, status: 'PASSED' });
  } else {
    console.log(`❌ ${message}`);
    testResults.failed++;
    testResults.tests.push({ name: message, status: 'FAILED' });
    throw new Error(message);
  }
}

function assertEqual(actual, expected, message) {
  assert(actual === expected, `${message} (expected: ${expected}, actual: ${actual})`);
}

function assertDefined(value, message) {
  assert(value !== undefined && value !== null, message);
}

function assertTrue(condition, message) {
  assert(condition === true, message);
}

// Test data
const TEST_USER_ADDRESS = '0x742d35cc6cd34fc991b40c2b5e9b5b9c5f7f5c5c';
const TEST_OBJECT_ID = '0x1234567890123456789012345678901234567890123456789012345678901234';
const TEST_TOKEN_ID = '1';
const TEST_OBJECT_NAME = 'Test QR Code';
const TEST_MEMORY_DATA = {
  fileName: 'test.jpg',
  fileType: 'image',
  fileSize: 1024,
  description: 'Test memory',
  blobId: 'test-blob-id',
  walrusUrl: 'https://test.walrus.url',
  creator: TEST_USER_ADDRESS,
  txHash: '0xtest-tx-hash',
  walrusEncryptedId: '0xtest-encrypted-id',
  accessHash: '0xtest-access-hash',
  thumbnailHash: '0xtest-thumbnail-hash',
  storageEpochs: 52
};

async function testBackupServiceInitialization() {
  console.log('\n🧪 Testing BackupService initialization...');

  // Create a temporary backup directory for testing
  const testBackupDir = path.join(__dirname, 'test-backups');

  try {
    // Clean up any existing test backup
    if (await fs.promises.access(testBackupDir).then(() => true).catch(() => false)) {
      await fs.promises.rm(testBackupDir, { recursive: true, force: true });
    }

    // Dynamically import and create BackupService with custom directory
    const BackupService = require('../../services/backupService.cjs');
    const backup = new BackupService();

    // Override backup directory for testing
    backup.backupDir = testBackupDir;
    backup.backupFile = path.join(testBackupDir, 'test-memrybox-data.json');

    await backup.initialize();

    assertTrue(await fs.promises.access(testBackupDir).then(() => true).catch(() => false), 'Backup directory was created');
    assertDefined(backup.data, 'Backup data structure is initialized');
    assertDefined(backup.data.users, 'Users data structure exists');
    assertDefined(backup.data.accessObjects, 'Access objects data structure exists');
    assertDefined(backup.data.memories, 'Memories data structure exists');
    assertDefined(backup.data.metadata, 'Metadata structure exists');

    return backup;

  } catch (error) {
    // Clean up on error
    if (await fs.promises.access(testBackupDir).then(() => true).catch(() => false)) {
      await fs.promises.rm(testBackupDir, { recursive: true, force: true });
    }
    throw error;
  }
}

async function testUserRecording(backup) {
  console.log('\n🧪 Testing user recording...');

  const user = await backup.recordUser(TEST_USER_ADDRESS, {
    firstName: 'Test',
    lastName: 'User'
  });

  assertDefined(user, 'User record is returned');
  assertEqual(user.address, TEST_USER_ADDRESS, 'User address matches');
  assertEqual(user.firstName, 'Test', 'User first name matches');
  assertDefined(user.createdAt, 'User creation timestamp exists');
  assertDefined(user.lastActive, 'User last active timestamp exists');

  // Verify user is in data structure
  const storedUser = backup.getUser(TEST_USER_ADDRESS);
  assertDefined(storedUser, 'User can be retrieved');
  assertEqual(storedUser.address, TEST_USER_ADDRESS, 'Retrieved user address matches');

  // Test updating last active time
  const originalLastActive = user.lastActive;
  await new Promise(resolve => setTimeout(resolve, 10)); // Small delay
  await backup.recordUser(TEST_USER_ADDRESS); // Record again
  const updatedUser = backup.getUser(TEST_USER_ADDRESS);
  assert(updatedUser.lastActive !== originalLastActive, 'Last active time was updated');
}

async function testAccessObjectRecording(backup) {
  console.log('\n🧪 Testing access object recording...');

  const objectData = {
    objectName: TEST_OBJECT_NAME,
    accessType: 'QR',
    creator: TEST_USER_ADDRESS,
    txHash: '0xtest-object-tx-hash',
    metadata: { test: 'data' }
  };

  const accessObject = await backup.recordAccessObject(TEST_OBJECT_ID, objectData);

  assertDefined(accessObject, 'Access object record is returned');
  assertEqual(accessObject.objectId, TEST_OBJECT_ID, 'Object ID matches');
  assertEqual(accessObject.objectName, TEST_OBJECT_NAME, 'Object name matches');
  assertEqual(accessObject.creator, TEST_USER_ADDRESS, 'Creator matches');
  assertTrue(accessObject.isActive, 'Object is active by default');
  assertDefined(accessObject.createdAt, 'Creation timestamp exists');

  // Verify object is in data structure
  const storedObject = backup.getAccessObject(TEST_OBJECT_ID);
  assertDefined(storedObject, 'Access object can be retrieved');
  assertEqual(storedObject.objectId, TEST_OBJECT_ID, 'Retrieved object ID matches');

  // Verify user-object relationship
  const userObjects = backup.getUserAccessObjects(TEST_USER_ADDRESS);
  assertEqual(userObjects.length, 1, 'User has one access object');
  assertEqual(userObjects[0].objectId, TEST_OBJECT_ID, 'User\'s object ID matches');
}

async function testMemoryRecording(backup) {
  console.log('\n🧪 Testing memory recording...');

  const memoryData = {
    ...TEST_MEMORY_DATA,
    objectId: TEST_OBJECT_ID
  };

  const memory = await backup.recordMemory(TEST_TOKEN_ID, memoryData);

  assertDefined(memory, 'Memory record is returned');
  assertEqual(memory.tokenId, TEST_TOKEN_ID, 'Token ID matches');
  assertEqual(memory.objectId, TEST_OBJECT_ID, 'Object ID matches');
  assertEqual(memory.fileName, TEST_MEMORY_DATA.fileName, 'File name matches');
  assertEqual(memory.creator, TEST_USER_ADDRESS, 'Creator matches');
  assertDefined(memory.createdAt, 'Creation timestamp exists');

  // Verify memory is in data structure
  const storedMemory = backup.getMemory(TEST_TOKEN_ID);
  assertDefined(storedMemory, 'Memory can be retrieved');
  assertEqual(storedMemory.tokenId, TEST_TOKEN_ID, 'Retrieved token ID matches');

  // Verify user-memory relationship
  const userMemories = backup.getUserMemories(TEST_USER_ADDRESS);
  assertEqual(userMemories.length, 1, 'User has one memory');
  assertEqual(userMemories[0].tokenId, TEST_TOKEN_ID, 'User\'s memory token ID matches');

  // Verify object-memory relationship
  const objectMemories = backup.getObjectMemories(TEST_OBJECT_ID);
  assertEqual(objectMemories.length, 1, 'Object has one memory');
  assertEqual(objectMemories[0].tokenId, TEST_TOKEN_ID, 'Object\'s memory token ID matches');
}

async function testAccessControl(backup) {
  console.log('\n🧪 Testing access control...');

  const otherUser = '0x9876543210987654321098765432109876543210';

  // Test access for creator
  assertTrue(backup.canUserAccessMemory(TEST_USER_ADDRESS, TEST_TOKEN_ID), 'Creator can access memory');

  // Test access for non-creator
  assert(!backup.canUserAccessMemory(otherUser, TEST_TOKEN_ID), 'Non-creator cannot access memory');

  // Test access to non-existent memory
  assert(!backup.canUserAccessMemory(TEST_USER_ADDRESS, '999'), 'Cannot access non-existent memory');
}

async function testDataPersistence(backup) {
  console.log('\n🧪 Testing data persistence...');

  const initialStats = backup.getStats();
  assertEqual(initialStats.users, 1, 'Stats show correct user count');
  assertEqual(initialStats.memories, 1, 'Stats show correct memory count');
  assertEqual(initialStats.objects, 1, 'Stats show correct object count');

  // Force save backup
  await backup.saveBackup();

  // Verify backup file exists
  const backupExists = await fs.promises.access(backup.backupFile).then(() => true).catch(() => false);
  assertTrue(backupExists, 'Backup file was created');

  // Read and verify backup file content
  const backupContent = await fs.promises.readFile(backup.backupFile, 'utf8');
  const backupData = JSON.parse(backupContent);

  assertDefined(backupData.users[TEST_USER_ADDRESS], 'User data persisted in backup');
  assertDefined(backupData.accessObjects[TEST_OBJECT_ID], 'Access object data persisted in backup');
  assertDefined(backupData.memories[TEST_TOKEN_ID], 'Memory data persisted in backup');
  assertDefined(backupData.metadata.lastBackup, 'Backup timestamp persisted');
}

async function testBackupRecovery() {
  console.log('\n🧪 Testing backup recovery...');

  // Create a new BackupService instance to simulate restart
  const BackupService = require('../../services/backupService.cjs');
  const newBackup = new BackupService();

  // Use same backup directory
  const testBackupDir = path.join(__dirname, 'test-backups');
  newBackup.backupDir = testBackupDir;
  newBackup.backupFile = path.join(testBackupDir, 'test-memrybox-data.json');

  await newBackup.initialize();

  // Verify all data was recovered
  const recoveredUser = newBackup.getUser(TEST_USER_ADDRESS);
  assertDefined(recoveredUser, 'User data was recovered');
  assertEqual(recoveredUser.address, TEST_USER_ADDRESS, 'Recovered user address matches');

  const recoveredObject = newBackup.getAccessObject(TEST_OBJECT_ID);
  assertDefined(recoveredObject, 'Access object data was recovered');
  assertEqual(recoveredObject.objectId, TEST_OBJECT_ID, 'Recovered object ID matches');

  const recoveredMemory = newBackup.getMemory(TEST_TOKEN_ID);
  assertDefined(recoveredMemory, 'Memory data was recovered');
  assertEqual(recoveredMemory.tokenId, TEST_TOKEN_ID, 'Recovered token ID matches');

  // Verify relationships were recovered
  const userObjects = newBackup.getUserAccessObjects(TEST_USER_ADDRESS);
  assertEqual(userObjects.length, 1, 'User-object relationship recovered');

  const userMemories = newBackup.getUserMemories(TEST_USER_ADDRESS);
  assertEqual(userMemories.length, 1, 'User-memory relationship recovered');

  const objectMemories = newBackup.getObjectMemories(TEST_OBJECT_ID);
  assertEqual(objectMemories.length, 1, 'Object-memory relationship recovered');

  console.log('✅ Backup recovery successful - all data and relationships preserved');

  return newBackup;
}

async function testSearchFunctionality(backup) {
  console.log('\n🧪 Testing search functionality...');

  // Test memory search
  const searchResults = backup.searchMemories(TEST_USER_ADDRESS, 'test');
  assertEqual(searchResults.length, 1, 'Search found correct number of memories');
  assertEqual(searchResults[0].fileName, TEST_MEMORY_DATA.fileName, 'Search result matches');

  // Test search with no results
  const noResults = backup.searchMemories(TEST_USER_ADDRESS, 'nonexistent');
  assertEqual(noResults.length, 0, 'Search returns no results for non-matching query');

  // Test recent activity
  const recentActivity = backup.getRecentActivity(TEST_USER_ADDRESS, 5);
  assertEqual(recentActivity.length, 1, 'Recent activity returns correct number of items');
  assertEqual(recentActivity[0].tokenId, TEST_TOKEN_ID, 'Recent activity item matches');
}

async function testDataExport(backup) {
  console.log('\n🧪 Testing data export...');

  const exportFile = await backup.exportBackup();
  assertDefined(exportFile, 'Export file path is returned');

  // Verify export file exists
  const exportExists = await fs.promises.access(exportFile).then(() => true).catch(() => false);
  assertTrue(exportExists, 'Export file was created');

  // Verify export file content
  const exportContent = await fs.promises.readFile(exportFile, 'utf8');
  const exportData = JSON.parse(exportContent);

  assertDefined(exportData.exportedAt, 'Export timestamp exists');
  assertDefined(exportData.version, 'Export version exists');
  assertDefined(exportData.users[TEST_USER_ADDRESS], 'User data in export');
  assertDefined(exportData.accessObjects[TEST_OBJECT_ID], 'Access object data in export');
  assertDefined(exportData.memories[TEST_TOKEN_ID], 'Memory data in export');

  console.log(`📤 Export created: ${exportFile}`);

  // Clean up export file
  await fs.promises.unlink(exportFile);
}

async function cleanup() {
  console.log('\n🧹 Cleaning up test files...');

  const testBackupDir = path.join(__dirname, 'test-backups');

  try {
    if (await fs.promises.access(testBackupDir).then(() => true).catch(() => false)) {
      await fs.promises.rm(testBackupDir, { recursive: true, force: true });
    }
    console.log('✅ Test cleanup completed');
  } catch (error) {
    console.warn('⚠️ Failed to clean up test files:', error.message);
  }
}

// Main test runner
async function runBackupTests() {
  console.log('🧪 Starting data persistence and backup recovery tests');

  try {
    const backup = await testBackupServiceInitialization();
    await testUserRecording(backup);
    await testAccessObjectRecording(backup);
    await testMemoryRecording(backup);
    await testAccessControl(backup);
    await testDataPersistence(backup);
    const recoveredBackup = await testBackupRecovery();
    await testSearchFunctionality(recoveredBackup);
    await testDataExport(recoveredBackup);

    console.log('\n🎉 All backup tests completed successfully!');
    console.log(`✅ ${testResults.passed} tests passed`);
    console.log(`❌ ${testResults.failed} tests failed`);

    if (testResults.failed === 0) {
      await cleanup();
      process.exit(0);
    } else {
      await cleanup();
      process.exit(1);
    }

  } catch (error) {
    console.error('\n💥 Backup test failed:', error.message);
    console.log(`✅ ${testResults.passed} tests passed`);
    console.log(`❌ ${testResults.failed + 1} tests failed`);
    await cleanup();
    process.exit(1);
  }
}

// Run tests
runBackupTests().catch(error => {
  console.error('💥 Unexpected error:', error);
  cleanup().finally(() => process.exit(1));
});