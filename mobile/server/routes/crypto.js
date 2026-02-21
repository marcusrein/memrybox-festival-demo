/**
 * Crypto Gift Routes
 * Handles ETH gift deposits, claims, and status checks for MemryBox
 */

import express from 'express'
import { authenticate } from '../middleware/auth.js'

const router = express.Router()

/**
 * Get network name from chain ID
 */
function getNetworkName(chainId) {
  switch (chainId) {
    case 1: return 'ethereum'
    case 8453: return 'base'
    case 84532: return 'base-sepolia'
    default: return 'ethereum'
  }
}

/**
 * Get explorer URL based on chain ID
 */
function getExplorerUrl(txHash, chainId) {
  switch (chainId) {
    case 8453: return `https://basescan.org/tx/${txHash}`
    case 84532: return `https://sepolia.basescan.org/tx/${txHash}`
    case 1:
    default: return `https://etherscan.io/tx/${txHash}`
  }
}

// Dependencies will be injected on initialization
let cryptoEscrowService = null
let dbService = null

/**
 * Initialize the routes with dependencies
 */
function initializeCryptoRoutes(cryptoEscrowServiceInstance, dbServiceInstance) {
  cryptoEscrowService = cryptoEscrowServiceInstance
  dbService = dbServiceInstance
}

/**
 * Check if crypto is enabled and get escrow contract address
 * GET /api/crypto/status
 */
router.get('/crypto/status', (req, res) => {
  const enabled = cryptoEscrowService?.isEnabled() || false
  const devMode = cryptoEscrowService?.isDevMode() || false
  const contractAddress = enabled ? cryptoEscrowService.getEscrowAddress() : null
  const chainId = cryptoEscrowService?.getChainId() || null
  const networkName = cryptoEscrowService?.getNetworkName() || null

  // Get all available chains for user selection
  const availableChains = []

  // Check Base Mainnet
  if (process.env.CRYPTO_ESCROW_CONTRACT_BASE) {
    availableChains.push({
      id: 8453,
      name: 'Base',
      contractAddress: process.env.CRYPTO_ESCROW_CONTRACT_BASE,
      explorer: 'https://basescan.org',
      symbol: 'ETH',
      isTestnet: false
    })
  }

  // Check Ethereum Mainnet
  if (process.env.CRYPTO_ESCROW_CONTRACT_ETH) {
    availableChains.push({
      id: 1,
      name: 'Ethereum',
      contractAddress: process.env.CRYPTO_ESCROW_CONTRACT_ETH,
      explorer: 'https://etherscan.io',
      symbol: 'ETH',
      isTestnet: false
    })
  }

  // Check Base Sepolia (Testnet) - only include if configured
  if (process.env.CRYPTO_ESCROW_CONTRACT) {
    availableChains.push({
      id: 84532,
      name: 'Base Sepolia',
      contractAddress: process.env.CRYPTO_ESCROW_CONTRACT,
      explorer: 'https://sepolia.basescan.org',
      symbol: 'ETH',
      isTestnet: true
    })
  }

  console.log(`📊 Crypto status check: enabled=${enabled}, devMode=${devMode}, chains=${availableChains.length}`)

  res.json({
    success: true,
    data: {
      enabled,
      devMode,
      contractAddress,
      escrowAddress: contractAddress, // Alias for backwards compatibility
      network: process.env.CRYPTO_NETWORK || 'base-sepolia',
      networkName,
      chainId,
      feePercent: 2.5,
      minimumEth: '0.001',
      isSmartContract: true,
      // Multi-chain support
      availableChains,
      supportsMultiChain: availableChains.length > 1
    }
  })
})

/**
 * Calculate fees for a gift amount
 * GET /api/crypto/calculate-fees?amount=<wei>
 */
router.get('/crypto/calculate-fees', (req, res) => {
  try {
    const { amount } = req.query

    if (!amount) {
      return res.status(400).json({ success: false, error: 'Amount is required' })
    }

    if (!cryptoEscrowService) {
      return res.status(503).json({ success: false, error: 'Crypto service not available' })
    }

    const validation = cryptoEscrowService.validateAmount(amount)
    if (!validation.valid) {
      return res.status(400).json({ success: false, error: validation.error })
    }

    const fees = cryptoEscrowService.calculateFees(amount)

    res.json({
      success: true,
      data: {
        ...fees,
        amountEth: cryptoEscrowService.formatEth(fees.amountWei),
        feeEth: cryptoEscrowService.formatEth(fees.feeWei),
        totalEth: cryptoEscrowService.formatEth(fees.totalWei)
      }
    })
  } catch (error) {
    console.error('Error calculating fees:', error)
    res.status(500).json({ success: false, error: 'Failed to calculate fees' })
  }
})

