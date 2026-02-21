/**
 * Stripe Payment Routes
 * Handles checkout sessions and payment tracking
 */

import express from 'express'
import { authenticate } from '../middleware/auth.js'

const router = express.Router()

// Stripe will be initialized when routes are mounted (passed from index.js)
let stripe = null
let dbService = null

/**
 * Initialize the routes with dependencies
 */
function initializeStripeRoutes(stripeInstance, dbServiceInstance) {
  stripe = stripeInstance
  dbService = dbServiceInstance
}

/**
 * Check if Stripe is available
 * GET /api/stripe/status
 */
router.get('/stripe/status', (req, res) => {
  const available = !!(stripe && process.env.STRIPE_PRICE_ID)
  res.json({
    success: true,
    data: {
      available,
      price: 900 // $9.00 in cents
    }
  })
})

/**
 * Helper to get or create database user and return their ID
 * Uses DatabaseService.getOrCreateUser to ensure new users are created
 */
async function getOrCreateUserAndReturnId(userAddress, userEmail = null) {
  if (!dbService || !userAddress) return null
  try {
    console.log('💳 [STRIPE] Getting/creating user by address:', userAddress)
    // Use getOrCreateUser which will create the user if they don't exist
    const user = await dbService.getOrCreateUser(userAddress, userEmail)
    const userId = user?.id || null
    console.log('💳 [STRIPE] User result:', { userAddress, userId, found: !!userId, isNew: !user?.last_seen_at })
    return userId
  } catch (error) {
    console.error('💳 [STRIPE] Error getting/creating user:', error)
    return null
  }
}

/**
 * Check if user has unused purchases (with count for credits badge)
 * Also handles "first MemryBox free" logic
 * GET /api/payments/check
 */
router.get('/payments/check', authenticate, async (req, res) => {
  const checkTimestamp = Date.now()
  console.log('💳 [CHECK] ========== GET /api/payments/check ==========')
  console.log('💳 [CHECK] Timestamp:', checkTimestamp, '(unix ms)')
  console.log('💳 [CHECK] userAddress:', req.userAddress)
  console.log('💳 [CHECK] userEmail:', req.userEmail)
  try {
    if (!dbService) {
      console.log('💳 [CHECK] No dbService')
      return res.json({ success: true, data: { hasUnusedPurchase: false, unusedCredits: 0, isFreeFirst: false } })
    }

    const userAddress = req.userAddress
    if (!userAddress) {
      console.log('💳 [CHECK] No userAddress')
      return res.json({ success: true, data: { hasUnusedPurchase: false, unusedCredits: 0, isFreeFirst: false } })
    }

    const userId = await getOrCreateUserAndReturnId(userAddress, req.userEmail)
    console.log('💳 [CHECK] *** CRITICAL: userId for QUERY = ' + userId + ' ***')
    if (!userId) {
      console.log('💳 [CHECK] No userId found')
      return res.json({ success: true, data: { hasUnusedPurchase: false, unusedCredits: 0, isFreeFirst: false } })
    }

    // Check how many MemryBoxes the user owns
    const boxCountResult = await dbService.query(
      'SELECT COUNT(*) as count FROM memryboxes WHERE owner_id = $1',
      [userId]
    )
    const boxCount = parseInt(boxCountResult.rows[0]?.count || '0', 10)
    console.log('💳 [CHECK] User owns', boxCount, 'MemryBoxes')

    // First MemryBox is FREE
    if (boxCount === 0) {
      console.log('💳 [CHECK] First box is FREE for this user!')
      return res.json({
        success: true,
        data: {
          hasUnusedPurchase: true,
          unusedCredits: 1,
          isFreeFirst: true
        }
      })
    }

    // Otherwise check paid credits as normal
    const result = await dbService.query(
      'SELECT COUNT(*) as count FROM payments WHERE user_id = $1 AND used_at IS NULL',
      [userId]
    )

    const unusedCredits = parseInt(result.rows[0]?.count || '0', 10)
    console.log('💳 [CHECK] unusedCredits:', unusedCredits)

    res.json({
      success: true,
      data: {
        hasUnusedPurchase: unusedCredits > 0,
        unusedCredits,
        isFreeFirst: false
      }
    })
  } catch (error) {
    console.error('💳 [CHECK] ERROR:', error)
    res.json({ success: true, data: { hasUnusedPurchase: false, unusedCredits: 0, isFreeFirst: false } })
  }
})

/**
 * Get full credits info for profile screen
 * GET /api/payments/credits
 */
