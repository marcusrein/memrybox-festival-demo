import { useState, useEffect } from 'react'
import { api } from '../services/api'
import type { Screen } from '../types'
import Layout from '../components/Layout'

interface ObjectRouterScreenProps {
  objectId: string
  objectName: string
  confidence: number
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

/**
 * ObjectRouterScreen - Decision router for scanned objects
 *
 * Similar to QRRouterScreen, but for object detection:
 * - If object is ingested (has mapping): Navigate to memory-gallery
 * - If object is not ingested: Show "Ingest this object?" prompt
 */
export default function ObjectRouterScreen({
  objectId,
  objectName,
  confidence,
  onNavigate
}: ObjectRouterScreenProps) {
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showIngestPrompt, setShowIngestPrompt] = useState(false)
  const [_mappingData, setMappingData] = useState<{
    qrId: string
    objectName: string
    createdAt: string
  } | null>(null)

  useEffect(() => {
    checkObjectMapping()
  }, [objectId])

  const checkObjectMapping = async () => {
    try {
      setIsLoading(true)
      setError(null)

      console.log(`🔍 [ObjectRouter] Checking if object is ingested: ${objectId}`)

      // Look up if this object has been ingested
      const response = await api.findMemryBoxByObject(objectId)

      if (response.success && response.data) {
        // Object is ingested - navigate to memory gallery
        console.log(`✅ [ObjectRouter] Object is ingested, navigating to gallery`)
        setMappingData(response.data)

        // Navigate to memory gallery with the qrId
        onNavigate('memory-gallery', {
          qrId: response.data.qrId,
          objectId: objectId,
          objectName: response.data.objectName || objectName,
          triggerType: 'object'
        })
      } else {
        // Object not ingested - show ingest prompt
        console.log(`📭 [ObjectRouter] Object not ingested, showing prompt`)
        setShowIngestPrompt(true)
      }
    } catch (err) {
      console.error('💥 [ObjectRouter] Error checking object mapping:', err)
      setError('Failed to check object status')
    } finally {
      setIsLoading(false)
    }
  }

  const handleIngestObject = () => {
    // Navigate to object setup flow with the detected object info
    // Skip directly to metadata since we already have partial info
    onNavigate('object-setup-metadata', {
      detectedObjectId: objectId,
      suggestedName: objectName,
      fromScan: true
    })
  }

  const handleCancel = () => {
    onNavigate('scan')
  }

  const handleRetry = () => {
    checkObjectMapping()
  }