/**
 * Generate a giftId for a new crypto gift
 * GET /api/crypto/generate-gift-id
 * Returns a unique giftId (bytes32) for the frontend to use when calling contract.deposit()
 */
router.get('/crypto/generate-gift-id', authenticate, (req, res) => {
  try {
    // Generate a unique memoryId
    const memoryId = `mem_crypto_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

    // Generate giftId (bytes32 hash)
    const giftId = cryptoEscrowService?.generateGiftId(memoryId)

    res.json({
      success: true,
      data: {
        memoryId,
        giftId
      }
    })
  } catch (error) {
    console.error('Error generating gift ID:', error)
    res.status(500).json({ success: false, error: 'Failed to generate gift ID' })
  }
})

/**
 * Record a crypto gift deposit (after user calls contract.deposit)
 * POST /api/crypto/deposit
 * Body: { qrId, amountWei, txHash, memoryId, giftId, chainId }
 */
router.post('/crypto/deposit', authenticate, async (req, res) => {
  try {
    const { qrId, amountWei, txHash, memoryId, giftId, chainId } = req.body
    const userAddress = req.userAddress

    if (!qrId || !amountWei || !txHash) {
      return res.status(400).json({ success: false, error: 'qrId, amountWei, and txHash are required' })
    }

    if (!cryptoEscrowService?.isEnabled()) {
      return res.status(503).json({ success: false, error: 'Crypto service not available' })
    }

    // Validate amount
    const validation = cryptoEscrowService.validateAmount(amountWei)
    if (!validation.valid) {
      return res.status(400).json({ success: false, error: validation.error })
    }

    // Calculate fees (for record keeping - contract already took the fee)
    const fees = cryptoEscrowService.calculateFees(amountWei)

    // Use provided memoryId or generate new one
    const finalMemoryId = memoryId || `mem_crypto_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const finalGiftId = giftId || cryptoEscrowService.generateGiftId(finalMemoryId)
    const storageId = `crypto_${finalMemoryId}`

    // Get user ID
    let userId = null
    if (dbService && userAddress) {
      const userResult = await dbService.query(
        'SELECT id FROM users WHERE address = $1 LIMIT 1',
        [userAddress]
      )
      userId = userResult.rows[0]?.id
    }

    // Insert memory record
    if (dbService) {
      await dbService.query(`
        INSERT INTO memories (id, memrybox_id, uploader_id, storage_id, file_type, file_name, created_at)
        VALUES ($1, $2, $3, $4, 'crypto', 'ETH Gift', NOW())
      `, [finalMemoryId, qrId, userId, storageId])

      // Insert crypto details with giftId and chainId
      const expiresAt = cryptoEscrowService.getExpirationDate()
      // Default to Ethereum mainnet (1) if no chainId provided, for backwards compatibility
      const finalChainId = chainId || 1
      const networkName = getNetworkName(finalChainId)

      await dbService.query(`
        INSERT INTO memory_crypto (
          memory_id, memrybox_id,
          deposit_tx_hash, amount_wei, fee_wei, total_wei,
          sender_address, status, deposited_at, expires_at, gift_id,
          chain_id, network
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'deposited', NOW(), $8, $9, $10, $11)
      `, [
        finalMemoryId, qrId, txHash,
        fees.amountWei, fees.feeWei, fees.totalWei,
        userAddress, expiresAt, finalGiftId,
        finalChainId, networkName
      ])
    }

    console.log(`💰 Crypto gift deposited: ${cryptoEscrowService.formatEth(fees.amountWei)} ETH to MemryBox ${qrId} on chain ${finalChainId}`)
    console.log(`   Gift ID: ${finalGiftId}`)

    res.json({
      success: true,
      data: {
        memoryId: finalMemoryId,
        giftId: finalGiftId,
        txHash,
        amount: fees.amountWei,
        fee: fees.feeWei,
        total: fees.totalWei,
        expiresAt: cryptoEscrowService.getExpirationDate().toISOString(),
        explorerUrl: getExplorerUrl(txHash, finalChainId),
        chainId: finalChainId,
        network: networkName
      }
    })
  } catch (error) {
    console.error('Error recording deposit:', error)
    res.status(500).json({ success: false, error: 'Failed to record deposit' })
  }
})

/**
 * Claim a crypto gift (triggered when recipient scans)
 * POST /api/crypto/claim
 * Body: { memoryId, recipientAddress }
 *
 * Security features:
 * - Row-level locking to prevent race conditions
 * - Idempotency for retry safety
 * - Sender validation to prevent self-claims
 */
