import { useState, useMemo } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Sparkle } from '@phosphor-icons/react'
import Layout from '../components/Layout'
import BackButton from '../components/BackButton'
import type { Screen } from '../types'

interface ObjectSetupMetadataScreenProps {
  // Initial values (used when navigating back from photo capture)
  initialObjectId?: string
  initialObjectName?: string
  initialDescription?: string
  initialVisibilityMode?: 'private' | 'public' | 'social'
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

export default function ObjectSetupMetadataScreen({
  initialObjectId,
  initialObjectName,
  initialDescription,
  initialVisibilityMode,
  onNavigate
}: ObjectSetupMetadataScreenProps) {
  const [objectName, setObjectName] = useState(initialObjectName || '')
  const [description, setDescription] = useState(initialDescription || '')
  const visibilityMode = initialVisibilityMode || 'social'

  // Generate unique objectId once on component mount, or use provided one
  const objectId = useMemo(() => {
    if (initialObjectId) return initialObjectId
    const timestamp = Date.now()
    const randomSuffix = Math.random().toString(36).substring(2, 11)
    return `obj_${timestamp}_${randomSuffix}`
  }, [initialObjectId])

  const handleContinue = () => {
    // Generate default name if empty
    const finalName = objectName.trim() || `My MemryBox ${Date.now().toString().slice(-4)}`

    onNavigate('object-photo-capture', {
      objectId,
      objectName: finalName,
      description: description.trim() || undefined,
      visibilityMode
    })
  }

  const handleGoBack = () => {
    onNavigate('intent-selection')
  }

  // Get display name for visibility mode (matches IntentSelectionScreen naming)
  const getVisibilityDisplayName = () => {
    switch (visibilityMode) {
      case 'private':
        return 'Personal'
      case 'public':
        return 'Gallery'
      case 'social':
        return 'Collaborative'
      default:
        return 'Collaborative'
    }
  }

  return (
    <Layout showHeader={true} onTitleClick={() => onNavigate('home', { mode: 'create' })}>
      <div className="flex-1 relative overflow-hidden flex flex-col">
        <div className="absolute inset-0 bg-gradient-to-b from-create-bg-start via-create-bg-mid to-white"></div>

        {/* Giver Mode Banner */}
        <div className="relative z-10 bg-gradient-to-r from-violet-500 to-purple-600 text-white text-center py-2 px-4 text-sm font-medium flex items-center justify-center gap-2">
          <span className="text-base">🎁</span>
          Create Mode
        </div>

        <div className="relative z-10 flex-1 overflow-y-auto">
          {/* Back button - consistent with previous screen */}
          <div className="px-4 pt-3 pb-1">
            <BackButton onClick={handleGoBack} />
          </div>

          {/* Main Content - Compact layout */}
          <div className="px-5 pb-4">
            {/* Header with progress */}
            <div className="text-center mb-4">
              <h1 className="text-xl font-bold text-warm-800">
                Name Your {getVisibilityDisplayName()} MemryBox
              </h1>
            </div>

            {/* Progress Bar - Compact */}
            <div className="mb-5">
              <div className="w-full bg-violet-200/50 rounded-full h-1.5">
                <div className="bg-violet-500 h-1.5 rounded-full" style={{ width: '66%' }}></div>
              </div>
            </div>

            {/* Form - Compact */}
            <div className="space-y-4">
              {/* Object Name Input */}
              <div className="bg-warm-50/95 backdrop-blur-sm rounded-xl p-4 shadow-soft border border-warm-200/50">
                <label className="block text-sm font-semibold text-warm-700 mb-1.5">
                  Name
                  <span className="text-warm-400 font-normal ml-1">(optional)</span>
                </label>
                <input
                  type="text"
                  value={objectName}
                  onChange={(e) => setObjectName(e.target.value)}
                  placeholder="e.g., Grandma's Jewelry Box"
                  maxLength={30}
                  className="w-full px-3 py-2.5 border border-warm-200 rounded-lg focus:ring-2 focus:ring-violet-400 focus:border-transparent transition-all text-warm-800 placeholder-warm-400 bg-white text-sm"
                />
                <p className="text-xs text-warm-500 mt-1.5 flex items-center gap-1">
                  <Sparkle className="w-3 h-3" weight="duotone" />
                  Leave empty to auto-generate
                </p>
              </div>

              {/* Description Input */}
              <div className="bg-warm-50/95 backdrop-blur-sm rounded-xl p-4 shadow-soft border border-warm-200/50">
                <label className="block text-sm font-semibold text-warm-700 mb-1.5">
                  Description
                  <span className="text-warm-400 font-normal ml-1">(optional)</span>
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What makes this object special?"
                  maxLength={200}
                  rows={2}
                  className="w-full px-3 py-2.5 border border-warm-200 rounded-lg focus:ring-2 focus:ring-violet-400 focus:border-transparent transition-all text-warm-800 placeholder-warm-400 resize-none bg-white text-sm"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Fixed bottom button */}
        <div className="relative z-10 px-5 py-4 bg-white border-t border-warm-100">
          <button
            onClick={handleContinue}
            className="w-full bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 active:from-violet-700 active:to-purple-800 text-white py-3.5 px-6 rounded-xl font-semibold flex items-center justify-center gap-2.5 shadow-btn transform transition-all duration-200 active:scale-[0.98]"
          >
            Continue to Photos
            <ArrowLeft className="w-5 h-5 rotate-180" />
          </button>
        </div>
      </div>
    </Layout>
  )
}
