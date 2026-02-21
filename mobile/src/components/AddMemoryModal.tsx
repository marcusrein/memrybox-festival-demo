import { useState, useRef, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Upload, Video, Image, X, Mic, FileText, Play, Pause, Coins, Wallet, Loader2, ArrowLeft, Link2 } from 'lucide-react'
import { Camera } from '@phosphor-icons/react'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { useAccount } from 'wagmi'
import { useCryptoDeposit } from '../hooks/useCryptoDeposit'
import { useAppStore } from '../services/store'
import { api } from '../services/api'
import { logger } from '../services/logger'
import { analytics } from '../config/posthog'
import { processFile, formatFileSize, FileType, FILE_LIMITS } from '../utils/fileUtils'
import LoadingSpinner from './LoadingSpinner'
import AudioRecorder from './AudioRecorder'
import TextNoteInput from './TextNoteInput'
import LinkInput from './LinkInput'
import FilePreviewCard from './FilePreviewCard'

// Map API error codes to user-friendly messages
function getUploadErrorMessage(errorCode: string, fileName: string): string {
  switch (errorCode) {
    case 'QUOTA_EXCEEDED':
      return 'This MemryBox is full. Delete some memories to make room.'
    case 'FILE_TOO_LARGE':
      return `This file is too large. Maximum: ${formatFileSize(FILE_LIMITS.MAX_VIDEO_SIZE)} for videos.`
    case 'COMPRESSION_FAILED':
      return 'Couldn\'t compress video. Try a smaller file or different format.'
    case 'STORAGE_ERROR':
      return 'Storage error. Please try again.'
    case 'ENCRYPTION_ERROR':
      return 'Failed to secure file. Please try again.'
    default:
      return errorCode || `Failed to upload ${fileName}. Please try again.`
  }
}

interface AddMemoryModalProps {
  isOpen: boolean
  onClose: () => void
  qrId: string
  onUploadComplete: (newMemory?: any) => void  // Pass new memory for optimistic update
  visibilityMode?: 'public' | 'social' | 'private'  // Gallery (public) = photos only
}

type InputMode = 'select' | 'preview' | 'bulk-preview' | 'audio' | 'text' | 'link' | 'files' | 'crypto'