router.get('/payments/credits', authenticate, async (req, res) => {
  const creditsTimestamp = Date.now()
  console.log('💳 [CREDITS] ========== GET /api/payments/credits ==========')
  console.log('💳 [CREDITS] Timestamp:', creditsTimestamp, '(unix ms)')
  try {
    if (!dbService) {
      console.log('💳 [CREDITS] No dbService - returning 0 credits')
      return res.json({ success: true, data: { unusedCredits: 0, purchaseHistory: [] } })
    }

    const userAddress = req.userAddress
    const userEmail = req.userEmail
    console.log('💳 [CREDITS] userAddress (FULL):', userAddress)
    console.log('💳 [CREDITS] userEmail:', userEmail)

    if (!userAddress) {
      console.log('💳 [CREDITS] No userAddress - returning 0 credits')
      return res.json({ success: true, data: { unusedCredits: 0, purchaseHistory: [] } })
    }

    const userId = await getOrCreateUserAndReturnId(userAddress, userEmail)
    console.log('💳 [CREDITS] *** CRITICAL: userId for QUERY = ' + userId + ' ***')

    if (!userId) {
      console.log('💳 [CREDITS] No userId found - returning 0 credits')
      return res.json({ success: true, data: { unusedCredits: 0, purchaseHistory: [] } })
    }

    // DEBUG: Show ALL recent payments to check for user ID mismatches
    const debugPayments = await dbService.query(
      `SELECT p.id, p.user_id, p.created_at, u.address as user_address
       FROM payments p
       LEFT JOIN users u ON p.user_id = u.id
       ORDER BY p.created_at DESC
       LIMIT 5`
    )
    console.log('💳 [CREDITS] DEBUG - Recent 5 payments in DB:')
    debugPayments.rows.forEach((p, i) => {
      console.log(`   ${i+1}. payment_id=${p.id}, user_id=${p.user_id}, user_address=${p.user_address}, created=${p.created_at}`)
    })

    // Get unused credits count
    const countResult = await dbService.query(
      'SELECT COUNT(*) as count FROM payments WHERE user_id = $1 AND used_at IS NULL',
      [userId]
    )
    const unusedCredits = parseInt(countResult.rows[0]?.count || '0', 10)
    console.log('💳 [CREDITS] COUNT query result:', countResult.rows)
    console.log('💳 [CREDITS] unusedCredits:', unusedCredits)

    // Get purchase history (most recent first)
    const historyResult = await dbService.query(
      `SELECT id, created_at, amount_cents, used_at, stripe_session_id
       FROM payments
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [userId]
    )

    const purchaseHistory = historyResult.rows.map(row => ({
      id: row.id,
      purchasedAt: row.created_at,
      amountCents: row.amount_cents || 900, // Default to $9.00
      status: row.used_at ? 'used' : 'unused',
      usedAt: row.used_at
    }))

    console.log('💳 [CREDITS] Returning:', { unusedCredits, historyCount: purchaseHistory.length })
    console.log('💳 [CREDITS] ==========================================')
    res.json({
      success: true,
      data: {
        unusedCredits,
        purchaseHistory
      }
    })
  } catch (error) {
    console.error('💳 [CREDITS] ERROR:', error)
    res.status(500).json({ success: false, error: 'Failed to get credits info' })
  }
})

/**
 * Create a Stripe Checkout Session
 * POST /api/stripe/create-checkout-session
 */
router.post('/stripe/create-checkout-session', authenticate, async (req, res) => {
  console.log('💳 [STRIPE] ========== CREATE CHECKOUT SESSION START ==========')
  console.log('💳 [STRIPE] Request received at:', new Date().toISOString())
  console.log('💳 [STRIPE] Request body:', JSON.stringify(req.body))
  console.log('💳 [STRIPE] Request headers origin:', req.headers.origin)

  try {
    console.log('💳 [STRIPE] Step 1: Checking stripe instance...')
    console.log('💳 [STRIPE] Stripe initialized:', !!stripe)
    console.log('💳 [STRIPE] STRIPE_PRICE_ID env:', process.env.STRIPE_PRICE_ID)
    console.log('💳 [STRIPE] STRIPE_SECRET_KEY exists:', !!process.env.STRIPE_SECRET_KEY)
    console.log('💳 [STRIPE] STRIPE_SECRET_KEY prefix:', process.env.STRIPE_SECRET_KEY?.substring(0, 12))

    if (!stripe) {
      console.log('💳 [STRIPE] ERROR: Stripe not initialized!')
      return res.status(503).json({
        success: false,
        error: 'Payment system not configured'
      })
    }

    console.log('💳 [STRIPE] Step 2: Getting user info from request...')
    const { successUrl, cancelUrl, quantity: rawQuantity } = req.body
    const userAddress = req.userAddress
    const userEmail = req.userEmail

    // Validate and parse quantity (default 1, max 20)
    const quantity = Math.min(20, Math.max(1, parseInt(rawQuantity) || 1))

    console.log('💳 [STRIPE] userAddress:', userAddress)
    console.log('💳 [STRIPE] userEmail:', userEmail)
    console.log('💳 [STRIPE] successUrl from body:', successUrl)
    console.log('💳 [STRIPE] cancelUrl from body:', cancelUrl)
    console.log('💳 [STRIPE] quantity:', quantity)

    if (!userAddress) {
      console.log('💳 [STRIPE] ERROR: No userAddress!')
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      })
    }

    console.log('💳 [STRIPE] Step 3: Getting/creating user in database...')
    console.log('💳 [STRIPE] *** CHECKOUT userAddress (FULL): ' + userAddress + ' ***')
    const userId = await getOrCreateUserAndReturnId(userAddress, userEmail)
    console.log('💳 [STRIPE] *** CHECKOUT userId for client_reference_id: ' + userId + ' ***')

    if (!userId) {
      console.log('💳 [STRIPE] ERROR: Could not get/create user in database!')
      return res.status(500).json({
        success: false,
        error: 'Could not create user account'
      })
    }

    console.log('💳 [STRIPE] Step 4: Building checkout session params...')
    const checkoutParams = {
      mode: 'payment',
      line_items: [{
        price: process.env.STRIPE_PRICE_ID,
        quantity: quantity
      }],
      allow_promotion_codes: true,
      success_url: successUrl || `${req.headers.origin}/#/checkout-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl || `${req.headers.origin}/#/checkout`,
      customer_email: userEmail || undefined,
      client_reference_id: String(userId),
      metadata: {
        userId: String(userId),
        userAddress: userAddress,
        quantity: String(quantity)
      }
    }
    console.log('💳 [STRIPE] Checkout params:', JSON.stringify(checkoutParams, null, 2))

    console.log('💳 [STRIPE] Step 5: Calling stripe.checkout.sessions.create()...')
    const session = await stripe.checkout.sessions.create(checkoutParams)

    console.log('💳 [STRIPE] Step 6: SUCCESS! Session created')
    console.log('💳 [STRIPE] Session ID:', session.id)
    console.log('💳 [STRIPE] Session URL:', session.url)
    console.log('💳 [STRIPE] ========== CREATE CHECKOUT SESSION END (SUCCESS) ==========')

    res.json({
      success: true,
      data: {
        sessionId: session.id,
        url: session.url
      }
    })
  } catch (error) {
    console.log('💳 [STRIPE] ========== CREATE CHECKOUT SESSION ERROR ==========')
    console.error('💳 [STRIPE] Error object:', error)
    console.error('💳 [STRIPE] Error message:', error.message)
    console.error('💳 [STRIPE] Error type:', error.type)
    console.error('💳 [STRIPE] Error code:', error.code)
    console.error('💳 [STRIPE] Error statusCode:', error.statusCode)
    console.error('💳 [STRIPE] Error param:', error.param)
    console.error('💳 [STRIPE] Error raw:', JSON.stringify(error.raw))
    console.error('💳 [STRIPE] Error stack:', error.stack)
    console.log('💳 [STRIPE] ========== CREATE CHECKOUT SESSION END (ERROR) ==========')

    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create checkout session'
    })
  }
})

