#!/usr/bin/env node

/**
 * Check if MemryBox is properly configured for mainnet
 * This will verify settings and balances before you start paying real fees
 */

import dotenv from 'dotenv'
import { MemryBoxCore } from './mobile/server/MemryBoxCore-Symmetric.cjs'
import { ethers } from 'ethers'

// Load environment variables
dotenv.config({ path: './mobile/server/.env' })

console.log('🔍 MemryBox Mainnet Configuration Check')
console.log('=====================================')

// Check environment variables
console.log('\n📋 Environment Configuration:')
// Configuration details not logged for security protection

// Check if mainnet is configured
const isMainnet = process.env.SUI_NETWORK === 'mainnet' && process.env.WALRUS_NETWORK === 'mainnet'
// Network status verified - details secured

if (isMainnet) {
  console.log('\n⚠️  WARNING: MAINNET CONFIGURATION DETECTED!')
  console.log('   - You will pay REAL SUI tokens for Walrus storage')
  console.log('   - You will pay REAL ETH for Ethereum gas fees')
  console.log('   - Every upload costs real money!')
}

async function checkBalances() {
  if (!process.env.SUI_PRIVATE_KEY || !process.env.PRIVATE_KEY) {
    console.log('\n❌ Cannot check balances - missing private keys')
    return
  }

  try {
    console.log('\n💰 Checking Wallet Balances...')
    
    // Check MemryBoxCore initialization
    const memryBox = await MemryBoxCore.create(
      process.env.RPC_URL || 'http://127.0.0.1:8545',
      process.env.PRIVATE_KEY,
      process.env.NFM_CONTRACT_ADDRESS,
      process.env.SUI_PRIVATE_KEY
    )

    if (memryBox.isUsingMockClients()) {
      console.log('   🔧 Using mock clients (testnet/development mode)')
    } else {
      console.log('   🌐 Connected to real Sui/Walrus networks')
    }

    // Check Ethereum balance
    if (process.env.RPC_URL && process.env.PRIVATE_KEY) {
      try {
        const provider = new ethers.JsonRpcProvider(process.env.RPC_URL)
        const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider)
        const ethBalance = await provider.getBalance(wallet.address)
        const ethAmount = parseFloat(ethers.formatEther(ethBalance))
        
        console.log(`   ETH Balance: ${ethAmount.toFixed(4)} ETH`)
        
        if (isMainnet && ethAmount < 0.01) {
          console.log('   ⚠️  LOW ETH BALANCE - Need more ETH for gas fees')
        }
      } catch (error) {
        console.log('   ❌ Could not check ETH balance:', error.message)
      }
    }

  } catch (error) {
    console.log('   ❌ Balance check failed:', error.message)
  }
}

async function estimateCosts() {
  if (!isMainnet) {
    console.log('\n💡 Cost Estimates (if you switch to mainnet):')
  } else {
    console.log('\n💸 Estimated Costs Per Upload:')
  }
  
  console.log('   📁 Small file (1MB): ~0.01-0.02 SUI + gas')
  console.log('   🎬 Video file (10MB): ~0.05-0.1 SUI + gas')
  console.log('   ⛽ Ethereum NFT mint: $10-50 USD (varies with gas)')
  console.log('   ⏱️  Storage duration: 5 years (mainnet) vs 1 year (testnet)')
}

function showNextSteps() {
  console.log('\n📝 Next Steps:')
  
  if (!isMainnet) {
    console.log('   1. Currently in testnet mode (safe for testing)')
    console.log('   2. To switch to mainnet:')
    console.log('      - Set SUI_NETWORK=mainnet')
    console.log('      - Set WALRUS_NETWORK=mainnet')
    console.log('      - Ensure you have mainnet private keys')
    console.log('      - Add sufficient SUI and ETH to wallets')
  } else {
    console.log('   ✅ Ready for mainnet operations')
    console.log('   ⚠️  Remember: Every upload costs real money!')
    console.log('   📖 See MAINNET_SETUP.md for detailed guide')
  }
}

async function main() {
  await checkBalances()
  estimateCosts()
  showNextSteps()
  
  console.log('\n' + '='.repeat(50))
  console.log(`Configuration Status: ${isMainnet ? '🔴 MAINNET' : '🟡 TESTNET'}`)
  console.log('='.repeat(50))
}

main().catch(console.error)
