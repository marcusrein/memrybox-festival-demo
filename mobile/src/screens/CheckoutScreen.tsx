import { useState } from 'react'
import { CreditCard, Loader2 } from 'lucide-react'
import { Sparkle } from '@phosphor-icons/react'
import Layout from '../components/Layout'
import BackButton from '../components/BackButton'
import { useAppStore } from '../services/store'
import { api } from '../services/api'
import type { Screen } from '../types'

interface CheckoutScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

export default function CheckoutScreen({ onNavigate }: CheckoutScreenProps) {
  const { credits } = useAppStore()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCheckout = async () => {
    setIsLoading(true)
    setError(null)

    // Store current credits so we can detect increase after payment
    sessionStorage.setItem('prePurchaseCredits', String(credits))

    try {
      // Use Stripe Checkout Sessions API - properly tracks user via client_reference_id
      const successUrl = `${window.location.origin}/#/checkout-success?session_id={CHECKOUT_SESSION_ID}`
      const cancelUrl = `${window.location.origin}/#/checkout`

      const response = await api.createCheckoutSession(successUrl, cancelUrl, 1)

      if (response.success && response.data?.url) {
        // Redirect to Stripe-hosted checkout page
        window.location.href = response.data.url
      } else {
        setError(response.error || 'Failed to create checkout session')
        setIsLoading(false)
      }
    } catch (err) {
      console.error('Checkout error:', err)
      setError('Something went wrong. Please try again.')
      setIsLoading(false)
    }
  }

  return (
    <Layout showHeader={true} onTitleClick={() => onNavigate('home', { mode: 'create' })} onNavigate={onNavigate}>
      <div className="flex-1 relative overflow-hidden flex flex-col">
        <div className="absolute inset-0 bg-gradient-to-b from-create-bg-start via-create-bg-mid to-white"></div>

        {/* Create Mode Banner */}
        <div className="relative z-10 bg-gradient-to-r from-violet-500 to-purple-600 text-white text-center py-2 px-4 text-sm font-medium flex items-center justify-center gap-2">
          <span className="text-base">🎁</span>
          Create Mode
        </div>

        <div className="relative z-10 flex-1 overflow-y-auto">
          {/* Sub-header with back button */}
          <div className="flex items-center justify-between px-4 py-2">
            <BackButton onClick={() => onNavigate('home')} />
            <div className="text-center">
              <p className="text-base font-semibold text-warm-800">Get More MemryBoxes</p>
            </div>
            <div className="w-10" /> {/* Spacer for alignment */}
          </div>

          {/* Main Content */}
          <div className="px-4 pb-4 pt-2">
            <div className="text-center mb-3">
              {/* Large icon - purple for Create Mode */}
              <div className="w-16 h-16 bg-gradient-to-br from-violet-100 to-purple-200 rounded-2xl flex items-center justify-center shadow-medium mx-auto">
                <span className="text-3xl">🎁</span>
              </div>
            </div>

            {/* Price card */}
            <div className="bg-white rounded-xl p-4 shadow-medium border border-warm-200/50 mb-3">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-base font-semibold text-warm-800">Additional MemryBox</h3>
                  <p className="text-warm-600 text-xs">One-time purchase</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-violet-600">$9</p>
                  <p className="text-warm-500 text-xs">each</p>
                </div>
              </div>

              <div className="border-t border-warm-100 pt-3 space-y-1.5">
                <div className="flex items-center gap-2 text-warm-700 text-xs">
                  <Sparkle className="w-3.5 h-3.5 text-violet-500" weight="duotone" />
                  <span>Up to 3GB of photos, videos & voice messages</span>
                </div>
                <div className="flex items-center gap-2 text-warm-700 text-xs">
                  <Sparkle className="w-3.5 h-3.5 text-violet-500" weight="duotone" />
                  <span>Object recognition technology</span>
                </div>
                <div className="flex items-center gap-2 text-warm-700 text-xs">
                  <Sparkle className="w-3.5 h-3.5 text-violet-500" weight="duotone" />
                  <span>Share with anyone, anywhere</span>
                </div>
                <div className="flex items-center gap-2 text-warm-700 text-xs">
                  <Sparkle className="w-3.5 h-3.5 text-violet-500" weight="duotone" />
                  <span>Encrypted & secure storage</span>
                </div>
              </div>
            </div>

            {/* Promo code info */}
            <div className="bg-gradient-to-br from-violet-50 to-purple-50 rounded-xl p-3 border border-violet-100/50 mb-4">
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 bg-violet-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <CreditCard className="w-3.5 h-3.5 text-violet-600" />
                </div>
                <div>
                  <h4 className="font-semibold text-warm-800 text-xs mb-0.5">Have a promo code?</h4>
                  <p className="text-warm-600 text-[11px] leading-snug">
                    You can enter promo codes on the next screen during checkout.
                  </p>
                </div>
              </div>
            </div>

            {/* Error message */}
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-3">
                <p className="text-red-700 text-xs">{error}</p>
              </div>
            )}

            {/* Checkout button - purple for Create Mode */}
            <button
              onClick={handleCheckout}
              disabled={isLoading}
              className="w-full bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 disabled:from-violet-400 disabled:to-purple-500 disabled:cursor-not-allowed text-white rounded-xl py-3 px-6 font-semibold text-base shadow-medium hover:shadow-lg transition-all duration-200 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Creating checkout...
                </>
              ) : (
                <>
                  <CreditCard className="w-5 h-5" />
                  Continue to Payment
                </>
              )}
            </button>

            <p className="text-center text-warm-500 text-[11px] mt-3">
              Secure payment powered by Stripe
            </p>
          </div>
        </div>
      </div>
    </Layout>
  )
}