/**
 * Mark a payment as used (after successful MemryBox creation)
 * POST /api/payments/mark-used
 */
router.post('/payments/mark-used', authenticate, async (req, res) => {
  try {
    if (!dbService) {
      return res.json({ success: true })
    }

    const userAddress = req.userAddress
    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      })
    }

    // Look up or create the database user ID from userAddress
    const userId = await getOrCreateUserAndReturnId(userAddress, req.userEmail)
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not found'
      })
    }

    // Mark the oldest unused payment as used
    await dbService.query(
      `UPDATE payments SET used_at = NOW()
       WHERE id = (
         SELECT id FROM payments
         WHERE user_id = $1 AND used_at IS NULL
         ORDER BY created_at ASC
         LIMIT 1
       )`,
      [userId]
    )

    res.json({ success: true })
  } catch (error) {
    console.error('Error marking payment used:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to mark payment'
    })
  }
})

/**
 * Get payment status (for polling after redirect)
 * GET /api/stripe/payment-status/:sessionId
 */
router.get('/stripe/payment-status/:sessionId', async (req, res) => {
  const { sessionId } = req.params
  console.log('💳 [STATUS] GET /api/stripe/payment-status/', sessionId?.substring(0, 30))
  try {
    if (!dbService) {
      console.log('💳 [STATUS] No dbService')
      return res.json({ success: true, data: { status: 'unknown' } })
    }

    // Check for exact match OR any suffixed match (for multi-quantity purchases)
    // e.g., session_id or session_id_0, session_id_1, etc.
    const result = await dbService.query(
      `SELECT id, user_id, status, created_at, stripe_session_id FROM payments
       WHERE stripe_session_id = $1 OR stripe_session_id LIKE $2
       LIMIT 1`,
      [sessionId, `${sessionId}_%`]
    )
    console.log('💳 [STATUS] Query result rows:', result.rows.length)
    if (result.rows.length > 0) {
      console.log('💳 [STATUS] Found payment:', result.rows[0])
    }

    if (result.rows.length > 0) {
      res.json({
        success: true,
        data: {
          status: 'completed',
          completedAt: result.rows[0].created_at
        }
      })
    } else {
      console.log('💳 [STATUS] No payment found yet - returning pending')
      res.json({
        success: true,
        data: { status: 'pending' }
      })
    }
  } catch (error) {
    console.error('Error checking payment status:', error)
    res.json({ success: true, data: { status: 'unknown' } })
  }
})

export { router, initializeStripeRoutes }