export default function AddMemoryModal({ isOpen, onClose, qrId, onUploadComplete, visibilityMode }: AddMemoryModalProps) {
  const { setLoading, isLoading, showToast, isGiverMode, setActiveUpload } = useAppStore()

  // Gallery mode (public) restricts to photos only for launch
  const isGalleryMode = visibilityMode === 'public'

  // Wagmi hooks for crypto
  const { isConnected: hasWallet, address: walletAddress } = useAccount()
  const { deposit, isDepositing, status: depositStatus, reset: resetDeposit } = useCryptoDeposit()

  const [mode, setMode] = useState<InputMode>('select')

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
    feePercent: number
    minimumEth: string
  } | null>(null)
  const [ethPriceUsd, setEthPriceUsd] = useState<number | null>(null)

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [thumbnail, setThumbnail] = useState<string | null>(null) // Used for video thumbnails
  const [fileType, setFileType] = useState<FileType | null>(null)
  const [error, setError] = useState<string | undefined>()
  const [isUploading, setIsUploading] = useState(false)
  const [isPlayingAudio, setIsPlayingAudio] = useState(false)
  const [showVideoPlayer, setShowVideoPlayer] = useState(false) // Toggle between thumbnail and video player

  // Bulk upload state
  const [bulkFiles, setBulkFiles] = useState<File[]>([])
  const [bulkName, setBulkName] = useState('')

  // Generic file upload state (for documents, archives, etc.)
  const [genericFiles, setGenericFiles] = useState<Array<{
    file: File
    preview: string
    fileType: FileType
  }>>([])

  // Inspiration prompt carousel state
  const [promptIndex, setPromptIndex] = useState(0)

  const photoInputRef = useRef<HTMLInputElement>(null)
  const bulkPhotoInputRef = useRef<HTMLInputElement>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const genericFileInputRef = useRef<HTMLInputElement>(null)
  const audioPreviewRef = useRef<HTMLAudioElement>(null)

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [isOpen])

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setSelectedFile(null)
      setPreview(null)
      setThumbnail(null)
      setFileType(null)
      setError(undefined)
      setMode('select')
      setIsPlayingAudio(false)
      setShowVideoPlayer(false)
      // Reset bulk upload state
      setBulkFiles([])
      setBulkName('')
      // Reset generic file state
      setGenericFiles([])
      // Reset crypto state
      setCryptoAmount('')
      setCryptoFees(null)
      setCryptoStatus(null)
      resetDeposit()
    }
  }, [isOpen, resetDeposit])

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

  // Inspiration prompts for carousel (max ~40 chars for no wrap)
  // Gallery mode gets photo-specific prompts
  const inspirationPrompts = useMemo(() => {
    if (isGalleryMode) {
      return [
        { emoji: '📸', text: 'Capture your photo story' },
        { emoji: '🎨', text: 'A picture worth a thousand words' },
        { emoji: '✨', text: 'Preserve a special moment' },
        { emoji: '🌟', text: 'Share a memory through photos' },
        { emoji: '💝', text: 'Create a visual journey' },
        { emoji: '🎁', text: 'Add photos that tell your story' },
        { emoji: '📷', text: 'Build your Gallery slideshow' },
        { emoji: '🖼️', text: 'Every photo has a story' },
      ]
    }

    return [
      { emoji: '🎵', text: 'Add a song that means something' },
      { emoji: '📸', text: 'A photo worth a thousand words' },
      { emoji: '🎤', text: 'Record what you wish to say' },
      { emoji: '📖', text: 'Every MemryBox tells a story' },
      { emoji: '🎬', text: 'Capture a moment in video' },
      { emoji: '💭', text: 'What memory comes to mind?' },
      { emoji: '🌟', text: 'Preserve something special' },
      { emoji: '❤️', text: 'Add something meaningful' },
      { emoji: '💸', text: 'Hide a crypto surprise inside' },
    ]
  }, [isGalleryMode])

  // Rotate through prompts every 4 seconds (only in select mode)
  useEffect(() => {
    if (mode !== 'select') return
    const interval = setInterval(() => {
      setPromptIndex(prev => (prev + 1) % inspirationPrompts.length)
    }, 4000)
    return () => clearInterval(interval)
  }, [mode, inspirationPrompts.length])

  if (!isOpen) return null

  const clearError = () => setError(undefined)

  const handleFileSelect = async (file: File) => {
    try {
      const processed = await processFile(file)
      setSelectedFile(processed.file)
      setPreview(processed.preview)
      setThumbnail(processed.thumbnail)
      setFileType(processed.fileType)
      setMode('preview')
    } catch (err: any) {
      console.error('❌ File processing error:', err)
      console.error('❌ Error details:', err.message, err.stack)
      setError(err.message || 'Failed to process file. Please try a different file.')
    }
  }

  const handleFileInputChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      await handleFileSelect(file)
    }
    event.target.value = ''
  }

  // Start bulk upload from preview screen
  const handleStartBulkUpload = async () => {
    if (bulkFiles.length === 0) return
    await handleMultiFileUpload(bulkFiles, bulkName.trim() || undefined)
  }

  // Cancel bulk upload preview
  const handleCancelBulkPreview = () => {
    setBulkFiles([])
    setBulkName('')
    setMode('select')
  }

  // Handle generic file input change (for Upload Files option)
  const handleGenericFileInputChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files

    // iOS can trigger onChange with empty FileList - ignore these
    if (!files || files.length === 0) {
      console.log('📁 Generic file input: no files selected, ignoring')
      return
    }

    // Convert FileList to array BEFORE resetting input (FileList gets cleared on reset)
    const fileArray = Array.from(files)

    // Validate we actually have files with content
    if (fileArray.length === 0 || !fileArray[0]?.size) {
      console.log('📁 Generic file input: empty or invalid files, ignoring')
      return
    }

    console.log('📁 Generic file input:', fileArray.length, 'files:', fileArray.map(f => `${f.name} (${f.size} bytes) [${f.type}]`))

    // Reset input for re-selection (AFTER capturing files)
    event.target.value = ''

    // Limit to 10 files
    if (fileArray.length > 10) {
      setError('Maximum 10 files at a time.')
      return
    }

    try {
      const processedFiles = await Promise.all(
        fileArray.map(async (file) => {
          const processed = await processFile(file)
          return {
            file: processed.file,
            preview: processed.preview,
            fileType: processed.fileType
          }
        })
      )

      console.log('📁 Processed files:', processedFiles.length)

      // Safety check - don't enter files mode with empty array
      if (processedFiles.length === 0) {
        setError('No files could be processed.')
        return
      }

      // Single media file (image/video/audio) - use existing single-file preview flow
      if (processedFiles.length === 1 && ['image', 'video', 'audio'].includes(processedFiles[0].fileType)) {
        setSelectedFile(processedFiles[0].file)
        setPreview(processedFiles[0].preview)
        setFileType(processedFiles[0].fileType)
        setMode('preview')
        return
      }

      // If already in files mode (user clicked "Add more"), append to existing
      if (mode === 'files' && genericFiles.length > 0) {
        const combined = [...genericFiles, ...processedFiles].slice(0, 10) // Max 10
        setGenericFiles(combined)
      } else {
        setGenericFiles(processedFiles)
      }

      setError(undefined)
      setMode('files')
    } catch (err: any) {
      console.error('📁 File processing error:', err)
      setError(err.message || 'Failed to process files.')
    }
  }

  // Handle bulk photo selection (from library, not camera)
  const handleBulkPhotoInputChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (!files || files.length === 0) return

    const fileArray = Array.from(files)

    // Reset input for re-selection
    event.target.value = ''

    // Limit to 10 photos
    if (fileArray.length > 10) {
      setError('Maximum 10 photos at a time.')
      return
    }

    // Filter to only images
    const imageFiles = fileArray.filter(f => f.type.startsWith('image/'))
    if (imageFiles.length === 0) {
      setError('Please select image files only.')
      return
    }

    // Set bulk files and go to bulk-preview mode
    setBulkFiles(imageFiles)
    setError(undefined)
    setMode('bulk-preview')
  }

  // Cancel generic files upload
  const handleCancelGenericFiles = () => {
    setGenericFiles([])
    setBulkName('')
    setMode('select')
  }

  // Start generic files upload
  const handleGenericFilesUpload = async () => {
    if (genericFiles.length === 0) return
    const files = genericFiles.map(f => f.file)
    await handleMultiFileUpload(files, bulkName.trim() || undefined)
  }

  // Handle multi-file upload (sequential)
  const handleMultiFileUpload = async (files: File[], baseName?: string) => {
    if (!qrId) {
      setError('Missing MemryBox ID')
      return
    }

    setIsUploading(true)
    setError(undefined)
    onClose() // Close modal, show progress in banner

    let completed = 0
    let failed = 0
    const total = files.length

    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      // Generate display name: "Base Name 1" or original filename
      const displayName = baseName ? `${baseName} ${i + 1}` : file.name

      // Update banner with multi-file progress
      setActiveUpload({
        qrId,
        fileName: displayName,
        status: 'uploading',
        multiFile: { current: i + 1, total, completed, failed }
      })

      try {
        // Process file (validate, compress if needed)
        const processed = await processFile(file)

        setActiveUpload({
          qrId,
          fileName: displayName,
          status: 'processing',
          multiFile: { current: i + 1, total, completed, failed }
        })

        // Upload with custom name or original filename
        const result = await api.uploadMemory({
          qrId,
          file: processed.file,
          name: displayName,
          metadata: { description: displayName }
        })

        if (result.success && result.data?.memory) {
          completed++
          onUploadComplete(result.data.memory)
          analytics.memoryUploaded(processed.fileType)
          logger.logUpload('success', {
            qrId,
            fileName: file.name,
            fileSize: file.size
          })
        } else {
          failed++
          logger.logUpload('error', {
            qrId,
            fileName: file.name,
            error: result.error || 'Upload failed'
          })
        }
      } catch (err) {
        failed++
        logger.logUpload('error', {
          qrId,
          fileName: file.name,
          error: err instanceof Error ? err.message : 'Upload exception'
        })
      }
    }

    // Show final summary in banner
    setActiveUpload({
      qrId,
      fileName: failed > 0 ? `${completed} uploaded, ${failed} failed` : `${total} files`,
      status: failed === 0 ? 'complete' : (completed > 0 ? 'complete' : 'error'),
      errorMessage: failed > 0 ? `${failed} file(s) failed to upload` : undefined,
      multiFile: { current: total, total, completed, failed }
    })

    setIsUploading(false)

    // Toast notification - REMOVED: UploadProgressBanner already shows completion status
    // Keeping these redundant toasts was causing duplicate notifications
    // if (failed === 0) {
    //   showToast(`${completed} files uploaded successfully!`, 'success')
    // } else if (completed > 0) {
    //   showToast(`${completed} uploaded, ${failed} failed`, 'warning')
    // } else {
    //   showToast('All uploads failed', 'error')
    // }
  }

  const handleAudioComplete = async (file: File) => {
    // Directly upload audio without going to preview
    setIsUploading(true)
    const startTime = Date.now()

    // Log audio upload start (Dec 2025)
    logger.logUpload('start', {
      qrId,
      fileName: file.name,
      fileSize: file.size,
      fileType: 'audio'
    })

    // Close modal and show upload progress banner
    onClose()
    setActiveUpload({ qrId, fileName: file.name, status: 'uploading' })
    setLoading(true)

    try {
      setActiveUpload({ qrId, fileName: file.name, status: 'processing' })

      const result = await api.uploadMemory({
        qrId,
        file,
        name: file.name,
        metadata: {
          description: file.name
        }
      })

      const duration = Date.now() - startTime

      if (result.success && result.data && result.data.storageId) {
        logger.logUpload('success', {
          qrId,
          fileName: file.name,
          fileSize: file.size,
          duration
        })
        analytics.memoryUploaded('audio')
        setActiveUpload({ qrId, fileName: file.name, status: 'complete' })
        showToast('Memory stored successfully', 'success', 6000)
        onUploadComplete(result.data.memory)  // Pass new memory for optimistic update
      } else {
        logger.logUpload('error', {
          qrId,
          fileName: file.name,
          fileSize: file.size,
          error: result.error || 'Unknown error',
          duration
        })
        const errorMessage = getUploadErrorMessage(result.error || '', file.name)
        setActiveUpload({ qrId, fileName: file.name, status: 'error', errorMessage })
        showToast(errorMessage, 'error', 8000)
      }
    } catch (error) {
      logger.logUpload('error', {
        qrId,
        fileName: file.name,
        fileSize: file.size,
        error: error instanceof Error ? error.message : 'Unknown exception',
        duration: Date.now() - startTime
      })
      const errorMessage = getUploadErrorMessage('', file.name)
      setActiveUpload({ qrId, fileName: file.name, status: 'error', errorMessage })
      showToast(errorMessage, 'error', 6000)
    } finally {
      setLoading(false)
      setIsUploading(false)
    }
  }

  // Direct upload for text notes and links (skip preview)
  const handleDirectUpload = async (file: File) => {
    if (!qrId) {
      setError('Missing required data for upload')
      return
    }

    setIsUploading(true)
    const startTime = Date.now()

    // Log upload start
    logger.logUpload('start', {
      qrId,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.name.endsWith('.link') ? 'link' : 'text'
    })

    // Close modal immediately and show upload progress banner
    onClose()
    setActiveUpload({ qrId, fileName: file.name, status: 'uploading' })

    setLoading(true)

    try {
      setActiveUpload({ qrId, fileName: file.name, status: 'processing' })

      const result = await api.uploadMemory({
        qrId,
        file,
        name: file.name,
        metadata: {
          description: file.name
        }
      })

      const duration = Date.now() - startTime

      if (result.success && result.data && result.data.storageId) {
        logger.logUpload('success', {
          qrId,
          fileName: file.name,
          fileSize: file.size,
          duration
        })
        analytics.memoryUploaded(file.name.endsWith('.link') ? 'link' : 'text')
        setActiveUpload({ qrId, fileName: file.name, status: 'complete' })
        showToast('Memory stored successfully', 'success', 6000)
        onUploadComplete(result.data.memory)
      } else {
        logger.logUpload('error', {
          qrId,
          fileName: file.name,
          fileSize: file.size,
          error: result.error || 'Unknown error',
          duration
        })
        const errorMessage = getUploadErrorMessage(result.error || '', file.name)
        setActiveUpload({ qrId, fileName: file.name, status: 'error', errorMessage })
        showToast(errorMessage, 'error', 8000)
      }
    } catch (error) {
      logger.logUpload('error', {
        qrId,
        fileName: file.name,
        fileSize: file.size,
        error: error instanceof Error ? error.message : 'Unknown exception',
        duration: Date.now() - startTime
      })
      const errorMessage = getUploadErrorMessage('', file.name)
      setActiveUpload({ qrId, fileName: file.name, status: 'error', errorMessage })
      showToast(errorMessage, 'error', 6000)
    } finally {
      setLoading(false)
      setIsUploading(false)
    }
  }

  const handleTextSave = (file: File) => {
    handleDirectUpload(file)
  }

  const handleUpload = async () => {
    if (!qrId || !selectedFile) {
      setError('Missing required data for upload')
      return
    }

    setIsUploading(true)
    const startTime = Date.now()

    // Log upload start (Dec 2025)
    logger.logUpload('start', {
      qrId,
      fileName: selectedFile.name,
      fileSize: selectedFile.size,
      fileType: fileType || undefined
    })

    // Close modal immediately and show upload progress banner
    onClose()
    setActiveUpload({ qrId, fileName: selectedFile.name, status: 'uploading' })

    setLoading(true)

    try {
      // Update status to processing once upload starts
      setActiveUpload({ qrId, fileName: selectedFile.name, status: 'processing' })

      const result = await api.uploadMemory({
        qrId,
        file: selectedFile,
        name: selectedFile.name,
        metadata: {
          description: selectedFile.name
        }
      })

      const duration = Date.now() - startTime

      if (result.success && result.data && result.data.storageId) {
        // Log upload success
        logger.logUpload('success', {
          qrId,
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          duration
        })
        analytics.memoryUploaded(fileType || 'image')
        setActiveUpload({ qrId, fileName: selectedFile.name, status: 'complete' })
        showToast('Memory stored successfully', 'success', 6000)
        onUploadComplete(result.data.memory)  // Pass new memory for optimistic update
      } else {
        // Log upload error
        logger.logUpload('error', {
          qrId,
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          error: result.error || 'Unknown error',
          duration
        })
        const errorMessage = getUploadErrorMessage(result.error || '', selectedFile.name)
        setActiveUpload({ qrId, fileName: selectedFile.name, status: 'error', errorMessage })
        showToast(errorMessage, 'error', 8000)
      }
    } catch (error) {
      // Log upload exception
      logger.logUpload('error', {
        qrId,
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
        error: error instanceof Error ? error.message : 'Unknown exception',
        duration: Date.now() - startTime
      })
      const errorMessage = getUploadErrorMessage('', selectedFile.name)
      setActiveUpload({ qrId, fileName: selectedFile.name, status: 'error', errorMessage })
      showToast(errorMessage, 'error', 6000)
    } finally {
      setLoading(false)
      setIsUploading(false)
    }
  }

  const handleCancel = () => {
    setSelectedFile(null)
    setPreview(null)
    setThumbnail(null)
    setFileType(null)
    setError(undefined)
    setMode('select')
    setIsPlayingAudio(false)
    setShowVideoPlayer(false)
    // Reset crypto state
    setCryptoAmount('')
    setCryptoFees(null)
    resetDeposit()
  }

  // Handle entering crypto mode - fetch status and ETH price
  const handleEnterCryptoMode = async () => {
    setError(undefined)
    setMode('crypto')  // Enter crypto mode immediately

    // Fetch crypto status and ETH price in parallel
    try {
      const [statusResult, priceResponse] = await Promise.all([
        api.getCryptoStatus(),
        fetch('https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd')
          .then(r => r.json())
          .catch(() => null)
      ])

      if (statusResult.success && statusResult.data?.enabled) {
        setCryptoStatus(statusResult.data)
      } else {
        setError('Crypto is not available at this time')
      }

      // Set ETH price if available
      if (priceResponse?.ethereum?.usd) {
        setEthPriceUsd(priceResponse.ethereum.usd)
      }
    } catch {
      setError('Failed to load crypto service. Please try again.')
    }
  }

  // Format ETH to USD
  const formatUsd = (ethAmount: string | number): string | null => {
    if (!ethPriceUsd) return null
    const eth = typeof ethAmount === 'string' ? parseFloat(ethAmount) : ethAmount
    if (isNaN(eth)) return null
    const usd = eth * ethPriceUsd
    return usd < 0.01 ? '<$0.01' : `$${usd.toFixed(2)}`
  }

  // Calculate fees when amount changes
  const handleCryptoAmountChange = async (value: string) => {
    setCryptoAmount(value)
    setCryptoFees(null)

    const ethAmount = parseFloat(value)
    if (isNaN(ethAmount) || ethAmount <= 0) return

    try {
      const weiAmount = BigInt(Math.floor(ethAmount * 1e18)).toString()
      const feesResult = await api.calculateCryptoFees(weiAmount)
      if (feesResult.success && feesResult.data) {
        setCryptoFees(feesResult.data)
      }
    } catch {
      // Silently fail - fees will just not show
    }
  }

  // Send crypto gift via wagmi hooks
  const handleSendCrypto = async () => {
    if (!qrId || !cryptoFees || !cryptoStatus) {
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
      qrId,
      cryptoFees,
      cryptoStatus,
    })

    if (result.success) {
      const devModeNote = result.devMode ? ' (dev mode)' : ''
      showToast(`${cryptoAmount} ETH deposited!${devModeNote}`, 'success', 5000)
      onClose()
      // Construct a memory object for optimistic update in gallery
      const cryptoMemory = {
        id: result.memoryId || `crypto_${Date.now()}`,
        fileType: 'crypto',
        mediaType: 'crypto',
        uploadedAt: new Date().toISOString(),
        cryptoGift: {
          amountEth: cryptoAmount,
          amountWei: cryptoFees?.amountWei || '0',
          status: 'pending',
          isExpired: false,
          txHash: result.txHash,
          giftId: result.giftId,
        },
        name: `${cryptoAmount} ETH`,
        displayName: `${cryptoAmount} ETH`,
      }
      onUploadComplete(cryptoMemory)
    } else {
      setError(result.error || 'Failed to deposit crypto')
    }
  }

  const toggleAudioPlayback = () => {
    if (!audioPreviewRef.current) return
    if (isPlayingAudio) {
      audioPreviewRef.current.pause()
    } else {
      audioPreviewRef.current.play()
    }
    setIsPlayingAudio(!isPlayingAudio)
  }

  // Get icon for file type
  const getFileIcon = () => {
    switch (fileType) {
      case 'video':
        return <Video className="w-5 h-5 text-red-600 flex-shrink-0" />
      case 'audio':
        return <Mic className="w-5 h-5 text-purple-600 flex-shrink-0" />
      case 'text':
        return <FileText className="w-5 h-5 text-blue-600 flex-shrink-0" />
      default:
        return <Image className="w-5 h-5 text-primary-600 flex-shrink-0" />
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center"
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        onClose()
      }}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

      {/* Modal Content */}
      <div
        className="relative w-full max-w-lg bg-warm-50 rounded-t-3xl shadow-elevated max-h-[85dvh] overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Handle bar */}
        <div className="flex justify-center pt-3 pb-2">
          <div className="w-12 h-1.5 bg-warm-300 rounded-full" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 pb-3">
          <div className="flex items-center gap-3">
            {(mode === 'audio' || mode === 'text' || mode === 'crypto' || mode === 'bulk-preview' || mode === 'files') && (
              <button
                onClick={mode === 'bulk-preview' ? handleCancelBulkPreview : mode === 'files' ? handleCancelGenericFiles : handleCancel}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-warm-100 hover:bg-warm-200 transition-colors"
              >
                <ArrowLeft className="w-4 h-4 text-warm-600" />
              </button>
            )}
            <div>
              <h2 className="text-xl font-bold text-warm-800">
                {mode === 'audio' ? 'Record Audio' : mode === 'text' ? 'Write Note' : mode === 'link' ? 'Add Link' : mode === 'files' ? 'Upload Files' : mode === 'crypto' ? 'Deposit Crypto' : mode === 'bulk-preview' ? 'Upload Media' : 'Add a Memory'}
              </h2>
              {mode === 'select' && (
                <p
                  key={`prompt-${promptIndex}`}
                  className="text-sm text-warm-600 mt-1 italic animate-fade-in whitespace-nowrap"
                >
                  {inspirationPrompts[promptIndex].emoji} {inspirationPrompts[promptIndex].text}
                </p>
              )}
              {mode === 'crypto' && (
                <p className="text-xs text-warm-500 mt-0.5">First to scan claims it</p>
              )}
              {mode === 'bulk-preview' && (
                <p className="text-xs text-warm-500 mt-0.5">{bulkFiles.length} files selected</p>
              )}
              <style>{`
                @keyframes fade-in {
                  0% { opacity: 0; }
                  100% { opacity: 1; }
                }
                .animate-fade-in {
                  animation: fade-in 0.4s ease-out forwards;
                }
              `}</style>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center rounded-full bg-warm-100 hover:bg-warm-200 transition-colors"
          >
            <X className="w-5 h-5 text-warm-600" />
          </button>
        </div>

        {/* Content */}
        <div className="px-4 pb-6 overflow-y-auto max-h-[calc(85dvh-100px)]">
          {/* Selection Mode - 5 Options */}
          {mode === 'select' && (
            <>
              {error && (
                <div className="bg-red-100 rounded-xl p-4 mb-4">
                  <p className="text-red-800 text-sm">{error}</p>
                  <button onClick={clearError} className="text-red-600 text-xs mt-1">Dismiss</button>
                </div>
              )}

              {/* Top row - Photo always shown, Video/Audio hidden in Gallery mode */}
              <div className={`grid ${isGalleryMode ? 'grid-cols-2' : 'grid-cols-4'} gap-2 mb-3`}>
                {/* Take Photo */}
                <button
                  onClick={() => photoInputRef.current?.click()}
                  className="p-4 bg-warm-100/80 hover:bg-warm-100 rounded-2xl transition-all duration-200 flex flex-col items-center gap-2 active:scale-95"
                >
                  <div className="w-12 h-12 bg-primary-100 rounded-xl flex items-center justify-center">
                    <Camera className="w-6 h-6 text-primary-600" weight="duotone" />
                  </div>
                  <span className="text-sm font-medium text-warm-800">Photo</span>
                </button>

                {/* Choose Photos from Library */}
                <button
                  onClick={() => bulkPhotoInputRef.current?.click()}
                  className="p-4 bg-warm-100/80 hover:bg-warm-100 rounded-2xl transition-all duration-200 flex flex-col items-center gap-2 active:scale-95"
                >
                  <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
                    <Image className="w-6 h-6 text-blue-600" />
                  </div>
                  <span className="text-sm font-medium text-warm-800">Choose</span>
                </button>

                {/* Record Video - hidden in Gallery mode */}
                {!isGalleryMode && (
                  <button
                    onClick={() => videoInputRef.current?.click()}
                    className="p-4 bg-warm-100/80 hover:bg-warm-100 rounded-2xl transition-all duration-200 flex flex-col items-center gap-2 active:scale-95"
                  >
                    <div className="w-12 h-12 bg-red-100 rounded-xl flex items-center justify-center">
                      <Video className="w-6 h-6 text-red-600" />
                    </div>
                    <span className="text-sm font-medium text-warm-800">Video</span>
                  </button>
                )}

                {/* Record Audio - hidden in Gallery mode */}
                {!isGalleryMode && (
                  <button
                    onClick={() => setMode('audio')}
                    className="p-4 bg-warm-100/80 hover:bg-warm-100 rounded-2xl transition-all duration-200 flex flex-col items-center gap-2 active:scale-95"
                  >
                    <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center">
                      <Mic className="w-6 h-6 text-purple-600" />
                    </div>
                    <span className="text-sm font-medium text-warm-800">Audio</span>
                  </button>
                )}
              </div>

              {/* Bottom row - hidden in Gallery mode (photos only) */}
              {!isGalleryMode && (
                <div className="grid grid-cols-4 gap-2">
                  {/* Upload - any file type (photos, videos, documents, etc.) */}
                  <button
                    onClick={() => genericFileInputRef.current?.click()}
                    className="p-3 bg-warm-100/80 hover:bg-warm-100 rounded-2xl transition-all duration-200 flex flex-col items-center gap-1.5 active:scale-95"
                  >
                    <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                      <Upload className="w-5 h-5 text-blue-600" />
                    </div>
                    <span className="text-xs font-medium text-warm-800">Upload</span>
                  </button>

                  {/* Note */}
                  <button
                    onClick={() => setMode('text')}
                    className="p-3 bg-warm-100/80 hover:bg-warm-100 rounded-2xl transition-all duration-200 flex flex-col items-center gap-1.5 active:scale-95"
                  >
                    <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center">
                      <FileText className="w-5 h-5 text-emerald-600" />
                    </div>
                    <span className="text-xs font-medium text-warm-800">Note</span>
                  </button>

                  {/* Link */}
                  <button
                    onClick={() => setMode('link')}
                    className="p-3 bg-warm-100/80 hover:bg-warm-100 rounded-2xl transition-all duration-200 flex flex-col items-center gap-1.5 active:scale-95"
                  >
                    <div className="w-10 h-10 bg-cyan-100 rounded-xl flex items-center justify-center">
                      <Link2 className="w-5 h-5 text-cyan-600" />
                    </div>
                    <span className="text-xs font-medium text-warm-800">Link</span>
                  </button>

                  {/* Crypto */}
                  <button
                    onClick={handleEnterCryptoMode}
                    className="p-3 bg-warm-100/80 hover:bg-warm-100 rounded-2xl transition-all duration-200 flex flex-col items-center gap-1.5 active:scale-95"
                  >
                    <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center">
                      <Coins className="w-5 h-5 text-purple-600" />
                    </div>
                    <span className="text-xs font-medium text-warm-800">Crypto</span>
                  </button>
                </div>
              )}
            </>
          )}

          {/* Bulk Preview Mode - shown after selecting multiple files */}
          {mode === 'bulk-preview' && (
            <div className="space-y-3">
              {/* File type summary - compact horizontal pills */}
              <div className="flex items-center gap-2">
                {bulkFiles.filter(f => f.type.startsWith('image/')).length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-primary-50 text-primary-700 rounded-full text-xs font-medium">
                    <Image className="w-3.5 h-3.5" />
                    {bulkFiles.filter(f => f.type.startsWith('image/')).length} photos
                  </span>
                )}
                {bulkFiles.filter(f => f.type.startsWith('video/')).length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-50 text-red-700 rounded-full text-xs font-medium">
                    <Video className="w-3.5 h-3.5" />
                    {bulkFiles.filter(f => f.type.startsWith('video/')).length} videos
                  </span>
                )}
              </div>

              {/* Optional naming input */}
              <div>
                <label htmlFor="bulk-name-input" className="block text-sm font-medium text-warm-700 mb-1.5">
                  Name these memories <span className="text-warm-400 font-normal">(optional)</span>
                </label>
                <input
                  id="bulk-name-input"
                  type="text"
                  value={bulkName}
                  onChange={(e) => setBulkName(e.target.value)}
                  placeholder="e.g., Beach Day"
                  maxLength={50}
                  className="w-full px-3 py-2.5 bg-white border border-warm-200 rounded-xl text-warm-900 placeholder-warm-400 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent text-base"
                />
                {bulkName.trim() && (
                  <p className="text-xs text-warm-500 mt-1.5">
                    → {bulkName.trim()} 1, {bulkName.trim()} 2, {bulkName.trim()} 3...
                  </p>
                )}
              </div>

              {/* Upload button */}
              <button
                onClick={handleStartBulkUpload}
                disabled={isUploading}
                className={`w-full text-white py-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all duration-200 active:scale-[0.98] disabled:opacity-50 ${
                  isGiverMode
                    ? 'bg-violet-500 hover:bg-violet-600'
                    : 'bg-primary-500 hover:bg-primary-600'
                }`}
              >
                <Upload className="w-5 h-5" />
                Upload {bulkFiles.length} Files
              </button>
            </div>
          )}

          {/* Generic Files Upload Mode */}
          {mode === 'files' && (
            <div className="space-y-3">
              {error && (
                <div className="bg-red-100 rounded-xl p-4">
                  <p className="text-red-800 text-sm">{error}</p>
                  <button onClick={clearError} className="text-red-600 text-xs mt-1">Dismiss</button>
                </div>
              )}

              {/* File count header with add more button */}
              <div className="flex items-center justify-between">
                <p className="text-sm text-warm-600">{genericFiles.length} file{genericFiles.length !== 1 ? 's' : ''} selected</p>
                <button
                  onClick={() => genericFileInputRef.current?.click()}
                  className="text-sm text-blue-600 font-medium hover:text-blue-700"
                >
                  + Add more
                </button>
              </div>

              {/* File grid preview */}
              <div className={`grid gap-2 ${genericFiles.length === 1 ? '' : 'grid-cols-3'}`}>
                {genericFiles.map((fileData, index) => (
                  <FilePreviewCard
                    key={`${fileData.file.name}-${index}`}
                    file={fileData.file}
                    preview={fileData.preview}
                    fileType={fileData.fileType}
                    compact={genericFiles.length > 1}
                    onRemove={() => {
                      const newFiles = genericFiles.filter((_, i) => i !== index)
                      if (newFiles.length === 0) {
                        handleCancelGenericFiles()
                      } else {
                        setGenericFiles(newFiles)
                      }
                    }}
                  />
                ))}
              </div>

              {/* Optional naming input */}
              <div>
                <label htmlFor="files-name-input" className="block text-sm font-medium text-warm-700 mb-1.5">
                  Name these files <span className="text-warm-400 font-normal">(optional)</span>
                </label>
                <input
                  id="files-name-input"
                  type="text"
                  value={bulkName}
                  onChange={(e) => setBulkName(e.target.value)}
                  placeholder="e.g., Important Docs"
                  maxLength={50}
                  className="w-full px-3 py-2.5 bg-white border border-warm-200 rounded-xl text-warm-900 placeholder-warm-400 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent text-base"
                />
                {bulkName.trim() && genericFiles.length > 1 && (
                  <p className="text-xs text-warm-500 mt-1.5">
                    → {bulkName.trim()} 1, {bulkName.trim()} 2, {bulkName.trim()} 3...
                  </p>
                )}
              </div>

              {/* Upload button */}
              <button
                onClick={handleGenericFilesUpload}
                disabled={isUploading || genericFiles.length === 0}
                className={`w-full text-white py-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all duration-200 active:scale-[0.98] disabled:opacity-50 ${
                  isGiverMode
                    ? 'bg-violet-500 hover:bg-violet-600'
                    : 'bg-blue-500 hover:bg-blue-600'
                }`}
              >
                <Upload className="w-5 h-5" />
                Upload {genericFiles.length} File{genericFiles.length !== 1 ? 's' : ''}
              </button>
            </div>
          )}

          {/* Audio Recording Mode */}
          {mode === 'audio' && (
            <AudioRecorder
              onRecordingComplete={handleAudioComplete}
              onCancel={() => setMode('select')}
            />
          )}

          {/* Text Note Mode */}
          {mode === 'text' && (
            <TextNoteInput
              qrId={qrId}
              onSave={handleTextSave}
              onCancel={() => setMode('select')}
            />
          )}

          {/* Link Mode */}
          {mode === 'link' && (
            <LinkInput
              qrId={qrId}
              onSave={handleTextSave}
              onCancel={() => setMode('select')}
            />
          )}

          {/* Crypto Gift Mode - No Wallet State */}
          {mode === 'crypto' && !hasWallet && (
            <div className="flex flex-col items-center py-8 space-y-6">
              {error && (
                <div className="w-full bg-red-100 rounded-xl p-4">
                  <p className="text-red-800 text-sm">{error}</p>
                  <button onClick={clearError} className="text-red-600 text-xs mt-1">Dismiss</button>
                </div>
              )}

              {/* Icon */}
              <div className="w-16 h-16 bg-purple-100 rounded-2xl flex items-center justify-center">
                <Link2 className="w-8 h-8 text-purple-600" />
              </div>

              {/* Title & Description */}
              <div className="text-center">
                <h3 className="text-lg font-semibold text-warm-900 mb-2">
                  Connect a Wallet
                </h3>
                <p className="text-warm-600 text-sm max-w-xs">
                  To deposit crypto, you'll need to connect a wallet first.
                </p>
              </div>

              {/* Connect Wallet Button via RainbowKit */}
              <ConnectButton.Custom>
                {({ openConnectModal }) => (
                  <button
                    onClick={openConnectModal}
                    className="w-full bg-purple-500 hover:bg-purple-600 text-white py-3 px-6 rounded-xl font-semibold
                               flex items-center justify-center gap-2 shadow-medium transition-all duration-200
                               active:scale-98"
                  >
                    <Wallet className="w-5 h-5" />
                    Connect Wallet
                  </button>
                )}
              </ConnectButton.Custom>

              {/* Help text */}
              <p className="text-warm-500 text-sm text-center">
                Supports MetaMask, Coinbase Wallet, WalletConnect & more
              </p>
            </div>
          )}

          {/* Crypto Gift Mode - Loading State */}
          {mode === 'crypto' && hasWallet && !cryptoStatus && !error && (
            <div className="flex flex-col items-center py-12">
              <Loader2 className="w-8 h-8 text-purple-500 animate-spin mb-4" />
              <p className="text-warm-600 text-sm">Loading crypto service...</p>
            </div>
          )}

          {/* Crypto Gift Mode - Error State (no wallet but has error) */}
          {mode === 'crypto' && hasWallet && !cryptoStatus && error && (
            <div className="py-8">
              <div className="bg-red-100 rounded-xl p-4">
                <p className="text-red-800 text-sm">{error}</p>
                <button onClick={clearError} className="text-red-600 text-xs mt-1">Dismiss</button>
              </div>
            </div>
          )}

          {/* Crypto Gift Mode - Main UI (has wallet and crypto status) */}
          {mode === 'crypto' && hasWallet && cryptoStatus && (
            <div className="space-y-4">
              {error && (
                <div className="bg-red-100 rounded-xl p-4">
                  <p className="text-red-800 text-sm">{error}</p>
                  <button onClick={clearError} className="text-red-600 text-xs mt-1">Dismiss</button>
                </div>
              )}

              {/* Connected Wallet Display with RainbowKit */}
              <ConnectButton.Custom>
                {({ account, chain, openAccountModal, openChainModal }) => (
                  <div className="bg-warm-100 rounded-xl p-4">
                    <label className="block text-sm font-medium text-warm-700 mb-2">
                      Send From
                    </label>
                    <div className="flex gap-2">
                      {/* Wallet Button */}
                      <button
                        type="button"
                        onClick={openAccountModal}
                        className="flex-1 px-4 py-3 bg-white border border-warm-200 rounded-xl flex items-center gap-3 hover:border-purple-300 transition-colors"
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
                        className={`px-4 py-3 bg-white border rounded-xl flex items-center gap-2 transition-colors ${
                          chain?.unsupported ? 'border-red-300 bg-red-50' : 'border-warm-200 hover:border-purple-300'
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
              <div className="bg-warm-100 rounded-xl p-4">
                <label htmlFor="crypto-amount-input" className="block text-sm font-medium text-warm-700 mb-2">
                  Amount (ETH)
                </label>
                <div className="relative">
                  <input
                    id="crypto-amount-input"
                    type="number"
                    step="0.001"
                    min={cryptoStatus?.minimumEth || '0.001'}
                    value={cryptoAmount}
                    onChange={(e) => handleCryptoAmountChange(e.target.value)}
                    placeholder="0.01"
                    className="w-full px-4 py-3 text-xl font-semibold bg-white border border-warm-200 rounded-xl
                               focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent
                               text-warm-900 placeholder-warm-400"
                  />
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 text-warm-500 font-medium">
                    ETH
                  </div>
                </div>
                <div className="flex justify-between items-center mt-2">
                  <p className="text-xs text-warm-500">
                    Minimum: {cryptoStatus?.minimumEth || '0.001'} ETH
                  </p>
                  {cryptoAmount && formatUsd(cryptoAmount) && (
                    <p className="text-sm font-medium text-purple-600">
                      ≈ {formatUsd(cryptoAmount)}
                    </p>
                  )}
                </div>
              </div>

              {/* Fee Breakdown */}
              {cryptoFees && (
                <div className="bg-warm-100 rounded-xl p-4">
                  <h3 className="text-sm font-medium text-warm-700 mb-3">Fee Breakdown</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-warm-600">Amount</span>
                      <div className="text-right">
                        <span className="font-medium text-warm-900">{cryptoFees.amountEth} ETH</span>
                        {formatUsd(cryptoFees.amountEth) && (
                          <span className="text-warm-500 text-xs ml-1">({formatUsd(cryptoFees.amountEth)})</span>
                        )}
                      </div>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-warm-600">Platform fee ({cryptoStatus?.feePercent || 2.5}%)</span>
                      <div className="text-right">
                        <span className="font-medium text-warm-900">{cryptoFees.feeEth} ETH</span>
                        {formatUsd(cryptoFees.feeEth) && (
                          <span className="text-warm-500 text-xs ml-1">({formatUsd(cryptoFees.feeEth)})</span>
                        )}
                      </div>
                    </div>
                    <div className="border-t border-warm-200 pt-2 flex justify-between items-center">
                      <span className="font-semibold text-warm-800">Total to send</span>
                      <div className="text-right">
                        <span className="font-bold text-purple-600">{cryptoFees.totalEth} ETH</span>
                        {formatUsd(cryptoFees.totalEth) && (
                          <span className="text-purple-400 text-sm ml-1">({formatUsd(cryptoFees.totalEth)})</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Send Button */}
              <button
                onClick={handleSendCrypto}
                disabled={!cryptoFees || isDepositing || parseFloat(cryptoAmount) < parseFloat(cryptoStatus?.minimumEth || '0.001')}
                className="w-full bg-purple-500 hover:bg-purple-600 text-white py-3 px-6 rounded-xl font-semibold
                           flex items-center justify-center gap-2 shadow-medium transition-all duration-200
                           active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed"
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
            </div>
          )}

          {/* Preview Mode */}
          {mode === 'preview' && (
            <>
              {error && (
                <div className="bg-red-100 rounded-xl p-4 mb-4">
                  <p className="text-red-800 text-sm">{error}</p>
                  <button onClick={clearError} className="text-red-600 text-xs mt-1">Dismiss</button>
                </div>
              )}

              {/* Preview based on file type */}
              {preview && (
                <div className="mb-4 rounded-2xl overflow-hidden bg-warm-100">
                  {fileType === 'video' && (
                    <div className="relative">
                      {thumbnail && !thumbnail.startsWith('data:image/svg') && !showVideoPlayer ? (
                        <>
                          {/* Clickable thumbnail - tap to play video */}
                          <button
                            type="button"
                            onClick={() => setShowVideoPlayer(true)}
                            className="w-full relative"
                          >
                            <img
                              src={thumbnail}
                              alt="Video preview - tap to play"
                              className="w-full max-h-64 object-contain"
                            />
                            {/* Video play overlay - center play button for clear tap target */}
                            <div className="absolute inset-0 flex items-center justify-center">
                              <div className="w-14 h-14 bg-black/60 rounded-full flex items-center justify-center shadow-lg">
                                <svg className="w-7 h-7 text-white ml-1" fill="currentColor" viewBox="0 0 20 20">
                                  <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                                </svg>
                              </div>
                            </div>
                          </button>
                          <p className="text-xs text-warm-500 text-center mt-2">Tap to play</p>
                        </>
                      ) : (
                        <video
                          src={preview}
                          controls
                          playsInline
                          autoPlay={showVideoPlayer}
                          className="w-full max-h-64 object-contain"
                          preload="auto"
                        />
                      )}
                    </div>
                  )}
                  {fileType === 'image' && (
                    <img
                      src={preview}
                      alt="Preview"
                      className="w-full max-h-64 object-contain"
                    />
                  )}
                  {fileType === 'audio' && (
                    <div className="p-6 flex flex-col items-center">
                      <audio
                        ref={audioPreviewRef}
                        src={preview}
                        onEnded={() => setIsPlayingAudio(false)}
                        className="hidden"
                      />
                      <button
                        onClick={toggleAudioPlayback}
                        className="w-16 h-16 bg-primary-500 hover:bg-primary-600 rounded-full flex items-center justify-center shadow-medium transition-all active:scale-95 mb-3"
                      >
                        {isPlayingAudio ? (
                          <Pause className="w-6 h-6 text-white" fill="white" />
                        ) : (
                          <Play className="w-6 h-6 text-white ml-1" fill="white" />
                        )}
                      </button>
                      <p className="text-sm text-warm-500">Tap to preview</p>
                    </div>
                  )}
                  {fileType === 'text' && (
                    <div className="p-4 max-h-64 overflow-y-auto">
                      <p className="text-warm-700 whitespace-pre-wrap text-sm">{preview}</p>
                    </div>
                  )}
                </div>
              )}

              {/* File Info */}
              {selectedFile && (
                <div className="bg-warm-100 rounded-xl p-4 mb-4">
                  <div className="flex items-center gap-3">
                    {getFileIcon()}
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-warm-900 truncate text-sm">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-warm-500">
                        {formatFileSize(selectedFile.size)} • {fileType}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="space-y-3">
                <button
                  onClick={handleUpload}
                  disabled={isLoading || isUploading}
                  className={`w-full text-white py-3 px-6 rounded-xl font-semibold flex items-center justify-center gap-2 shadow-medium transition-all duration-200 active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                    isGiverMode
                      ? 'bg-violet-500 hover:bg-violet-600 active:bg-violet-700 focus:ring-violet-400'
                      : 'bg-primary-500 hover:bg-primary-600 active:bg-primary-700 focus:ring-primary-400'
                  }`}
                >
                  {isLoading || isUploading ? (
                    <>
                      <LoadingSpinner size="sm" />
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
                  className="w-full bg-warm-100 hover:bg-warm-200 text-warm-700 py-3 px-6 rounded-xl font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2"
                >
                  Choose Different
                </button>
              </div>
            </>
          )}
        </div>

        {/* Hidden file inputs - SPLIT for proper iOS/Android native camera */}
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileInputChange}
          className="hidden"
          aria-label="Take or select a photo"
        />
        <input
          ref={bulkPhotoInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleBulkPhotoInputChange}
          className="hidden"
          aria-label="Choose photos from library"
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          capture="environment"
          onChange={handleFileInputChange}
          className="hidden"
          aria-label="Record or select a video"
        />
        {/* Upload input - any file type (iOS Safari has bugs with accept attribute, so we validate in JS) */}
        <input
          ref={genericFileInputRef}
          type="file"
          multiple
          onChange={handleGenericFileInputChange}
          className="hidden"
          aria-label="Select files to upload"
        />
      </div>

      {/* Animation styles */}
      <style>{`
        @keyframes slide-up {
          from {
            transform: translateY(100%);
            opacity: 0;
          }
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }
        .animate-slide-up {
          animation: slide-up 0.3s ease-out;
        }
        .active\\:scale-98:active {
          transform: scale(0.98);
        }
      `}</style>
    </div>,
    document.body
  )
}
