import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Coins, ExternalLink, Check, Clock, AlertCircle, Loader2, Wallet } from 'lucide-react'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { useAccount } from 'wagmi'
import type { Memory, CryptoGiftDetails } from '../types'
import { api } from '../services/api'

interface CryptoClaimModalProps {
  isOpen: boolean
  memory: Memory
  cryptoGift: CryptoGiftDetails
  qrId: string
  currentUserAddress?: string
  onClose: () => void
  onClaimed: (claimTxHash: string) => void
}

/**
 * Modal for viewing and claiming crypto gifts attached to memories.
 * Recipients can claim ETH gifts by clicking the claim button.
 */
export default function CryptoClaimModal({
  isOpen,
  memory,
  cryptoGift,
  qrId,
  currentUserAddress,
  onClose,
  onClaimed
}: CryptoClaimModalProps) {
  const [isClaiming, setIsClaiming] = useState(false)
  const [claimError, setClaimError] = useState<string | null>(null)
  const [claimSuccess, setClaimSuccess] = useState<{ txHash: string; explorerUrl: string } | null>(null)
  const [ethPriceUsd, setEthPriceUsd] = useState<number | null>(null)

  // Wagmi hooks for wallet
  const { address: walletAddress, isConnected } = useAccount()

  // Fetch ETH price when modal opens
  useEffect(() => {
    if (isOpen && !ethPriceUsd) {
      fetch('https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd')
        .then(r => r.json())
        .then(data => {
          if (data?.ethereum?.usd) {
            setEthPriceUsd(data.ethereum.usd)
          }
        })
        .catch(() => {}) // Silently fail - USD display is optional
    }
  }, [isOpen, ethPriceUsd])

  // Format ETH to USD
  const formatUsd = (ethAmount: string): string | null => {
    if (!ethPriceUsd) return null
    const eth = parseFloat(ethAmount)
    if (isNaN(eth)) return null
    const usd = eth * ethPriceUsd
    return usd < 0.01 ? '<$0.01' : `$${usd.toFixed(2)}`
  }

  // Get block explorer URL based on chain ID
  const getExplorerUrl = (txHash: string, chainId?: number): string => {
    switch (chainId) {
      case 8453:
        return `https://basescan.org/tx/${txHash}`
      case 84532:
        return `https://sepolia.basescan.org/tx/${txHash}`
      case 1:
      default:
        return `https://etherscan.io/tx/${txHash}`
    }
  }

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [isOpen])

  // Handle Escape key to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose()
      }
    }
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setClaimSuccess(null)
      setClaimError(null)
    }
  }, [isOpen])

  if (!isOpen) return null

  // Determine if user can claim
  const isSender = currentUserAddress?.toLowerCase() === cryptoGift.senderAddress?.toLowerCase()
  const isAlreadyClaimed = cryptoGift.status === 'claimed'
  const isExpired = cryptoGift.isExpired
  const isDeposited = cryptoGift.status === 'deposited'
  const hasWallet = isConnected && walletAddress
  const canClaim = isDeposited && !isSender && !isExpired && hasWallet

  // Check if the current user was the one who claimed
  const wasClaimedByMe = isAlreadyClaimed && cryptoGift.recipientAddress && walletAddress &&
    cryptoGift.recipientAddress.toLowerCase() === walletAddress.toLowerCase()

  // Format address for display
  const formatAddress = (address: string) => {
    if (!address) return 'Unknown'
    return `${address.slice(0, 6)}...${address.slice(-4)}`
  }

  // Get expiration countdown
  const getExpirationText = () => {
    if (!cryptoGift.expiresAt) return null
    const expires = new Date(cryptoGift.expiresAt)
    const now = new Date()
    const diffMs = expires.getTime() - now.getTime()

    if (diffMs <= 0) return 'Expired'

    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24))
    if (days > 0) return `Expires in ${days} day${days > 1 ? 's' : ''}`

    const hours = Math.floor(diffMs / (1000 * 60 * 60))
    if (hours > 0) return `Expires in ${hours} hour${hours > 1 ? 's' : ''}`

    const mins = Math.floor(diffMs / (1000 * 60))
    return `Expires in ${mins} minute${mins > 1 ? 's' : ''}`
  }

  // Handle claim
  const handleClaim = async () => {
    if (!walletAddress || !memory.id) return

    setIsClaiming(true)
    setClaimError(null)

    try {
      const result = await api.claimCryptoGift({
        memoryId: memory.id,
        recipientAddress: walletAddress,
        qrId  // For cache invalidation
      })

      if (!result.success || !result.data) {
        throw new Error(result.error || 'Failed to claim')
      }

      setClaimSuccess({
        txHash: result.data.txHash,
        explorerUrl: result.data.explorerUrl
      })

      onClaimed(result.data.txHash)
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Failed to claim')
    } finally {
      setIsClaiming(false)
    }
  }

  // Status badge component
  const StatusBadge = () => {
    if (claimSuccess) {
      return (
        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-700">
          <Check className="w-4 h-4" />
          Claimed
        </span>
      )
    }
    if (isAlreadyClaimed) {
      return (
        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-700">
          <Check className="w-4 h-4" />
          Claimed
        </span>
      )
    }
    if (isExpired) {
      return (
        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium bg-warm-200 text-warm-600">
          <AlertCircle className="w-4 h-4" />
          Expired
        </span>
      )
    }
    if (isDeposited) {
      return (
        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium bg-amber-100 text-amber-700">
          <Clock className="w-4 h-4" />
          Available
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium bg-warm-200 text-warm-600">
        {cryptoGift.status}
      </span>
    )
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-safe overflow-y-auto bg-black/50 backdrop-blur-sm"
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        onClose()
      }}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="crypto-claim-title"
        className="relative bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden max-h-[85dvh] flex flex-col my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative">
          <div className="w-full h-28 bg-gradient-to-br from-amber-100 via-orange-50 to-warm-100" />

          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center rounded-full bg-white/80 hover:bg-white transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4 text-warm-600" />
          </button>

          {/* ETH icon badge */}
          <div className="absolute -bottom-8 left-1/2 -translate-x-1/2">
            <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center shadow-medium border-4 border-warm-50">
              <Coins className="w-8 h-8 text-amber-600" />
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-4 pt-12">
          {/* Amount display */}
          <div className="text-center mb-4">
            <div className="text-3xl font-bold text-warm-800 mb-1">
              {cryptoGift.amountEth} ETH
            </div>
            {formatUsd(cryptoGift.amountEth) && (
              <div className="text-base text-warm-500 mb-2">
                ≈ {formatUsd(cryptoGift.amountEth)}
              </div>
            )}
            <StatusBadge />
          </div>
          {/* Gift details */}
          <div className="space-y-3 mb-4">
            <div className="flex justify-between items-center py-2 border-b border-warm-200">
              <span className="text-warm-500 text-sm">From</span>
              <span className="text-warm-700 font-medium text-sm font-mono">
                {formatAddress(cryptoGift.senderAddress)}
              </span>
            </div>

            {(isAlreadyClaimed || claimSuccess) && cryptoGift.recipientAddress && (
              <div className="flex justify-between items-center py-2 border-b border-warm-200">
                <span className="text-warm-500 text-sm">Claimed by</span>
                <span className="text-warm-700 font-medium text-sm font-mono">
                  {formatAddress(cryptoGift.recipientAddress)}
                </span>
              </div>
            )}

            {!isAlreadyClaimed && !claimSuccess && !isExpired && (
              <div className="flex justify-between items-center py-2 border-b border-warm-200">
                <span className="text-warm-500 text-sm">Expires</span>
                <span className="text-amber-600 font-medium text-sm">
                  {getExpirationText()}
                </span>
              </div>
            )}

            {cryptoGift.chainId && (
              <div className="flex justify-between items-center py-2 border-b border-warm-200">
                <span className="text-warm-500 text-sm">Network</span>
                <span className="text-warm-700 font-medium text-sm">
                  {cryptoGift.chainId === 1 ? 'Ethereum' : cryptoGift.chainId === 8453 ? 'Base' : cryptoGift.network || 'Unknown'}
                </span>
              </div>
            )}

            {cryptoGift.depositTxHash && (
              <div className="flex justify-between items-center py-2 border-b border-warm-200">
                <span className="text-warm-500 text-sm">Deposit TX</span>
                <a
                  href={cryptoGift.depositExplorerUrl || getExplorerUrl(cryptoGift.depositTxHash, cryptoGift.chainId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary-600 hover:text-primary-700 font-medium text-sm flex items-center gap-1"
                >
                  View <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            {(claimSuccess || cryptoGift.claimTxHash) && (
              <div className="flex justify-between items-center py-2 border-b border-warm-200">
                <span className="text-warm-500 text-sm">Claim TX</span>
                <a
                  href={claimSuccess?.explorerUrl || cryptoGift.claimExplorerUrl || getExplorerUrl(cryptoGift.claimTxHash || '', cryptoGift.chainId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-green-600 hover:text-green-700 font-medium text-sm flex items-center gap-1"
                >
                  View <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>

          {/* Error message */}
          {claimError && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4">
              <p className="text-red-700 text-sm text-center">{claimError}</p>
            </div>
          )}

          {/* Success message */}
          {claimSuccess && (
            <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-4 text-center">
              <Check className="w-8 h-8 text-green-600 mx-auto mb-2" />
              <p className="text-green-800 font-medium">
                {cryptoGift.amountEth} ETH sent to your wallet!
              </p>
            </div>
          )}

          {/* Action buttons */}
          <div className="space-y-3">
            {/* Wallet Display and Claim button - only show if eligible */}
            {canClaim && !claimSuccess && (
              <div className="space-y-3">
                {/* Connected Wallet Display */}
                <ConnectButton.Custom>
                  {({ account, openAccountModal }) => (
                    <div>
                      <label className="block text-sm font-medium text-warm-700 mb-2">
                        Claim to wallet
                      </label>
                      <button
                        type="button"
                        onClick={openAccountModal}
                        className="w-full px-4 py-3 bg-white border border-warm-200 rounded-xl flex items-center gap-3 hover:bg-warm-50 transition-colors"
                      >
                        <div className="w-8 h-8 rounded-full flex items-center justify-center bg-amber-100">
                          <Wallet className="w-4 h-4 text-amber-600" />
                        </div>
                        <div className="flex-1 text-left">
                          <p className="font-mono text-sm text-warm-800">
                            {account?.displayName || walletAddress?.slice(0, 6) + '...' + walletAddress?.slice(-4)}
                          </p>
                          <p className="text-xs text-warm-500">
                            {account?.displayBalance || 'Connected Wallet'}
                          </p>
                        </div>
                      </button>
                    </div>
                  )}
                </ConnectButton.Custom>

                {/* Claim Button - uses amber/gold for crypto theming */}
                <button
                  onClick={handleClaim}
                  disabled={isClaiming || !walletAddress}
                  className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-xl py-4 px-6 font-semibold text-lg shadow-medium transition-all duration-200 flex items-center justify-center gap-2 disabled:from-warm-300 disabled:to-warm-400 disabled:cursor-not-allowed"
                >
                  {isClaiming ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Claiming...
                    </>
                  ) : (
                    <>
                      <Coins className="w-5 h-5" />
                      Claim {cryptoGift.amountEth} ETH
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Info message for sender */}
            {isSender && isDeposited && !claimSuccess && (
              <div className="bg-primary-50 border border-primary-200 rounded-xl p-4 text-center">
                <p className="text-primary-700 text-sm">
                  This is your crypto. First person to scan claims it!
                </p>
              </div>
            )}

            {/* Connect wallet prompt if no wallet */}
            {!hasWallet && isDeposited && !isSender && (
              <div className="space-y-3">
                <div className="bg-warm-100/70 rounded-xl p-4 text-center">
                  <p className="text-warm-700 text-sm mb-3">
                    Connect a wallet to claim this crypto.
                  </p>
                  <ConnectButton.Custom>
                    {({ openConnectModal }) => (
                      <button
                        onClick={openConnectModal}
                        className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-xl py-3 px-6 font-semibold shadow-medium transition-all duration-200 flex items-center justify-center gap-2"
                      >
                        <Wallet className="w-5 h-5" />
                        Connect Wallet
                      </button>
                    )}
                  </ConnectButton.Custom>
                </div>
              </div>
            )}

            {/* Info message when I claimed it (not just now, but previously) */}
            {isAlreadyClaimed && wasClaimedByMe && !claimSuccess && (
              <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center">
                <Check className="w-6 h-6 text-green-600 mx-auto mb-2" />
                <p className="text-green-800 text-sm font-medium">
                  You claimed this crypto!
                </p>
              </div>
            )}

            {/* Info message when someone else claimed it */}
            {isAlreadyClaimed && !wasClaimedByMe && !isSender && !claimSuccess && (
              <div className="bg-warm-100/70 rounded-xl p-4 text-center">
                <p className="text-warm-600 text-sm">
                  Someone else claimed this first.
                </p>
                {cryptoGift.recipientAddress && (
                  <p className="text-warm-500 text-xs mt-1 font-mono">
                    Claimed by {formatAddress(cryptoGift.recipientAddress)}
                  </p>
                )}
              </div>
            )}

            {/* Info message for sender when crypto was claimed */}
            {isAlreadyClaimed && isSender && !claimSuccess && (
              <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center">
                <Check className="w-6 h-6 text-green-600 mx-auto mb-2" />
                <p className="text-green-800 text-sm font-medium">
                  Your crypto was claimed!
                </p>
                {cryptoGift.recipientAddress && (
                  <p className="text-warm-500 text-xs mt-1 font-mono">
                    By {formatAddress(cryptoGift.recipientAddress)}
                  </p>
                )}
              </div>
            )}

            {/* Close button */}
            <button
              onClick={onClose}
              className="w-full text-warm-500 text-sm hover:text-warm-600 transition-colors py-2"
            >
              {claimSuccess ? 'Done' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
