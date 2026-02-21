import { useState } from 'react'
import type { Screen } from '../types'

interface SetupMetadataScreenProps {
  qrId: string
  qrData: string
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

export default function SetupMetadataScreen({ qrId, qrData, onNavigate }: SetupMetadataScreenProps) {
  const [objectName, setObjectName] = useState('')
  const [description, setDescription] = useState('')
  const [errors, setErrors] = useState<{ objectName?: string; description?: string }>({})
  const [isLoading, setIsLoading] = useState(false)

  const validateForm = () => {
    const newErrors: typeof errors = {}

    if (!objectName.trim()) {
      newErrors.objectName = 'Object name is required'
    } else if (objectName.length < 2) {
      newErrors.objectName = 'Object name must be at least 2 characters'
    } else if (objectName.length > 50) {
      newErrors.objectName = 'Object name must be less than 50 characters'
    }

    if (description && description.length > 500) {
      newErrors.description = 'Description must be less than 500 characters'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleContinue = async () => {
    if (!validateForm()) return

    setIsLoading(true)

    // Navigate to photo screen with collected metadata
    onNavigate('setup-photo', {
      qrId,
      qrData,
      objectName: objectName.trim(),
      description: description.trim()
    })
  }

  const handleGoBack = () => {
    onNavigate('setup-welcome', { qrId, qrData })
  }

  const objectNameCharsLeft = 30 - objectName.length
  const descriptionCharsLeft = 500 - description.length

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100">
      {/* Header with back button */}
      <div className="flex items-center justify-between p-4">
        <button
          onClick={handleGoBack}
          className="bg-white/80 backdrop-blur text-warm-800 p-2 rounded-lg hover:bg-white/90 transition-colors shadow-medium"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="text-center">
          <p className="text-sm text-warm-600 font-medium">Step 1 of 3</p>
          <p className="text-xs text-warm-500">Add Details</p>
        </div>

        <div className="w-10" /> {/* Spacer for layout balance */}
      </div>

      {/* Progress Bar */}
      <div className="px-6 mb-8">
        <div className="w-full bg-white/40 rounded-full h-2">
          <div className="bg-gradient-to-r from-primary-500 to-primary-600 h-2 rounded-full" style={{ width: '33%' }}></div>
        </div>
      </div>

      {/* Main Content */}
      <div className="px-6 pb-6">
        <div className="mb-8">
          <h1 className="text-2xl font-bold mb-2 text-warm-700 drop-shadow-sm">Tell us about your MemryBox</h1>
          <p className="text-warm-600">Give your MemryBox a name and description so others know what memories it contains.</p>
        </div>

        <div className="space-y-6">
          {/* Object Name Field */}
          <div>
            <label htmlFor="objectName" className="block text-warm-700 font-medium mb-2">
              What should we call this MemryBox? *
            </label>
            <input
              id="objectName"
              type="text"
              value={objectName}
              onChange={(e) => setObjectName(e.target.value)}
              placeholder="e.g., Grandma's Jewelry Box"
              className={`w-full bg-white/90 backdrop-blur-sm border-2 ${
                errors.objectName ? 'border-red-500' : 'border-white/50 focus:border-primary-400'
              } rounded-lg px-4 py-3 text-warm-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-400/50 transition-colors shadow-medium`}
              maxLength={30}
            />
            <div className="flex justify-between items-center mt-1">
              {errors.objectName && (
                <p className="text-red-600 text-sm">{errors.objectName}</p>
              )}
              <p className={`text-xs ml-auto ${objectNameCharsLeft < 10 ? 'text-primary-500' : 'text-warm-400'}`}>
                {objectNameCharsLeft} characters left
              </p>
            </div>
          </div>

          {/* Description Field */}
          <div>
            <label htmlFor="description" className="block text-warm-700 font-medium mb-2">
              Description (optional)
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tell us more about what memories this contains..."
              rows={4}
              className={`w-full bg-white/90 backdrop-blur-sm border-2 ${
                errors.description ? 'border-red-500' : 'border-white/50 focus:border-primary-400'
              } rounded-lg px-4 py-3 text-warm-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-400/50 transition-colors resize-none shadow-medium`}
              maxLength={500}
            />
            <div className="flex justify-between items-center mt-1">
              {errors.description && (
                <p className="text-red-600 text-sm">{errors.description}</p>
              )}
              <p className={`text-xs ml-auto ${descriptionCharsLeft < 50 ? 'text-primary-500' : 'text-warm-400'}`}>
                {descriptionCharsLeft} characters left
              </p>
            </div>
          </div>

          {/* QR Info Card */}
          <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-elevated">
            <p className="text-sm text-warm-700 mb-1">QR Code ID:</p>
            <p className="text-xs font-mono text-warm-600">{qrId}</p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-8 space-y-3">
          <button
            onClick={handleContinue}
            disabled={isLoading || !objectName.trim()}
            className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-4 rounded-2xl font-semibold transition-all transform hover:scale-105 active:scale-95 shadow-elevated"
          >
            {isLoading ? (
              <div className="flex items-center justify-center">
                <div className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                Saving...
              </div>
            ) : (
              'Continue to Photo'
            )}
          </button>

          <button
            onClick={handleGoBack}
            className="w-full bg-white/90 hover:bg-white text-warm-800 px-6 py-3 rounded-2xl font-medium transition-colors shadow-medium backdrop-blur-sm border border-white/50"
          >
            Back
          </button>
        </div>

        {/* Help Text */}
        <div className="mt-6 text-xs text-warm-600 text-center">
          <p>This information helps identify your MemryBox and makes it easier for others to understand what memories it contains.</p>
        </div>
      </div>
    </div>
  )
}