  // Loading state
  if (isLoading) {
    return (
      <Layout
        showHeader={true}
        showNavigation={true}
        navigationTitle="Checking Object"
        onBack={() => onNavigate('scan')}
        onTitleClick={() => onNavigate('home', { mode: 'create' })}
      >
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"></div>
          <div className="relative z-10 flex-1 flex items-center justify-center p-6">
            <div className="text-center max-w-md">
              <div className="w-20 h-20 mx-auto mb-6 bg-white/90 rounded-3xl flex items-center justify-center shadow-lg backdrop-blur-sm">
                <div className="animate-spin w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full"></div>
              </div>
              <h2 className="text-xl font-semibold text-gray-800 mb-2">Checking Object</h2>
              <p className="text-gray-600 mb-4">Looking up "{objectName}"...</p>

              {/* Confidence display */}
              <div className="bg-white/80 backdrop-blur-sm rounded-xl p-4 shadow-lg">
                <p className="text-sm text-gray-600 mb-2 font-medium">Match Confidence</p>
                <div className="flex items-center justify-center gap-2">
                  <div className="flex-1 bg-gray-200 rounded-full h-2 max-w-[200px]">
                    <div
                      className={`h-2 rounded-full transition-all ${
                        confidence >= 0.7 ? 'bg-emerald-500' :
                        confidence >= 0.5 ? 'bg-yellow-500' : 'bg-orange-500'
                      }`}
                      style={{ width: `${confidence * 100}%` }}
                    />
                  </div>
                  <span className={`text-sm font-semibold ${
                    confidence >= 0.7 ? 'text-emerald-600' :
                    confidence >= 0.5 ? 'text-yellow-600' : 'text-orange-600'
                  }`}>
                    {Math.round(confidence * 100)}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  // Error state
  if (error) {
    return (
      <Layout
        showHeader={true}
        showNavigation={true}
        navigationTitle="Error"
        onBack={() => onNavigate('scan')}
        onTitleClick={() => onNavigate('home', { mode: 'create' })}
      >
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"></div>
          <div className="relative z-10 flex-1 flex items-center justify-center p-6">
            <div className="text-center max-w-md">
              <div className="w-20 h-20 bg-red-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg">
                <svg className="w-10 h-10 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </div>

              <h2 className="text-xl font-semibold text-gray-800 mb-2">Something Went Wrong</h2>
              <p className="text-red-600 mb-8 font-medium">{error}</p>

              <div className="space-y-3">
                <button
                  onClick={handleRetry}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-medium shadow-lg"
                >
                  Try Again
                </button>
                <button
                  onClick={handleCancel}
                  className="w-full bg-gray-200 hover:bg-gray-300 text-gray-700 px-6 py-3 rounded-xl font-medium"
                >
                  Back to Scan
                </button>
              </div>
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  // Ingest prompt state - object not yet ingested
  if (showIngestPrompt) {
    return (
      <Layout
        showHeader={true}
        showNavigation={true}
        navigationTitle="Object Found"
        onBack={() => onNavigate('scan')}
        onTitleClick={() => onNavigate('home', { mode: 'create' })}
      >
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"></div>
          <div className="relative z-10 flex-1 flex items-center justify-center p-6">
            <div className="bg-white/90 backdrop-blur-sm rounded-3xl p-8 max-w-md w-full text-center shadow-2xl">
              {/* Icon */}
              <div className="w-20 h-20 bg-amber-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg">
                <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>

              <h2 className="text-xl font-semibold text-gray-800 mb-4">Unknown Object</h2>
              <p className="text-gray-600 mb-6 leading-relaxed">
                This object hasn't been ingested yet. Would you like to create a MemryBox for it?
              </p>

              {/* Object details */}
              <div className="mb-8 p-4 bg-gray-50 rounded-xl border border-gray-200">
                <p className="text-sm text-gray-600 mb-2 font-medium">Detected Object:</p>
                <p className="text-lg font-semibold text-gray-800 mb-2">{objectName}</p>

                {/* Confidence */}
                <div className="flex items-center justify-center gap-2 mt-3">
                  <span className="text-xs text-gray-500">Confidence:</span>
                  <div className="flex-1 bg-gray-200 rounded-full h-1.5 max-w-[100px]">
                    <div
                      className={`h-1.5 rounded-full ${
                        confidence >= 0.7 ? 'bg-emerald-500' :
                        confidence >= 0.5 ? 'bg-yellow-500' : 'bg-orange-500'
                      }`}
                      style={{ width: `${confidence * 100}%` }}
                    />
                  </div>
                  <span className={`text-xs font-semibold ${
                    confidence >= 0.7 ? 'text-emerald-600' :
                    confidence >= 0.5 ? 'text-yellow-600' : 'text-orange-600'
                  }`}>
                    {Math.round(confidence * 100)}%
                  </span>
                </div>
              </div>

              {/* Action buttons */}
              <div className="space-y-3">
                <button
                  onClick={handleIngestObject}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-medium flex items-center justify-center shadow-lg"
                >
                  <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                  </svg>
                  Yes, Create MemryBox
                </button>

                <button
                  onClick={handleCancel}
                  className="w-full bg-gray-200 hover:bg-gray-300 text-gray-700 px-6 py-3 rounded-xl font-medium"
                >
                  No, Keep Scanning
                </button>
              </div>
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  // Fallback - shouldn't reach here
  return (
    <Layout
      showHeader={true}
      showNavigation={true}
      navigationTitle="Object Router"
      onBack={() => onNavigate('scan')}
      onTitleClick={() => onNavigate('home', { mode: 'create' })}
    >
      <div className="flex-1 relative overflow-hidden flex flex-col">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"></div>
        <div className="relative z-10 flex-1 flex items-center justify-center p-6">
          <div className="text-center">
            <p className="text-gray-800 mb-4">Unexpected state</p>
            <button
              onClick={handleCancel}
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
