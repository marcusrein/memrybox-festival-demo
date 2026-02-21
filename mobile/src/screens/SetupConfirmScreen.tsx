import { useState } from 'react'
import type { Screen, ActivateQRRequest } from '../types'
import { api } from '../services/api'
import { useAppStore } from '../services/store'

interface SetupConfirmScreenProps {
  qrId: string
  qrData: string
  objectName: string
  description?: string
  objectPhoto?: string
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

export default function SetupConfirmScreen({
  qrId,
  qrData,
  objectName,
  description,
  objectPhoto,
  onNavigate
}: SetupConfirmScreenProps) {
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { setCurrentQRId, addQRAssociation, getQRAssociation, updateQRAssociation } = useAppStore()

  const handleCreateMemryBox = async () => {
    try {
      setIsCreating(true)
      setError(null)

      // Prepare activation request
      const activationRequest: ActivateQRRequest = {
        qrId,
        objectName, // Original name from QR creation
        userObjectName: objectName, // User's custom name during activation
        description,
        objectPhoto
      }

      // Call API to activate QR code
      const result = await api.activateQR(activationRequest)
      if (!result.success || !result.data) {
        throw new Error(result.error || 'Failed to activate QR')
      }

      // Persist current QR in store for downstream screens
      setCurrentQRId(qrId)

      // Sync association into local store so Home shows it
      try {
        const existing = getQRAssociation(qrId)
        const associationForStore = {
          qrId,
          objectName,
          objectPhoto,
          description,
          activatedAt: new Date(),
          lastAccessedAt: new Date(),
          memoryCount: 0,
          isRegistered: true
        }
        // Association being added to store

        if (!existing) {
          addQRAssociation(associationForStore)
          // New association added to store
        } else {
          updateQRAssociation(qrId, associationForStore)
          // Existing association updated in store
        }
      } catch (error) {
        console.error('❌ SetupConfirm: Failed to sync association to store:', error)
        // Non-fatal: UI will still navigate and gallery will fetch fresh data
      }

      // Navigate to file management screen
      onNavigate('memory-gallery', { qrId, isNewlyCreated: true })

    } catch (err) {
      console.error('Failed to create MemryBox:', err)
      setError('Failed to create MemryBox. Please try again.')
    } finally {
      setIsCreating(false)
    }
  }

  const handleGoBack = () => {
    onNavigate('setup-photo', { qrId, qrData, objectName, description })
  }

  const handleEditDetails = () => {
    onNavigate('setup-metadata', { qrId, qrData })
  }

  const handleEditPhoto = () => {
    onNavigate('setup-photo', { qrId, qrData, objectName, description })
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100">
      {/* Header */}
      <div className="flex items-center justify-between p-4">
        <button
          onClick={handleGoBack}
          disabled={isCreating}
          className="bg-white/80 backdrop-blur text-warm-800 p-2 rounded-lg hover:bg-white/90 transition-colors disabled:opacity-50 shadow-medium"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="text-center">
          <p className="text-sm text-warm-600 font-medium">Step 3 of 3</p>
          <p className="text-xs text-warm-500">Review & Confirm</p>
        </div>

        <div className="w-10" />
      </div>

      {/* Progress Bar */}
      <div className="px-6 mb-8">
        <div className="w-full bg-white/40 rounded-full h-2">
          <div className="bg-gradient-to-r from-primary-500 to-primary-600 h-2 rounded-full" style={{ width: '100%' }}></div>
        </div>
      </div>

      {/* Main Content */}
      <div className="px-6 pb-6">
        <div className="mb-8">
          <h1 className="text-2xl font-bold mb-2 text-warm-700 drop-shadow-sm">Review your MemryBox</h1>
          <p className="text-warm-600">Confirm the details below to create your new MemryBox.</p>
        </div>

        {/* Review Cards */}
        <div className="space-y-4 mb-8">
          {/* Object Details Card */}
          <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-elevated">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-warm-800 font-semibold">Object Details</h3>
              <button
                onClick={handleEditDetails}
                disabled={isCreating}
                className="text-primary-600 hover:text-primary-700 text-sm font-medium transition-colors disabled:opacity-50"
              >
                Edit
              </button>
            </div>

            <div className="space-y-2">
              <div>
                <p className="text-warm-500 text-sm">Name</p>
                <p className="text-warm-800 font-medium">{objectName}</p>
              </div>

              {description && (
                <div>
                  <p className="text-warm-500 text-sm">Description</p>
                  <p className="text-warm-700">{description}</p>
                </div>
              )}
            </div>
          </div>

          {/* Photo Card */}
          <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-elevated">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-warm-800 font-semibold">Photo</h3>
              <button
                onClick={handleEditPhoto}
                disabled={isCreating}
                className="text-primary-600 hover:text-primary-700 text-sm font-medium transition-colors disabled:opacity-50"
              >
                {objectPhoto ? 'Change' : 'Add'}
              </button>
            </div>

            {objectPhoto ? (
              <img
                src={objectPhoto}
                alt="Object photo"
                className="w-full h-32 object-cover rounded-xl"
              />
            ) : (
              <div className="w-full h-32 bg-warm-50 border-2 border-dashed border-warm-200 rounded-xl flex items-center justify-center">
                <div className="text-center text-warm-400">
                  <svg className="w-8 h-8 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <p className="text-sm">No photo added</p>
                </div>
              </div>
            )}
          </div>

          {/* QR Code Info Card */}
          <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-elevated">
            <h3 className="text-warm-800 font-semibold mb-3">QR Code Information</h3>
            <div className="space-y-2">
              <div>
                <p className="text-warm-500 text-sm">QR Code</p>
                <p className="text-warm-600 text-xs font-mono break-all">{qrData}</p>
              </div>
              <div>
                <p className="text-warm-500 text-sm">Internal ID</p>
                <p className="text-warm-700 text-sm font-mono">{qrId}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-6 bg-red-100/90 border border-red-400/50 rounded-2xl p-4 backdrop-blur-sm">
            <div className="flex items-center">
              <svg className="w-5 h-5 text-red-600 mr-2" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
              <p className="text-red-700">{error}</p>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-3">
          <button
            onClick={handleCreateMemryBox}
            disabled={isCreating}
            className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 disabled:opacity-50 text-white px-6 py-4 rounded-2xl font-bold text-lg transition-all transform hover:scale-105 active:scale-95 shadow-elevated"
          >
            {isCreating ? (
              <div className="flex items-center justify-center">
                <div className="animate-spin w-6 h-6 border-3 border-white border-t-transparent rounded-full mr-3"></div>
                Creating MemryBox...
              </div>
            ) : (
              <>
                <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Create MemryBox
              </>
            )}
          </button>

          <button
            onClick={handleGoBack}
            disabled={isCreating}
            className="w-full bg-white/90 hover:bg-white disabled:opacity-50 text-warm-800 px-6 py-3 rounded-2xl font-medium transition-colors shadow-medium backdrop-blur-sm border border-white/50"
          >
            Back to Photo
          </button>
        </div>

        {/* Info Footer */}
        <div className="mt-8 text-xs text-warm-600 text-center space-y-1">
          <p>• Creating a MemryBox will mint an NFT token</p>
          <p>• You'll be able to add photos and videos after creation</p>
          <p>• QR codes enable secure sharing with others</p>
        </div>
      </div>
    </div>
  )
}