#!/usr/bin/env node

/**
 * MemryBox Environment Setup Helper
 * Helps you create a proper .env file with no duplicates
 */

import fs from 'fs'
import crypto from 'crypto'
import path from 'path'

const ENV_PATH = './mobile/server/.env'
const TEMPLATE_PATH = './mobile/server/env.template'

console.log('🔧 MemryBox Environment Setup')
console.log('============================')

// Check if .env already exists
if (fs.existsSync(ENV_PATH)) {
  console.log('⚠️  Existing .env file found!')
  console.log(`   Location: ${ENV_PATH}`)
  console.log('   Recommendation: Backup your current .env before proceeding')
  console.log('')
}

// Generate a new encryption key
const encryptionKey = crypto.randomBytes(32).toString('hex')
console.log('🔑 Generated new encryption key')
// SECURITY: Key not logged for protection
console.log('')

// Read the template
const template = fs.readFileSync(TEMPLATE_PATH, 'utf8')

// Create a basic .env with the encryption key filled in
const envContent = template.replace(
  'ENCRYPTION_SECRET_KEY=',
  `ENCRYPTION_SECRET_KEY=${encryptionKey}`
)

console.log('📝 Next steps to complete setup:')
console.log('')
console.log('1. Copy the template to .env:')
console.log(`   cp ${TEMPLATE_PATH} ${ENV_PATH}`)
console.log('')
console.log('2. Edit your .env file and fill in these REQUIRED fields:')
console.log('   - SUI_PRIVATE_KEY (your Sui wallet private key)')
console.log('   - PRIVATE_KEY (your Ethereum wallet private key)')
console.log('   - RPC_URL (your Ethereum RPC endpoint)')
console.log('   - NFM_CONTRACT_ADDRESS (your deployed contract)')
console.log('   - FAMILY_MEMBER_1 (Ethereum address)')
console.log('')
console.log('3. Choose your network:')
console.log('   - For testing: SUI_NETWORK=testnet, WALRUS_NETWORK=testnet')
console.log('   - For production: SUI_NETWORK=mainnet, WALRUS_NETWORK=mainnet')
console.log('')
console.log('4. Optional fields:')
console.log('   - QR_GENERATOR_PASSWORD (for QR tool security)')
console.log('   - REPLICATE_API_TOKEN (for AI features)')
console.log('')

// Offer to create the file automatically
console.log('🚀 Want me to create the .env file with the encryption key?')
console.log('   Run: node setup-env.js --create')

if (process.argv.includes('--create')) {
  fs.writeFileSync(ENV_PATH, envContent)
  console.log(`✅ Created ${ENV_PATH} with encryption key`)
  console.log('   Now edit the file to add your private keys and settings')
}

console.log('')
console.log('⚠️  SECURITY REMINDER:')
console.log('   - Never commit .env files to git')
console.log('   - Keep your private keys secure')
console.log('   - Use mainnet only when ready to pay real fees')
