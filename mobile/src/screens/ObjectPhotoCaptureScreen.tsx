import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import Layout from '../components/Layout'
import ReferencePhotoCapture from '../components/ReferencePhotoCapture'
import type { Screen, CapturedPhoto } from '../types'

interface ObjectPhotoCaptureScreenProps {
  objectId: string
  objectName: string
  description?: string
  visibilityMode?: 'private' | 'public' | 'social'
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
  // Re-registration mode: updating an existing MemryBox's reference photos
  reregisterQrId?: string
  // Initial photos (when navigating back from confirm screen)
  initialPhotos?: CapturedPhoto[]
}

export default function ObjectPhotoCaptureScreen({
  objectId,
  objectName,
  description,
  visibilityMode,
  onNavigate,
  reregisterQrId,
  initialPhotos
}: ObjectPhotoCaptureScreenProps) {
  // Determine if we're in re-registration mode
  const isReregistration = !!reregisterQrId

  // Track photo capture state for bottom button
  const [photoInfo, setPhotoInfo] = useState<{
    capturedCount: number
    hasMinimumPhotos: boolean
    photos: CapturedPhoto[]
  }>({ capturedCount: 0, hasMinimumPhotos: false, photos: [] })

  const handleComplete = (photos: CapturedPhoto[]) => {
    if (isReregistration) {
      // Navigate to confirmation screen in re-registration mode
      onNavigate('object-setup-confirm', {
        objectId: reregisterQrId,
        objectName,
        description,
        referencePhotos: photos,
        isReregistration: true
      })
    } else {
      // Navigate to confirmation screen with all data
      onNavigate('object-setup-confirm', {
        objectId,
        objectName,
        description,
        referencePhotos: photos,
        visibilityMode
      })
    }
  }

  const handleCancel = () => {
    if (isReregistration) {
      // Go back to gallery in re-registration mode
      onNavigate('memory-gallery', { qrId: reregisterQrId })
    } else {
      // Go back to metadata screen, preserving entered data
      onNavigate('object-setup-metadata', {
        initialObjectId: objectId,
        initialObjectName: objectName,
        initialDescription: description
      })
    }
  }

  const handleButtonClick = () => {
    if (photoInfo.hasMinimumPhotos) {
      handleComplete(photoInfo.photos)
    }
  }

  return (
    <Layout showHeader={true} onTitleClick={() => onNavigate('home', { mode: 'create' })}>
      <div className="flex-1 relative overflow-hidden flex flex-col">
        <div className="absolute inset-0 bg-gradient-to-b from-create-bg-start via-create-bg-mid to-white"></div>

        {/* Photo Capture Component */}
        <div className="relative z-10 flex-1 flex flex-col overflow-hidden">
          <ReferencePhotoCapture
            onComplete={handleComplete}
            onCancel={handleCancel}
            isReregistration={isReregistration}
            hideBottomButton={true}
            onPhotosChange={setPhotoInfo}
            initialPhotos={initialPhotos}
          />
        </div>

        {/* Fixed bottom button - same structure as ObjectSetupMetadataScreen */}
        <div className="relative z-10 px-5 py-4 bg-white border-t border-warm-100">
          <button
            onClick={handleButtonClick}
            disabled={!photoInfo.hasMinimumPhotos}
            className={`w-full bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 active:from-violet-700 active:to-purple-800 text-white py-3.5 px-6 rounded-xl font-semibold flex items-center justify-center gap-2.5 shadow-btn transform transition-all duration-200 active:scale-[0.98] ${
              !photoInfo.hasMinimumPhotos ? 'opacity-50 cursor-not-allowed' : ''
            }`}
          >
            {photoInfo.hasMinimumPhotos
              ? 'Continue'
              : `Capture ${5 - photoInfo.capturedCount} more photo${5 - photoInfo.capturedCount !== 1 ? 's' : ''}`}
            {photoInfo.hasMinimumPhotos && <ArrowRight className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </Layout>
  )
}
