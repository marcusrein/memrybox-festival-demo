import { useState } from 'react'
import type { Screen } from '../types'

interface SetupWelcomeScreenProps {
  qrId: string
  qrData: string
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

export default function SetupWelcomeScreen({ qrId, qrData, onNavigate }: SetupWelcomeScreenProps) {
  const [isLoading, setIsLoading] = useState(false)

  const handleSetupMemryBox = async () => {
    setIsLoading(true)
    // Navigate to metadata collection screen
    onNavigate('setup-metadata', { qrId, qrData })
  }

  const handleSkip = () => {
    // Navigate back to scanner or home
    onNavigate('scan')
  }

  const handleGoBack = () => {
    onNavigate('scan')
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100">
      {/* Back button */}
      <div className="absolute top-4 left-4 z-20">
        <button
          onClick={handleGoBack}
          className="bg-white/80 backdrop-blur text-warm-800 p-2 rounded-lg hover:bg-white/90 transition-colors shadow-medium"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
      </div>

      <div className="flex flex-col justify-center items-center min-h-screen p-6">
        <div className="text-center max-w-md">
          {/* MemryBox Icon */}
          <div className="w-24 h-24 bg-white/80 rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-lg backdrop-blur-sm">
            <div className="text-4xl">🎁</div>
          </div>

          {/* Main Content */}
          <h1 className="text-3xl font-bold mb-4 text-warm-700 drop-shadow-sm">New MemryBox Discovered!</h1>
          <p className="text-warm-600 mb-8 leading-relaxed">
            You've scanned a QR code that hasn't been set up yet. Would you like to create a new MemryBox to store and share memories?
          </p>

          {/* QR Code Info */}
          <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 mb-8 shadow-elevated">
            <p className="text-sm text-warm-700 mb-2">QR Code:</p>
            <p className="text-xs font-mono text-warm-600 break-all">{qrData}</p>
            <p className="text-xs text-warm-500 mt-2">ID: {qrId}</p>
          </div>

          {/* Action Buttons */}
          <div className="space-y-4">
            <button
              onClick={handleSetupMemryBox}
              disabled={isLoading}
              className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 disabled:opacity-50 text-white px-8 py-4 rounded-2xl font-semibold text-lg transition-all transform hover:scale-105 active:scale-95 shadow-elevated"
            >
              {isLoading ? (
                <div className="flex items-center justify-center">
                  <div className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                  Setting up...
                </div>
              ) : (
                'Yes, Set Up MemryBox'
              )}
            </button>

            <button
              onClick={handleSkip}
              className="w-full bg-white/90 hover:bg-white text-warm-800 px-8 py-3 rounded-2xl font-medium transition-colors shadow-medium backdrop-blur-sm border border-white/50"
            >
              Not Now
            </button>
          </div>

          {/* Info Footer */}
          <div className="mt-8 text-xs text-warm-600 space-y-1">
            <p>• Store photos, videos, and memories securely</p>
            <p>• Share access with family and friends</p>
            <p>• Protected by blockchain technology</p>
          </div>
        </div>
      </div>
    </div>
  )
}