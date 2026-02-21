import { useState, useRef, useEffect } from 'react'
import { Camera, Image, Video, Upload, X, Mic, Volume2, Trash2, Pencil, Coins, Loader2, Wallet } from 'lucide-react'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { useAccount } from 'wagmi'
import { useCryptoDeposit } from '../hooks/useCryptoDeposit'

import Layout from '../components/Layout'
import AudioRecorder from '../components/AudioRecorder'
import { useAppStore } from '../services/store'
import { api } from '../services/api'
import { processFile, formatFileSize, FileType } from '../utils/fileUtils'
import type { Screen } from '../types'
import LoadingSpinner from '../components/LoadingSpinner'

interface UploadMemoryScreenProps {
  qrId?: string
  startWithCrypto?: boolean  // Start directly in crypto gift mode
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

export default function UploadMemoryScreen({ qrId, startWithCrypto, onNavigate }: UploadMemoryScreenProps) {
  const {
    currentQRId,
    setLoading,
    isLoading,
    setCurrentQRId,
    showToast,
    setUploadCompletedMemory
  } = useAppStore()

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [thumbnail, setThumbnail] = useState<string | null>(null)
  const [fileType, setFileType] = useState<FileType | null>(null)
  const [error, setError] = useState<string | undefined>()
  const [step, setStep] = useState<'select' | 'preview' | 'crypto'>('select')
  const [isUploading, setIsUploading] = useState(false)

  // Crypto gift state
  const [cryptoAmount, setCryptoAmount] = useState<string>('')
  const [cryptoFees, setCryptoFees] = useState<{
    amountWei: string
    feeWei: string
    totalWei: string
    amountEth: string
    feeEth: string
    totalEth: string
  } | null>(null)
  const [cryptoStatus, setCryptoStatus] = useState<{
    enabled: boolean
    devMode?: boolean
    escrowAddress: string | null
    contractAddress?: string | null
    network: string
    chainId?: number | null
    feePercent: number
    minimumEth: string
    availableChains?: Array<{
      id: number
      name: string
      contractAddress: string
      explorer: string
      symbol: string
      isTestnet?: boolean
    }>
    supportsMultiChain?: boolean
  } | null>(null)

  // Selected chain for crypto deposit (when multi-chain is available)
  const [selectedChain, setSelectedChain] = useState<{
    id: number
    name: string
    contractAddress: string
    explorer: string
    symbol: string
    isTestnet?: boolean
  } | null>(null)

  // Wagmi hooks for crypto
  const { isConnected: hasWallet, address: walletAddress } = useAccount()
  const { deposit, isDepositing, status: depositStatus, reset: resetDeposit } = useCryptoDeposit()

  // Audio attachment state
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null)
  const [showAudioRecorder, setShowAudioRecorder] = useState(false)