router.post('/crypto/claim', authenticate, async (req, res) => {
  try {
    const { memoryId, recipientAddress } = req.body

    if (!memoryId || !recipientAddress) {
      return res.status(400).json({ success: false, error: 'memoryId and recipientAddress are required' })
    }

    if (!cryptoEscrowService?.isEnabled()) {
      return res.status(503).json({ success: false, error: 'Crypto service not available' })
    }

    if (!dbService) {
      return res.status(503).json({ success: false, error: 'Database not available' })
    }

    // Start transaction with row-level locking to prevent race conditions
    await dbService.query('BEGIN')

    try {
      // Use SELECT FOR UPDATE NOWAIT to lock the row immediately
      // If another transaction has the lock, NOWAIT causes immediate failure
      const result = await dbService.query(`
        SELECT * FROM memory_crypto
        WHERE memory_id = $1 AND status = 'deposited'
        FOR UPDATE NOWAIT
      `, [memoryId])

      let cryptoGift = result.rows[0]

      // If no deposited gift found, check for idempotency (already claimed by same address)
      if (!cryptoGift) {
        const alreadyClaimed = await dbService.query(`
          SELECT * FROM memory_crypto
          WHERE memory_id = $1 AND status = 'claimed' AND LOWER(recipient_address) = LOWER($2)
        `, [memoryId, recipientAddress])

        if (alreadyClaimed.rows.length > 0) {
          // Idempotent response - return success with existing data
          await dbService.query('COMMIT')
          const claimedGift = alreadyClaimed.rows[0]
          console.log(`💰 Idempotent claim response for ${memoryId} - already claimed by same address`)
          return res.json({
            success: true,
            data: {
              memoryId,
              txHash: claimedGift.claim_tx_hash,
              amount: claimedGift.amount_wei,
              recipientAddress: claimedGift.recipient_address,
              explorerUrl: getExplorerUrl(claimedGift.claim_tx_hash, claimedGift.chain_id),
              chainId: claimedGift.chain_id
            }
          })
        }

        // Check if claimed by someone else
        const claimedByOther = await dbService.query(`
          SELECT * FROM memory_crypto
          WHERE memory_id = $1 AND status = 'claimed'
        `, [memoryId])

        await dbService.query('ROLLBACK')

        if (claimedByOther.rows.length > 0) {
          return res.status(409).json({ success: false, error: 'Gift already claimed by another user' })
        }

        return res.status(404).json({ success: false, error: 'Crypto gift not found or already claimed' })
      }

      // Prevent sender from claiming their own gift
      if (cryptoGift.sender_address?.toLowerCase() === recipientAddress.toLowerCase()) {
        await dbService.query('ROLLBACK')
        return res.status(400).json({ success: false, error: 'Cannot claim your own gift' })
      }

      // Check if expired
      if (cryptoEscrowService.isExpired(cryptoGift.expires_at)) {
        await dbService.query('ROLLBACK')
        return res.status(400).json({ success: false, error: 'Crypto gift has expired' })
      }

      // Get giftId - either from DB or regenerate from memoryId
      const giftId = cryptoGift.gift_id || cryptoEscrowService.generateGiftId(memoryId)

      // Call contract to claim - sends ETH to recipient
      const claimResult = await cryptoEscrowService.claimGift(giftId, recipientAddress)

      if (!claimResult.success) {
        await dbService.query('ROLLBACK')

        // Provide specific error messages based on contract errors
        const errorMsg = claimResult.error || ''
        if (errorMsg.toLowerCase().includes('already claimed') || errorMsg.toLowerCase().includes('not active')) {
          return res.status(409).json({ success: false, error: 'Gift has already been claimed' })
        }
        if (errorMsg.toLowerCase().includes('expired')) {
          return res.status(400).json({ success: false, error: 'Gift has expired on the blockchain' })
        }

        return res.status(500).json({ success: false, error: claimResult.error || 'Failed to claim from contract' })
      }

      // Update database
      await dbService.query(`
        UPDATE memory_crypto
        SET status = 'claimed',
            recipient_address = $1,
            claim_tx_hash = $2,
            claimed_at = NOW()
        WHERE memory_id = $3
      `, [recipientAddress, claimResult.txHash, memoryId])

      await dbService.query('COMMIT')

      console.log(`💰 Crypto gift claimed: ${cryptoEscrowService.formatEth(cryptoGift.amount_wei)} ETH sent to ${recipientAddress}`)

      res.json({
        success: true,
        data: {
          memoryId,
          txHash: claimResult.txHash,
          amount: cryptoGift.amount_wei,
          recipientAddress,
          explorerUrl: getExplorerUrl(claimResult.txHash, cryptoGift.chain_id),
          chainId: cryptoGift.chain_id
        }
      })
    } catch (txError) {
      // Rollback on any error within the transaction
      await dbService.query('ROLLBACK')

      // Handle lock timeout (another transaction is processing this gift)
      if (txError.code === '55P03') { // lock_not_available
        console.log(`💰 Lock conflict for ${memoryId} - another claim in progress`)
        return res.status(409).json({ success: false, error: 'Another claim is in progress. Please try again.' })
      }

      throw txError
    }
  } catch (error) {
    console.error('Error claiming gift:', error)
    res.status(500).json({ success: false, error: 'Failed to claim gift' })
  }
})

