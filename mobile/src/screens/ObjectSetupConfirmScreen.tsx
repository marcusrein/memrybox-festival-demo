import { useState, useEffect } from 'react'
import { Check, Edit2, Loader2, AlertCircle, Sparkles, X, RefreshCw } from 'lucide-react'
import confetti from 'canvas-confetti'
import Layout from '../components/Layout'
import BackButton from '../components/BackButton'
import type { Screen, CapturedPhoto } from '../types'
import { api } from '../services/api'
import { useAppStore } from '../services/store'
import { analytics } from '../config/posthog'

interface ObjectSetupConfirmScreenProps {
  objectId: string
  objectName: string
  description?: string
  referencePhotos: CapturedPhoto[]
  visibilityMode?: 'private' | 'public' | 'social'
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
  // Re-registration mode: updating reference photos for an existing MemryBox
  isReregistration?: boolean
}

export default function ObjectSetupConfirmScreen({
  objectId,
  objectName: initialObjectName,
  description: initialDescription,
  referencePhotos,
  visibilityMode,
  onNavigate,
  isReregistration = false
}: ObjectSetupConfirmScreenProps) {
  const { addMemryBox, updateMemryBox: updateMemryBoxStore, user, decrementCredits } = useAppStore()
  const [isRegistering, setIsRegistering] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0)
  const [showCleanedImages, setShowCleanedImages] = useState(true)

  // Editable metadata state (persists photos while editing)
  const [objectName, setObjectName] = useState(initialObjectName)
  const [description, setDescription] = useState(initialDescription || '')

  // Edit modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [editObjectName, setEditObjectName] = useState(objectName)
  const [editDescription, setEditDescription] = useState(description)

  // Processing info modal state (shown after successful registration)
  const [showProcessingModal, setShowProcessingModal] = useState(false)
  const [createdQrId, setCreatedQrId] = useState<string | null>(null)

  // Check if any photos have cleaned versions
  const hasCleanedImages = referencePhotos.some(p => p.cleanedPreview)

  // Get display image (cleaned or original)
  const getDisplayImage = (photo: CapturedPhoto): string => {
    if (showCleanedImages && photo.cleanedPreview) {
      return photo.cleanedPreview
    }
    return photo.preview
  }

  const handleRegister = async () => {
    setIsRegistering(true)
    setError(null)
    analytics.createMemryBoxStarted('object')

    try {
      // Convert photos to base64 strings (strip data URL prefix)
      const base64Images = referencePhotos.map(photo => {
        const preview = photo.preview
        // Strip data:image/jpeg;base64, prefix if present
        return preview.includes(',') ? preview.split(',')[1] : preview
      })

      // Also prepare cleaned images if available
      const cleanedBase64Images = hasCleanedImages
        ? referencePhotos.map(photo => {
            const cleanedPreview = photo.cleanedPreview || photo.preview
            return cleanedPreview.includes(',') ? cleanedPreview.split(',')[1] : cleanedPreview
          })
        : undefined

      if (isReregistration) {
        // RE-REGISTRATION: Update existing object with new reference images
        console.log(`🔄 [CONFIRM] Re-registering object: ${objectId}`)

        const result = await api.reregisterObject({
          objectId,
          referenceImages: base64Images,
          cleanedImages: cleanedBase64Images
        })

        if (result.success && result.data) {
          console.log(`✅ [CONFIRM] Re-registration successful`)

          // Update the store with new objectPhoto and reset indexing
          if (updateMemryBoxStore) {
            updateMemryBoxStore(objectId, {
              objectPhoto: result.data.objectPhoto,
              indexingComplete: false,
              testVerifiedAt: undefined // Reset verification
            })
          }

          // Navigate back to gallery - indexing progress shown there
          onNavigate('memory-gallery', {
            qrId: objectId,
            isReregistered: true,
            triggerType: 'object' as const
          })
        } else {
          throw new Error(result.error || 'Re-registration failed')
        }
      } else {
        // NEW REGISTRATION: Create new object
        const result = await api.registerObjectTrigger({
          objectId,
          objectName,
          description,
          referenceImages: base64Images,
          cleanedImages: cleanedBase64Images,  // Pass pre-processed images to skip server-side BG removal
          visibilityMode: visibilityMode || 'social'
        })

        if (result.success && result.data) {
          analytics.createMemryBoxCompleted('object', referencePhotos.length)
          // Mark payment as used (consumes the purchase)
          try {
            await api.markPaymentUsed()
            console.log('💳 Payment marked as used')
            // Update credits in global store so HomeScreen/ProfileScreen stay in sync
            decrementCredits()
          } catch (paymentErr) {
            // Log but don't block - the MemryBox was created successfully
            console.warn('⚠️ Failed to mark payment as used:', paymentErr)
          }

          // Add the newly created MemryBox to the store so HomeScreen has the thumbnail
          console.log(`🖼️ [CONFIRM] result.data.objectPhoto: ${result.data.objectPhoto || 'NULL'}`)
          const memryBoxData = {
            qrId: objectId,
            objectName,
            displayName: objectName,
            description,
            objectPhoto: result.data.objectPhoto,
            triggerType: 'object' as const,
            indexingComplete: false,
            memoryCount: 0,
            storageUsed: 0,
            storageQuota: 5368709120, // 5GB default
            activatedAt: new Date(),
            lastAccessedAt: new Date(),
            ownerAddress: user?.address
          }
          console.log(`🖼️ [CONFIRM] Adding to store:`, memryBoxData)
          addMemryBox(memryBoxData)

          // Show processing info modal instead of navigating immediately
          setCreatedQrId(objectId)
          setShowProcessingModal(true)
          setIsRegistering(false)
        } else {
          throw new Error(result.error || 'Registration failed')
        }
      }
    } catch (err: any) {
      console.error(`❌ ${isReregistration ? 'Re-registration' : 'Registration'} error:`, err)
      setError(err.message || `Failed to ${isReregistration ? 're-register' : 'register'} object. Please try again.`)
      setIsRegistering(false)
    }
  }

  const handleGoBack = () => {
    // Go back to photo capture with current photos preserved
    onNavigate('object-photo-capture', {
      objectId,
      objectName,
      description,
      initialPhotos: referencePhotos // Pass photos back so user doesn't lose them
    })
  }

  const handleEditMetadata = () => {
    // Open inline modal instead of navigating away (preserves photos)
    setEditObjectName(objectName)
    setEditDescription(description)
    setIsEditModalOpen(true)
  }

  const handleSaveEdit = () => {
    if (!editObjectName.trim()) return // Name is required
    setObjectName(editObjectName.trim())
    setDescription(editDescription.trim())
    setIsEditModalOpen(false)
  }

  const handleCancelEdit = () => {
    setIsEditModalOpen(false)
  }

  // Navigate to gallery from processing modal
  const handleContinueToGallery = () => {
    if (createdQrId) {
      onNavigate('memory-gallery', {
        qrId: createdQrId,
        isNewlyCreated: true,
        triggerType: 'object' as const
      })
    }
  }

  // Celebration confetti when MemryBox is created
  useEffect(() => {
    if (showProcessingModal) {
      // Burst of confetti from center
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#8B5CF6', '#A78BFA', '#C4B5FD', '#F59E0B', '#FBBF24']
      })
      // Second burst slightly delayed
      setTimeout(() => {
        confetti({
          particleCount: 50,
          angle: 60,
          spread: 55,
          origin: { x: 0 },
          colors: ['#8B5CF6', '#A78BFA', '#C4B5FD']
        })
        confetti({
          particleCount: 50,
          angle: 120,
          spread: 55,
          origin: { x: 1 },
          colors: ['#8B5CF6', '#A78BFA', '#C4B5FD']
        })
      }, 150)
    }
  }, [showProcessingModal])

  return (
    <Layout showHeader={true} onTitleClick={() => onNavigate('home', { mode: 'create' })}>
      <div className="flex-1 relative overflow-hidden flex flex-col">
        <div className="absolute inset-0 bg-gradient-to-b from-create-bg-start via-create-bg-mid to-white"></div>

        {/* Mode Banner */}
        <div className={`relative z-10 text-white text-center py-2 px-4 text-sm font-medium flex items-center justify-center gap-2 ${
          isReregistration
            ? 'bg-gradient-to-r from-amber-500 to-orange-600'
            : 'bg-gradient-to-r from-violet-500 to-purple-600'
        }`}>
          {isReregistration ? (
            <>
              <RefreshCw className="w-4 h-4" />
              Re-register Mode
            </>
          ) : (
            <>
              <span className="text-base">🎁</span>
              Create Mode
            </>
          )}
        </div>

        <div className="relative z-10 flex-1 flex flex-col">
          {/* Compact header with back button - matches other screens */}
          <div className="px-4 pt-3 pb-1">
            <BackButton onClick={handleGoBack} className={isRegistering ? 'opacity-50 pointer-events-none' : ''} />
          </div>

          {/* Main Content - Compact layout */}
          <div className="px-5 flex-1 flex flex-col">
            {/* Header - minimal */}
            <div className="text-center mb-2">
              <p className={`text-xs font-medium mb-0.5 ${isReregistration ? 'text-amber-600' : 'text-violet-600'}`}>
                {isReregistration ? 'Review New Photos' : 'Review & Create'}
              </p>
              <h1 className="text-lg font-bold text-warm-800">{objectName}</h1>
              {description && <p className="text-xs text-warm-500">{description}</p>}
              <button
                onClick={handleEditMetadata}
                disabled={isRegistering}
                className="text-xs text-violet-600 hover:text-violet-700 disabled:opacity-50"
              >
                Edit details
              </button>
            </div>

            {/* Reference Photos - Compact */}
            <div className="bg-warm-50/95 backdrop-blur-sm rounded-xl p-2 shadow-soft border border-warm-200/50 mb-2 flex-1 flex flex-col min-h-0">
              {/* Main Photo Preview - flexible height, max 4:3 aspect */}
              <div className="flex-1 min-h-0 rounded-lg overflow-hidden bg-warm-900 mb-2 relative flex items-center justify-center">
                {referencePhotos[selectedPhotoIndex] && (
                  <>
                    <img
                      src={getDisplayImage(referencePhotos[selectedPhotoIndex])}
                      alt={`Reference photo ${selectedPhotoIndex + 1}`}
                      className="max-w-full max-h-full object-contain"
                    />

                    {/* Original/Cleaned Toggle */}
                    {referencePhotos[selectedPhotoIndex].cleanedPreview && (
                      <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-black/70 backdrop-blur-sm rounded-full px-1 py-0.5 flex items-center gap-0.5">
                        <button
                          onClick={() => setShowCleanedImages(false)}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-all ${
                            !showCleanedImages ? 'bg-white text-warm-800' : 'text-white/70 hover:text-white'
                          }`}
                        >
                          Original
                        </button>
                        <button
                          onClick={() => setShowCleanedImages(true)}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-all flex items-center gap-0.5 ${
                            showCleanedImages ? 'bg-violet-500 text-white' : 'text-white/70 hover:text-white'
                          }`}
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          Cleaned
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Thumbnail Strip - compact */}
              <div className="flex gap-1 justify-center flex-shrink-0">
                {referencePhotos.map((photo, index) => (
                  <button
                    key={index}
                    onClick={() => setSelectedPhotoIndex(index)}
                    className={`flex-shrink-0 w-9 h-9 rounded-md overflow-hidden border-2 transition-all relative ${
                      index === selectedPhotoIndex
                        ? 'border-violet-500 ring-1 ring-violet-200'
                        : 'border-warm-200'
                    }`}
                  >
                    <img
                      src={getDisplayImage(photo)}
                      alt={`Thumbnail ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                    {photo.bgRemovalApplied && (
                      <div className="absolute bottom-0 right-0 w-2 h-2 bg-violet-500 rounded-full flex items-center justify-center">
                        <Sparkles className="w-1.5 h-1.5 text-white" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-2 mb-1">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-3 h-3 text-red-500 flex-shrink-0 mt-0.5" />
                  <p className="text-red-600 text-[11px]">{error}</p>
                </div>
              </div>
            )}

            {/* Info - inline text instead of card */}
            <p className="text-[11px] text-warm-500 text-center flex-shrink-0">
              {isReregistration
                ? 'New photos will replace old ones. AI re-learns in ~30 min.'
                : 'Processing takes ~30 min. Add Memories while you wait!'}
            </p>
          </div>
        </div>

        {/* Fixed bottom button - same structure as other screens */}
        <div className="relative z-10 px-5 py-4 bg-white border-t border-warm-100 flex-shrink-0">
          <button
            onClick={handleRegister}
            disabled={isRegistering}
            className={`w-full bg-gradient-to-r text-white py-3.5 px-6 rounded-xl font-semibold flex items-center justify-center gap-2.5 shadow-btn transform transition-all duration-200 active:scale-[0.98] ${
              isRegistering ? 'opacity-70 cursor-not-allowed' : ''
            } ${
              isReregistration
                ? 'from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700'
                : 'from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700'
            }`}
          >
            {isRegistering ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                {isReregistration ? 'Updating...' : 'Creating...'}
              </>
            ) : (
              <>
                <Check className="w-5 h-5" />
                {isReregistration ? 'Update Photos' : 'Create MemryBox'}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Edit Metadata Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={handleCancelEdit}
          />
          <div className="relative bg-warm-50 rounded-2xl max-w-md w-full shadow-elevated overflow-hidden max-h-[90dvh] overflow-y-auto">
            {/* Modal Header */}
            <div className="bg-gradient-to-br from-violet-500 to-purple-600 p-5 text-white">
              <button
                onClick={handleCancelEdit}
                className="absolute top-4 right-4 w-8 h-8 bg-white/20 rounded-full flex items-center justify-center hover:bg-white/30 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center mb-3">
                <Edit2 className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold">Edit Details</h2>
              <p className="text-white/80 text-sm mt-1">Update your MemryBox info</p>
            </div>

            {/* Modal Content */}
            <div className="p-5 space-y-4">
              {/* Object Name */}
              <div>
                <label className="block text-sm font-medium text-warm-700 mb-1.5">
                  MemryBox Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={editObjectName}
                  onChange={(e) => setEditObjectName(e.target.value)}
                  placeholder="e.g., Grandma's Jewelry Box, Family Photo Album"
                  className="w-full bg-white border border-warm-200 rounded-xl px-4 py-3 text-warm-800 placeholder-warm-400 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent"
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-warm-700 mb-1.5">
                  Description <span className="text-warm-400">(optional)</span>
                </label>
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="What makes this object special? What Memories will you add?"
                  rows={2}
                  className="w-full bg-white border border-warm-200 rounded-xl px-4 py-3 text-warm-800 placeholder-warm-400 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent resize-none"
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div className="p-5 pt-0 flex gap-3">
              <button
                onClick={handleCancelEdit}
                className="flex-1 bg-warm-100 hover:bg-warm-200 text-warm-700 py-3 px-4 rounded-xl font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={!editObjectName.trim()}
                className="flex-1 bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white py-3 px-4 rounded-xl font-medium transition-colors flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5" />
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Processing Info Modal - shown after successful registration */}
      {/*
        DESIGN PATTERN: HeroPhotoModal
        - Full-width object photo header (h-40 to h-44) with gradient overlay
        - Centered badge at bottom of header (-bottom-6, overlaps into content)
        - Content area starts with pt-8 to accommodate badge
        - See also: FirstScanGuideModal, GiftReceivedModal, UnlockSuccessModal
      */}
      {showProcessingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="relative bg-warm-50 rounded-2xl max-w-sm w-full shadow-elevated overflow-hidden">
            {/* HeroPhotoModal: Photo header with gradient */}
            <div className="relative">
              {referencePhotos[0] ? (
                <div className="w-full h-40 relative">
                  <img
                    src={getDisplayImage(referencePhotos[0])}
                    alt={objectName}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-warm-50" />
                </div>
              ) : (
                <div className="w-full h-20 bg-gradient-to-br from-violet-100 to-purple-50" />
              )}

              {/* Success badge - centered at bottom of photo */}
              <div className="absolute -bottom-6 left-1/2 -translate-x-1/2">
                <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center shadow-medium border-4 border-warm-50 animate-circle-fill">
                  <Check className="w-6 h-6 text-green-600 animate-check-bounce" />
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-4 pt-8 text-center">
              <h2 className="text-xl font-bold text-warm-800 mb-1">
                {visibilityMode === 'public'
                  ? 'Gallery MemryBox Created!'
                  : visibilityMode
                    ? `${visibilityMode.charAt(0).toUpperCase() + visibilityMode.slice(1)} MemryBox Created!`
                    : 'MemryBox Created!'}
              </h2>
              <p className="text-violet-600 font-semibold mb-4">"{objectName}"</p>

              {/* Hero CTA */}
              <div className="bg-violet-50 border border-violet-200 rounded-xl py-4 px-6 mb-4">
                <p className="text-2xl font-bold text-warm-800">Add Memories While You Wait!</p>
                <p className="text-warm-700 text-sm mt-2 font-semibold">
                  Photo processing takes <span className="underline decoration-2">30-60 min</span>
                </p>
                <p className="text-warm-500 text-sm">
                  We'll email you when processing is complete
                </p>

                {/* Animated progress bar - more visible animation */}
                <div className="w-full bg-violet-200 rounded-full h-2.5 overflow-hidden relative mt-3">
                  <div
                    className="absolute inset-0 bg-gradient-to-r from-violet-400 via-violet-600 to-violet-400"
                    style={{
                      backgroundSize: '200% 100%',
                      animation: 'slideGradient 1.5s ease-in-out infinite'
                    }}
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent"
                    style={{
                      backgroundSize: '50% 100%',
                      animation: 'slideShimmer 1s ease-in-out infinite'
                    }}
                  />
                </div>
                <style>{`
                  @keyframes slideGradient {
                    0%, 100% { background-position: 0% 50%; }
                    50% { background-position: 100% 50%; }
                  }
                  @keyframes slideShimmer {
                    0% { transform: translateX(-100%); }
                    100% { transform: translateX(200%); }
                  }
                `}</style>
              </div>

              {/* Action */}
              <button
                onClick={handleContinueToGallery}
                className="w-full bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white py-3.5 px-6 rounded-xl font-semibold text-lg flex items-center justify-center gap-2 shadow-medium transition-all active:scale-95"
              >
                Add Memories Now
                <span>→</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}
