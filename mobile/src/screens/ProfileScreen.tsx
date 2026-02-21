import { useEffect, useState } from 'react'
import { CreditCard, LogOut, ChevronLeft, Loader2, Check, Clock, MessageSquare, Pencil } from 'lucide-react'
// Hidden for now - crypto wallet features
// import { Wallet, Plus, ExternalLink } from 'lucide-react'
// import { useUserWallets, useDynamicModals, DynamicMultiWalletPromptsWidget } from '@dynamic-labs/sdk-react-core'
import Layout from '../components/Layout'
import SetDisplayNameModal from '../components/SetDisplayNameModal'
import { api } from '../services/api'
import { useAppStore } from '../services/store'
import type { Screen, CreditPurchase } from '../types'

interface ProfileScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
  onLogout: () => void
}

export default function ProfileScreen({ onNavigate, onLogout }: ProfileScreenProps) {
  const { user, credits, setCredits } = useAppStore()
  // Hidden for now - crypto wallet features
  // const userWallets = useUserWallets()
  // const { setShowLinkNewWalletModal } = useDynamicModals()
  // Use cached credits to avoid loading flash; still fetch for purchase history
  const [isLoading, setIsLoading] = useState(credits === null)
  const [unusedCredits, setUnusedCredits] = useState(credits || 0)
  const [purchaseHistory, setPurchaseHistory] = useState<CreditPurchase[]>([])
  const [error, setError] = useState<string | null>(null)
  const [showEditNameModal, setShowEditNameModal] = useState(false)

  const fetchCreditsInfo = async () => {
    try {
      setIsLoading(true)
      setError(null)
      const result = await api.getCreditsInfo()
      if (result.success && result.data) {
        setUnusedCredits(result.data.unusedCredits)
        setPurchaseHistory(result.data.purchaseHistory)
        // Also update global store so HomeScreen stays in sync
        setCredits(result.data.unusedCredits)
      } else {
        setError(result.error || 'Failed to load credits')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load credits')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchCreditsInfo()
  }, [setCredits])

  // Sync local state from global store when store changes (e.g., after purchase or using a credit)
  useEffect(() => {
    if (credits !== null) {
      setUnusedCredits(credits)
    }
  }, [credits])

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    })
  }

  const formatAmount = (cents: number) => {
    return `$${(cents / 100).toFixed(2)}`
  }

  return (
    <Layout showHeader={true} onTitleClick={() => onNavigate('home', { mode: 'create' })} onNavigate={onNavigate}>
      <div className="flex-1 relative overflow-hidden flex flex-col">
        <div className="absolute inset-0 bg-gradient-to-b from-create-bg-start via-create-bg-mid to-white"></div>

        <div className="relative z-10 flex-1 overflow-y-auto">
          {/* Header with back button */}
          <div className="flex items-center gap-3 p-4 border-b border-warm-100">
            <button
              onClick={() => onNavigate('home')}
              className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-warm-100 transition-colors"
              aria-label="Go back"
            >
              <ChevronLeft className="w-6 h-6 text-warm-600" />
            </button>
            <h1 className="text-xl font-bold text-warm-800">Profile</h1>
          </div>

          <div className="p-4 space-y-4">
            {/* User Info Section */}
            <div className="bg-white rounded-2xl p-4 shadow-soft border border-warm-100">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-gradient-to-br from-violet-100 to-purple-100 rounded-full flex items-center justify-center">
                  <span className="text-2xl">👤</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-warm-800 text-lg truncate">
                    {user?.displayName || user?.email || 'No name set'}
                  </p>
                  {user?.displayName && user?.email && (
                    <p className="text-sm text-warm-500 truncate">{user.email}</p>
                  )}
                </div>
                <button
                  onClick={() => setShowEditNameModal(true)}
                  className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-full bg-warm-100 hover:bg-warm-200 transition-colors"
                  aria-label="Edit profile"
                >
                  <Pencil className="w-4 h-4 text-warm-600" />
                </button>
              </div>
            </div>

            {/* Hidden for now - crypto wallet features
            <div className="bg-white rounded-2xl shadow-soft border border-warm-100 overflow-hidden">
              <div className="p-4 border-b border-warm-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-purple-600" />
                  <h2 className="font-semibold text-warm-800">Linked Wallets</h2>
                </div>
                <button
                  onClick={() => setShowLinkNewWalletModal(true)}
                  className="flex items-center gap-1 text-sm text-purple-600 hover:text-purple-700 font-medium"
                >
                  <Plus className="w-4 h-4" />
                  Link Wallet
                </button>
              </div>

              {userWallets.length === 0 ? (
                <div className="p-6 text-center">
                  <Wallet className="w-12 h-12 text-warm-300 mx-auto mb-3" />
                  <p className="text-warm-600">No wallets linked yet</p>
                  <p className="text-warm-500 text-sm">Link a wallet to deposit crypto</p>
                </div>
              ) : (
                <div className="divide-y divide-warm-100">
                  {userWallets.map((wallet) => (
                    <div key={wallet.id} className="p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          wallet.connector?.isEmbeddedWallet
                            ? 'bg-purple-100'
                            : 'bg-blue-100'
                        }`}>
                          <Wallet className={`w-5 h-5 ${
                            wallet.connector?.isEmbeddedWallet
                              ? 'text-purple-600'
                              : 'text-blue-600'
                          }`} />
                        </div>
                        <div>
                          <p className="font-medium text-warm-800 font-mono text-sm">
                            {wallet.address.slice(0, 6)}...{wallet.address.slice(-4)}
                          </p>
                          <p className="text-xs text-warm-500">
                            {wallet.connector?.isEmbeddedWallet ? 'Embedded Wallet' : 'External Wallet'}
                          </p>
                        </div>
                      </div>
                      <a
                        href={`https://sepolia.basescan.org/address/${wallet.address}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 text-warm-400 hover:text-warm-600 transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <DynamicMultiWalletPromptsWidget />
            */}

            {/* Credits Section */}
            <div className="bg-gradient-to-br from-violet-50 to-purple-50 rounded-2xl p-6 border border-violet-100/50">
              {isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-8 h-8 text-violet-500 animate-spin" />
                </div>
              ) : error ? (
                <div className="text-center py-8">
                  <p className="text-red-600 mb-4">{error}</p>
                  <button
                    onClick={fetchCreditsInfo}
                    className="px-4 py-2 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg font-medium transition-colors"
                  >
                    Try Again
                  </button>
                </div>
              ) : (
                <>
                  <div className="text-center mb-6">
                    <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-medium">
                      <span className="text-4xl">🎁</span>
                    </div>
                    <div className="text-5xl font-bold text-violet-600 mb-1">{unusedCredits}</div>
                    <p className="text-warm-600 font-medium">
                      {unusedCredits === 1 ? 'MemryBox Available' : 'MemryBoxes Available'}
                    </p>
                  </div>

                  <button
                    onClick={() => onNavigate('checkout')}
                    className="w-full bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white rounded-xl py-4 px-6 font-semibold shadow-medium hover:shadow-lg transition-all duration-200 flex items-center justify-center gap-2"
                  >
                    <CreditCard className="w-5 h-5" />
                    Buy More MemryBoxes
                  </button>
                </>
              )}
            </div>

            {/* Purchase History Section */}
            {!isLoading && !error && purchaseHistory.length > 0 && (
              <div className="bg-white rounded-2xl shadow-soft border border-warm-100 overflow-hidden">
                <div className="p-4 border-b border-warm-100">
                  <h2 className="font-semibold text-warm-800">Purchase History</h2>
                </div>
                <div className="divide-y divide-warm-100">
                  {purchaseHistory.map((purchase) => (
                    <div key={purchase.id} className="p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          purchase.status === 'unused'
                            ? 'bg-green-100'
                            : 'bg-warm-100'
                        }`}>
                          {purchase.status === 'unused' ? (
                            <span className="text-xl">🎁</span>
                          ) : (
                            <Check className="w-5 h-5 text-warm-500" />
                          )}
                        </div>
                        <div>
                          <p className="font-medium text-warm-800">
                            {formatDate(purchase.purchasedAt)}
                          </p>
                          <p className="text-sm text-warm-500">
                            {formatAmount(purchase.amountCents)}
                          </p>
                        </div>
                      </div>
                      <div className={`px-3 py-1 rounded-full text-sm font-medium ${
                        purchase.status === 'unused'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-warm-100 text-warm-600'
                      }`}>
                        {purchase.status === 'unused' ? 'Available' : 'Used'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Empty Purchase History */}
            {!isLoading && !error && purchaseHistory.length === 0 && (
              <div className="bg-white rounded-2xl p-6 shadow-soft border border-warm-100 text-center">
                <Clock className="w-12 h-12 text-warm-300 mx-auto mb-3" />
                <p className="text-warm-600">No purchase history yet</p>
                <p className="text-warm-500 text-sm">Your purchases will appear here</p>
              </div>
            )}

            {/* Send Feedback Button */}
            <a
              href="mailto:support@memrybox.co?subject=MemryBox%20Feedback"
              className="w-full bg-white hover:bg-warm-50 text-warm-700 rounded-xl py-4 px-6 font-semibold active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-soft border border-warm-100"
            >
              <MessageSquare className="w-5 h-5 text-violet-500" />
              Send Feedback
            </a>

            {/* Logout Button */}
            <button
              onClick={() => {
                if (window.confirm('Are you sure you want to log out?')) {
                  onLogout()
                }
              }}
              className="w-full bg-warm-100 hover:bg-warm-200 text-warm-700 rounded-xl py-4 px-6 font-semibold active:scale-[0.98] transition-all flex items-center justify-center gap-2"
            >
              <LogOut className="w-5 h-5" />
              Log Out
            </button>
          </div>
        </div>
      </div>

      {/* Edit Display Name Modal */}
      <SetDisplayNameModal
        isOpen={showEditNameModal}
        isEditing={true}
        currentName={user?.displayName || ''}
        onComplete={() => setShowEditNameModal(false)}
        onCancel={() => setShowEditNameModal(false)}
      />
    </Layout>
  )
}