/**
 * Get crypto gift status for a memory
 * GET /api/crypto/status/:memoryId
 */
router.get('/crypto/status/:memoryId', async (req, res) => {
  try {
    const { memoryId } = req.params

    if (!dbService) {
      return res.status(503).json({ success: false, error: 'Database not available' })
    }

    const result = await dbService.query(`
      SELECT * FROM memory_crypto
      WHERE memory_id = $1
      LIMIT 1
    `, [memoryId])

    const cryptoGift = result.rows[0]
    if (!cryptoGift) {
      return res.status(404).json({ success: false, error: 'Crypto gift not found' })
    }

    res.json({
      success: true,
      data: {
        memoryId,
        status: cryptoGift.status,
        amountWei: cryptoGift.amount_wei,
        amountEth: cryptoEscrowService?.formatEth(cryptoGift.amount_wei) || null,
        senderAddress: cryptoGift.sender_address,
        recipientAddress: cryptoGift.recipient_address,
        depositTxHash: cryptoGift.deposit_tx_hash,
        claimTxHash: cryptoGift.claim_tx_hash,
        depositedAt: cryptoGift.deposited_at,
        claimedAt: cryptoGift.claimed_at,
        expiresAt: cryptoGift.expires_at,
        isExpired: cryptoGift.expires_at ? cryptoEscrowService?.isExpired(cryptoGift.expires_at) : false,
        chainId: cryptoGift.chain_id,
        network: cryptoGift.network,
        depositExplorerUrl: cryptoGift.deposit_tx_hash ? getExplorerUrl(cryptoGift.deposit_tx_hash, cryptoGift.chain_id) : null,
        claimExplorerUrl: cryptoGift.claim_tx_hash ? getExplorerUrl(cryptoGift.claim_tx_hash, cryptoGift.chain_id) : null
      }
    })
  } catch (error) {
    console.error('Error getting crypto status:', error)
    res.status(500).json({ success: false, error: 'Failed to get crypto status' })
  }
})

/**
 * Get all crypto gifts for a MemryBox
 * GET /api/crypto/memrybox/:qrId
 */
router.get('/crypto/memrybox/:qrId', async (req, res) => {
  try {
    const { qrId } = req.params

    if (!dbService) {
      return res.status(503).json({ success: false, error: 'Database not available' })
    }

    const result = await dbService.query(`
      SELECT mc.*, m.created_at as memory_created_at
      FROM memory_crypto mc
      JOIN memories m ON mc.memory_id = m.id
      WHERE mc.memrybox_id = $1
      ORDER BY mc.created_at DESC
    `, [qrId])

    const gifts = result.rows.map(gift => ({
      memoryId: gift.memory_id,
      status: gift.status,
      amountWei: gift.amount_wei,
      amountEth: cryptoEscrowService?.formatEth(gift.amount_wei) || null,
      senderAddress: gift.sender_address,
      recipientAddress: gift.recipient_address,
      depositedAt: gift.deposited_at,
      claimedAt: gift.claimed_at,
      expiresAt: gift.expires_at,
      isExpired: gift.expires_at ? cryptoEscrowService?.isExpired(gift.expires_at) : false,
      chainId: gift.chain_id,
      network: gift.network,
      depositTxHash: gift.deposit_tx_hash,
      claimTxHash: gift.claim_tx_hash,
      depositExplorerUrl: gift.deposit_tx_hash ? getExplorerUrl(gift.deposit_tx_hash, gift.chain_id) : null,
      claimExplorerUrl: gift.claim_tx_hash ? getExplorerUrl(gift.claim_tx_hash, gift.chain_id) : null
    }))

    res.json({
      success: true,
      data: { gifts }
    })
  } catch (error) {
    console.error('Error getting memrybox crypto gifts:', error)
    res.status(500).json({ success: false, error: 'Failed to get crypto gifts' })
  }
})

export { router, initializeCryptoRoutes }
