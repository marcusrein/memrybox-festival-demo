import { useEffect, useState, useRef } from 'react'
import { CheckCircle, Loader2, ArrowRight, AlertCircle } from 'lucide-react'
import Layout from '../components/Layout'
import { api } from '../services/api'
import { useAppStore } from '../services/store'
import type { Screen } from '../types'

interface CheckoutSuccessScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
  sessionId?: string
}

export default function CheckoutSuccessScreen({ onNavigate, sessionId }: CheckoutSuccessScreenProps) {
  const { setCredits, invalidateCreditsCache } = useAppStore()
  const [status, setStatus] = useState<'checking' | 'success' | 'pending' | 'error'>('checking')
  const [errorMessage] = useState<string | null>(null)
  const [isProcessingNote, setIsProcessingNote] = useState(false) // Show note when credit is still processing
  const pollCount = useRef(0)
  const initialCredits = useRef<number | null>(null)
  const maxPolls = 60 // Poll for up to 30 seconds (500ms intervals) - increased from 10s

  // Invalidate credits cache on unmount so HomeScreen fetches fresh data
  useEffect(() => {
    return () => {
      invalidateCreditsCache()
      // Clean up sessionStorage
      sessionStorage.removeItem('prePurchaseCredits')
    }
  }, [invalidateCreditsCache])

  useEffect(() => {
    // For Payment Links, we don't get a session_id in the URL
    // Instead, poll for credits to be available (webhook adds them)
    const checkCredits = async (): Promise<{ found: boolean; credits: number }> => {
      try {
        const creditsResult = await api.getCreditsInfo()
        if (creditsResult.success && creditsResult.data) {
          const credits = creditsResult.data.unusedCredits
          setCredits(credits)

          // Store initial credits on first check (handle page refresh)
          if (initialCredits.current === null) {
            // Check sessionStorage first (handles page refresh case)
            const stored = sessionStorage.getItem('prePurchaseCredits')
            if (stored !== null) {
              initialCredits.current = parseInt(stored, 10)
            } else {
              // First time - store the pre-purchase value
              initialCredits.current = credits
              sessionStorage.setItem('prePurchaseCredits', String(credits))
            }
          }

          // Success ONLY if credits increased (removed false-positive hasCredits > 0 check)
          const hasNewCredits = credits > (initialCredits.current || 0)

          if (hasNewCredits) {
            setStatus('success')
            return { found: true, credits }
          }

          return { found: false, credits }
        }
        return { found: false, credits: 0 }
      } catch (err) {
        console.error('Error checking credits:', err)
        return { found: false, credits: 0 }
      }
    }

    // If we have a sessionId, try the session-based approach first
    const checkPayment = async () => {
      if (sessionId) {
        try {
          const result = await api.checkPaymentStatus(sessionId)
          if (result.success && result.data?.status === 'completed') {
            setStatus('success')
            await checkCredits()
            return true
          }
        } catch (err) {
          console.error('Error checking payment status:', err)
        }
      }

      // Fall back to checking credits directly (for Payment Links)
      const { found } = await checkCredits()
      return found
    }

    // Start polling - faster interval for better UX
    const poll = async () => {
      const completed = await checkPayment()
      if (completed) return

      setStatus('pending')
      pollCount.current++

      if (pollCount.current < maxPolls) {
        // Poll every 500ms for faster response when webhook arrives
        setTimeout(poll, 500)
      } else {
        // After 30 seconds, show success but note that credit is still processing
        // Stripe confirmed the payment via redirect, so we trust it
        setStatus('success')
        setIsProcessingNote(true) // Show the processing note
        await checkCredits()
      }
    }

    poll()
  }, [sessionId, setCredits])

  const handleContinue = () => {
    // Navigate to the creation flow - starts with privacy mode selection
    onNavigate('intent-selection')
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

        <div className="relative z-10 flex-1 overflow-y-auto flex items-center justify-center">
          <div className="px-6 py-8 max-w-md mx-auto text-center">
            {status === 'checking' || status === 'pending' ? (
              <>
                <div className="w-24 h-24 bg-gradient-to-br from-violet-100 to-purple-200 rounded-full flex items-center justify-center shadow-medium mx-auto mb-6">
                  <Loader2 className="w-12 h-12 text-violet-600 animate-spin" />
                </div>
                <h2 className="text-xl font-bold text-warm-800 mb-2">
                  Processing Payment
                </h2>
                <p className="text-warm-600 mb-4">
                  Please wait while we confirm your payment...
                </p>
                <div className="bg-warm-50 rounded-lg p-4">
                  <p className="text-warm-500 text-sm">
                    This usually takes just a few seconds...
                  </p>
                </div>
              </>
            ) : status === 'success' ? (
              <>
                <div className="w-24 h-24 bg-gradient-to-br from-green-100 to-green-200 rounded-full flex items-center justify-center shadow-medium mx-auto mb-6 animate-scale-in">
                  <CheckCircle className="w-12 h-12 text-green-600 animate-bounce-in" />
                </div>
                <h2 className="text-xl font-bold text-warm-800 mb-2">
                  Payment Successful!
                </h2>
                <p className="text-warm-600 mb-8">
                  Your MemryBox is ready to be created. Let's get started!
                </p>

                {/* Processing note when webhook was slow */}
                {isProcessingNote && (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-6">
                    <p className="text-amber-700 text-sm">
                      💳 Credit processing - will appear shortly in your account.
                    </p>
                  </div>
                )}

                <button
                  onClick={handleContinue}
                  className="w-full bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white rounded-xl py-4 px-6 font-semibold text-lg shadow-medium hover:shadow-lg active:scale-[0.98] transition-all duration-200 flex items-center justify-center gap-2"
                >
                  Create Your MemryBox
                  <ArrowRight className="w-5 h-5" />
                </button>
              </>
            ) : (
              <>
                <div className="w-24 h-24 bg-gradient-to-br from-red-100 to-red-200 rounded-full flex items-center justify-center shadow-medium mx-auto mb-6">
                  <AlertCircle className="w-12 h-12 text-red-600" />
                </div>
                <h2 className="text-xl font-bold text-warm-800 mb-2">
                  Something Went Wrong
                </h2>
                <p className="text-warm-600 mb-4">
                  {errorMessage || 'We could not confirm your payment. Please try again.'}
                </p>

                <div className="space-y-3">
                  <button
                    onClick={() => onNavigate('checkout')}
                    className="w-full bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white rounded-xl py-4 px-6 font-semibold shadow-medium hover:shadow-lg active:scale-[0.98] transition-all duration-200"
                  >
                    Try Again
                  </button>
                  <button
                    onClick={() => onNavigate('home')}
                    className="w-full bg-warm-100 text-warm-700 rounded-xl py-4 px-6 font-semibold hover:bg-warm-200 active:scale-[0.98] transition-all"
                  >
                    Go Home
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </Layout>
  )
}
