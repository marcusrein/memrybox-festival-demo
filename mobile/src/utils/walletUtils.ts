/**
 * Wallet utilities for extracting wallet addresses from Dynamic Labs user objects
 * Handles multiple wallet sources: primaryWallet, verifiedCredentials, embedded wallets, etc.
 *
 * IMPORTANT: User identity is based on Dynamic's userId which is consistent across
 * all authentication methods (magic link, Google, wallet connect, etc.)
 */

export interface DynamicUser {
  userId?: string  // Unique identifier from Dynamic - consistent across auth methods
  email?: string
  verifiedCredentials?: Array<{
    format?: string
    address?: string
    email?: string
  }>
  walletPublicKey?: string
  address?: string
  wallet?: Array<{ address: string }>
  publicIdentifier?: string
}

interface Wallet {
  address?: string
}

/**
 * Extract wallet address from a Dynamic Labs user object
 * Checks multiple sources in priority order:
 * 1. verifiedCredentials with blockchain format (linked wallets)
 * 2. Embedded wallet properties (walletPublicKey, address)
 * 3. Wallets array
 * 4. User root level publicIdentifier (if starts with 0x)
 */
export function extractWalletAddress(user: DynamicUser | null | undefined): string | null {
  if (!user) return null

  // Strategy 1: Look in verifiedCredentials for blockchain addresses (linked wallets)
  const walletCredential = user.verifiedCredentials?.find(
    cred => cred.format === 'blockchain'
  )

  // Strategy 2: Look for embedded wallet properties
  const embeddedWalletAddress = user.walletPublicKey || user.address

  // Strategy 3: Look in wallets array
  const walletsArrayAddress = user.wallet?.[0]?.address

  // Strategy 4: Look in user object root level
  const userRootAddress = user.publicIdentifier?.startsWith('0x')
    ? user.publicIdentifier
    : null

  // Return first available wallet address
  return walletCredential?.address || embeddedWalletAddress || walletsArrayAddress || userRootAddress || null
}

/**
 * Get user identifier for API calls
 *
 * Priority order:
 * 1. Dynamic userId (consistent across all auth methods - prevents duplicates!)
 * 2. Primary wallet address (for blockchain operations)
 * 3. Extracted wallet address from user object
 * 4. Email as last resort
 *
 * Using userId ensures that whether user logs in via magic link, Google,
 * or wallet connect, they get the same user identity.
 */
export function getUserIdentifier(
  primaryWallet: Wallet | null | undefined,
  user: DynamicUser | null | undefined,
  isAuthenticated: boolean
): string | null {
  if (!isAuthenticated || !user) {
    return null
  }

  // PRIORITY 1: Dynamic userId - consistent across all auth methods
  // This prevents duplicate users when same person logs in via different methods
  if (user.userId) {
    return user.userId
  }

  // PRIORITY 2: Primary wallet address (for users who connected a wallet)
  if (primaryWallet?.address) {
    return primaryWallet.address
  }

  // PRIORITY 3: Try to extract wallet from user object
  const walletAddress = extractWalletAddress(user)
  if (walletAddress) {
    return walletAddress
  }

  // PRIORITY 4: Fallback to email for social login without wallet
  if (user.email) {
    return user.email
  }

  // All strategies failed - log warning for debugging
  console.warn('🔐 [walletUtils] getUserIdentifier: all strategies failed', {
    hasUserId: !!user.userId,
    hasPrimaryWallet: !!primaryWallet?.address,
    hasVerifiedCredentials: !!user.verifiedCredentials?.length,
    hasEmail: !!user.email,
    userKeys: Object.keys(user)
  })

  return null
}
