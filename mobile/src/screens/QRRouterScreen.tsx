import { useState, useEffect } from 'react'
import { validateQRFormat, extractQRId } from '../utils/qrValidation'
import { api } from '../services/api'
import type { QRCodeData, Screen } from '../types'
import Layout from '../components/Layout'

interface QRRouterScreenProps {
  qrData: string
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

export default function QRRouterScreen({ qrData, onNavigate }: QRRouterScreenProps) {
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [parsedQR, setParsedQR] = useState<QRCodeData | null>(null)
  const [showActivationModal, setShowActivationModal] = useState(false)
  const [isActivating, setIsActivating] = useState(false)
  const [currentQrId, setCurrentQrId] = useState<string>('')

  useEffect(() => {
    processQRCode()
  }, [qrData])

  const processQRCode = async () => {
    try {
      setIsLoading(true)
      setError(null)

      // Validate QR code format
      const validation = validateQRFormat(qrData)
      if (!validation.isValid) {
        setError(validation.error || 'Invalid QR code')
        return
      }

      setParsedQR(validation.data!)
      const qrId = extractQRId(qrData)

      if (!qrId) {
        setError('Unable to extract QR ID')
        return
      }

      // Check if QR code is already registered
      const isRegistered = await checkQRRegistration(qrId)

      if (isRegistered) {
        // Check if user has access to this QR code
        const hasAccess = await checkUserAccess(qrId)

        if (hasAccess) {
          // Navigate directly to file management
          onNavigate('memory-gallery', { qrId })
        } else {
          setError('You do not have access to this MemryBox')
        }
      } else {
        // Show activation modal for new QR code
        setCurrentQrId(qrId)
        setShowActivationModal(true)
      }
    } catch (err) {
      console.error('💥 Error processing QR code:', err)
      setError('Failed to process QR code')
    } finally {
      setIsLoading(false)
    }
  }

  // Check if QR is registered using lightweight HEAD request
  // (Previously fetched full memories payload just to check existence)
  const checkQRRegistration = async (qrId: string): Promise<boolean> => {
    try {
      return await api.checkQRExists(qrId)
    } catch (error) {
      console.warn('⚠️ Failed to check QR registration:', error)
      return false
    }
  }

  // Mock function to check user access
  // TODO: Replace with actual authentication check
  const checkUserAccess = async (_qrId: string): Promise<boolean> => {
    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 500))

