#!/usr/bin/env node

/**
 * Test script for the new symmetric encryption system
 * This tests upload and download functionality with AES-256-GCM encryption
 */

import { MemryBoxCore } from './mobile/server/MemryBoxCore-Symmetric.cjs'
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'

// Test configuration
const TEST_CONFIG = {
  RPC_URL: process.env.RPC_URL || 'http://127.0.0.1:8545',
  PRIVATE_KEY: process.env.PRIVATE_KEY,
  CONTRACT_ADDRESS: process.env.NFM_CONTRACT_ADDRESS || '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
  SUI_PRIVATE_KEY: process.env.SUI_PRIVATE_KEY,
  FAMILY_MEMBER: process.env.FAMILY_MEMBER_1
}

// Set encryption key for testing
if (!process.env.ENCRYPTION_SECRET_KEY) {
  const testKey = crypto.randomBytes(32).toString('hex')
  process.env.ENCRYPTION_SECRET_KEY = testKey
}

// Set networks for testing
process.env.SUI_NETWORK = process.env.SUI_NETWORK || 'testnet'
process.env.WALRUS_NETWORK = process.env.WALRUS_NETWORK || 'testnet'

async function createTestFile() {
  const testData = `
MemryBox Test File
==================
Timestamp: ${new Date().toISOString()}
Random data: ${crypto.randomBytes(32).toString('hex')}
This is a test file to verify symmetric encryption works correctly.
The file should be encrypted with AES-256-GCM and stored on Walrus.
  `.trim()
  
  const testFilePath = './test-file.txt'
  fs.writeFileSync(testFilePath, testData)
  return testFilePath
}

async function runUploadTest(memryBox, testFilePath) {
  
  try {
    const result = await memryBox.uploadMemory(
      testFilePath,
      [TEST_CONFIG.FAMILY_MEMBER],
      0 // QR access type
    )
    
    
    return result
    
  } catch (error) {
    console.error('❌ Upload failed:', error.message)
    throw error
  }
}

async function runDownloadTest(memryBox, tokenId, originalContent) {
  
  try {
    const decryptedData = await memryBox.retrieveMemory(
      tokenId,
      TEST_CONFIG.FAMILY_MEMBER
    )
    
    const decryptedContent = decryptedData.toString('utf8')
    
    
    // Verify content matches
    if (decryptedContent === originalContent) {
      return true
    } else {
      console.error('❌ Content verification failed!')
      console.error('   Original and decrypted content do not match')
      console.error('   Original length:', originalContent.length)
      console.error('   Decrypted length:', decryptedContent.length)
      return false
    }
    
  } catch (error) {
    console.error('❌ Download failed:', error.message)
    throw error
  }
}

async function runQRValidationTest(memryBox, tokenId, qrCode) {
  
  try {
    const isValid = await memryBox.validateQRAccess(tokenId, qrCode)
    
    if (isValid) {
      return true
    } else {
      console.error('❌ QR validation failed!')
      console.error('   QR code is not valid for this token')
      return false
    }
    
  } catch (error) {
    console.error('❌ QR validation error:', error.message)
    return false
  }
}

async function runFullTest() {
  let testFilePath
  
  try {
    // 1. Create MemryBoxCore instance
    const memryBox = await MemryBoxCore.create(
      TEST_CONFIG.RPC_URL,
      TEST_CONFIG.PRIVATE_KEY,
      TEST_CONFIG.CONTRACT_ADDRESS,
      TEST_CONFIG.SUI_PRIVATE_KEY
    )
    
    
    // 2. Create test file
    testFilePath = await createTestFile()
    const originalContent = fs.readFileSync(testFilePath, 'utf8')
    
    // 3. Test upload
    const uploadResult = await runUploadTest(memryBox, testFilePath)
    
    // 4. Test download
    const downloadSuccess = await runDownloadTest(memryBox, uploadResult.tokenId, originalContent)
    
    // 5. Test QR validation
    const qrValidationSuccess = await runQRValidationTest(memryBox, uploadResult.tokenId, uploadResult.qrCode)
    
    // 6. Summary
    
    const allTestsPassed = uploadResult && downloadSuccess && qrValidationSuccess
    
    if (allTestsPassed) {
    } else {
      console.log('\n❌ SOME TESTS FAILED!')
      console.log('   Please check the errors above and fix issues')
    }
    
    return allTestsPassed
    
  } catch (error) {
    console.error('\n💥 Test suite failed with error:', error.message)
    return false
    
  } finally {
    // Clean up test file
    if (testFilePath && fs.existsSync(testFilePath)) {
      fs.unlinkSync(testFilePath)
    }
  }
}

// Run the test suite
if (import.meta.url === `file://${process.argv[1]}`) {
  runFullTest()
    .then(success => {
      process.exit(success ? 0 : 1)
    })
    .catch(error => {
      console.error('Unhandled error:', error)
      process.exit(1)
    })
}

export { runFullTest }