  // Memory name state
  const [memoryName, setMemoryName] = useState<string>('')

  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)

  // Set currentQRId when component mounts
  useEffect(() => {
    if (qrId && qrId !== currentQRId) {
      setCurrentQRId(qrId)
    }
  }, [qrId, currentQRId, setCurrentQRId])

  // Handle startWithCrypto - directly open crypto flow
  useEffect(() => {
    if (startWithCrypto && hasWallet) {
      // Trigger crypto flow on mount
      const initCrypto = async () => {
        try {
          const statusResult = await api.getCryptoStatus()
          if (statusResult.success && statusResult.data?.enabled) {
            setCryptoStatus(statusResult.data)
            setStep('crypto')
          } else {
            setError('Crypto is not available at this time')
          }
        } catch {
          setError('Failed to initialize crypto. Please try again.')
        }
      }
      initCrypto()
    }
  }, [startWithCrypto, hasWallet])

  // Initialize selected chain when cryptoStatus loads
  useEffect(() => {
    if (cryptoStatus?.availableChains && cryptoStatus.availableChains.length > 0 && !selectedChain) {
      // Default to first available chain (Base)
      setSelectedChain(cryptoStatus.availableChains[0])
    }
  }, [cryptoStatus, selectedChain])

  // Warn user before leaving page during upload
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isUploading) {
        e.preventDefault()
        e.returnValue = 'Your file is still uploading. Are you sure you want to leave?'
        return 'Your file is still uploading. Are you sure you want to leave?'
      }
    }

    if (isUploading) {
      window.addEventListener('beforeunload', handleBeforeUnload)
    }

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [isUploading])

  // Cleanup audio preview URL on unmount
  useEffect(() => {
    return () => {
      if (audioPreviewUrl) {
        URL.revokeObjectURL(audioPreviewUrl)
      }
    }
  }, [audioPreviewUrl])

  // Handle audio recording completion
  const handleAudioRecordingComplete = (file: File) => {
    setAudioFile(file)
    setAudioPreviewUrl(URL.createObjectURL(file))
    setShowAudioRecorder(false)
  }

  // Remove attached audio
  const handleRemoveAudio = () => {
    if (audioPreviewUrl) {
      URL.revokeObjectURL(audioPreviewUrl)
    }
    setAudioFile(null)
    setAudioPreviewUrl(null)
  }


  const clearError = () => setError(undefined)

  const handleCloseUpload = () => {
    if (currentQRId) {
      onNavigate('memory-gallery', { qrId: currentQRId, refresh: true })
    }
  }

  const handleFileSelect = async (file: File) => {
    try {
      const processed = await processFile(file)

      setSelectedFile(processed.file)
      setPreview(processed.preview)
      setThumbnail(processed.thumbnail)
      setFileType(processed.fileType)
      setStep('preview')
    } catch (error) {
      // Generic error without file details
      setError('Failed to process file. Please try a different file.')
    }
  }

  const handleCameraCapture = () => {
    // Trigger camera/file input - on mobile with capture attribute, opens camera
    // On desktop, opens file picker
    cameraInputRef.current?.click()
  }

  const handleGallerySelect = () => {
    fileInputRef.current?.click()
  }


  const handleFileInputChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      await handleFileSelect(file)
    }
    // Clear the input so the same file can be selected again if needed
    event.target.value = ''
  }

  const handleUpload = async () => {
    if (!currentQRId || !selectedFile || !thumbnail) {
      setError('Missing required data for upload')
      return
    }

    // Set uploading state for warning
    setIsUploading(true)

    // Show toast and navigate back immediately
    const uploadMessage = audioFile
      ? `Uploading photo + voice note. You'll be notified when complete.`
      : `Uploading ${selectedFile.name}. You'll be notified when complete. Keep this page open.`
    showToast(uploadMessage, 'info', 8000)

    // Navigate back to memory gallery immediately
    onNavigate('memory-gallery', { qrId: currentQRId, refresh: true, refreshTimestamp: Date.now() })

    // Continue upload in background
    setLoading(true)

    try {
      const result = await api.uploadMemoryWithAudio({
        qrId: currentQRId,
        file: selectedFile,
        audioFile: audioFile || undefined,
        name: memoryName.trim() || undefined,
        metadata: {
          description: selectedFile.name
        }
      })

      if (result.success && result.data?.memory) {
        // Show success toast
        const successMessage = audioFile
          ? `Photo with voice note stored successfully`
          : `Memory stored successfully`
        showToast(successMessage, 'success', 6000)

        // Notify gallery via store that upload completed (gallery is subscribed to this)
        // This triggers optimistic UI update without requiring a page refresh
        setUploadCompletedMemory({ ...result.data.memory, qrId: currentQRId })
      } else if (!result.success) {
        // Show detailed error toast for failed uploads
        const isNetworkError = result.error?.includes('Too many failures') || result.error?.includes('nodes')
        const errorMessage = isNetworkError
          ? `${selectedFile.name} failed: Walrus ${import.meta.env.VITE_WALRUS_NETWORK} network issue. Try again later.`
          : `Failed to upload ${selectedFile.name}. Please try again.`

        showToast(errorMessage, 'error', 8000)
      }
    } catch (error) {
      // Show error toast without exposing details
      showToast(
        `Failed to upload ${selectedFile.name}. Please try again.`,
        'error',
        6000
      )
    } finally {
      setLoading(false)
      setIsUploading(false) // Clear uploading state
    }
  }

  const handleCancel = () => {
    setSelectedFile(null)
    setPreview(null)
    setThumbnail(null)
    setFileType(null)
    setError(undefined)
    setStep('select')
    // Clear audio state
    handleRemoveAudio()
    // Clear memory name
    setMemoryName('')
    // Clear crypto state
    setCryptoAmount('')
    setCryptoFees(null)
    resetDeposit()
  }

  // Handle crypto gift flow
  const handleCryptoGift = async () => {
    setError(undefined)

    // Check if any wallet is connected via wagmi
    if (!hasWallet) {
      setError('Please connect your wallet to deposit crypto')
      return
    }

    try {
      // Fetch crypto status from backend
      const statusResult = await api.getCryptoStatus()

      if (!statusResult.success || !statusResult.data) {
        setError('Failed to check crypto service status')
        return
      }

      if (!statusResult.data.enabled) {
        setError('Crypto is not available at this time')
        return
      }

      setCryptoStatus(statusResult.data)
      setStep('crypto')
    } catch (err) {
      setError('Failed to initialize crypto. Please try again.')
    }
  }

  // Calculate fees when amount changes
  const handleCryptoAmountChange = async (value: string) => {
    setCryptoAmount(value)
    setCryptoFees(null)

    // Only calculate fees for valid positive numbers
    const ethAmount = parseFloat(value)
    if (isNaN(ethAmount) || ethAmount <= 0) {
      return
    }

    try {
      // Convert ETH to Wei (multiply by 10^18)
      const weiAmount = BigInt(Math.floor(ethAmount * 1e18)).toString()

      const feesResult = await api.calculateCryptoFees(weiAmount)

      if (feesResult.success && feesResult.data) {
        setCryptoFees(feesResult.data)
      }
    } catch (err) {
      // Silently fail - fees will just not show
    }
  }

  // Send crypto gift via wagmi hooks
  const handleSendCrypto = async () => {
    if (!currentQRId || !cryptoFees || !cryptoStatus) {
      setError('Missing required data')
      return
    }

    setError(undefined)

    // Show status toast based on deposit status
    if (depositStatus === 'switching-chain') {
      showToast('Switching network...', 'info', 3000)
    } else if (depositStatus === 'awaiting-confirmation') {
      showToast('Please confirm in your wallet...', 'info', 5000)
    }

    const result = await deposit({
      qrId: currentQRId,
      cryptoFees,
      cryptoStatus,
      selectedChain,
    })

    if (result.success) {
      const devModeNote = result.devMode ? ' (dev mode)' : ''
      showToast(`${cryptoAmount} ETH deposited!${devModeNote}`, 'success', 5000)
      onNavigate('memory-gallery', { qrId: currentQRId, refresh: true, refreshTimestamp: Date.now() })
    } else {
      setError(result.error || 'Failed to deposit crypto')
    }
  }

  // Step 1: File Selection
  if (step === 'select') {
    return (
      <Layout showHeader={true} showNavigation={true} navigationTitle="Add Memory" onBack={handleCloseUpload} onTitleClick={() => onNavigate('home', { mode: 'create' })}>
        {/* Gradient Background */}
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"></div>

          {/* Content */}
          <div className="relative z-10 flex-1 flex flex-col justify-center p-6 overflow-y-auto">
            <div className="max-w-md mx-auto w-full">
              {/* Character Illustration */}
              <div className="text-center mb-8">
                <div className="w-24 h-24 mx-auto mb-6 bg-white/80 rounded-3xl flex items-center justify-center shadow-medium backdrop-blur-sm">
                  <div className="text-4xl">📷</div>
                </div>
                <h2 className="text-2xl font-bold text-warm-800 mb-4">
                  Add New Memory
                </h2>
                <p className="text-warm-700 leading-relaxed">
                  Capture with camera or upload from your library
                </p>
              </div>

              {error && (
                <div className="bg-red-100/90 backdrop-blur-sm rounded-2xl p-4 mb-6">
                  <p className="text-red-800 text-sm">{error}</p>
                  <button onClick={clearError} className="text-red-600 text-xs mt-1">Dismiss</button>
                </div>
              )}

              {/* Options */}
              <div className="space-y-4">
                <button
                  onClick={handleCameraCapture}
                  className="w-full p-6 bg-white/95 backdrop-blur-sm rounded-2xl shadow-elevated
                             hover:shadow-2xl active:scale-95 transition-all duration-200
                             flex items-center gap-4"
                >
                  <div className="w-12 h-12 bg-orange-100 rounded-xl flex items-center justify-center">
                    <Camera className="w-6 h-6 text-orange-600" />
                  </div>
                  <div className="text-left">
                    <h3 className="font-semibold text-warm-900">Capture Photo/Video</h3>
                    <p className="text-sm text-warm-600">Use camera to capture new content</p>
                  </div>
                </button>

                <button
                  onClick={handleGallerySelect}
                  className="w-full p-6 bg-white/95 backdrop-blur-sm rounded-2xl shadow-elevated
                             hover:shadow-2xl active:scale-95 transition-all duration-200
                             flex items-center gap-4"
                >
                  <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center">
                    <Upload className="w-6 h-6 text-green-600" />
                  </div>
                  <div className="text-left">
                    <h3 className="font-semibold text-warm-900">Upload Photo/Video</h3>
                    <p className="text-sm text-warm-600">Select from your library</p>
                  </div>
                </button>

                {/* Crypto Option */}
                <button
                  onClick={handleCryptoGift}
                  className="w-full p-6 bg-white/95 backdrop-blur-sm rounded-2xl shadow-elevated
                             hover:shadow-2xl active:scale-95 transition-all duration-200
                             flex items-center gap-4 border-2 border-purple-200"
                >
                  <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center">
                    <Coins className="w-6 h-6 text-purple-600" />
                  </div>
                  <div className="text-left flex-1">
                    <h3 className="font-semibold text-warm-900">Add Crypto</h3>
                    <p className="text-sm text-warm-600">Attach ETH to this MemryBox</p>
                  </div>
                  <span className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded-full">NEW</span>
                </button>
              </div>

              {/* Hidden file inputs */}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*,video/*"
                capture="environment"
                onChange={handleFileInputChange}
                className="hidden"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                onChange={handleFileInputChange}
                className="hidden"
              />
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  // Step 2: Preview and Confirm
  if (step === 'preview') {
    return (
      <Layout showHeader={true} showNavigation={true} navigationTitle="Preview" onBack={handleCancel} onTitleClick={() => onNavigate('home', { mode: 'create' })}>
        {/* Gradient Background */}
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"></div>

          {/* Content */}
          <div className="relative z-10 flex-1 flex flex-col p-6 overflow-y-auto">
            {error && (
              <div className="bg-red-100/90 backdrop-blur-sm rounded-2xl p-4 mb-4">
                <p className="text-red-800 text-sm">{error}</p>
                <button onClick={clearError} className="text-red-600 text-xs mt-1">Dismiss</button>
              </div>
            )}

            {/* Preview */}
            <div className="flex-1 flex items-center justify-center mb-6">
              {preview && (
                <div className="max-w-full max-h-96 bg-white/95 backdrop-blur-sm rounded-2xl shadow-elevated overflow-hidden relative">
                  {fileType === 'video' && thumbnail && !thumbnail.startsWith('data:image/svg') ? (
                    <>
                      <img
                        src={thumbnail}
                        alt="Video preview"
                        className="max-w-full max-h-full object-contain"
                      />
                      {/* Video play overlay - small corner badge */}
                      <div className="absolute bottom-3 right-3">
                        <div className="w-10 h-10 bg-black/60 rounded-full flex items-center justify-center shadow-sm">
                          <svg className="w-5 h-5 text-white ml-0.5" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                          </svg>
                        </div>
                      </div>
                    </>
                  ) : (
                    <img
                      src={preview}
                      alt="Preview"
                      className="max-w-full max-h-full object-contain"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Memory Name Input */}
            <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-elevated mb-4">
              <label htmlFor="memory-name-input" className="block text-sm font-medium text-warm-700 mb-2">
                Name this memory (optional)
              </label>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Pencil className="w-5 h-5 text-blue-600" />
                </div>
                <input
                  id="memory-name-input"
                  type="text"
                  value={memoryName}
                  onChange={(e) => setMemoryName(e.target.value)}
                  placeholder={selectedFile?.name?.replace(/\.[^/.]+$/, '') || 'Enter a name...'}
                  className="flex-1 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl
                             focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent
                             text-warm-900 placeholder-gray-400"
                  maxLength={100}
                />
              </div>
            </div>

            {/* File Info */}
            {selectedFile && (
              <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-elevated mb-4">
                <div className="flex items-center gap-3">
                  {fileType === 'video' ? (
                    <Video className="w-6 h-6 text-orange-600 flex-shrink-0" />
                  ) : (
                    <Image className="w-6 h-6 text-green-600 flex-shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-warm-900 truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-sm text-warm-600">
                      {formatFileSize(selectedFile.size)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Voice Note Section - Available for images and videos */}
            {(fileType === 'image' || fileType === 'video') && (
              <div className="mb-6">
                {!audioFile ? (
                  // Add voice note button
                  <button
                    onClick={() => setShowAudioRecorder(true)}
                    className="w-full p-4 bg-white/95 backdrop-blur-sm rounded-2xl shadow-medium
                               hover:shadow-elevated active:scale-98 transition-all duration-200
                               flex items-center gap-4 border-2 border-dashed border-purple-200 hover:border-purple-300"
                  >
                    <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center">
                      <Mic className="w-6 h-6 text-purple-600" />
                    </div>
                    <div className="text-left">
                      <h3 className="font-semibold text-warm-900">Add Voice Note</h3>
                      <p className="text-sm text-warm-500">Record a message to go with this photo</p>
                    </div>
                  </button>
                ) : (
                  // Attached voice note preview
                  <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-elevated">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center">
                        <Volume2 className="w-5 h-5 text-purple-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-warm-900">Voice Note Attached</p>
                        <p className="text-sm text-warm-500">{formatFileSize(audioFile.size)}</p>
                      </div>
                      <button
                        onClick={handleRemoveAudio}
                        className="p-2 text-warm-400 hover:text-red-500 transition-colors"
                        aria-label="Remove voice note"
                        title="Remove voice note"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                    {/* Audio preview player */}
                    {audioPreviewUrl && (
                      <audio
                        src={audioPreviewUrl}
                        controls
                        className="w-full h-10"
                        style={{ filter: 'hue-rotate(270deg)' }}
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="space-y-3">
              <button
                onClick={handleUpload}
                disabled={isLoading || isUploading}
                className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white py-4 px-6 rounded-2xl font-semibold text-lg flex items-center justify-center gap-3 shadow-elevated transform transition-all duration-200 active:scale-95 hover:shadow-2xl disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isLoading || isUploading ? (
                  <>
                    <LoadingSpinner size="sm" className="mr-2" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="w-5 h-5" />
                    Add a Memory
                  </>
                )}
              </button>

              <button
                onClick={handleCancel}
                disabled={isLoading}
                className="w-full bg-white/90 backdrop-blur-sm text-warm-800 py-4 px-6 rounded-2xl font-semibold border border-white/50 shadow-medium transform transition-all duration-200 active:scale-95 hover:shadow-elevated disabled:opacity-70 disabled:cursor-not-allowed"
              >
                Choose Different File
              </button>
            </div>
          </div>
        </div>

        {/* Audio Recorder Modal */}
        {showAudioRecorder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden">
              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                <h3 className="text-lg font-semibold text-warm-900">Record Voice Note</h3>
                <button
                  onClick={() => setShowAudioRecorder(false)}
                  className="p-2 text-warm-400 hover:text-warm-600 transition-colors"
                  aria-label="Close audio recorder"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Audio Recorder Component */}
              <div className="p-6">
                <AudioRecorder
                  onRecordingComplete={handleAudioRecordingComplete}
                  onCancel={() => setShowAudioRecorder(false)}
                  maxDuration={120}
                />
              </div>
            </div>
          </div>
        )}
      </Layout>
    )
  }

  // Step 3: Crypto Gift
  if (step === 'crypto') {
    const ethAmount = parseFloat(cryptoAmount) || 0
    const isValidAmount = ethAmount >= parseFloat(cryptoStatus?.minimumEth || '0.001')
    const canSend = isValidAmount && cryptoFees && !isDepositing

    return (
      <Layout showHeader={true} showNavigation={true} navigationTitle="Deposit Crypto" onBack={handleCancel} onTitleClick={() => onNavigate('home', { mode: 'create' })}>
        {/* Gradient Background */}
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-100 via-indigo-50 to-violet-100"></div>

          {/* Content */}
          <div className="relative z-10 flex-1 flex flex-col p-6 overflow-y-auto">
            <div className="max-w-md mx-auto w-full">
              {/* Header */}
              <div className="text-center mb-8">
                <div className="w-20 h-20 mx-auto mb-4 bg-white/80 rounded-3xl flex items-center justify-center shadow-medium backdrop-blur-sm">
                  <Coins className="w-10 h-10 text-purple-600" />
                </div>
                <h2 className="text-2xl font-bold text-warm-800 mb-2">
                  Deposit ETH
                </h2>
                <p className="text-warm-600">
                  First to scan claims it
                </p>
              </div>

              {error && (
                <div className="bg-red-100/90 backdrop-blur-sm rounded-2xl p-4 mb-6">
                  <p className="text-red-800 text-sm">{error}</p>
                  <button onClick={clearError} className="text-red-600 text-xs mt-1">Dismiss</button>
                </div>
              )}

              {/* Connected Wallet Display with RainbowKit */}
              <ConnectButton.Custom>
                {({ account, chain, openAccountModal, openChainModal }) => (
                  <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-elevated mb-4">
                    <label className="block text-sm font-medium text-warm-700 mb-2">
                      Send From
                    </label>
                    <div className="flex gap-2">
                      {/* Wallet Button */}
                      <button
                        type="button"
                        onClick={openAccountModal}
                        className="flex-1 px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl flex items-center gap-3 hover:border-purple-300 transition-colors"
                      >
                        <div className="w-8 h-8 rounded-full flex items-center justify-center bg-purple-100">
                          <Wallet className="w-4 h-4 text-purple-600" />
                        </div>
                        <div className="flex-1 text-left">
                          <p className="font-medium text-warm-900 font-mono text-sm">
                            {account?.displayName || walletAddress?.slice(0, 6) + '...' + walletAddress?.slice(-4)}
                          </p>
                          <p className="text-xs text-warm-500">
                            {account?.displayBalance || 'Connected'}
                          </p>
                        </div>
                      </button>

                      {/* Chain Button */}
                      <button
                        type="button"
                        onClick={openChainModal}
                        className={`px-4 py-3 bg-gray-50 border-2 rounded-xl flex items-center gap-2 transition-colors ${
                          chain?.unsupported ? 'border-red-300 bg-red-50' : 'border-gray-200 hover:border-purple-300'
                        }`}
                      >
                        {chain?.unsupported ? (
                          <span className="text-red-600 text-sm font-medium">Wrong Network</span>
                        ) : (
                          <>
                            {chain?.hasIcon && chain.iconUrl && (
                              <img src={chain.iconUrl} alt={chain.name} className="w-5 h-5 rounded-full" />
                            )}
                            <span className="text-sm font-medium text-warm-900">{chain?.name || 'Network'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </ConnectButton.Custom>

              {/* Amount Input */}
              <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-6 shadow-elevated mb-4">
                <label className="block text-sm font-medium text-warm-700 mb-3">
                  Amount (ETH)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.001"
                    min={cryptoStatus?.minimumEth || '0.001'}
                    value={cryptoAmount}
                    onChange={(e) => handleCryptoAmountChange(e.target.value)}
                    placeholder="0.01"
                    className="w-full px-4 py-4 text-2xl font-semibold bg-gray-50 border-2 border-gray-200 rounded-xl
                               focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent
                               text-warm-900 placeholder-gray-400"
                  />
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 text-warm-500 font-medium">
                    ETH
                  </div>
                </div>
                <p className="text-xs text-warm-500 mt-2">
                  Minimum: {cryptoStatus?.minimumEth || '0.001'} ETH
                </p>
              </div>

              {/* Fee Breakdown */}
              {cryptoFees && (
                <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-6 shadow-elevated mb-4">
                  <h3 className="text-sm font-medium text-warm-700 mb-4">Fee Breakdown</h3>
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-warm-600">Amount</span>
                      <span className="font-medium text-warm-900">{cryptoFees.amountEth} ETH</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-warm-600">Platform fee ({cryptoStatus?.feePercent || 2.5}%)</span>
                      <span className="font-medium text-warm-900">{cryptoFees.feeEth} ETH</span>
                    </div>
                    <div className="border-t border-gray-200 pt-3 flex justify-between">
                      <span className="font-semibold text-warm-800">Total to send</span>
                      <span className="font-bold text-purple-600 text-lg">{cryptoFees.totalEth} ETH</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Chain Selector - Show when multiple chains available */}
              {cryptoStatus?.availableChains && cryptoStatus.availableChains.length > 1 && (
                <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-elevated mb-4">
                  <label className="block text-sm font-medium text-warm-700 mb-3">
                    Select Network
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {cryptoStatus.availableChains
                      .filter(chain => !chain.isTestnet) // Only show mainnets by default
                      .map((chain) => (
                        <button
                          key={chain.id}
                          onClick={() => setSelectedChain(chain)}
                          className={`p-3 rounded-xl border-2 transition-all duration-200 ${
                            selectedChain?.id === chain.id
                              ? 'border-purple-500 bg-purple-50'
                              : 'border-gray-200 bg-gray-50 hover:border-purple-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <div className={`w-3 h-3 rounded-full ${
                              chain.name === 'Base' ? 'bg-blue-500' : 'bg-gray-700'
                            }`}></div>
                            <span className={`font-medium ${
                              selectedChain?.id === chain.id ? 'text-purple-700' : 'text-warm-800'
                            }`}>
                              {chain.name}
                            </span>
                          </div>
                          <p className="text-xs text-warm-500 mt-1 text-left">
                            {chain.name === 'Base' ? 'Lower fees' : 'Higher security'}
                          </p>
                        </button>
                      ))}
                  </div>
                  {/* Show testnet option if available */}
                  {cryptoStatus.availableChains.some(c => c.isTestnet) && (
                    <button
                      onClick={() => {
                        const testnet = cryptoStatus.availableChains?.find(c => c.isTestnet)
                        if (testnet) setSelectedChain(testnet)
                      }}
                      className={`w-full mt-2 p-2 rounded-lg text-xs transition-all ${
                        selectedChain?.isTestnet
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : 'bg-gray-100 text-warm-500 hover:bg-amber-50'
                      }`}
                    >
                      {selectedChain?.isTestnet ? '✓ Using Testnet (Base Sepolia)' : 'Use Testnet (Base Sepolia)'}
                    </button>
                  )}
                </div>
              )}

              {/* Network Info - Show selected chain or default */}
              <div className={`rounded-xl p-4 mb-6 ${
                cryptoStatus?.devMode || selectedChain?.isTestnet
                  ? 'bg-amber-50/80'
                  : 'bg-purple-50/80'
              } backdrop-blur-sm`}>
                <div className={`flex items-center gap-2 text-sm ${
                  cryptoStatus?.devMode || selectedChain?.isTestnet
                    ? 'text-amber-800'
                    : 'text-purple-800'
                }`}>
                  <div className={`w-2 h-2 rounded-full animate-pulse ${
                    cryptoStatus?.devMode || selectedChain?.isTestnet
                      ? 'bg-amber-500'
                      : 'bg-purple-500'
                  }`}></div>
                  <span>
                    {cryptoStatus?.devMode
                      ? 'Dev Mode'
                      : `Network: ${selectedChain?.name || cryptoStatus?.network || 'Base'}`}
                  </span>
                </div>
                <p className={`text-xs mt-1 ${
                  cryptoStatus?.devMode || selectedChain?.isTestnet
                    ? 'text-amber-600'
                    : 'text-purple-600'
                }`}>
                  {cryptoStatus?.devMode
                    ? 'Testing mode - no real ETH will be sent'
                    : selectedChain?.isTestnet
                      ? 'Testnet - no real ETH will be sent'
                      : 'Expires after 90 days if unclaimed (principal refunded)'}
                </p>
              </div>

              {/* Actions */}
              <div className="space-y-3">
                <button
                  onClick={handleSendCrypto}
                  disabled={!canSend}
                  className="w-full bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-600 hover:to-indigo-700
                             text-white py-4 px-6 rounded-2xl font-semibold text-lg flex items-center justify-center gap-3
                             shadow-elevated transform transition-all duration-200 active:scale-95 hover:shadow-2xl
                             disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                >
                  {isDepositing ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      {depositStatus === 'switching-chain' ? 'Switching...' :
                       depositStatus === 'awaiting-confirmation' ? 'Confirm in wallet...' :
                       depositStatus === 'sending' ? 'Depositing...' :
                       depositStatus === 'recording' ? 'Recording...' : 'Processing...'}
                    </>
                  ) : (
                    <>
                      <Coins className="w-5 h-5" />
                      Deposit {cryptoFees ? cryptoFees.totalEth : '0'} ETH
                    </>
                  )}
                </button>

                <button
                  onClick={handleCancel}
                  disabled={isDepositing}
                  className="w-full bg-white/90 backdrop-blur-sm text-warm-800 py-4 px-6 rounded-2xl font-semibold
                             border border-white/50 shadow-medium transform transition-all duration-200 active:scale-95
                             hover:shadow-elevated disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  // This should never be reached since we navigate away immediately after upload
  console.warn('Upload screen reached unexpected state')
  return null
}