    // Mock logic: Check if user owns the NFT token or has access
    // In real implementation, this would check smart contract ownership
    return true // For now, grant access to all registered QRs
  }

  // Handle activation of a new MemryBox
  const handleActivateMemryBox = async () => {
    try {
      setIsActivating(true)

      // Wait for user authentication to complete (max 10 seconds)
      let attempts = 0
      const maxAttempts = 20
      while (!api.getUserAddress() && attempts < maxAttempts) {
        console.log(`⏳ Waiting for authentication... (attempt ${attempts + 1}/${maxAttempts})`)
        await new Promise(resolve => setTimeout(resolve, 500))
        attempts++
      }

      if (!api.getUserAddress()) {
        console.error('❌ Authentication timeout - no user address available')
        setError('Please ensure you are logged in before activating')
        setShowActivationModal(false)
        setIsActivating(false)
        return
      }

      console.log('✅ Authentication confirmed, proceeding with activation')

      // Call the activation API using the proper API service
      const response = await api.activateQR({
        qrId: currentQrId,
        objectName: 'New MemryBox', // Default name, user can change later
        qrData: qrData
      })

      if (response.success) {
        console.log('🎉 MemryBox activated successfully!')
        setShowActivationModal(false)
        // Navigate to memory gallery
        onNavigate('memory-gallery', { qrId: currentQrId, isNewlyCreated: true })
      } else {
        console.error('❌ Failed to activate MemryBox:', response.error)
        setError(response.error || 'Failed to activate MemryBox. Please try again.')
        setShowActivationModal(false)
      }
    } catch (err) {
      console.error('💥 Error activating MemryBox:', err)
      const errorMessage = err instanceof Error ? err.message : 'Failed to activate MemryBox. Please try again.'
      setError(errorMessage)
      setShowActivationModal(false)
    } finally {
      setIsActivating(false)
    }
  }

  const handleCancelActivation = () => {
    setShowActivationModal(false)
    onNavigate('scan')
  }

  const handleRetry = () => {
    processQRCode()
  }

  const handleGoBack = () => {
    onNavigate('scan')
  }

  if (isLoading) {
    return (
      <Layout showHeader={true} showNavigation={true} navigationTitle="Processing QR Code" onBack={() => onNavigate('scan')} onTitleClick={() => onNavigate('home', { mode: 'create' })}>
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"></div>
          <div className="relative z-10 flex-1 flex items-center justify-center p-6">
            <div className="text-center max-w-md">
              <div className="w-20 h-20 mx-auto mb-6 bg-white/90 rounded-3xl flex items-center justify-center shadow-lg backdrop-blur-sm">
                <div className="animate-spin w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full"></div>
              </div>
              <h2 className="text-xl font-semibold text-gray-800 mb-2">Processing QR Code</h2>
              <p className="text-gray-600 mb-8">Validating and checking registration...</p>

              {/* Show QR details while loading */}
              {parsedQR && (
                <div className="bg-white/80 backdrop-blur-sm rounded-xl p-4 shadow-lg">
                  <p className="text-sm text-gray-600 mb-3 font-medium">QR Code Details</p>
                  <p className="text-xs font-mono text-gray-800 break-all mb-3 bg-gray-50 p-2 rounded-lg">{qrData}</p>
                  <div className="text-xs text-gray-500">
                    <p className="flex flex-col sm:flex-row sm:items-center gap-1">
                      <span className="font-medium">QR ID:</span>
                      <a
                        href={`https://walruscan.com/${import.meta.env.VITE_WALRUS_NETWORK || 'mainnet'}/blob/${parsedQR.blobId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-600 hover:text-emerald-700 underline break-all"
                      >
                        {parsedQR.blobId}
                      </a>
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  if (error) {
    return (
      <Layout showHeader={true} showNavigation={true} navigationTitle="QR Code Error" onBack={() => onNavigate('scan')} onTitleClick={() => onNavigate('home', { mode: 'create' })}>
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"></div>
          <div className="relative z-10 flex-1 flex items-center justify-center p-6">
            <div className="text-center max-w-md">
              <div className="w-20 h-20 bg-red-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg">
                <svg className="w-10 h-10 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </div>

              <h2 className="text-xl font-semibold text-gray-800 mb-2">QR Code Error</h2>
              <p className="text-red-600 mb-8 font-medium">{error}</p>

              {/* Show attempted QR data for debugging */}
              <div className="mb-8 bg-white/80 backdrop-blur-sm rounded-xl p-4 shadow-lg">
                <p className="text-sm text-gray-600 mb-3 font-medium">QR Code Data:</p>
                <p className="text-xs font-mono text-gray-800 break-all bg-gray-50 p-2 rounded-lg">{qrData}</p>
              </div>

              <div className="space-y-3">
                <button
                  onClick={handleRetry}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-medium shadow-lg"
                >
                  Try Again
                </button>
                <button
                  onClick={handleGoBack}
                  className="w-full bg-gray-200 hover:bg-gray-300 text-gray-700 px-6 py-3 rounded-xl font-medium"
                >
                  Scan Different QR Code
                </button>
              </div>
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  // Show activation modal
  if (showActivationModal) {
    return (
      <Layout showHeader={true} showNavigation={true} navigationTitle="Activate MemryBox" onBack={() => onNavigate('scan')} onTitleClick={() => onNavigate('home', { mode: 'create' })}>
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"></div>
          <div className="relative z-10 flex-1 flex items-center justify-center p-6">
            <div className="bg-white/90 backdrop-blur-sm rounded-3xl p-8 max-w-md w-full text-center shadow-2xl">
              {/* Icon */}
              <div className="w-20 h-20 bg-emerald-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg">
                <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>

              <h2 className="text-xl font-semibold text-gray-800 mb-4">New MemryBox Found</h2>
              <p className="text-gray-600 mb-8 leading-relaxed">
                This MemryBox has not been activated yet. Would you like to activate it and start adding memories?
              </p>

              {/* QR ID for reference */}
              <div className="mb-8 p-4 bg-gray-50 rounded-xl border border-gray-200">
                <p className="text-sm text-gray-600 mb-2 font-medium">MemryBox ID:</p>
                <p className="text-xs font-mono text-gray-800 break-all">{currentQrId}</p>
              </div>

              {/* Action buttons */}
              <div className="space-y-3">
                <button
                  onClick={handleActivateMemryBox}
                  disabled={isActivating}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-500 disabled:cursor-not-allowed text-white px-6 py-3 rounded-xl font-medium flex items-center justify-center shadow-lg"
                >
                  {isActivating ? (
                    <>
                      <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                      Activating...
                    </>
                  ) : (
                    'Yes, Activate MemryBox'
                  )}
                </button>

                <button
                  onClick={handleCancelActivation}
                  disabled={isActivating}
                  className="w-full bg-gray-200 hover:bg-gray-300 disabled:opacity-50 text-gray-700 px-6 py-3 rounded-xl font-medium"
                >
                  No, Go Back
                </button>
              </div>
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  // This shouldn't be reached if logic above is correct
  return (
    <Layout showHeader={true} showNavigation={true} navigationTitle="Unexpected State" onBack={() => onNavigate('scan')} onTitleClick={() => onNavigate('home', { mode: 'create' })}>
      <div className="flex-1 relative overflow-hidden flex flex-col">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"></div>
        <div className="relative z-10 flex-1 flex items-center justify-center p-6">
          <div className="text-center">
            <p className="text-gray-800 mb-4">Unexpected state in QR Router</p>
            <button
              onClick={handleGoBack}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-medium shadow-lg"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    </Layout>
  )
}