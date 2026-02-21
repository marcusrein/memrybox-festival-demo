import { useState, useEffect, memo, useMemo, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useAutoAnimate } from '@formkit/auto-animate/react'
import type { Screen, Memory, QRCodeAssociation, ShareRole, GalleryNarration } from '../types'
import { api } from '../services/api'
import { useAppStore } from '../services/store'
import { API_CONFIG } from '../config/constants'
import Layout from '../components/Layout'
import MediaViewerModal from '../components/MediaViewerModal'
import AddMemoryModal from '../components/AddMemoryModal'
import ShareModal from '../components/ShareModal'
import LockedModal from '../components/LockedModal'
import TestScanPromptModal from '../components/TestScanPromptModal'
import { formatBytes } from '../components/StorageUsageBar'
import WelcomeMessagePlayer from '../components/WelcomeMessagePlayer'
import WelcomeMessageRecorder from '../components/WelcomeMessageRecorder'
import CryptoClaimModal from '../components/CryptoClaimModal'
// Tag editing moved to HomeScreen bulk edit mode
import IndexingProgressModal from '../components/IndexingProgressModal'
import SlideshowModal from '../components/SlideshowModal'
import GalleryExperienceBanner from '../components/GalleryExperienceBanner'
import GalleryStatusBanner from '../components/GalleryStatusBanner'
import NarrationRecorder from '../components/NarrationRecorder'
import NarrationPreviewModal from '../components/NarrationPreviewModal'
import StepButton from '../components/StepButton'
import HeroModal from '../components/modals/HeroModal'
import { Clock, Unlock, ChevronDown, ChevronUp, ArrowUpDown, Pencil, MoreVertical, Trash2, HardDrive, Lock, Globe, Users, Check, Play, Sparkles, Mic, X, EyeOff, AlertCircle } from 'lucide-react'
import { Plus, Heart } from '@phosphor-icons/react'

interface MemoryGalleryScreenProps {
  qrId: string
  isNewlyCreated?: boolean
  isReregistered?: boolean  // After re-registration, force indexing state
  triggerType?: 'qr' | 'object'
  refresh?: boolean
  refreshTimestamp?: number
  openShareModal?: boolean  // Auto-open share modal (e.g., after verification)
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

// Filter and sort types
type FileTypeFilter = 'all' | 'image' | 'video' | 'audio' | 'text' | 'crypto'
type SortField = 'date' | 'name' | 'size' | 'type'
type SortOrder = 'asc' | 'desc'

// Helper to get memory display name
// Prefers displayName from backend, falls back to computing locally
// Strips .txt extension for text/note files (cleaner display)
function getMemoryDisplayName(memory: Memory): string {
  const name = memory.displayName || memory.name || memory.fileName || 'Unnamed'
  // Strip .txt extension for text files (notes)
  if (memory.fileType === 'text' && name.endsWith('.txt')) {
    return name.slice(0, -4)
  }
  return name
}

// localStorage key prefix for tracking newly ready boxes (matches HomeScreen)
const NEWLY_READY_KEY_PREFIX = 'newly_ready_'

// Helper to check if a box is newly ready (within 24-hour window after indexing completes)
function isBoxNewlyReady(qrId: string): boolean {
  const timestamp = localStorage.getItem(`${NEWLY_READY_KEY_PREFIX}${qrId}`)
  if (!timestamp) return false

  const readyTime = parseInt(timestamp, 10)
  if (isNaN(readyTime)) return false

  const oneDayMs = 24 * 60 * 60 * 1000
  return (Date.now() - readyTime) < oneDayMs
}

// Helper to get effective file type (detect .link files)
function getEffectiveFileType(memory: Memory): string {
  // Check if it's a .link file by extension
  const fileName = memory.fileName || memory.name || ''
  if (fileName.endsWith('.link')) {
    return 'link'
  }
  return memory.fileType
}

// Helper to parse link content from memory thumbnail (JSON)
function parseLinkContent(memory: Memory): { url: string; title?: string; description?: string } | null {
  try {
    if (!memory.thumbnail) return null
    const parsed = JSON.parse(memory.thumbnail)
    if (parsed.url) {
      return {
        url: parsed.url,
        title: parsed.title || undefined,
        description: parsed.description || undefined
      }
    }
    return null
  } catch {
    return null
  }
}

// Helper to get display name for link files (use title or URL)
function getLinkDisplayName(memory: Memory): string {
  const linkContent = parseLinkContent(memory)
  if (linkContent?.title) {
    return linkContent.title
  }
  if (linkContent?.url) {
    // Show domain for cleaner display
    try {
      const url = new URL(linkContent.url)
      return url.hostname.replace(/^www\./, '')
    } catch {
      return linkContent.url
    }
  }
  const displayName = memory.displayName || memory.name || memory.fileName || ''
  const cleanName = displayName.replace(/\.link$/, '').replace(/^link_\d+$/, '')
  return cleanName || 'Link'
}

// Helper to get link URL for display as subtitle
function getLinkUrl(memory: Memory): string | null {
  const linkContent = parseLinkContent(memory)
  if (linkContent?.url) {
    try {
      const url = new URL(linkContent.url)
      return url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/$/, '')
    } catch {
      return linkContent.url
    }
  }
  return null
}

// Helper to open link in new tab
function openLinkInNewTab(memory: Memory): boolean {
  const linkContent = parseLinkContent(memory)
  if (linkContent?.url) {
    window.open(linkContent.url, '_blank', 'noopener,noreferrer')
    return true
  }
  return false
}

// Helper to detect placeholder SVG thumbnails (server fallback when ffmpeg unavailable)
function isPlaceholderThumbnail(thumbnail: string | undefined): boolean {
  if (!thumbnail) return true
  // Server returns base64 SVG placeholder when ffmpeg isn't available
  return thumbnail.startsWith('data:image/svg+xml')
}

// Helper to get type icon and colors - defined before components that use it
const getTypeConfig = (fileType: string) => {
  switch (fileType) {
    case 'video':
      return {
        icon: (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
          </svg>
        ),
        bgColor: 'bg-red-100',
        iconColor: 'text-red-600',
        label: 'Video'
      }
    case 'audio':
      return {
        icon: (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217zM14.657 2.929a1 1 0 011.414 0A9.972 9.972 0 0119 10a9.972 9.972 0 01-2.929 7.071 1 1 0 01-1.414-1.414A7.971 7.971 0 0017 10c0-2.21-.894-4.208-2.343-5.657a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
        ),
        bgColor: 'bg-purple-100',
        iconColor: 'text-purple-600',
        label: 'Audio'
      }
    case 'text':
      return {
        icon: (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" />
          </svg>
        ),
        bgColor: 'bg-blue-100',
        iconColor: 'text-blue-600',
        label: 'Note'
      }
    case 'crypto':
      return {
        icon: (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.736 6.979C9.208 6.193 9.696 6 10 6c.304 0 .792.193 1.264.979a1 1 0 001.715-1.029C12.279 4.784 11.232 4 10 4s-2.279.784-2.979 1.95c-.285.475-.507 1-.67 1.55H6a1 1 0 000 2h.013a9.358 9.358 0 000 1H6a1 1 0 100 2h.351c.163.55.385 1.075.67 1.55C7.721 15.216 8.768 16 10 16s2.279-.784 2.979-1.95a1 1 0 10-1.715-1.029c-.472.786-.96.979-1.264.979-.304 0-.792-.193-1.264-.979a4.265 4.265 0 01-.264-.521H10a1 1 0 100-2H8.017a7.36 7.36 0 010-1H10a1 1 0 100-2H8.472a4.265 4.265 0 01.264-.521z" />
          </svg>
        ),
        bgColor: 'bg-amber-100',
        iconColor: 'text-amber-600',
        label: 'Crypto'
      }
    case 'link':
      return {
        icon: (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M12.586 4.586a2 2 0 112.828 2.828l-3 3a2 2 0 01-2.828 0 1 1 0 00-1.414 1.414 4 4 0 005.656 0l3-3a4 4 0 00-5.656-5.656l-1.5 1.5a1 1 0 101.414 1.414l1.5-1.5zm-5 5a2 2 0 012.828 0 1 1 0 101.414-1.414 4 4 0 00-5.656 0l-3 3a4 4 0 105.656 5.656l1.5-1.5a1 1 0 10-1.414-1.414l-1.5 1.5a2 2 0 11-2.828-2.828l3-3z" clipRule="evenodd" />
          </svg>
        ),
        bgColor: 'bg-cyan-100',
        iconColor: 'text-cyan-600',
        label: 'Link'
      }
    case 'document':
      return {
        icon: (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clipRule="evenodd" />
          </svg>
        ),
        bgColor: 'bg-red-100',
        iconColor: 'text-red-600',
        label: 'Document'
      }
    case 'file':
      return {
        icon: (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" />
          </svg>
        ),
        bgColor: 'bg-stone-100',
        iconColor: 'text-stone-600',
        label: 'File'
      }
    default: // image
      return {
        icon: (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm12 12H4l4-8 3 6 2-4 3 6z" clipRule="evenodd" />
          </svg>
        ),
        bgColor: 'bg-primary-100',
        iconColor: 'text-primary-600',
        label: 'Photo'
      }
  }
}

// Check if a memory was uploaded within the last 30 seconds (shows "New" badge)
// Handle both Date objects and ISO strings (API returns strings from JSON)
const isRecentlyUploaded = (uploadedAt: Date | string): boolean => {
  const uploadTime = uploadedAt instanceof Date
    ? uploadedAt.getTime()
    : new Date(uploadedAt).getTime()
  const now = Date.now()
  return now - uploadTime < 30000 // 30 seconds
}

// Memoized memory card for grid view to prevent unnecessary re-renders
interface MemoryCardProps {
  memory: Memory
  onClick: () => void
  isSelectionMode?: boolean
  isSelected?: boolean
  canEdit?: boolean
  onRename?: (memory: Memory) => void
  onDelete?: (memory: Memory) => void
  showUploader?: boolean  // Show who uploaded (only for collaborative MemryBoxes)
  hideTitle?: boolean  // Hide title in arrange mode
}

const MemoryGridCard = memo(({ memory, onClick, isSelectionMode = false, isSelected = false, canEdit = false, onRename, onDelete }: MemoryCardProps) => {
  const [showDropdown, setShowDropdown] = useState(false)
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0 })
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const effectiveType = getEffectiveFileType(memory)
  const typeConfig = getTypeConfig(effectiveType)
  // Only show thumbnail if it's a real image (not a placeholder SVG)
  const hasVisualThumbnail = memory.thumbnail &&
    !isPlaceholderThumbnail(memory.thumbnail) &&
    (effectiveType === 'image' || effectiveType === 'video')
  const isNew = isRecentlyUploaded(memory.uploadedAt)

  return (
    <div
      className={`aspect-square bg-warm-50 rounded-2xl overflow-hidden shadow-soft border border-warm-200/50 cursor-pointer transition-all duration-200 active:scale-95 w-full ${
        isSelected ? 'ring-2 ring-primary-500' : ''
      }`}
      onClick={onClick}
    >
      <div className="relative h-full">
        {hasVisualThumbnail ? (
          <img
            src={memory.thumbnail}
            alt={getMemoryDisplayName(memory)}
            loading="lazy"
            className="w-full h-full object-cover"
            style={{ imageOrientation: 'from-image' }}
          />
        ) : memory.fileType === 'crypto' && memory.cryptoGift ? (
          /* Crypto gift display with ETH amount */
          <div className="w-full h-full bg-gradient-to-br from-amber-100 via-orange-100 to-yellow-100 flex flex-col items-center justify-center p-2">
            <div className="text-amber-600 mb-1">
              <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 20 20">
                <path d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.736 6.979C9.208 6.193 9.696 6 10 6c.304 0 .792.193 1.264.979a1 1 0 001.715-1.029C12.279 4.784 11.232 4 10 4s-2.279.784-2.979 1.95c-.285.475-.507 1-.67 1.55H6a1 1 0 000 2h.013a9.358 9.358 0 000 1H6a1 1 0 100 2h.351c.163.55.385 1.075.67 1.55C7.721 15.216 8.768 16 10 16s2.279-.784 2.979-1.95a1 1 0 10-1.715-1.029c-.472.786-.96.979-1.264.979-.304 0-.792-.193-1.264-.979a4.265 4.265 0 01-.264-.521H10a1 1 0 100-2H8.017a7.36 7.36 0 010-1H10a1 1 0 100-2H8.472a4.265 4.265 0 01.264-.521z" />
              </svg>
            </div>
            <div className="text-lg font-bold text-gray-800">{memory.cryptoGift.amountEth}</div>
            <div className="text-xs text-amber-700 font-medium">ETH</div>
            {/* Status indicator */}
            <div className={`mt-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${
              memory.cryptoGift.status === 'claimed' ? 'bg-green-200 text-green-700' :
              memory.cryptoGift.isExpired ? 'bg-gray-200 text-gray-600' :
              'bg-amber-200 text-amber-700'
            }`}>
              {memory.cryptoGift.status === 'claimed' ? 'Claimed' :
               memory.cryptoGift.isExpired ? 'Expired' : 'Available'}
            </div>
          </div>
        ) : (
          /* Icon-based thumbnail for audio/text */
          <div className={`w-full h-full ${typeConfig.bgColor} flex items-center justify-center`}>
            <div className={`${typeConfig.iconColor} scale-150`}>
              {typeConfig.icon}
            </div>
          </div>
        )}

        {/* Selection checkbox */}
        {isSelectionMode && (
          <div className="absolute top-2 left-2 z-10">
            <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
              isSelected
                ? 'bg-primary-600 border-primary-600'
                : 'bg-warm-50/90 border-warm-300'
            }`}>
              {isSelected && (
                <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </div>
          </div>
        )}

        {/* Video play button overlay - small corner badge */}
        {memory.fileType === 'video' && (
          <div className="absolute bottom-2 right-2">
            <div className="w-6 h-6 bg-black/60 rounded-full flex items-center justify-center shadow-sm">
              <svg className="w-3 h-3 text-white ml-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
              </svg>
            </div>
          </div>
        )}

        {/* Type badge - top right */}
        <div className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-xs font-medium ${typeConfig.bgColor} ${typeConfig.iconColor}`}>
          {typeConfig.label}
        </div>

        {/* 3-dot menu - top left (when not in selection mode) */}
        {canEdit && !isSelectionMode && (onRename || onDelete) && (
          <div className="absolute top-2 left-2 z-10">
            <button
              ref={menuButtonRef}
              onClick={(e) => {
                e.stopPropagation()
                if (showDropdown) {
                  setShowDropdown(false)
                } else {
                  if (menuButtonRef.current) {
                    const rect = menuButtonRef.current.getBoundingClientRect()
                    setDropdownPosition({
                      top: rect.bottom + 4,
                      left: rect.left
                    })
                  }
                  setShowDropdown(true)
                }
              }}
              className="w-7 h-7 rounded-full bg-black/40 backdrop-blur-sm text-white/90 hover:bg-black/60 flex items-center justify-center transition-colors"
              aria-label="More options"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {showDropdown && createPortal(
              <div
                className="fixed inset-0 z-[9999] bg-black/5"
                onClick={() => setShowDropdown(false)}
              >
                <div
                  className="fixed w-36 bg-white rounded-xl shadow-lg border border-warm-200 py-1"
                  style={{ top: dropdownPosition.top, left: dropdownPosition.left }}
                  onClick={(e) => e.stopPropagation()}
                >
                  {onRename && (
                    <button
                      onClick={() => {
                        setShowDropdown(false)
                        onRename(memory)
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm text-warm-600 hover:bg-warm-50 transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                      Rename
                    </button>
                  )}
                  {onDelete && (
                    <button
                      onClick={() => {
                        setShowDropdown(false)
                        onDelete(memory)
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </button>
                  )}
                </div>
              </div>,
              document.body
            )}
          </div>
        )}

        {/* Date footer */}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-2 flex items-center justify-between">
          <span className="text-xs text-white font-medium">
            {new Date(memory.uploadedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </span>
          <div className="flex items-center gap-1.5">
            {/* Comment count badge - only show when > 0 */}
            {(memory.commentCount ?? 0) > 0 && (
              <span className="flex items-center gap-0.5 px-1.5 py-0.5 bg-white/90 text-purple-600 text-[10px] font-bold rounded">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10c0 3.866-3.582 7-8 7a8.841 8.841 0 01-4.083-.98L2 17l1.338-3.123C2.493 12.767 2 11.434 2 10c0-3.866 3.582-7 8-7s8 3.134 8 7zM7 9H5v2h2V9zm8 0h-2v2h2V9zM9 9h2v2H9V9z" clipRule="evenodd" />
                </svg>
                {memory.commentCount}
              </span>
            )}
            {isNew && (
              <span className="px-1.5 py-0.5 bg-green-500 text-white text-[10px] font-bold rounded animate-pulse-soft">
                New
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}, (prev, next) =>
  prev.memory.id === next.memory.id &&
  prev.memory.name === next.memory.name &&
  prev.memory.displayName === next.memory.displayName &&
  prev.memory.commentCount === next.memory.commentCount &&
  prev.memory.cryptoGift?.status === next.memory.cryptoGift?.status &&
  prev.memory.audioAttachment?.storageId === next.memory.audioAttachment?.storageId &&
  prev.isSelectionMode === next.isSelectionMode &&
  prev.isSelected === next.isSelected &&
  prev.canEdit === next.canEdit
);

// Memoized memory card for list view
const MemoryListCard = memo(({ memory, onClick, isSelectionMode = false, isSelected = false, canEdit = false, onRename, onDelete, showUploader = false, hideTitle = false }: MemoryCardProps) => {
  const [showDropdown, setShowDropdown] = useState(false)
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, right: 0 })
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const effectiveType = getEffectiveFileType(memory)
  const typeConfig = getTypeConfig(effectiveType)
  // Only show thumbnail if it's a real image (not a placeholder SVG)
  const hasVisualThumbnail = memory.thumbnail &&
    !isPlaceholderThumbnail(memory.thumbnail) &&
    (effectiveType === 'image' || effectiveType === 'video')
  const isNew = isRecentlyUploaded(memory.uploadedAt)

  return (
    <div
      className={`relative bg-warm-50 rounded-2xl shadow-soft border border-warm-200/50 transition-all duration-200 w-full cursor-pointer active:scale-[0.98] ${
        isSelected ? 'ring-2 ring-primary-500 bg-primary-50/50' : ''
      }`}
      onClick={onClick}
    >
      <div className="flex items-center p-3 gap-3">
        {/* Selection checkbox */}
        {isSelectionMode && (
          <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
            isSelected
              ? 'bg-primary-600 border-primary-600'
              : 'bg-warm-50 border-warm-300'
          }`}>
            {isSelected && (
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
              </svg>
            )}
          </div>
        )}

        {/* Thumbnail - consistent 56x56 square */}
        <div className="relative w-14 h-14 rounded-xl overflow-hidden flex-shrink-0">
          {hasVisualThumbnail ? (
            <>
              <img
                src={memory.thumbnail}
                alt={memory.fileName}
                loading="lazy"
                className="w-full h-full object-cover"
                style={{ imageOrientation: 'from-image' }}
              />
              {/* Video play overlay - small corner badge */}
              {memory.fileType === 'video' && (
                <div className="absolute bottom-1 right-1">
                  <div className="w-5 h-5 bg-black/60 rounded-full flex items-center justify-center shadow-sm">
                    <svg className="w-2.5 h-2.5 text-white ml-0.5" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                    </svg>
                  </div>
                </div>
              )}
            </>
          ) : memory.fileType === 'crypto' && memory.cryptoGift ? (
            /* Crypto gift thumbnail */
            <div className="w-full h-full bg-gradient-to-br from-amber-100 to-orange-100 flex flex-col items-center justify-center">
              <svg className="w-5 h-5 text-amber-600" fill="currentColor" viewBox="0 0 20 20">
                <path d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.736 6.979C9.208 6.193 9.696 6 10 6c.304 0 .792.193 1.264.979a1 1 0 001.715-1.029C12.279 4.784 11.232 4 10 4s-2.279.784-2.979 1.95c-.285.475-.507 1-.67 1.55H6a1 1 0 000 2h.013a9.358 9.358 0 000 1H6a1 1 0 100 2h.351c.163.55.385 1.075.67 1.55C7.721 15.216 8.768 16 10 16s2.279-.784 2.979-1.95a1 1 0 10-1.715-1.029c-.472.786-.96.979-1.264.979-.304 0-.792-.193-1.264-.979a4.265 4.265 0 01-.264-.521H10a1 1 0 100-2H8.017a7.36 7.36 0 010-1H10a1 1 0 100-2H8.472a4.265 4.265 0 01.264-.521z" />
              </svg>
              <span className="text-[10px] font-bold text-amber-700">{memory.cryptoGift.amountEth}</span>
            </div>
          ) : (
            /* Icon-based thumbnail for audio/text */
            <div className={`w-full h-full ${typeConfig.bgColor} flex items-center justify-center`}>
              <div className={typeConfig.iconColor}>
                {typeConfig.icon}
              </div>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            {!hideTitle && (
              <h3 className="font-medium text-warm-800 text-sm truncate flex-1">
                {effectiveType === 'crypto' && memory.cryptoGift
                  ? `${memory.cryptoGift.amountEth} ETH`
                  : effectiveType === 'link'
                    ? getLinkDisplayName(memory)
                    : getMemoryDisplayName(memory)}
              </h3>
            )}
            {/* Crypto status badge */}
            {effectiveType === 'crypto' && memory.cryptoGift && (
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                memory.cryptoGift.status === 'claimed' ? 'bg-green-100 text-green-700' :
                memory.cryptoGift.isExpired ? 'bg-gray-100 text-gray-600' :
                'bg-amber-100 text-amber-700'
              }`}>
                {memory.cryptoGift.status === 'claimed' ? 'Claimed' :
                 memory.cryptoGift.isExpired ? 'Expired' : 'Available'}
              </span>
            )}
            {/* Comment count badge - only show when > 0 */}
            {(memory.commentCount ?? 0) > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-600 flex items-center gap-1">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10c0 3.866-3.582 7-8 7a8.841 8.841 0 01-4.083-.98L2 17l1.338-3.123C2.493 12.767 2 11.434 2 10c0-3.866 3.582-7 8-7s8 3.134 8 7zM7 9H5v2h2V9zm8 0h-2v2h2V9zM9 9h2v2H9V9z" clipRule="evenodd" />
                </svg>
                {memory.commentCount}
              </span>
            )}
            {/* Audio attachment badge */}
            {memory.audioAttachment && (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-600 flex items-center gap-1">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217z" clipRule="evenodd" />
                </svg>
                Voice
              </span>
            )}
            {/* Type badge - hide for crypto since we have special badge */}
            {effectiveType !== 'crypto' && (
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${typeConfig.bgColor} ${typeConfig.iconColor}`}>
                {typeConfig.label}
              </span>
            )}
          </div>
          {/* Link URL subtext */}
          {effectiveType === 'link' && parseLinkContent(memory)?.title && (
            <p className="text-xs text-cyan-600 truncate mb-0.5">
              {getLinkUrl(memory)}
            </p>
          )}
          <div className="flex items-center gap-2">
            <p className="text-xs text-warm-500">
              {new Date(memory.uploadedAt).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: new Date(memory.uploadedAt).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
              })}
              {showUploader && (memory.uploaderName || memory.uploaderEmail) && ` · ${memory.uploaderName || memory.uploaderEmail}`}
            </p>
            {isNew && (
              <span className="px-1.5 py-0.5 bg-green-500 text-white text-[10px] font-bold rounded animate-pulse-soft">
                New
              </span>
            )}
          </div>
        </div>

        {/* Right side: 3-dot menu or chevron */}
        {canEdit && !isSelectionMode && (onRename || onDelete) ? (
          <div className="relative flex-shrink-0">
            <button
              ref={menuButtonRef}
              onClick={(e) => {
                e.stopPropagation()
                if (showDropdown) {
                  setShowDropdown(false)
                } else {
                  if (menuButtonRef.current) {
                    const rect = menuButtonRef.current.getBoundingClientRect()
                    setDropdownPosition({
                      top: rect.bottom + 4,
                      right: window.innerWidth - rect.right
                    })
                  }
                  setShowDropdown(true)
                }
              }}
              className="p-1.5 rounded-full hover:bg-warm-200 text-warm-400 hover:text-warm-600 transition-colors"
              aria-label="More options"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {showDropdown && createPortal(
              <div
                className="fixed inset-0 z-[9999] bg-black/5"
                onClick={() => setShowDropdown(false)}
              >
                <div
                  className="fixed w-36 bg-white rounded-xl shadow-lg border border-warm-200 py-1"
                  style={{ top: dropdownPosition.top, right: dropdownPosition.right }}
                  onClick={(e) => e.stopPropagation()}
                >
                  {onRename && (
                    <button
                      onClick={() => {
                        setShowDropdown(false)
                        onRename(memory)
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm text-warm-600 hover:bg-warm-50 transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                      Rename
                    </button>
                  )}
                  {onDelete && (
                    <button
                      onClick={() => {
                        setShowDropdown(false)
                        onDelete(memory)
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </button>
                  )}
                </div>
              </div>,
              document.body
            )}
          </div>
        ) : (
          <svg className="w-5 h-5 text-warm-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        )}
      </div>
    </div>
  )
}, (prev, next) =>
  prev.memory.id === next.memory.id &&
  prev.memory.name === next.memory.name &&
  prev.memory.displayName === next.memory.displayName &&
  prev.memory.commentCount === next.memory.commentCount &&
  prev.memory.cryptoGift?.status === next.memory.cryptoGift?.status &&
  prev.memory.audioAttachment?.storageId === next.memory.audioAttachment?.storageId &&
  prev.isSelectionMode === next.isSelectionMode &&
  prev.isSelected === next.isSelected &&
  prev.canEdit === next.canEdit
);

export default function MemoryGalleryScreen({ qrId, isNewlyCreated = false, isReregistered = false, triggerType, refresh = false, refreshTimestamp, openShareModal = false, onNavigate }: MemoryGalleryScreenProps) {
  // Get cached data from store for instant display
  const cachedAssociation = useAppStore(state => state.getQRAssociation(qrId))
  const cachedMemories = useAppStore(state => state.getMemories(qrId))

  // Initialize from cache if available - prevents loading spinner on revisit
  const [association, setAssociation] = useState<QRCodeAssociation | null>(cachedAssociation || null)
  const [memories, setMemories] = useState<Memory[]>(cachedMemories)
  const [isLoading, setIsLoading] = useState(!cachedAssociation) // Only show loading if no cache
  const [error, setError] = useState<string | null>(null)
  const [selectedMemory, setSelectedMemory] = useState<Memory | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [showOptionsMenu, setShowOptionsMenu] = useState(false)
  const [showMediaViewer, setShowMediaViewer] = useState(false)

  // MemryBox rename/delete states
  const [showRenameModal, setShowRenameModal] = useState(false)
  const [newMemryBoxName, setNewMemryBoxName] = useState('')
  const [isRenaming, setIsRenaming] = useState(false)
  const [showDeleteMemryBoxConfirm, setShowDeleteMemryBoxConfirm] = useState(false)
  const [isDeletingMemryBox, setIsDeletingMemryBox] = useState(false)

  // Individual memory rename/delete states
  const [showMemoryRenameModal, setShowMemoryRenameModal] = useState(false)
  const [memoryToRename, setMemoryToRename] = useState<Memory | null>(null)
  const [newMemoryName, setNewMemoryName] = useState('')
  const [isRenamingMemory, setIsRenamingMemory] = useState(false)
  const [showSingleMemoryDeleteConfirm, setShowSingleMemoryDeleteConfirm] = useState(false)
  const [memoryToDelete, setMemoryToDelete] = useState<Memory | null>(null)
  const [isDeletingSingleMemory, setIsDeletingSingleMemory] = useState(false)

  const [viewerInitialIndex, setViewerInitialIndex] = useState(0)
  const [viewMode, _setViewMode] = useState<'grid' | 'list'>('list')
  const [lastDataHash, setLastDataHash] = useState<string>('')
  const [showAddMemoryModal, setShowAddMemoryModal] = useState(false)
  const [showShareModal, setShowShareModal] = useState(false)
  const [showIndexingModal, setShowIndexingModal] = useState(false)
  // const [emptyStatePromptIndex, setEmptyStatePromptIndex] = useState(0) // Unused - was for carousel banners
  // const [showUploadBanner, setShowUploadBanner] = useState(true) // Unused - was for carousel banners
  const [userRole, setUserRole] = useState<ShareRole>('owner')
  const [isSharedAccess, setIsSharedAccess] = useState(false)
  const [shareCount, setShareCount] = useState(0)
  const [hasMultipleEditors, setHasMultipleEditors] = useState(false)

  // Lock state: show locked modal when 403 MEMRYBOX_LOCKED
  const [showLockedModal, setShowLockedModal] = useState(false)
  const [lockedBoxInfo, setLockedBoxInfo] = useState<{
    objectName?: string
    objectPhoto?: string
  } | null>(null)

  // Test scan prompt state: shown when sharing unverified object-triggered MemryBox
  const [showTestScanPrompt, setShowTestScanPrompt] = useState(false)

  // Crypto claim modal state
  const [showCryptoClaimModal, setShowCryptoClaimModal] = useState(false)
  const [selectedCryptoMemory, setSelectedCryptoMemory] = useState<Memory | null>(null)

  // Tag management moved to HomeScreen bulk edit mode

  // File management: Filter, Sort, Selection (commented out for Gallery redesign - reserved for future restoration)
  const [filterType, setFilterType] = useState<FileTypeFilter>('all')
  const [sortBy, _setSortBy] = useState<SortField>('date')
  const [sortOrder, _setSortOrder] = useState<SortOrder>('desc')
  const [_showFilterDropdown, _setShowFilterDropdown] = useState(false)
  const [_showSortDropdown, _setShowSortDropdown] = useState(false)
  const [isSelectionMode, setIsSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false)

  // Arrange mode state (for slideshow feature in Gallery mode)
  const [isArrangeMode, setIsArrangeMode] = useState(false)
  const [arrangedMemories, setArrangedMemories] = useState<Memory[]>([])
  const [_isSavingOrder, setIsSavingOrder] = useState(false) // Unused but tracked for future toast notifications
  const [arrangeComplete, setArrangeComplete] = useState(false) // Track if Step 1 complete for 3-step workflow
  const [reviewComplete, setReviewComplete] = useState(false) // Track if Step 3 complete (must review before publishing)

  // Dismissible info banners
  const [dismissedBanners, setDismissedBanners] = useState<{
    arrange?: boolean
    narrate?: boolean
    review?: boolean
  }>({})

  // Success/Error modal (replaces browser alerts)
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const [showErrorModal, setShowErrorModal] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  // Record mode state (inline recording)
  const [isRecordMode, setIsRecordMode] = useState(false)
  const [inlineRecordingState, setInlineRecordingState] = useState<'idle' | 'recording' | 'paused'>('idle')
  const [recordingDuration, setRecordingDuration] = useState(0)
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0)
  const [navigationTimeline, setNavigationTimeline] = useState<Array<{ timestamp: number; slideIndex: number }>>([])
  const [isSavingRecording, setIsSavingRecording] = useState(false)
  const recordingStartTimeRef = useRef<number>(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null)

  // Preview modal state (shown after narration saves)
  const [showPreviewModal, setShowPreviewModal] = useState(false)
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false)
  const [previewSlideIndex, setPreviewSlideIndex] = useState(0)
  const narrationAudioPreviewRef = useRef<HTMLAudioElement | null>(null)

  // Slideshow state
  const [showSlideshow, setShowSlideshow] = useState(false)

  // Narration state (Gallery mode only)
  const [narrationData, setNarrationData] = useState<GalleryNarration | null>(null)
  const [narrationAudioUrl, setNarrationAudioUrl] = useState<string | null>(null)
  const [showNarrationRecorder, setShowNarrationRecorder] = useState(false)
  const [showNarrationPreview, setShowNarrationPreview] = useState(false)
  const [recordedNarration, setRecordedNarration] = useState<{
    audioFile: File
    duration: number
    navigationTimeline: Array<{ timestamp: number; slideIndex: number }>
  } | null>(null)
  const [_isUploadingNarration, setIsUploadingNarration] = useState(false)

  // Gallery experience banner state (banner removed from UI)
  // const [showGalleryBanner, setShowGalleryBanner] = useState(true)
  const [showGalleryTooltip, setShowGalleryTooltip] = useState(false)

  // Unlock status for access badge
  const [unlockRemainingMs, setUnlockRemainingMs] = useState<number | null>(null)
  const [unlockExpiresAt, setUnlockExpiresAt] = useState<string | null>(null)

  // Welcome modal for new MemryBoxes
  const [showWelcomeModal, setShowWelcomeModal] = useState(false)
  const [_hideWelcomePreference, setHideWelcomePreference] = useState<boolean | null>(null) // null = not loaded yet

  // Storage quota state (Dec 2025)
  const [storageUsage, setStorageUsage] = useState<{
    used: number
    quota: number
    available: number
    percentUsed: number
  } | null>(null)
  const [dontShowWelcomeAgain, _setDontShowWelcomeAgain] = useState(false)
  const [showWelcomeRecorder, setShowWelcomeRecorder] = useState(false)

  // Gallery snapshot publishing state
  const [showUnpublishConfirm, setShowUnpublishConfirm] = useState(false)
  const [isUnpublishing, setIsUnpublishing] = useState(false)
  const [isEnteringEditMode, setIsEnteringEditMode] = useState(false)
  const [isEditingPublishedGallery, setIsEditingPublishedGallery] = useState(false)
  const [showPublishedPreview, setShowPublishedPreview] = useState(false) // Preview what explorers see
  const [showCancelEditConfirm, setShowCancelEditConfirm] = useState(false) // Confirm before exiting edit mode

  // AutoAnimate refs for smooth list transitions
  const [gridParent] = useAutoAnimate()
  const [listParent] = useAutoAnimate()
  const [_filterDropdownParent] = useAutoAnimate()
  const [_sortDropdownParent] = useAutoAnimate()

  const { setCurrentQRId, getQRAssociation, addQRAssociation, updateQRAssociation, removeQRAssociation, isLoading: globalIsLoading, user, isGiverMode, uploadCompletedMemory, clearUploadCompletedMemory, setMemories: setMemoriesInStore } = useAppStore()

  // Refs to prevent multiple calls and WebSocket leaks
  const hasFetchedUnlockStatus = useRef(false)
  const hasFetchedPreferences = useRef(false)
  const hasFetchedMemories = useRef(cachedMemories.length > 0) // Already have cached data
  const wsRef = useRef<WebSocket | null>(null)
  const lastOptimisticUpdateRef = useRef<number>(0) // Timestamp to debounce WebSocket refresh
  const hasAutoOpenedShareModal = useRef(false) // Track if we've auto-opened share modal
  const scrollContainerRef = useRef<HTMLDivElement>(null) // For scroll-to-top on new MemryBox

  // Helper function to format expiry time as absolute time
  // Shows "Tomorrow at 3:45 PM" or "Today at 3:45 PM"
  const formatExpiryTime = useCallback((expiresAtStr: string): string => {
    const expiry = new Date(expiresAtStr)
    const now = new Date()
    const tomorrow = new Date(now)
    tomorrow.setDate(tomorrow.getDate() + 1)

    const timeStr = expiry.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    })

    if (expiry.toDateString() === tomorrow.toDateString()) {
      return `Tomorrow at ${timeStr}`
    }

    if (expiry.toDateString() === now.toDateString()) {
      return `Today at ${timeStr}`
    }

    const dateStr = expiry.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    })
    return `${dateStr} at ${timeStr}`
  }, [])

  // Fetch unlock status - use same API as HomeScreen for consistency
  const fetchUnlockStatus = useCallback(async () => {
    try {
      // Use getUnlockedBoxes like HomeScreen does, then find this box
      const result = await api.getUnlockedBoxes()
      if (result.success && result.data) {
        const thisBox = result.data.find(box => box.qrId === qrId)
        if (thisBox && thisBox.remainingMs && thisBox.remainingMs > 0) {
          setUnlockRemainingMs(thisBox.remainingMs)
          setUnlockExpiresAt(thisBox.expiresAt || null)
        } else {
          setUnlockRemainingMs(null)
          setUnlockExpiresAt(null)
        }
      } else {
        setUnlockRemainingMs(null)
        setUnlockExpiresAt(null)
      }
    } catch (err) {
      console.error('Failed to fetch unlock status:', err)
    }
  }, [qrId])

  // Fetch unlock status on mount and set up timer refresh
  useEffect(() => {
    // Reset ref when qrId changes to ensure fetch happens for each MemryBox
    hasFetchedUnlockStatus.current = false
    // Note: "Ready" badge auto-expires after 24 hours (no manual clear needed)
  }, [qrId])

  useEffect(() => {
    // Only start interval once per qrId - set IMMEDIATELY to prevent race condition
    if (hasFetchedUnlockStatus.current) return
    hasFetchedUnlockStatus.current = true

    fetchUnlockStatus()
    // Refresh every 60 seconds to update countdown (only when tab is visible)
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchUnlockStatus()
      }
    }, 60000)
    return () => clearInterval(interval)
  }, [qrId]) // Remove fetchUnlockStatus from deps - use qrId as stable dependency

  // Auto-enter arrange mode for gallery MemryBoxes on load
  useEffect(() => {
    // Only auto-enter if: eligible for gallery, in giver mode, and not already in a mode
    // AND not in the middle of advancing to narrate mode
    if (
      memories.length >= 1 &&  // Enter arrange mode with 1+ memories (includes newly created Gallery boxes)
      isGiverMode &&
      association?.visibilityMode === 'public' &&
      !isArrangeMode &&
      !isRecordMode
    ) {
      setIsArrangeMode(true)
      setArrangedMemories([...memories])
      setArrangeComplete(false) // Reset completion flag when auto-entering arrange mode
    }
  }, [memories.length, isGiverMode, association?.visibilityMode, isArrangeMode, isRecordMode, memories])

  // RESERVED FOR FUTURE RESTORATION: Type counts and permission helpers
  // Uncomment when restoring advanced filter/sort controls
  /*
  const typeCounts = useMemo(() => ({
    all: memories.length,
    image: memories.filter(m => m.fileType === 'image').length,
    video: memories.filter(m => m.fileType === 'video').length,
    audio: memories.filter(m => m.fileType === 'audio').length,
    text: memories.filter(m => m.fileType === 'text').length,
    crypto: memories.filter(m => m.fileType === 'crypto').length,
  }), [memories])

  const canArrangeMemories = userRole === 'owner'
    && association?.visibilityMode === 'public'
    && memories.length > 1

  const canShowSlideshow = association?.visibilityMode === 'public' && memories.length > 0

  const canRecordNarration = userRole === 'owner'
    && isGiverMode
    && association?.visibilityMode === 'public'
    && memories.length > 0
    && !isArrangeMode
  */

  // Show Gallery experience banner for Gallery owners in Create mode
  const shouldShowGalleryBanner = false // Disabled - banner removed from UI

  // 3-Step Workflow State Helpers (Gallery mode only)
  type StepState = 'locked' | 'ready' | 'active' | 'complete'

  // Gallery status computed from MemryBox data
  const galleryStatus = (association?.galleryStatus as 'none' | 'draft' | 'published' | 'unpublished') || 'none'
  const isGalleryPublished = galleryStatus === 'published' && narrationData?.isPublished
  const isGalleryLocked = isGalleryPublished && !isEditingPublishedGallery

  const getArrangeState = (): StepState => {
    // Lock tabs when Gallery is published and not in edit mode
    if (isGalleryLocked) return 'locked'
    if (isArrangeMode) return 'active'
    if (memories.length === 0) return 'locked'
    // Show complete if arranged (even if narration exists - can still re-arrange)
    return arrangeComplete || narrationData ? 'complete' : 'ready'
  }

  const getRecordState = (): StepState => {
    // Lock tabs when Gallery is published and not in edit mode
    if (isGalleryLocked) return 'locked'
    if (narrationData) return 'complete' // Complete, clickable for re-recording
    // Ready only if arrangement has been saved
    return arrangeComplete ? 'ready' : 'locked'
  }

  const handleArrangeClick = () => {
    // If already in arrange mode, do nothing (stay in the tab)
    if (isArrangeMode) {
      return
    }

    // Exit record mode if active
    if (isRecordMode) {
      handleCancelInlineRecording()
    }

    // Enter arrange mode
    setIsArrangeMode(true)
    setArrangedMemories([...displayedMemories])
    // Don't reset arrangeComplete - allow free navigation between tabs once saved
  }

  // Inline recording controls
  const startInlineRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })

      // Detect supported audio format (iOS needs audio/mp4)
      let mimeType = 'audio/webm'
      let fileExtension = 'webm'

      if (MediaRecorder.isTypeSupported('audio/mp4')) {
        mimeType = 'audio/mp4'
        fileExtension = 'mp4'
        console.log('🎙️ [InlineRecording] Using audio/mp4 (iOS compatible)')
      } else if (MediaRecorder.isTypeSupported('audio/webm')) {
        mimeType = 'audio/webm'
        fileExtension = 'webm'
        console.log('🎙️ [InlineRecording] Using audio/webm')
      }

      const mediaRecorder = new MediaRecorder(stream, { mimeType })
      mediaRecorderRef.current = mediaRecorder
      audioChunksRef.current = []

      // Store format for later use in stopRecording
      ;(mediaRecorder as any)._recordingFormat = { mimeType, fileExtension }

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      mediaRecorder.start()
      recordingStartTimeRef.current = Date.now()
      setInlineRecordingState('recording')

      // Add initial timeline entry for first slide
      setNavigationTimeline([{ timestamp: 0, slideIndex: 0 }])

      // Start timer
      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration(Math.floor((Date.now() - recordingStartTimeRef.current) / 1000))
      }, 1000)

      console.log('🎙️ [InlineRecording] Recording started')
    } catch (error) {
      console.error('❌ [InlineRecording] Failed to start recording:', error)
      setErrorMessage('Failed to access microphone. Please grant microphone permission and try again.')
      setShowErrorModal(true)
    }
  }

  // Pause and resume functions removed - simplified to Record/Stop only

  const stopInlineRecording = () => {
    return new Promise<File>((resolve, reject) => {
      if (!mediaRecorderRef.current) {
        reject(new Error('No active recording'))
        return
      }

      const mediaRecorder = mediaRecorderRef.current

      mediaRecorder.onstop = () => {
        // Use the format that was detected during recording
        const format = (mediaRecorder as any)._recordingFormat || { mimeType: 'audio/webm', fileExtension: 'webm' }

        const audioBlob = new Blob(audioChunksRef.current, { type: format.mimeType })
        const audioFile = new File([audioBlob], `narration-${Date.now()}.${format.fileExtension}`, { type: format.mimeType })

        console.log('⏹️ [InlineRecording] Created audio file with format:', format.mimeType)

        // Stop all tracks
        const stream = mediaRecorder.stream
        stream.getTracks().forEach(track => track.stop())

        // Clear timer
        if (recordingTimerRef.current) {
          clearInterval(recordingTimerRef.current)
        }

        console.log('⏹️ [InlineRecording] Recording stopped')
        console.log('   Duration:', recordingDuration, 'seconds')
        console.log('   Timeline events:', navigationTimeline.length)
        console.log('   Audio size:', (audioFile.size / 1024 / 1024).toFixed(2), 'MB')

        resolve(audioFile)
      }

      mediaRecorder.stop()
      setInlineRecordingState('idle')
    })
  }

  const handleNavigateSlide = (direction: 'prev' | 'next') => {
    const memoriesToUse = arrangedMemories.length > 0 ? arrangedMemories : displayedMemories
    let newIndex = currentSlideIndex

    if (direction === 'next' && currentSlideIndex < memoriesToUse.length - 1) {
      newIndex = currentSlideIndex + 1
    } else if (direction === 'prev' && currentSlideIndex > 0) {
      newIndex = currentSlideIndex - 1
    }

    console.log('🎯 [Navigate] Direction:', direction, 'Current:', currentSlideIndex, 'New:', newIndex, 'Recording?', inlineRecordingState === 'recording')

    if (newIndex !== currentSlideIndex) {
      setCurrentSlideIndex(newIndex)

      // If recording, add timeline entry
      if (inlineRecordingState === 'recording') {
        const currentTime = Math.floor((Date.now() - recordingStartTimeRef.current) / 1000) * 1000 // Convert to ms
        setNavigationTimeline(prev => {
          const newTimeline = [...prev, { timestamp: currentTime, slideIndex: newIndex }]
          console.log('📍 [InlineRecording] Timeline entry added:', { timestamp: currentTime, slideIndex: newIndex })
          console.log('📍 [InlineRecording] Full timeline:', newTimeline)
          return newTimeline
        })
      }
    }
  }

  // Auto-save narration when recording stops (new 2-tab workflow)
  const handleStopAndAutoSave = async () => {
    if (inlineRecordingState !== 'recording') return

    try {
      setIsSavingRecording(true)
      console.log('💾 [Auto-save] Stopping and saving recording...')

      // 1. Stop recording
      const audioFile = await stopInlineRecording()
      setInlineRecordingState('idle')

      // 2. Save to recordedNarration state
      setRecordedNarration({
        audioFile,
        duration: recordingDuration,
        navigationTimeline
      })

      // 3. AUTO-SAVE to backend immediately
      console.log('💾 [Auto-save] Uploading narration...')
      const result = await api.uploadNarration(qrId, audioFile, recordingDuration, navigationTimeline)

      if (result.success) {
        console.log('✅ [Auto-save] Narration saved successfully!')

        // 4. Reload narration data from server
        await loadNarration()

        // 5. Open preview modal for review before publishing
        setShowPreviewModal(true)
        setPreviewSlideIndex(0)
        setIsPreviewPlaying(false)
      } else {
        console.error('❌ [Auto-save] Upload failed:', result.error)
        setErrorMessage('Failed to save recording. Please try again.')
        setShowErrorModal(true)
      }
    } catch (error) {
      console.error('❌ [Auto-save] Error saving recording:', error)
      setErrorMessage('Failed to save recording. Please try again.')
      setShowErrorModal(true)
    } finally {
      setIsSavingRecording(false)
    }
  }

  // Legacy manual save function removed - replaced with handleStopAndAutoSave

  const handleCancelInlineRecording = () => {
    if (inlineRecordingState !== 'idle' && mediaRecorderRef.current) {
      // Stop recording without saving
      const stream = mediaRecorderRef.current.stream
      stream.getTracks().forEach(track => track.stop())
      mediaRecorderRef.current = null
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current)
      }
    }
    setIsRecordMode(false)
    setInlineRecordingState('idle')
    setRecordingDuration(0)
    setCurrentSlideIndex(0)
    setNavigationTimeline([])
  }

  // Computed filtered and sorted memories
  const displayedMemories = useMemo(() => {
    let result = [...memories]

    // Filter by type
    if (filterType !== 'all') {
      result = result.filter(m => m.fileType === filterType)
    }

    // Sort
    result.sort((a, b) => {
      let comparison = 0
      switch (sortBy) {
        case 'date':
          comparison = new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime()
          break
        case 'name':
          comparison = a.fileName.localeCompare(b.fileName)
          break
        case 'size':
          comparison = (a.fileSize || 0) - (b.fileSize || 0)
          break
        case 'type':
          comparison = a.fileType.localeCompare(b.fileType)
          break
      }
      return sortOrder === 'desc' ? -comparison : comparison
    })

    return result
  }, [memories, filterType, sortBy, sortOrder])

  // Initialize arrangedMemories when entering arrange mode
  useEffect(() => {
    if (isArrangeMode && arrangedMemories.length === 0 && displayedMemories.length > 0) {
      console.log('🔄 [MemoryGallery] Initializing arrangedMemories with', displayedMemories.length, 'memories')
      setArrangedMemories([...displayedMemories])
    }
  }, [isArrangeMode, displayedMemories, arrangedMemories.length])

  // Auto-save arrangement (debounced 500ms) - triggers after user stops dragging
  useEffect(() => {
    // Only auto-save if in arrange mode and have memories arranged
    if (!isArrangeMode || arrangedMemories.length === 0 || !qrId) return

    // Debounce: wait 500ms after last change before saving
    const timeoutId = setTimeout(async () => {
      setIsSavingOrder(true)
      try {
        const memoryOrders = arrangedMemories.map((memory, index) => ({
          memoryId: memory.id,
          position: index + 1
        }))

        console.log('💾 [Auto-save] Saving arrangement order...', memoryOrders)
        const result = await api.reorderMemories(qrId, memoryOrders)

        if (result.success) {
          console.log('✅ [Auto-save] Arrangement saved successfully')
          setArrangeComplete(true) // Mark Step 1 complete
          // TODO: Show toast notification: "Arrangement saved ✓"
        }
      } catch (error) {
        console.error('❌ [Auto-save] Failed to save arrangement:', error)
        // TODO: Show toast notification: "Failed to save arrangement"
      } finally {
        setIsSavingOrder(false)
      }
    }, 500) // 500ms debounce

    return () => clearTimeout(timeoutId)
  }, [arrangedMemories, isArrangeMode, qrId]) // Re-run whenever arrangement changes

  // Helper function to get display name
  // Prefers displayName from backend, falls back to computing locally
  const getDisplayName = (association: QRCodeAssociation) => {
    return association.displayName || association.userObjectName || association.objectName || 'Unnamed MemryBox'
  }

  useEffect(() => {
    loadMemryBoxData()
  }, [qrId])

  // Load narration for Gallery mode
  useEffect(() => {
    if (association?.visibilityMode === 'public') {
      loadNarration()
    }
    // Cleanup audio URL on unmount
    return () => {
      if (narrationAudioUrl) {
        URL.revokeObjectURL(narrationAudioUrl)
      }
    }
  }, [association?.visibilityMode])

  // Scroll to top when entering the screen (on qrId change)
  useEffect(() => {
    // Small delay to ensure DOM is ready
    requestAnimationFrame(() => {
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'instant' })
    })
  }, [qrId])

  // Emotional prompts for empty state carousel
  const emptyStatePrompts = useMemo(() => [
    { emoji: '🎵', text: 'Add a song that brings meaning!' },
    { emoji: '📸', text: 'Add a photo that tells the story!' },
    { emoji: '🎤', text: 'What would this MemryBox say?' },
    { emoji: '📖', text: 'Every MemryBox tells a story!' },
    { emoji: '🪩', text: 'Add a song that captures the vibe!' },
    { emoji: '🎬', text: 'Add a video to bring it to life!' },
    { emoji: '🤔', text: 'What do you want to remember?' },
    { emoji: '💭', text: 'What feelings do you want to evoke?' },
    { emoji: '🌟', text: 'Preserve your special moments!' },
    { emoji: '❤️', text: 'What makes this meaningful?' },
    { emoji: '💸', text: 'Hide a surprise - first to find it wins!' }
  ], [])

  // Rotate through prompts every 4 seconds - COMMENTED OUT: was for carousel banners
  // useEffect(() => {
  //   const interval = setInterval(() => {
  //     setEmptyStatePromptIndex(prev => (prev + 1) % emptyStatePrompts.length)
  //   }, 4000)
  //   return () => clearInterval(interval)
  // }, [emptyStatePrompts.length])

  // Refresh data when refresh flag or timestamp changes
  useEffect(() => {
    // Skip refresh if media viewer is open to prevent video interruption
    if ((refresh || refreshTimestamp) && !showMediaViewer) {
      loadMemryBoxData(true) // Force refresh when explicitly requested
    }
  }, [refresh, refreshTimestamp, showMediaViewer])

  // Listen for background upload completions from store
  useEffect(() => {
    if (uploadCompletedMemory && uploadCompletedMemory.qrId === qrId) {
      // Mark timestamp to prevent WebSocket double-refresh
      lastOptimisticUpdateRef.current = Date.now()
      // Add the new memory to the list
      setMemories(prev => [uploadCompletedMemory, ...prev])
      // Update memory count
      if (association) {
        setAssociation({
          ...association,
          memoryCount: (association.memoryCount || 0) + 1
        })
      }
      // Clear from store so it doesn't re-trigger
      clearUploadCompletedMemory()
    }
  }, [uploadCompletedMemory, qrId, association, clearUploadCompletedMemory])

  // Smart refresh strategy - only refresh when really needed
  useEffect(() => {
    let lastFocusTime = Date.now()
    let focusTimeoutId: NodeJS.Timeout

    const handleFocus = () => {
      const now = Date.now()
      // Only refresh if it's been more than 30 seconds since last focus AND modal is not open
      if (now - lastFocusTime > 30000 && !showMediaViewer) {
        loadMemryBoxData()
      }
      lastFocusTime = now
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // Debounce visibility changes to avoid rapid refreshes
        clearTimeout(focusTimeoutId)
        focusTimeoutId = setTimeout(handleFocus, 1000)
      }
    }

    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    
    return () => {
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      clearTimeout(focusTimeoutId)
    }
  }, [qrId, showMediaViewer])

  // WebSocket-based refresh for upload completion (instead of polling)
  useEffect(() => {
    if (!globalIsLoading) return

    // Prevent creating multiple WebSocket connections
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      return
    }

    // Connect to WebSocket for real-time updates
    const wsUrl = API_CONFIG.getWsUrl()
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data)

        if (message.type === 'upload_success' && message.qrId === qrId && !showMediaViewer) {
          // Skip refresh if we just did an optimistic update (within 3 seconds)
          const timeSinceOptimistic = Date.now() - lastOptimisticUpdateRef.current
          if (timeSinceOptimistic < 3000) {
            // Already have the data via optimistic update, skip full refresh
            return
          }
          loadMemryBoxData(true) // Force refresh on upload completion (unless modal is open)
        }
      } catch (error) {
        // Failed to parse WebSocket message
      }
    }

    ws.onerror = () => {
      // Removed fallback polling to prevent video playback interruption
      // Users can manually refresh if needed
    }

    ws.onclose = () => {
      // Clear ref when connection closes
      if (wsRef.current === ws) {
        wsRef.current = null
      }
    }

    return () => {
      ws.close()
      if (wsRef.current === ws) {
        wsRef.current = null
      }
    }
  }, [globalIsLoading, qrId]) // Remove showMediaViewer - check it inside handler instead

  // Auto-open share modal if openShareModal prop is true (e.g., after verification)
  useEffect(() => {
    if (openShareModal && !hasAutoOpenedShareModal.current && association?.testVerifiedAt && !isLoading) {
      hasAutoOpenedShareModal.current = true
      setShowShareModal(true)
    }
  }, [openShareModal, association?.testVerifiedAt, isLoading])

  // Autoplay slideshow when entering Gallery in Explore mode
  useEffect(() => {
    // Only trigger if:
    // 1. Not in Create mode (isGiverMode === false)
    // 2. Data has loaded
    // 3. Is Gallery mode (public visibility)
    // 4. Has memories to show
    // 5. Slideshow not already open

    if (!isGiverMode &&
        !isLoading &&
        association?.visibilityMode === 'public' &&
        memories.length > 0 &&
        !showSlideshow) {

      console.log('🎬 [AutoOpenSlideshow] Will auto-open slideshow in 300ms')
      console.log('🎬 [AutoOpenSlideshow] Current state:', {
        hasNarrationData: !!narrationData,
        hasNarrationAudioUrl: !!narrationAudioUrl,
        timelineLength: narrationData?.navigationTimeline?.length || 0,
        memoriesCount: memories.length
      })

      // Small delay to let grid render first (smoother transition)
      const timer = setTimeout(() => {
        console.log('🎬 [AutoOpenSlideshow] Opening slideshow modal now')
        console.log('🎬 [Explore Mode] Starting Gallery Experience playback', {
          mode: 'Explore',
          hasNarration: !!narrationData,
          hasAudio: !!narrationAudioUrl,
          isPublished: narrationData?.isPublished,
          memoriesCount: memories.length
        })
        setShowSlideshow(true)
      }, 300)

      return () => clearTimeout(timer)
    }
  }, [isGiverMode, isLoading, association?.visibilityMode, memories.length, showSlideshow, narrationData, narrationAudioUrl])

  // Prevent body scroll when success/error modals are open
  useEffect(() => {
    if (showSuccessModal || showErrorModal) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [showSuccessModal, showErrorModal])

  // Beforeunload warning: Warn user before leaving with unpublished work
  useEffect(() => {
    // Has unsaved work if:
    // 1. Arrangement is complete (Step 1 done) OR narration recorded (Step 2 done)
    // 2. AND narration is not yet published
    const hasUnsavedWork = (arrangeComplete || narrationData !== null) && !narrationData?.isPublished

    if (hasUnsavedWork && isGiverMode && association?.visibilityMode === 'public') {
      const handleBeforeUnload = (e: BeforeUnloadEvent) => {
        e.preventDefault()
        e.returnValue = '' // Chrome requires this for the warning to show
      }

      window.addEventListener('beforeunload', handleBeforeUnload)
      console.log('⚠️ [Gallery] Beforeunload warning active (unsaved work)')

      return () => {
        window.removeEventListener('beforeunload', handleBeforeUnload)
        console.log('✅ [Gallery] Beforeunload warning removed')
      }
    }
  }, [arrangeComplete, narrationData, isGiverMode, association?.visibilityMode])

  // Preview Modal: Auto-advance slides based on navigation timeline
  useEffect(() => {
    const audioElement = narrationAudioPreviewRef.current
    if (!audioElement || !showPreviewModal || !isPreviewPlaying || !narrationData?.navigationTimeline) {
      return
    }

    console.log('🎬 [Preview] Setting up timeline playback')

    const handleTimeUpdate = () => {
      const currentTime = Math.floor(audioElement.currentTime * 1000) // Convert to ms

      // Find the most recent timeline entry that should have been triggered
      const timeline = narrationData.navigationTimeline
      for (let i = timeline.length - 1; i >= 0; i--) {
        const entry = timeline[i]
        if (currentTime >= entry.timestamp) {
          if (previewSlideIndex !== entry.slideIndex) {
            console.log('🎬 [Preview] Advancing to slide', entry.slideIndex)
            setPreviewSlideIndex(entry.slideIndex)
          }
          break
        }
      }
    }

    audioElement.addEventListener('timeupdate', handleTimeUpdate)
    console.log('🎬 [Preview] Timeline listener added')

    return () => {
      audioElement.removeEventListener('timeupdate', handleTimeUpdate)
      console.log('🎬 [Preview] Timeline listener removed')
    }
  }, [showPreviewModal, isPreviewPlaying, narrationData, previewSlideIndex])

  const loadMemryBoxData = async (forceRefresh = false) => {
    try {
      // Only show loading spinner if we don't have any cached data
      // This prevents flicker on revisit - user sees cached content while fresh data loads
      if (!association) {
        setIsLoading(true)
      }
      setError(null)

      // PERFORMANCE OPTIMIZATION: Fetch all data in parallel instead of sequentially
      // This reduces load time by 300-600ms (3 sequential calls → 1 parallel call)
      const shouldFetchPrefs = !hasFetchedPreferences.current
      const [result, storageResult, prefsResult] = await Promise.all([
        api.getQRAssociation(qrId),
        api.getStorageUsage(qrId).catch(err => {
          console.error('Failed to fetch storage usage:', err)
          return { success: false, data: null }
        }),
        shouldFetchPrefs
          ? api.getUserPreferences().catch(err => {
              console.error('Failed to fetch user preferences:', err)
              return { success: false, data: null }
            })
          : Promise.resolve({ success: true, data: null, skipped: true })
      ])

      // Create a hash of the data to detect changes
      const dataHash = JSON.stringify({
        memoryCount: result.data?.association?.memoryCount,
        lastAccessed: result.data?.association?.lastAccessedAt,
        memoriesLength: result.data?.memories?.length,
        memoryIds: result.data?.memories?.map(m => m.id).sort()
      })

      if (!result.success || !result.data) {
        // Check if this is a MEMRYBOX_LOCKED error (403)
        if (result.error === 'MEMRYBOX_LOCKED') {
          // Extract locked box info from the API response
          const lockedData = (result as unknown as { data: { displayName?: string; objectName?: string; objectPhoto?: string } }).data
          setLockedBoxInfo({
            // Prefer displayName from backend for consistent naming
            objectName: lockedData?.displayName || lockedData?.objectName,
            objectPhoto: lockedData?.objectPhoto
          })
          setShowLockedModal(true)
          setIsLoading(false)
          return
        }
        throw new Error(result.error || 'QR association not found')
      }

      // Skip update if data hasn't changed (unless forced)
      if (!forceRefresh && dataHash === lastDataHash && memories.length > 0) {
        setIsLoading(false)
        return
      }

      // Force indexingComplete:false for re-registered objects (server may have stale cache)
      const associationData = isReregistered
        ? { ...result.data.association, indexingComplete: false, testVerifiedAt: undefined }
        : result.data.association
      setAssociation(associationData)
      setMemories(result.data.memories)
      setMemoriesInStore(qrId, result.data.memories) // Cache for instant loading on next visit
      hasFetchedMemories.current = true
      setLastDataHash(dataHash)

      // Set user role and shared access status from API response
      if (result.data.userRole) {
        setUserRole(result.data.userRole as ShareRole)
      }
      if (result.data.isSharedAccess !== undefined) {
        setIsSharedAccess(result.data.isSharedAccess)
      }
      if (result.data.shareCount !== undefined) {
        setShareCount(result.data.shareCount)
      }
      if (result.data.hasMultipleEditors !== undefined) {
        setHasMultipleEditors(result.data.hasMultipleEditors)
      }

      // Process storage result (fetched in parallel above)
      if (storageResult.success && storageResult.data) {
        setStorageUsage(storageResult.data)
      }

      // Persist current QR id for subsequent screens
      setCurrentQRId(qrId)

      // Process user preferences (fetched in parallel above)
      if (shouldFetchPrefs) {
        hasFetchedPreferences.current = true
        if (prefsResult.success && prefsResult.data) {
          setHideWelcomePreference(prefsResult.data.hideWelcomeModal || false)
          // setShowGalleryBanner(!prefsResult.data.hideGalleryBanner) // Banner removed from UI

          // Show tooltip for first-time Gallery creators
          if (result.data.userRole === 'owner' &&
              isGiverMode &&
              associationData?.visibilityMode === 'public' &&
              !prefsResult.data.hasSeenGalleryTooltip) {
            setShowGalleryTooltip(true)
          }
        } else {
          setHideWelcomePreference(false)
        }
      }

      // Welcome modal is now only shown when user clicks the info (?) button
      // Removed auto-show on creation - users can discover via the ? button

      // Ensure local store reflects server association (helps Home screen list)
      try {
        const existing = getQRAssociation(qrId)
        const associationForStore = {
          ...result.data.association,
          isRegistered: true,
          // Set triggerType and indexingComplete for newly created or re-registered objects
          ...(triggerType && { triggerType }),
          ...((isNewlyCreated || isReregistered) && triggerType === 'object' && {
            indexingComplete: false,
            testVerifiedAt: undefined  // Reset verification for re-registered objects
          })
        }
        if (!existing) {
          addQRAssociation(associationForStore)
        } else {
          // Only update triggerType if it's a new creation, don't overwrite existing
          const updates = { ...associationForStore }
          if (existing.triggerType && !isNewlyCreated && !isReregistered) {
            delete updates.triggerType
            delete updates.indexingComplete
          }
          // Always sync testVerifiedAt from server (unless re-registering)
          if (!isReregistered && result.data.association.testVerifiedAt) {
            updates.testVerifiedAt = result.data.association.testVerifiedAt
          }
          updateQRAssociation(qrId, updates)
        }
      } catch (error) {
        console.error('❌ MemoryGallery: Failed to sync association to store:', error)
      }

    } catch (err) {
      console.error('❌ Failed to load MemryBox data:', err)

      // Auto-cleanup: If association not found on server, remove from local store
      const errorMessage = err instanceof Error ? err.message : String(err)
      if (errorMessage.includes('not found') || errorMessage.includes('404')) {
        removeQRAssociation(qrId)
        // Navigate back to home after cleanup
        onNavigate('home')
        return
      }

      setError('Failed to load MemryBox data')
    } finally {
      setIsLoading(false)
    }
  }

  // Public method to refresh data (can be called from other components)
  // const refreshData = () => {
  //   loadMemryBoxData()
  // }

  // Load narration data for Gallery mode
  const loadNarration = async () => {
    console.log('🎬 [loadNarration] Starting narration load for Gallery mode')

    if (association?.visibilityMode !== 'public') {
      console.log('⚠️ [loadNarration] Skipping - not a Gallery MemryBox')
      return
    }

    try {
      console.log('🎬 [loadNarration] Fetching narration data from API...')
      const result = await api.getNarration(qrId)

      if (result.success && result.data) {
        console.log('✅ [loadNarration] Narration data received:', {
          duration: result.data.duration,
          timelineLength: result.data.navigationTimeline?.length || 0,
          isPublished: result.data.isPublished
        })
        console.log('🎬 [loadNarration] Full timeline data:', result.data.navigationTimeline)

        setNarrationData(result.data)

        // Download and create object URL for narration audio
        console.log('🔊 [loadNarration] Downloading narration audio...')
        const audioResult = await api.downloadNarration(qrId)

        if (audioResult.success && audioResult.data) {
          console.log('✅ [loadNarration] Narration audio downloaded successfully')
          console.log('🔊 [loadNarration] Audio blob size:', audioResult.data.size, 'bytes')

          const url = URL.createObjectURL(audioResult.data)
          console.log('✅ [loadNarration] Created audio URL:', url)
          setNarrationAudioUrl(url)
        } else {
          console.error('❌ [loadNarration] Failed to download audio:', audioResult.error)
        }
      } else {
        // No narration exists yet (not an error)
        console.log('⚠️ [loadNarration] No narration data exists yet')
        setNarrationData(null)
        setNarrationAudioUrl(null)
      }
    } catch (error) {
      console.error('❌ [loadNarration] Error loading narration:', error)
    }
  }

  const handleAddMemory = () => {
    setShowAddMemoryModal(true)
  }

  const handleUploadComplete = (newMemory?: any) => {
    if (newMemory) {
      // Mark timestamp to prevent WebSocket double-refresh
      lastOptimisticUpdateRef.current = Date.now()

      // Optimistic update: append new memory locally without full refresh
      setMemories(prev => {
        const updatedMemories = [newMemory, ...prev]

        // Auto-enter arrange mode for Gallery MemryBoxes when adding memories
        if (association?.visibilityMode === 'public' && !isArrangeMode) {
          // Use setTimeout to ensure state updates happen after this render cycle
          setTimeout(() => {
            setIsArrangeMode(true)
            setArrangedMemories(updatedMemories)
          }, 0)
        }

        return updatedMemories
      })

      // IMPORTANT: Also update arrangedMemories if in arrange mode
      if (isArrangeMode) {
        setArrangedMemories(prev => [newMemory, ...prev])
      }

      // Update memory count in association
      if (association) {
        setAssociation({
          ...association,
          memoryCount: (association.memoryCount || 0) + 1
        })
      }

      // Belt-and-suspenders: Schedule a background refresh after 2 seconds
      // This ensures consistency if the optimistic update had stale/incomplete data
      // The dataHash check in loadMemryBoxData will skip if data is already correct
      setTimeout(() => {
        loadMemryBoxData(false) // Non-forced, will skip if data matches
      }, 2000)
    } else {
      // Fallback to full refresh if no memory data returned
      loadMemryBoxData(true)
    }
  }

  const handleMemoryTap = (memory: Memory) => {
    setSelectedMemory(memory)
    const memoryIndex = memories.findIndex(m => m.id === memory.id)
    setViewerInitialIndex(memoryIndex)
    setShowMediaViewer(true)
  }

  const handleDeleteMemory = async (memory: Memory) => {
    // Prevent deletion when Gallery is published and not in edit mode
    if (isGalleryLocked) {
      setErrorMessage('Cannot delete memories from a published Gallery. Click "Edit Gallery" to make changes.')
      setShowErrorModal(true)
      return
    }

    try {
      // Call API to delete memory (pass qrId to invalidate cache)
      const result = await api.deleteMemory(memory.id, qrId)

      if (!result.success) {
        throw new Error(result.error || 'Failed to delete memory')
      }

      // Remove from local state
      setMemories(prev => prev.filter(m => m.id !== memory.id))

      // Update association memory count
      if (association) {
        setAssociation(prev => prev ? { ...prev, memoryCount: prev.memoryCount - 1 } : null)
      }

      // Refresh storage usage after deletion
      api.getStorageUsage(qrId).then(storageResult => {
        if (storageResult.success && storageResult.data) {
          setStorageUsage(storageResult.data)
        }
      })

      setShowDeleteConfirm(false)
      setSelectedMemory(null)
    } catch (err) {
      console.error('Failed to delete memory:', err)
      setError(err instanceof Error ? err.message : 'Failed to delete memory')
    }
  }

  const handleGoBack = () => {
    onNavigate('scan')
  }

  const handleShareMemryBox = () => {
    setShowOptionsMenu(false)
    setShowShareModal(true)
  }

  // Publish draft narration (make it live)
  const handlePublish = async () => {
    if (!narrationData || narrationData.isPublished) return

    try {
      setIsUploadingNarration(true)
      console.log('📢 [MemoryGallery] Publishing Gallery Experience...')

      const result = await api.publishNarration(qrId)

      if (result.success) {
        console.log('✅ [MemoryGallery] Gallery published successfully!')
        console.log('   🌍 Your Gallery Experience is now live for viewers!')

        // Reload data to get published status
        await loadMemryBoxData(true)
        await loadNarration()

        // Exit arrange mode and edit mode - return to Published View
        setIsArrangeMode(false)
        setIsEditingPublishedGallery(false)

        // Show success message
        setSuccessMessage('Gallery Published! Your narrated slideshow is now live. Anyone who scans this MemryBox will experience your Gallery.')
        setShowSuccessModal(true)
      } else {
        console.error('❌ [MemoryGallery] Publish failed:', result.error)
        setError(result.error || 'Failed to publish Gallery')
        setErrorMessage(result.error || 'Could not publish your Gallery. Please try again.')
        setShowErrorModal(true)
      }
    } catch (error) {
      console.error('❌ [MemoryGallery] Error publishing:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      setError('Failed to publish Gallery')
      setErrorMessage(`Could not publish your Gallery Experience. Error: ${errorMessage}. Please try again or contact support if the issue persists.`)
      setShowErrorModal(true)
    } finally {
      setIsUploadingNarration(false)
    }
  }

  // Handle entering edit mode for published Gallery
  const handleEditGallery = async () => {
    try {
      setIsEnteringEditMode(true)
      console.log('✏️ [MemoryGallery] Entering edit mode for published Gallery...')

      const result = await api.enterGalleryEditMode(qrId)

      if (result.success) {
        console.log('✅ [MemoryGallery] Edit mode entered! Draft created.')

        // Reload data to get draft status
        await loadMemryBoxData(true)
        await loadNarration()

        // Set editing flag to unlock tabs
        setIsEditingPublishedGallery(true)

        // Switch to Arrange tab when entering edit mode (setTimeout ensures memories state is updated)
        setTimeout(() => {
          setIsArrangeMode(true)
          setArrangedMemories([...memories])
          console.log('📐 [MemoryGallery] Switched to Arrange tab for editing')
        }, 0)

        // No modal needed - blue banner already shows edit status
      } else {
        console.error('❌ [MemoryGallery] Edit mode failed:', result.error)
        setErrorMessage(result.error || 'Could not enter edit mode. Please try again.')
        setShowErrorModal(true)
      }
    } catch (error) {
      console.error('❌ [MemoryGallery] Error entering edit mode:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      setErrorMessage(`Could not enter edit mode. Error: ${errorMessage}`)
      setShowErrorModal(true)
    } finally {
      setIsEnteringEditMode(false)
    }
  }

  // Handle cancel editing (discard draft and return to published view)
  const handleCancelEditGallery = async () => {
    console.log('🔙 [MemoryGallery] Canceling edit mode, returning to published view...')

    // Exit edit mode
    setIsEditingPublishedGallery(false)

    // Exit arrange mode if active
    setIsArrangeMode(false)
    setIsRecordMode(false)

    // Reload data to show published version
    await loadMemryBoxData(true)
    await loadNarration()

    console.log('✅ [MemoryGallery] Returned to published view')
  }

  // Handle unpublish Gallery
  const handleUnpublish = async () => {
    try {
      setIsUnpublishing(true)
      console.log('🔒 [MemoryGallery] Unpublishing Gallery...')

      const result = await api.unpublishGallery(qrId)

      if (result.success) {
        console.log('✅ [MemoryGallery] Gallery unpublished successfully!')

        // Reload data to get unpublished status
        await loadMemryBoxData(true)
        await loadNarration()

        // Clear editing flag
        setIsEditingPublishedGallery(false)

        // Show success message
        setSuccessMessage('Gallery Unpublished: Your MemryBox is now offline. Explorers cannot see it until you re-publish.')
        setShowSuccessModal(true)
      } else {
        console.error('❌ [MemoryGallery] Unpublish failed:', result.error)
        setErrorMessage(result.error || 'Could not unpublish Gallery. Please try again.')
        setShowErrorModal(true)
      }
    } catch (error) {
      console.error('❌ [MemoryGallery] Error unpublishing:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      setErrorMessage(`Could not unpublish Gallery. Error: ${errorMessage}`)
      setShowErrorModal(true)
    } finally {
      setIsUnpublishing(false)
      setShowUnpublishConfirm(false)
    }
  }

  // Handle navigation to test scan mode
  const handleTestScan = () => {
    setShowTestScanPrompt(false)
    // Navigate to unified scan in test mode
    onNavigate('unified-scan', {
      testMode: true,
      testQrId: qrId,
      testObjectName: association ? getDisplayName(association) : undefined,
      testObjectPhoto: association?.objectPhoto
    })
  }

  const handleManageAccess = () => {
    setShowOptionsMenu(false)
    setShowShareModal(true)
  }

  // Open rename modal
  const handleOpenRename = () => {
    setShowOptionsMenu(false)
    setNewMemryBoxName(association ? getDisplayName(association) : '')
    setShowRenameModal(true)
  }

  // Handle rename submission
  const handleRenameMemryBox = async () => {
    if (!newMemryBoxName.trim() || !association) return

    setIsRenaming(true)
    try {
      const result = await api.renameMemryBox(qrId, newMemryBoxName.trim())
      if (result.success) {
        // Update local state - also update displayName so UI reflects change immediately
        // (displayName takes precedence in getDisplayName, so we need to update it too)
        const newName = newMemryBoxName.trim()
        setAssociation({ ...association, userObjectName: newName, displayName: newName })
        updateQRAssociation(qrId, { userObjectName: newName, displayName: newName })
        setShowRenameModal(false)
      } else {
        setError(result.error || 'Failed to rename MemryBox')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename MemryBox')
    } finally {
      setIsRenaming(false)
    }
  }

  // Open delete confirmation
  const handleOpenDeleteMemryBox = () => {
    setShowOptionsMenu(false)
    setShowDeleteMemryBoxConfirm(true)
  }

  // Handle MemryBox deletion
  const handleDeleteMemryBox = async () => {
    setIsDeletingMemryBox(true)
    try {
      const result = await api.deleteMemryBox(qrId)
      if (result.success) {
        // Remove from local store and navigate home
        removeQRAssociation(qrId)
        onNavigate('home')
      } else {
        setError(result.error || 'Failed to delete MemryBox')
        setShowDeleteMemryBoxConfirm(false)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete MemryBox')
      setShowDeleteMemryBoxConfirm(false)
    } finally {
      setIsDeletingMemryBox(false)
    }
  }

  // Arrange mode handlers (for slideshow feature)
  const handleMoveMemoryUp = (memoryId: string) => {
    const currentIndex = arrangedMemories.findIndex(m => m.id === memoryId)
    if (currentIndex <= 0) return // Already at top

    const newOrder = [...arrangedMemories]
    const temp = newOrder[currentIndex]
    newOrder[currentIndex] = newOrder[currentIndex - 1]
    newOrder[currentIndex - 1] = temp

    setArrangedMemories(newOrder)
  }

  const handleMoveMemoryDown = (memoryId: string) => {
    const currentIndex = arrangedMemories.findIndex(m => m.id === memoryId)
    if (currentIndex >= arrangedMemories.length - 1) return // Already at bottom

    const newOrder = [...arrangedMemories]
    const temp = newOrder[currentIndex]
    newOrder[currentIndex] = newOrder[currentIndex + 1]
    newOrder[currentIndex + 1] = temp

    setArrangedMemories(newOrder)
  }

  // handleSaveOrder removed - replaced with auto-save on drag (debounced 500ms)

  // Narration workflow handlers
  const handleRecordingComplete = (result: {
    audioFile: File
    duration: number
    navigationTimeline: Array<{ timestamp: number; slideIndex: number }>
  }) => {
    console.log('✅ [MemoryGallery] Recording complete, opening preview')
    console.log('   Audio file:', result.audioFile.name, `(${(result.audioFile.size / 1024 / 1024).toFixed(2)} MB)`)
    console.log('   Duration:', result.duration, 'seconds')
    console.log('   Timeline events:', result.navigationTimeline.length)
    setRecordedNarration(result)
    setShowNarrationRecorder(false)
    setShowNarrationPreview(true)
  }

  const handleNarrationReRecord = () => {
    console.log('🔄 [MemoryGallery] Re-recording narration - discarding current recording')
    setRecordedNarration(null)
    setShowNarrationPreview(false)
    setShowNarrationRecorder(true)
  }

  const handleNarrationSave = async () => {
    if (!recordedNarration) {
      console.error('❌ [MemoryGallery] Cannot save narration - no recording found')
      return
    }

    console.log('💾 [MemoryGallery] Saving narration to server...')
    console.log('   QR ID:', qrId)
    console.log('   Audio file:', recordedNarration.audioFile.name, `(${(recordedNarration.audioFile.size / 1024 / 1024).toFixed(2)} MB)`)
    console.log('   Duration:', recordedNarration.duration, 'seconds')
    console.log('   Timeline events:', recordedNarration.navigationTimeline.length)

    setIsUploadingNarration(true)

    try {
      const result = await api.uploadNarration(
        qrId,
        recordedNarration.audioFile,
        recordedNarration.duration,
        recordedNarration.navigationTimeline
      )

      if (result.success) {
        console.log('✅ [MemoryGallery] Narration uploaded successfully!')
        console.log('   Server response:', result.data)

        // Reload narration data
        console.log('📥 [MemoryGallery] Reloading narration data...')
        await loadNarration()

        // Refresh MemryBox data to get narrationLocked flag
        console.log('🔄 [MemoryGallery] Refreshing MemryBox data for narrationLocked flag...')
        await loadMemryBoxData(true)

        // Clear recorded narration
        setRecordedNarration(null)

        // Reset review completion - user must review new narration before publishing
        setReviewComplete(false)

        console.log('✨ [MemoryGallery] Narration save complete!')
      } else {
        console.error('❌ [MemoryGallery] Failed to upload narration:', result.error)
        setError(result.error || 'Failed to upload narration')
      }
    } catch (error) {
      console.error('❌ [MemoryGallery] Error uploading narration:', error)
      setError('Failed to upload narration')
    } finally {
      setIsUploadingNarration(false)
    }
  }

  // Dismiss Gallery Experience Banner (save to preferences)
  const handleDismissGalleryBanner = async () => {
    // setShowGalleryBanner(false) // Banner removed from UI

    try {
      await api.updateUserPreferences({
        hideGalleryBanner: true
      })
    } catch (error) {
      console.error('Failed to save banner preference:', error)
    }
  }

  // Dismiss Gallery Tooltip (save to preferences)
  const handleDismissGalleryTooltip = async () => {
    setShowGalleryTooltip(false)

    try {
      await api.updateUserPreferences({
        hasSeenGalleryTooltip: true
      })
    } catch (error) {
      console.error('Failed to save tooltip preference:', error)
    }
  }

  // Open rename modal for individual memory
  const handleOpenMemoryRename = (memory: Memory) => {
    setMemoryToRename(memory)
    setNewMemoryName(memory.name || memory.fileName.replace(/\.[^/.]+$/, ''))
    setShowMemoryRenameModal(true)
  }

  // Handle memory rename submission
  const handleRenameMemory = async () => {
    if (!memoryToRename || !newMemoryName.trim()) return

    setIsRenamingMemory(true)
    try {
      const result = await api.updateMemoryName(memoryToRename.id, newMemoryName.trim(), qrId)
      if (result.success) {
        // Update local state - must update both name AND displayName since getMemoryDisplayName() prefers displayName
        const updatedMemories = memories.map(m =>
          m.id === memoryToRename.id ? { ...m, name: newMemoryName.trim(), displayName: newMemoryName.trim() } : m
        )
        setMemories(updatedMemories)
        setMemoriesInStore(qrId, updatedMemories)
        setShowMemoryRenameModal(false)
        setMemoryToRename(null)
      } else {
        setError(result.error || 'Failed to rename memory')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename memory')
    } finally {
      setIsRenamingMemory(false)
    }
  }

  // Open delete confirmation for individual memory
  const handleOpenMemoryDelete = (memory: Memory) => {
    setMemoryToDelete(memory)
    setShowSingleMemoryDeleteConfirm(true)
  }

  // Handle single memory deletion
  const handleDeleteSingleMemory = async () => {
    if (!memoryToDelete) return

    // Prevent deletion when Gallery is published and not in edit mode
    if (isGalleryLocked) {
      setErrorMessage('Cannot delete memories from a published Gallery. Click "Edit Gallery" to make changes.')
      setShowErrorModal(true)
      setShowSingleMemoryDeleteConfirm(false)
      setMemoryToDelete(null)
      return
    }

    setIsDeletingSingleMemory(true)
    try {
      const result = await api.deleteMemory(memoryToDelete.id, qrId)
      if (result.success) {
        // Update local state
        const updatedMemories = memories.filter(m => m.id !== memoryToDelete.id)
        setMemories(updatedMemories)
        setMemoriesInStore(qrId, updatedMemories)
        setShowSingleMemoryDeleteConfirm(false)
        setMemoryToDelete(null)

        // Refresh storage usage after deletion
        api.getStorageUsage(qrId).then(storageResult => {
          if (storageResult.success && storageResult.data) {
            setStorageUsage(storageResult.data)
          }
        })
      } else {
        setError(result.error || 'Failed to delete memory')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete memory')
    } finally {
      setIsDeletingSingleMemory(false)
    }
  }

  // Selection mode handlers
  const toggleSelectionMode = () => {
    if (isSelectionMode) {
      setIsSelectionMode(false)
      setSelectedIds(new Set())
    } else {
      setIsSelectionMode(true)
    }
  }

  const toggleMemorySelection = (memoryId: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(memoryId)) {
        next.delete(memoryId)
      } else {
        next.add(memoryId)
      }
      return next
    })
  }

  const selectAllMemories = () => {
    setSelectedIds(new Set(displayedMemories.map(m => m.id)))
  }

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return

    // Track which deletes actually succeeded
    const successfulDeletes = new Set<string>()
    const failedDeletes: string[] = []
    const idsArray = Array.from(selectedIds)

    try {
      // Delete each selected memory
      for (let i = 0; i < idsArray.length; i++) {
        const id = idsArray[i]
        try {
          const result = await api.deleteMemory(id)
          if (result.success) {
            successfulDeletes.add(id)
          } else {
            failedDeletes.push(id)
            console.error(`Failed to delete memory ${id}:`, result.error)
          }
        } catch (err) {
          failedDeletes.push(id)
          console.error(`Failed to delete memory ${id}:`, err)
        }
      }

      // Invalidate cache once after all deletes
      api.invalidateCache(`qr:${qrId}`)

      // Only remove successfully deleted memories from local state
      if (successfulDeletes.size > 0) {
        setMemories(prev => prev.filter(m => !successfulDeletes.has(m.id)))

        // Update association memory count with actual delete count
        if (association) {
          setAssociation(prev => prev ? {
            ...prev,
            memoryCount: Math.max(0, prev.memoryCount - successfulDeletes.size)
          } : null)
        }

        // Refresh storage usage after deletion
        api.getStorageUsage(qrId).then(storageResult => {
          if (storageResult.success && storageResult.data) {
            setStorageUsage(storageResult.data)
          }
        })
      }

      // Show error if some failed
      if (failedDeletes.length > 0) {
        const failedCount = failedDeletes.length
        const successCount = successfulDeletes.size
        if (successCount > 0) {
          setError(`Deleted ${successCount} memories, but ${failedCount} failed to delete. Please try again.`)
        } else {
          setError(`Failed to delete ${failedCount} memories. Please try again.`)
        }
      }

      // Exit selection mode
      setShowBulkDeleteConfirm(false)
      setSelectedIds(new Set())
      setIsSelectionMode(false)
    } catch (err) {
      console.error('Bulk delete error:', err)
      setError(err instanceof Error ? err.message : 'Failed to delete memories')
    }
  }

  const handleCardClick = (memory: Memory) => {
    if (isSelectionMode) {
      toggleMemorySelection(memory.id)
    } else if (memory.fileName?.endsWith('.link')) {
      // Open link in new tab
      openLinkInNewTab(memory)
    } else if (memory.fileType === 'crypto' && memory.cryptoGift) {
      // Open crypto claim modal for crypto gifts
      setSelectedCryptoMemory(memory)
      setShowCryptoClaimModal(true)
    } else {
      handleMemoryTap(memory)
    }
  }

  // Handle crypto gift claimed - update the memory in state
  const handleCryptoClaimed = (claimTxHash: string) => {
    if (selectedCryptoMemory) {
      setMemories(prev => prev.map(m =>
        m.id === selectedCryptoMemory.id && m.cryptoGift
          ? {
              ...m,
              cryptoGift: {
                ...m.cryptoGift,
                status: 'claimed' as const,
                claimTxHash
              }
            }
          : m
      ))
    }
  }

  if (isLoading) {
    return (
      <Layout showHeader={true} showNavigation={true} navigationTitle="Loading..." onTitleClick={() => onNavigate('home', { mode: 'create' })}>
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-br from-warm-100 via-warm-50 to-sepia-50"></div>
          <div className="relative z-10 flex-1 flex items-center justify-center p-6">
            <div className="text-center">
              <div className="w-16 h-16 mx-auto mb-6 bg-warm-50/90 rounded-2xl flex items-center justify-center shadow-medium backdrop-blur-sm">
                <div className="animate-spin w-8 h-8 border-3 border-primary-500 border-t-transparent rounded-full"></div>
              </div>
              <p className="text-warm-800 font-medium">Loading MemryBox...</p>
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  // Show locked modal when MemryBox needs to be scanned to unlock
  // This check must come BEFORE the error check because locked state returns no association
  if (showLockedModal) {
    return (
      <Layout showHeader={true} showNavigation={true} navigationTitle="MemryBox" onTitleClick={() => onNavigate('home', { mode: 'create' })}>
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-br from-warm-100 via-warm-50 to-sepia-50"></div>
          <LockedModal
            isOpen={true}
            objectName={lockedBoxInfo?.objectName}
            objectPhoto={lockedBoxInfo?.objectPhoto}
            onClose={() => {
              setShowLockedModal(false)
              onNavigate('home')
            }}
            onNavigate={onNavigate}
          />
        </div>
      </Layout>
    )
  }

  if (error || !association) {
    return (
      <Layout showHeader={true} showNavigation={true} navigationTitle="Error" onTitleClick={() => onNavigate('home', { mode: 'create' })}>
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-br from-warm-100 via-warm-50 to-sepia-50"></div>
          <div className="relative z-10 flex-1 flex items-center justify-center p-6">
            <div className="text-center max-w-md">
              <div className="w-24 h-24 mx-auto mb-6 bg-warm-50/90 rounded-2xl flex items-center justify-center shadow-medium backdrop-blur-sm">
                <div className="text-4xl">⚠️</div>
              </div>
              <h2 className="text-xl font-semibold text-warm-800 mb-4">Failed to Load</h2>
              <p className="text-warm-700 mb-8">{error || 'MemryBox not found'}</p>
              <button
                onClick={handleGoBack}
                className={`text-white px-8 py-3 rounded-xl font-semibold shadow-medium transform transition-all duration-200 active:scale-98 ${
                  isGiverMode
                    ? 'bg-violet-500 hover:bg-violet-600 active:bg-violet-700'
                    : 'bg-primary-500 hover:bg-primary-600 active:bg-primary-700'
                }`}
              >
                Go Back
              </button>
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  return (
    <Layout
      showHeader={!showMediaViewer}
      showNavigation={true}
      navigationTitle={getDisplayName(association)}
      navigationSubtitlePrefix={
        (() => {
          // Processing state - indexing photos (shows pill badge)
          if (userRole === 'owner' && association?.triggerType === 'object' && association?.indexingComplete === false) {
            return (
              <button
                onClick={() => setShowIndexingModal(true)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-violet-100 text-violet-700 hover:bg-violet-200 transition-colors cursor-pointer animate-pulse-soft"
              >
                <Clock className="w-2.5 h-2.5" />
                Processing
              </button>
            )
          }

          // Ready state - first time viewing after indexing completes (uses localStorage to match HomeScreen)
          if (userRole === 'owner' && association?.triggerType === 'object' && association?.indexingComplete === true && isBoxNewlyReady(qrId)) {
            return (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-green-100 text-green-700">
                <svg className="w-2.5 h-2.5" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
                Ready
              </span>
            )
          }

          return undefined
        })()
      }
      navigationSubtitle={
        (() => {
          // Show modified date for all states (except when Processing/Ready pills are shown)
          if (userRole === 'owner' && association?.triggerType === 'object' && association?.indexingComplete === false) {
            return undefined // Processing pill is shown instead
          }
          if (userRole === 'owner' && association?.triggerType === 'object' && association?.indexingComplete === true && isBoxNewlyReady(qrId)) {
            return undefined // Ready pill is shown instead
          }

          // Default: show modified date
          if (association?.lastAccessedAt) {
            const formatDate = (date: Date | string) => {
              const d = date instanceof Date ? date : new Date(date)
              if (isNaN(d.getTime())) return ''
              const now = new Date()
              const isCurrentYear = d.getFullYear() === now.getFullYear()
              return d.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                ...(isCurrentYear ? {} : { year: 'numeric' })
              })
            }
            return `Modified ${formatDate(association.lastAccessedAt)}`
          }

          return undefined
        })()
      }
      navigationTags={association?.tags}
      navigationSubtitleInfoIcon={false}
      navigationSubtitleInfoTooltip=""
      navigationOnSubtitleTap={undefined}
      navigationThumbnail={association.objectPhoto}
      navigationBottomSection={
        // Only show welcome message for Gallery and Collaborative (not Personal)
        association?.welcomeAudio && association?.visibilityMode !== 'private' ? (
          <WelcomeMessagePlayer
            qrId={qrId}
            isOwner={userRole === 'owner'}
            welcomeAudio={association?.welcomeAudio}
            onUpdate={() => loadMemryBoxData(true)}
          />
        ) : undefined
      }
      navigationThumbnailIsOwner={userRole === 'owner'}
      navigationShowProgressBar={false}
      onTitleClick={() => onNavigate('home', { mode: 'create' })}
      onNavigate={onNavigate}
      rightAction={
        <div className="flex items-center gap-1 flex-shrink-0">
          {/* Visibility Mode badge for owners */}
          {userRole === 'owner' && association?.visibilityMode && (() => {
            const mode = association.visibilityMode
            const getModeBadgeStyles = () => {
              switch (mode) {
                case 'private':
                  return 'bg-slate-100 text-slate-700'
                case 'public':
                  return 'bg-blue-100 text-blue-700'
                case 'social':
                  return 'bg-violet-100 text-violet-700'
                default:
                  return 'bg-slate-100 text-slate-700'
              }
            }
            const getModeIcon = () => {
              switch (mode) {
                case 'private': return <Lock className="w-2.5 h-2.5" />
                case 'public': return <Globe className="w-2.5 h-2.5" />
                case 'social': return <Users className="w-2.5 h-2.5" />
                default: return <Users className="w-2.5 h-2.5" />
              }
            }
            const getModeLabel = () => {
              switch (mode) {
                case 'private': return 'Personal'
                case 'public': return 'Gallery'
                case 'social': return 'Collaborative'
                default: return 'Collaborative'
              }
            }
            return userRole === 'owner' ? (
              <button
                onClick={handleManageAccess}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium transition-opacity hover:opacity-80 active:opacity-60 cursor-pointer ${getModeBadgeStyles()}`}
                aria-label="Manage access and visibility"
              >
                {getModeIcon()}
                {getModeLabel()}
              </button>
            ) : (
              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${getModeBadgeStyles()}`}>
                {getModeIcon()}
                {getModeLabel()}
              </span>
            )
          })()}

          {/* Options Menu Button */}
          <div className="relative">
            <button
              onClick={() => setShowOptionsMenu(!showOptionsMenu)}
              className="p-1.5 hover:bg-warm-100 rounded-lg transition-colors"
            >
              <svg className="w-5 h-5 text-warm-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
              </svg>
            </button>

          {/* Options Menu */}
          {showOptionsMenu && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={(e) => {
                  e.stopPropagation()
                  e.preventDefault()
                  setShowOptionsMenu(false)
                }}
              />
              <div className="absolute right-0 top-full mt-2 w-48 bg-warm-50/95 backdrop-blur-sm rounded-xl shadow-elevated border border-warm-200/50 z-50">
                {userRole === 'owner' ? (
                  <>
                    {/* Share options - hidden during indexing */}
                    {association?.indexingComplete !== false && (
                      shareCount > 0 ? (
                        <button
                          onClick={() => {
                            setShowOptionsMenu(false)
                            setShowShareModal(true)
                          }}
                          className="w-full px-4 py-3 text-left text-sm text-green-600 hover:bg-warm-100/50 transition-colors first:rounded-t-xl flex items-center gap-2"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          Shared · Manage
                        </button>
                      ) : (
                        <button
                          onClick={handleShareMemryBox}
                          className="w-full px-4 py-3 text-left text-sm text-warm-700 hover:bg-warm-100/50 transition-colors first:rounded-t-xl flex items-center gap-2"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                          </svg>
                          Send MemryBox
                        </button>
                      )
                    )}

                    {/* Manage Access - only show for owners */}
                    {userRole === 'owner' && (
                      <button
                        onClick={handleManageAccess}
                        className="w-full px-4 py-3 text-left text-sm text-warm-700 hover:bg-warm-100/50 transition-colors flex items-center gap-2"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                        </svg>
                        Manage Access
                      </button>
                    )}

                    {/* Add Welcome Message - only show when no audio exists and not Personal and not Gallery */}
                    {!association?.welcomeAudio && association?.visibilityMode !== 'private' && association?.visibilityMode !== 'public' && (
                      <button
                        onClick={() => {
                          setShowOptionsMenu(false)
                          setShowWelcomeRecorder(true)
                        }}
                        className="w-full px-4 py-3 text-left text-sm text-warm-700 hover:bg-warm-100/50 transition-colors flex items-center gap-2"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                        </svg>
                        Add Welcome Message
                      </button>
                    )}

                    {/* Divider */}
                    <div className="border-t border-warm-200 my-1" />

                    {/* Storage Info */}
                    {storageUsage && (
                      <div className="px-4 py-2.5 text-sm text-warm-500 flex items-center gap-2">
                        <HardDrive className="w-4 h-4" />
                        <span>{formatBytes(storageUsage.used)} / {formatBytes(storageUsage.quota)}</span>
                      </div>
                    )}

                    {/* Rename - always available */}
                    <button
                      onClick={handleOpenRename}
                      className="w-full px-4 py-3 text-left text-sm text-warm-700 hover:bg-warm-100/50 transition-colors flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                      Rename
                    </button>

                    {/* Delete - always available */}
                    <button
                      onClick={handleOpenDeleteMemryBox}
                      className="w-full px-4 py-3 text-left text-sm text-red-600 hover:bg-red-50 transition-colors last:rounded-b-xl flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                      Delete MemryBox
                    </button>
                  </>
                ) : (
                  <div className="px-4 py-3 text-sm text-warm-500">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-warm-100 text-warm-600">
                        Viewer
                      </span>
                    </div>
                    <p className="text-xs mb-1">This was shared with you</p>
                    <p className="text-[10px] text-warm-400">You can view but cannot edit or add content</p>
                  </div>
                )}
              </div>
            </>
          )}
          </div>
        </div>
      }
    >
      {/* Gradient Background - Mode-aware coloring */}
      <div className="flex-1 relative overflow-hidden flex flex-col">
        <div className={`absolute inset-0 ${
          isGiverMode && userRole === 'owner'
            ? 'bg-gradient-to-br from-violet-50 via-purple-50 to-violet-50'
            : 'bg-gradient-to-br from-warm-100 via-warm-50 to-sepia-50'
        }`}></div>

        {/* Content */}
        <div ref={scrollContainerRef} className="relative z-10 flex-1 overflow-y-auto">

          {/* Unlock Status Badge - show for viewers with active unlock window */}
          {isSharedAccess && unlockExpiresAt && unlockRemainingMs !== null && unlockRemainingMs > 0 && (
            <div className="mx-4 mt-4">
              <div className="rounded-xl px-4 py-2.5 bg-green-50 border border-green-200 shadow-soft flex items-center gap-3">
                <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Unlock className="w-4 h-4 text-green-600" />
                </div>
                <p className="text-sm font-medium text-green-700">
                  Unlocked until {formatExpiryTime(unlockExpiresAt)}
                </p>
              </div>
            </div>
          )}

          {/* Sealing removed - living gift concept - creators can always add memories */}

          {/* Selection Mode Header - Mode-aware coloring */}
          {isSelectionMode && (
            <div className={`sticky top-0 z-20 text-white px-4 py-3 ${
              isGiverMode ? 'bg-violet-600' : 'bg-primary-600'
            }`}>
              <div className="flex items-center justify-between">
                <button
                  onClick={toggleSelectionMode}
                  className="flex items-center gap-2 text-white/90 hover:text-white"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  Cancel
                </button>
                <span className="font-medium">{selectedIds.size} selected</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={selectAllMemories}
                    className="px-3 py-1 text-sm bg-white/20 hover:bg-white/30 rounded-lg transition-colors"
                  >
                    Select All
                  </button>
                  <button
                    onClick={() => setShowBulkDeleteConfirm(true)}
                    disabled={selectedIds.size === 0}
                    className={`flex items-center gap-1 px-3 py-1 text-sm rounded-lg transition-colors ${
                      selectedIds.size === 0
                        ? 'bg-white/10 text-white/50 cursor-not-allowed'
                        : 'bg-red-500 hover:bg-red-600'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    Delete
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Scan Failure Banner - shown when recipient reported trouble scanning */}
          {association?.scanFailureReportedAt && userRole === 'owner' && association?.triggerType === 'object' && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mx-4 mb-3 flex items-center justify-between">
              <div>
                <p className="text-amber-800 font-medium text-sm">Scanning trouble reported</p>
                <p className="text-amber-600 text-xs">Reference photos may need updating</p>
              </div>
              <button
                onClick={() => onNavigate('object-photo-capture', { reregisterQrId: qrId, objectName: association.objectName })}
                className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1 flex-shrink-0"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Retake
              </button>
            </div>
          )}

          {/* Gallery Experience Banner - only for owners in Create mode */}
          {shouldShowGalleryBanner && (
            <div className="px-4 mb-3">
              <GalleryExperienceBanner
                onPreview={() => setShowSlideshow(true)}
                onDismiss={handleDismissGalleryBanner}
              />
            </div>
          )}

          {/* Gallery Experience Hero Modal */}
          <HeroModal
            isOpen={showGalleryTooltip && !shouldShowGalleryBanner}
            onClose={handleDismissGalleryTooltip}
            photo={association?.objectPhoto || memories[0]?.thumbnail}
            photoAlt={association?.objectName || 'Gallery'}
            photoHeight="lg"
            gradientColor="violet"
            badge={<Sparkles className="w-6 h-6 text-violet-600" />}
            badgeColor="violet"
          >
            {/* Intro */}
            <p className="text-warm-600 text-sm mb-4 leading-relaxed">
              Create a narrated slideshow that viewers will see after scanning this MemryBox.
            </p>

            {/* Steps List */}
            <div className="space-y-3 mb-5">
              <div className="flex items-start gap-3 p-3 bg-warm-100 rounded-lg">
                <div className="flex-shrink-0 w-7 h-7 bg-blue-500 text-white rounded-full flex items-center justify-center font-bold text-sm">
                  1
                </div>
                <div className="text-left">
                  <h4 className="font-semibold text-warm-900 mb-0.5 text-sm">Arrange</h4>
                  <p className="text-xs text-warm-600">Order your memories to tell the perfect story</p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-warm-100 rounded-lg">
                <div className="flex-shrink-0 w-7 h-7 bg-red-500 text-white rounded-full flex items-center justify-center font-bold text-sm">
                  2
                </div>
                <div className="text-left">
                  <h4 className="font-semibold text-warm-900 mb-0.5 text-sm">Record</h4>
                  <p className="text-xs text-warm-600">Add your voice narrating the story</p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-warm-100 rounded-lg">
                <div className="flex-shrink-0 w-7 h-7 bg-violet-500 text-white rounded-full flex items-center justify-center font-bold text-sm">
                  3
                </div>
                <div className="text-left">
                  <h4 className="font-semibold text-warm-900 mb-0.5 text-sm">Review</h4>
                  <p className="text-xs text-warm-600">Preview the final slideshow experience</p>
                </div>
              </div>
            </div>

            {/* Action Button */}
            <button
              onClick={handleDismissGalleryTooltip}
              className="w-full px-4 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 active:from-violet-700 active:to-purple-800 transition-colors shadow-md"
            >
              Got it, let's create!
            </button>
          </HeroModal>

          {/* Gallery 3-Step Workflow Toolbar - Tab-style interface */}
          {/* Hide tabs when Gallery is published (show only when editing draft or not yet published) */}
          {!isSelectionMode && isGiverMode && association?.visibilityMode === 'public' &&
            !(galleryStatus === 'published' && !isEditingPublishedGallery) && (
            <div
              className="sticky top-0 z-10 bg-violet-50/30 backdrop-blur-sm border-b border-violet-200 transition-all duration-300 ease-out"
              style={{
                animation: 'slideDownFade 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards'
              }}
            >
              <div className="max-w-3xl mx-auto px-4">
                {/* Tabs Row */}
                <div className="flex items-end gap-1 pt-2">
                  {/* Tab 1: Arrange */}
                  <StepButton
                    stepNumber={1}
                    label="1. Arrange"
                    icon={<ArrowUpDown className="w-4 h-4" />}
                    state={getArrangeState()}
                    onClick={handleArrangeClick}
                    isActive={isArrangeMode}
                    showInfoIcon={false}
                  />

                  {/* Tab 2: Narrate */}
                  <StepButton
                    stepNumber={2}
                    label="2. Narrate"
                    icon={<Mic className="w-4 h-4" />}
                    state={getRecordState()}
                    showInfoIcon={false}
                    onClick={() => {
                      // If already in record mode, do nothing (stay in the tab)
                      if (isRecordMode) {
                        return
                      }

                      // Exit arrange mode if active (don't auto-save, just exit)
                      if (isArrangeMode) {
                        setIsArrangeMode(false)
                      }

                      // Enter record mode immediately (instant UI response)
                      setIsRecordMode(true)
                      setCurrentSlideIndex(0)
                      setNavigationTimeline([])
                      setRecordingDuration(0)
                      setInlineRecordingState('idle')
                    }}
                    disabled={false}
                    isActive={isRecordMode}
                  />

                </div>
              </div>
            </div>
          )}

          {/* Gallery Status Banner - Show for all Gallery statuses */}
          {!isSelectionMode && isGiverMode && association?.visibilityMode === 'public' && (galleryStatus === 'published' || galleryStatus === 'unpublished' || galleryStatus === 'draft' || isEditingPublishedGallery) && (
            <div className="px-4 pt-2">
              <GalleryStatusBanner
                status={isEditingPublishedGallery ? 'draft' : (galleryStatus === 'none' ? 'draft' : galleryStatus)}
                version={narrationData?.version || 1}
                onEdit={galleryStatus === 'published' && !isEditingPublishedGallery ? handleEditGallery : undefined}
                onUnpublish={isGalleryPublished ? () => setShowUnpublishConfirm(true) : undefined}
                onCancelEdit={isEditingPublishedGallery ? () => setShowCancelEditConfirm(true) : undefined}
                isEditingDraft={isEditingPublishedGallery}
                isEditingLoading={isEnteringEditMode}
              />
            </div>
          )}

          {/* Published Gallery Preview Card - Premium Theater Marquee Design */}
          {!isSelectionMode && isGiverMode && association?.visibilityMode === 'public' &&
            galleryStatus === 'published' && !isEditingPublishedGallery && narrationData && memories.length > 0 && (
            <div className="px-4 pt-4">
              <button
                onClick={() => setShowPublishedPreview(true)}
                className="w-full group relative overflow-hidden rounded-3xl transition-all duration-300 active:scale-[0.98]"
                style={{
                  boxShadow: '0 8px 40px rgba(139, 0, 0, 0.25), 0 0 0 1px rgba(218, 165, 32, 0.3)'
                }}
              >
                {/* Theatrical curtain background pattern */}
                <div
                  className="absolute inset-0 opacity-[0.03]"
                  style={{
                    backgroundImage: `repeating-linear-gradient(
                      0deg,
                      transparent,
                      transparent 2px,
                      rgba(139, 0, 0, 0.8) 2px,
                      rgba(139, 0, 0, 0.8) 4px
                    )`
                  }}
                />

                {/* Main content container with burgundy gradient */}
                <div className="relative bg-gradient-to-br from-red-950 via-red-900 to-amber-950 overflow-hidden">

                  {/* Animated marquee lights border */}
                  <div
                    className="absolute top-0 left-0 right-0 h-1.5 opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #DAA520 0%, #FFD700 25%, #DAA520 50%, #FFD700 75%, #DAA520 100%)',
                      backgroundSize: '200% 100%',
                      animation: 'marquee-lights 3s linear infinite'
                    }}
                  />

                  {/* "LIVE EXPERIENCE" Badge with pulsing glow */}
                  <div className="pt-6 pb-3 px-5 flex justify-center">
                    <div
                      className="relative inline-flex items-center gap-2 bg-gradient-to-r from-red-600 to-red-700 px-4 py-2 rounded-full"
                      style={{
                        boxShadow: '0 0 30px rgba(220, 38, 38, 0.6), inset 0 1px 2px rgba(255,255,255,0.3)',
                        animation: 'live-pulse 2s ease-in-out infinite'
                      }}
                    >
                      <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
                      <span className="text-white text-xs font-black tracking-widest uppercase" style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}>
                        Live Experience
                      </span>
                    </div>
                  </div>

                  {/* Subheading */}
                  <div className="px-5 pb-4">
                    <p className="text-center text-amber-200/90 text-sm font-medium tracking-wide">
                      What Explorers See When They Scan
                    </p>
                  </div>

                  {/* Theater stage with first memory thumbnail */}
                  <div className="relative mx-5 mb-5 rounded-2xl overflow-hidden" style={{ aspectRatio: '16/10' }}>
                    {/* Spotlight glow effect */}
                    <div
                      className="absolute inset-0 pointer-events-none z-10"
                      style={{
                        background: 'radial-gradient(ellipse at center, transparent 0%, rgba(0,0,0,0.4) 100%)',
                      }}
                    />

                    {/* First memory image */}
                    {memories[0]?.thumbnail && !isPlaceholderThumbnail(memories[0].thumbnail) ? (
                      <img
                        src={memories[0].thumbnail}
                        alt="Gallery preview"
                        className="w-full h-full object-cover"
                        style={{ imageOrientation: 'from-image' }}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-violet-200 via-purple-200 to-pink-200" />
                    )}

                    {/* Golden frame overlay */}
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        boxShadow: 'inset 0 0 0 3px rgba(218, 165, 32, 0.4), inset 0 0 20px rgba(218, 165, 32, 0.1)'
                      }}
                    />

                    {/* Center play icon with spotlight */}
                    <div className="absolute inset-0 flex items-center justify-center z-20">
                      <div
                        className="relative w-24 h-24 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform duration-500"
                        style={{
                          background: 'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.9) 100%)',
                          boxShadow: '0 8px 32px rgba(0,0,0,0.3), 0 0 60px rgba(255,215,0,0.4)'
                        }}
                      >
                        <Play className="w-12 h-12 text-red-600 ml-1.5" fill="currentColor" />

                        {/* Pulsing ring */}
                        <div
                          className="absolute inset-0 rounded-full border-4 border-amber-400/50"
                          style={{ animation: 'spotlight-ring 2s ease-in-out infinite' }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Stats bar with gold accent */}
                  <div className="px-5 pb-4 flex items-center justify-center gap-6">
                    <div className="flex items-center gap-2 text-amber-200">
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm12 12H4l4-8 3 6 2-4 3 6z" clipRule="evenodd" />
                      </svg>
                      <span className="font-bold text-sm">{memories.length} {memories.length === 1 ? 'Slide' : 'Slides'}</span>
                    </div>

                    {narrationData.duration && (
                      <>
                        <div className="w-1 h-1 rounded-full bg-amber-400/60" />
                        <div className="flex items-center gap-2 text-amber-200">
                          <Mic className="w-5 h-5" />
                          <span className="font-bold text-sm">
                            {Math.floor(narrationData.duration / 60)}:{(narrationData.duration % 60).toString().padStart(2, '0')} narration
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Call to action with golden button */}
                  <div className="px-5 pb-6">
                    <div
                      className="w-full bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-500 py-4 rounded-xl text-center font-black text-red-950 text-base tracking-wide uppercase group-hover:shadow-2xl transition-shadow duration-300"
                      style={{
                        boxShadow: '0 4px 20px rgba(218, 165, 32, 0.4), inset 0 1px 2px rgba(255,255,255,0.5)',
                        backgroundSize: '200% 100%',
                        animation: 'golden-shimmer 3s ease infinite'
                      }}
                    >
                      🎬 Watch Your Gallery Experience
                    </div>
                  </div>

                </div>
              </button>

              {/* CSS Animations */}
              <style>{`
                @keyframes marquee-lights {
                  0% { background-position: 0% 0%; }
                  100% { background-position: 200% 0%; }
                }
                @keyframes live-pulse {
                  0%, 100% {
                    box-shadow: 0 0 30px rgba(220, 38, 38, 0.6), inset 0 1px 2px rgba(255,255,255,0.3);
                  }
                  50% {
                    box-shadow: 0 0 45px rgba(220, 38, 38, 0.9), inset 0 1px 2px rgba(255,255,255,0.4);
                  }
                }
                @keyframes spotlight-ring {
                  0%, 100% {
                    transform: scale(1);
                    opacity: 0.5;
                  }
                  50% {
                    transform: scale(1.15);
                    opacity: 0;
                  }
                }
                @keyframes golden-shimmer {
                  0% { background-position: 0% 0%; }
                  50% { background-position: 100% 0%; }
                  100% { background-position: 0% 0%; }
                }
              `}</style>
            </div>
          )}

          {/* Memory Content - Hide in Published View (show only preview card) */}
          {!(association?.visibilityMode === 'public' && galleryStatus === 'published' && !isEditingPublishedGallery) && (
          <div className="p-4 pb-24">
            {!hasFetchedMemories.current && memories.length === 0 ? (
              /* Initial loading state - spinner in memory area only */
              <div className="flex flex-col items-center justify-center py-16">
                <div className="w-12 h-12 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin mb-4" />
                <p className="text-warm-600 text-sm">Loading memories...</p>
              </div>
            ) : memories.length === 0 ? (
              /* Empty State with Add Memories CTA - compact for small screens */
              <div className="flex flex-col items-center pt-2 pb-4 px-4 text-center">
                {userRole === 'viewer' ? (
                  <>
                    <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-4 bg-warm-50/90 rounded-2xl flex items-center justify-center shadow-medium backdrop-blur-sm">
                      <div className="text-3xl sm:text-4xl">🎁</div>
                    </div>
                    <h3 className="text-lg sm:text-xl font-semibold text-warm-800 mb-3">
                      Your MemryBox is being prepared
                    </h3>
                    <p className="text-warm-700 leading-relaxed max-w-sm mb-2 text-sm">
                      The person who created this MemryBox hasn't added any memories yet.
                    </p>
                    <p className="text-warm-500 text-xs sm:text-sm">
                      Check back soon — they may still be adding special moments for you!
                    </p>
                  </>
                ) : qrId.startsWith('obj_') && association?.indexingComplete !== true && association?.visibilityMode !== 'public' ? (
                  /* Object still processing - enhanced empty state (Private MemryBoxes only) */
                  <div className="rounded-2xl p-5 sm:p-6 shadow-medium max-w-md w-full bg-gradient-to-br from-violet-50 to-purple-50 border border-violet-100">
                    <div className="flex flex-col items-center">
                      {/* Processing indicator */}
                      <span className="relative flex h-3 w-3 mb-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-violet-500"></span>
                      </span>

                      {/* Main heading - emphasize the wait time */}
                      <h3 className="text-xl sm:text-2xl font-bold text-warm-800 mb-1 text-center">
                        Now Processing Photos
                      </h3>
                      <p className="text-violet-600 font-semibold mb-1">
                        Processing takes 30-60 min
                      </p>
                      <p className="text-warm-500 text-sm mb-4 text-center flex items-center justify-center gap-1.5">
                        <span>📧</span> You will be emailed when complete
                      </p>

                      {/* Rotating prompt carousel - whimsical style */}
                      <div className="bg-gradient-to-br from-violet-100/80 to-purple-100/60 rounded-2xl p-5 mb-4 w-full border border-violet-200/50">
                        <p className="text-xs font-semibold text-violet-600 uppercase tracking-wide mb-3 text-center">While you wait, add Memories!</p>
                        <div className="flex flex-col items-center justify-center h-[7.5rem]">
                          <span
                            className="text-4xl mb-2 animate-fade-in-up"
                          >
                            {emptyStatePrompts[0].emoji}
                          </span>
                          <p
                            className="text-warm-700 text-base italic text-center animate-fade-in leading-relaxed px-2"
                          >
                            "{emptyStatePrompts[0].text}"
                          </p>
                        </div>
                      </div>

                      {/* CTA Button */}
                      <button
                        onClick={handleAddMemory}
                        className="w-full bg-violet-500 hover:bg-violet-600 active:bg-violet-700 text-white py-3 px-6 rounded-xl font-semibold text-base flex items-center justify-center gap-2 shadow-medium transition-all transform active:scale-98"
                      >
                        <Plus className="w-5 h-5" weight="duotone" />
                        Add Your First Memory
                      </button>

                      <style>{`
                        @keyframes fade-in-up {
                          0% { opacity: 0; transform: translateY(8px) scale(0.9); }
                          100% { opacity: 1; transform: translateY(0) scale(1); }
                        }
                        @keyframes fade-in {
                          0% { opacity: 0; transform: translateY(4px); }
                          100% { opacity: 1; transform: translateY(0); }
                        }
                        .animate-fade-in-up {
                          animation: fade-in-up 0.4s ease-out forwards;
                        }
                        .animate-fade-in {
                          animation: fade-in 0.4s ease-out forwards;
                        }
                      `}</style>
                    </div>
                  </div>
                ) : (
                  /* Normal empty state - object ready or QR code */
                  <div className={`rounded-2xl p-4 sm:p-6 shadow-medium max-w-sm w-full ${
                    isGiverMode
                      ? 'bg-gradient-to-br from-violet-50 to-purple-50 border border-violet-100'
                      : 'bg-gradient-to-br from-primary-50 to-sepia-50 border border-primary-100'
                  }`}>
                    <div className="flex flex-col items-center">
                      <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl flex items-center justify-center shadow-btn mb-3 transition-all duration-300 ${
                        isGiverMode
                          ? 'bg-gradient-to-br from-violet-500 to-violet-600'
                          : 'bg-gradient-to-br from-primary-500 to-primary-600'
                      }`}>
                        <span
                          className="text-2xl sm:text-3xl animate-fade-in-up"
                        >
                          {association?.visibilityMode === 'public' ? '🎬' : emptyStatePrompts[0].emoji}
                        </span>
                      </div>
                      <h3 className="text-lg sm:text-xl font-bold text-warm-800 mb-1.5 text-center">
                        {association?.visibilityMode === 'public'
                          ? 'Ready to Build Your Gallery?'
                          : 'Add Memories!'}
                      </h3>
                      <p
                        className="text-warm-600 text-xs sm:text-sm mb-3 text-center min-h-[2.5rem] flex items-center justify-center animate-fade-in"
                      >
                        {association?.visibilityMode === 'public'
                          ? 'Add photos, arrange them in order, then record narration to create a guided experience for viewers'
                          : emptyStatePrompts[0].text}
                      </p>
                      <style>{`
                        @keyframes fade-in-up {
                          0% { opacity: 0; transform: translateY(8px) scale(0.9); }
                          100% { opacity: 1; transform: translateY(0) scale(1); }
                        }
                        @keyframes fade-in {
                          0% { opacity: 0; transform: translateY(4px); }
                          100% { opacity: 1; transform: translateY(0); }
                        }
                        .animate-fade-in-up {
                          animation: fade-in-up 0.4s ease-out forwards;
                        }
                        .animate-fade-in {
                          animation: fade-in 0.4s ease-out forwards;
                        }
                      `}</style>
                      <button
                        onClick={handleAddMemory}
                        className={`w-full text-white py-2.5 px-4 sm:py-3 sm:px-6 rounded-xl font-semibold text-sm sm:text-base flex items-center justify-center gap-2 shadow-medium transition-all transform active:scale-98 ${
                          isGiverMode
                            ? 'bg-violet-500 hover:bg-violet-600 active:bg-violet-700'
                            : 'bg-primary-500 hover:bg-primary-600 active:bg-primary-700'
                        }`}
                      >
                        <Plus className="w-4 h-4 sm:w-5 sm:h-5" weight="duotone" />
                        {association?.visibilityMode === 'public'
                          ? 'Add Photos to Start'
                          : 'Add Your First Memory'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : displayedMemories.length === 0 ? (
              /* No results after filtering */
              <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
                <div className="w-20 h-20 mx-auto mb-4 bg-warm-50/90 rounded-xl flex items-center justify-center shadow-medium backdrop-blur-sm">
                  <div className="text-3xl">🔍</div>
                </div>
                <h3 className="text-lg font-semibold text-warm-800 mb-2">No matches</h3>
                <p className="text-warm-600 text-sm">
                  No {filterType === 'all' ? 'files' : filterType + 's'} found.
                </p>
                <button
                  onClick={() => setFilterType('all')}
                  className="mt-4 text-primary-600 hover:text-primary-700 text-sm font-medium"
                >
                  Clear filter
                </button>
              </div>
            ) : isRecordMode ? (
              /* Record Mode - Inline Recording UI */
              <div key="record-mode" className="bg-white rounded-b-2xl shadow-lg p-4 mb-6 animate-fade-in relative">
                {/* Loading overlay while saving recording */}
                {isSavingRecording && (
                  <div className="absolute inset-0 bg-white/90 backdrop-blur-sm rounded-b-2xl z-[60] flex flex-col items-center justify-center gap-3">
                    <svg className="animate-spin h-12 w-12 text-violet-500" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <p className="text-sm font-semibold text-violet-600">Saving your recording...</p>
                  </div>
                )}
                <div className="flex flex-col items-center justify-center">
                  {/* Instruction Banner - overlays content */}
                  {dismissedBanners.narrate && (
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 max-w-md w-full px-4 z-50 animate-in fade-in slide-in-from-top-2 duration-300">
                      {/* Pointer arrow pointing to Narrate tab (center) */}
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-b-[12px] border-b-amber-600"></div>
                      <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-red-600 text-white rounded-2xl px-5 py-2.5 shadow-2xl relative backdrop-blur-sm">
                        {/* Dismiss button */}
                        <button
                          onClick={() => setDismissedBanners(prev => ({ ...prev, narrate: true }))}
                          className="absolute top-2 right-2 text-white/70 hover:text-white transition-colors"
                          aria-label="Dismiss"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                        <p className="text-xs font-semibold text-center leading-snug pr-6">
                          Record your voice as you navigate through memrys
                        </p>
                      </div>
                    </div>
                  )}

                {/* Memory Preview with slide counter overlay - Compact height */}
                <div className="w-full max-w-lg mb-2 bg-black rounded-xl overflow-hidden shadow-lg relative flex items-center justify-center" style={{ height: '24vh' }}>
                  {(() => {
                    const memoriesToUse = arrangedMemories.length > 0 ? arrangedMemories : displayedMemories
                    const memory = memoriesToUse[currentSlideIndex]

                    if (!memory) return <div className="w-full h-full" />

                    if (memory.fileType === 'image') {
                      return (
                        <img
                          src={memory.thumbnail}
                          alt={memory.displayName || memory.fileName}
                          className="w-full h-full object-contain"
                        />
                      )
                    } else if (memory.fileType === 'video') {
                      return (
                        <video
                          src={memory.storageId}
                          className="w-full h-full object-contain"
                          muted
                        />
                      )
                    } else if (memory.fileType === 'audio') {
                      return (
                        <div className="w-full h-full flex items-center justify-center bg-warm-200">
                          <div className="text-4xl">🎵</div>
                        </div>
                      )
                    } else {
                      return (
                        <div className="w-full h-full flex items-center justify-center bg-warm-200">
                          <div className="text-4xl">📄</div>
                        </div>
                      )
                    }
                  })()}

                  {/* Bold orange numbered circle with count (matches Arrange view) */}
                  <div
                    className="absolute bottom-3 left-3 z-20 flex items-center justify-center text-white font-bold rounded-full shadow-2xl"
                    style={{
                      width: '56px',
                      height: '56px',
                      fontSize: '16px',
                      background: 'linear-gradient(135deg, #FF6B35 0%, #FF8C42 100%)',
                      boxShadow: '0 8px 32px rgba(255, 107, 53, 0.5), 0 0 0 3px rgba(255, 107, 53, 0.15), inset 0 2px 8px rgba(255, 255, 255, 0.2)'
                    }}
                  >
                    {currentSlideIndex + 1}/{(arrangedMemories.length > 0 ? arrangedMemories : displayedMemories).length}
                  </div>
                </div>

                {/* Recording Controls - Compact Cinematic Design */}
                <div className="w-full max-w-2xl space-y-2">
                  {/* Recording State Instruction - Always visible to guide users */}
                  <div
                    className={`backdrop-blur-sm border rounded-lg px-3 py-1.5 transition-all duration-300 ${
                      inlineRecordingState === 'recording'
                        ? 'bg-gradient-to-r from-amber-500/20 to-red-500/20 border-amber-400/50 animate-in fade-in slide-in-from-top-2 duration-500'
                        : 'bg-gradient-to-r from-amber-500/10 to-orange-500/10 border-amber-300/50'
                    }`}
                    style={inlineRecordingState === 'recording' ? {
                      animation: 'pulse-glow 2s ease-in-out infinite',
                      boxShadow: '0 0 15px rgba(251, 191, 36, 0.25)'
                    } : {}}
                  >
                    <div className="flex items-center gap-2">
                      {inlineRecordingState === 'recording' ? (
                        <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
                      ) : (
                        <span className="text-xs">🎬</span>
                      )}
                      <p className="text-xs font-bold text-warm-900">
                        Navigate slides while narrating
                      </p>
                    </div>
                  </div>

                  {/* Main Control Panel - Compact */}
                  <div className="bg-gradient-to-br from-warm-900 to-warm-800 rounded-xl p-3 shadow-2xl border border-warm-700">
                    <div className="flex items-center justify-between gap-3">
                      {/* Prev Button - Compact */}
                      <button
                        onClick={() => handleNavigateSlide('prev')}
                        disabled={currentSlideIndex === 0 || inlineRecordingState === 'idle'}
                        className={`group relative px-3 py-2 rounded-lg font-bold text-xs transition-all duration-300 min-w-[70px] ${
                          inlineRecordingState === 'recording'
                            ? 'bg-amber-500 hover:bg-amber-600 text-warm-900 shadow-lg shadow-amber-500/30 hover:shadow-amber-500/50 active:scale-95'
                            : 'bg-warm-700/50 text-warm-500 cursor-not-allowed'
                        } ${currentSlideIndex === 0 ? 'opacity-40' : 'opacity-100'}`}
                        style={inlineRecordingState === 'recording' && currentSlideIndex > 0 ? {
                          boxShadow: '0 0 20px rgba(251, 191, 36, 0.4)',
                          animation: 'button-glow 2s ease-in-out infinite'
                        } : {}}
                      >
                        <span className="flex items-center justify-center gap-1">
                          <svg className={`w-3.5 h-3.5 transition-transform ${inlineRecordingState === 'recording' ? 'group-hover:-translate-x-0.5' : ''}`} fill="currentColor" viewBox="0 0 24 24">
                            <path d="M15 19l-7-7 7-7" />
                          </svg>
                          Prev
                        </span>
                      </button>

                      {/* Center: Record Button + Timer - Compact */}
                      <div className="flex flex-col items-center gap-1">
                        {/* Timer Display - Compact */}
                        <div className="flex items-baseline gap-0.5">
                          <span className="text-xl font-bold text-amber-400 tracking-tight" style={{ fontFamily: 'monospace' }}>
                            {Math.floor(recordingDuration / 60)}:{(recordingDuration % 60).toString().padStart(2, '0')}
                          </span>
                          <span className="text-[10px] text-warm-400 font-medium">/5:00</span>
                        </div>

                        {/* Record/Stop Button - Compact */}
                        {inlineRecordingState === 'recording' ? (
                          <button
                            onClick={handleStopAndAutoSave}
                            disabled={isSavingRecording}
                            className="relative w-12 h-12 bg-red-600 hover:bg-red-700 rounded-xl flex items-center justify-center shadow-2xl transition-all duration-300 active:scale-95 group"
                            style={{
                              boxShadow: '0 0 30px rgba(220, 38, 38, 0.6), inset 0 1px 2px rgba(255,255,255,0.2)',
                              animation: 'recording-pulse 1.5s ease-in-out infinite'
                            }}
                          >
                            {isSavingRecording ? (
                              <svg className="animate-spin h-6 w-6 text-white" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                              </svg>
                            ) : (
                              <>
                                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                                  <rect x="7" y="7" width="10" height="10" rx="1.5" />
                                </svg>
                                <div className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-white rounded-full animate-pulse" />
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            onClick={startInlineRecording}
                            className="relative w-12 h-12 bg-red-600 hover:bg-red-700 rounded-full flex items-center justify-center shadow-2xl transition-all duration-300 hover:scale-110 active:scale-100 group"
                            style={{
                              boxShadow: '0 8px 30px rgba(220, 38, 38, 0.4), inset 0 1px 2px rgba(255,255,255,0.2)'
                            }}
                          >
                            <Mic className="w-6 h-6 text-white group-hover:scale-110 transition-transform" />
                            <div className="absolute inset-0 rounded-full border-2 border-red-400/30 animate-ping" />
                          </button>
                        )}

                        {/* Status Text - Compact */}
                        <span className="text-[10px] font-bold tracking-wide uppercase text-warm-400">
                          {inlineRecordingState === 'recording' ? 'Recording' : 'Ready'}
                        </span>
                      </div>

                      {/* Next Button - Compact */}
                      <button
                        onClick={() => handleNavigateSlide('next')}
                        disabled={currentSlideIndex === (arrangedMemories.length > 0 ? arrangedMemories : displayedMemories).length - 1 || inlineRecordingState === 'idle'}
                        className={`group relative px-3 py-2 rounded-lg font-bold text-xs transition-all duration-300 min-w-[70px] ${
                          inlineRecordingState === 'recording'
                            ? 'bg-amber-500 hover:bg-amber-600 text-warm-900 shadow-lg shadow-amber-500/30 hover:shadow-amber-500/50 active:scale-95'
                            : 'bg-warm-700/50 text-warm-500 cursor-not-allowed'
                        } ${currentSlideIndex === (arrangedMemories.length > 0 ? arrangedMemories : displayedMemories).length - 1 ? 'opacity-40' : 'opacity-100'}`}
                        style={inlineRecordingState === 'recording' && currentSlideIndex < (arrangedMemories.length > 0 ? arrangedMemories : displayedMemories).length - 1 ? {
                          boxShadow: '0 0 20px rgba(251, 191, 36, 0.4)',
                          animation: 'button-glow 2s ease-in-out infinite'
                        } : {}}
                      >
                        <span className="flex items-center justify-center gap-1">
                          Next
                          <svg className={`w-3.5 h-3.5 transition-transform ${inlineRecordingState === 'recording' ? 'group-hover:translate-x-0.5' : ''}`} fill="currentColor" viewBox="0 0 24 24">
                            <path d="M9 5l7 7-7 7" />
                          </svg>
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* CSS Animations */}
                <style>{`
                  @keyframes pulse-glow {
                    0%, 100% { box-shadow: 0 0 15px rgba(251, 191, 36, 0.25); }
                    50% { box-shadow: 0 0 20px rgba(251, 191, 36, 0.4); }
                  }
                  @keyframes recording-pulse {
                    0%, 100% {
                      box-shadow: 0 0 30px rgba(220, 38, 38, 0.6), inset 0 1px 2px rgba(255,255,255,0.2);
                    }
                    50% {
                      box-shadow: 0 0 45px rgba(220, 38, 38, 0.9), inset 0 1px 2px rgba(255,255,255,0.3);
                    }
                  }
                  @keyframes button-glow {
                    0%, 100% { box-shadow: 0 0 20px rgba(251, 191, 36, 0.4); }
                    50% { box-shadow: 0 0 28px rgba(251, 191, 36, 0.6); }
                  }
                `}</style>
              </div>
              </div>
            ) : viewMode === 'grid' ? (
              /* Memory Grid - Uses memoized MemoryGridCard */
              <div key={isArrangeMode ? "arrange-grid" : "normal-grid"} className={isArrangeMode ? "bg-white rounded-b-2xl shadow-lg p-6 mb-6 animate-fade-in relative" : ""}>
                {/* Arrange mode instruction banner - overlays content */}
                {isArrangeMode && dismissedBanners.arrange && (
                  <div className="absolute top-4 left-1/2 -translate-x-1/2 max-w-md w-full px-4 z-50 animate-in fade-in slide-in-from-top-2 duration-300">
                    {/* Pointer arrow pointing to Arrange tab (left) */}
                    <div className="absolute -top-3 left-16 w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-b-[12px] border-b-violet-500"></div>
                    <div className="bg-gradient-to-r from-violet-500 to-purple-500 text-white rounded-2xl px-6 py-3 shadow-2xl relative backdrop-blur-sm">
                      {/* Dismiss button */}
                      <button
                        onClick={() => setDismissedBanners(prev => ({ ...prev, arrange: true }))}
                        className="absolute top-2 right-2 text-white/70 hover:text-white transition-colors"
                        aria-label="Dismiss"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                      <p className="text-sm font-semibold text-center leading-snug pr-6">
                        Arrange memrys in order to tell your story
                      </p>
                    </div>
                  </div>
                )}
                <div ref={gridParent} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {(isArrangeMode ? arrangedMemories : displayedMemories).map((memory, index) => (
                  isArrangeMode ? (
                    // Arrange mode - show position and arrows (AutoAnimate handles animation)
                    <div key={memory.id} className="relative">
                      {/* Position badge */}
                      <div className="absolute top-2 left-2 bg-primary-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold z-10">
                        {index + 1}
                      </div>

                      {/* Delete button (bottom left) */}
                      <div className="absolute bottom-2 left-2 z-10">
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenMemoryDelete(memory)
                          }}
                          className="bg-white rounded-full p-1.5 shadow-md hover:bg-red-50 transition-all active:scale-95 border border-warm-200"
                          aria-label="Delete"
                        >
                          <Trash2 className="w-4 h-4 text-red-600" />
                        </button>
                      </div>

                      {/* Up/Down arrows */}
                      <div className="absolute top-2 right-2 flex flex-col gap-1 z-10">
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleMoveMemoryUp(memory.id)
                          }}
                          disabled={index === 0}
                          className="bg-white rounded-full p-1 shadow-md hover:bg-warm-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95"
                          aria-label="Move up"
                        >
                          <ChevronUp className="w-4 h-4 text-warm-700" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleMoveMemoryDown(memory.id)
                          }}
                          disabled={index === arrangedMemories.length - 1}
                          className="bg-white rounded-full p-1 shadow-md hover:bg-warm-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95"
                          aria-label="Move down"
                        >
                          <ChevronDown className="w-4 h-4 text-warm-700" />
                        </button>
                      </div>

                      {/* Existing MemoryGridCard */}
                      <MemoryGridCard
                        key={memory.id}
                        memory={memory}
                        onClick={() => handleCardClick(memory)}
                        isSelectionMode={false}
                        isSelected={false}
                        canEdit={false}
                        onRename={() => {}}
                        onDelete={() => {}}
                        hideTitle={true}
                      />
                    </div>
                  ) : (
                    // Normal mode - existing card
                    <MemoryGridCard
                      key={memory.id}
                      memory={memory}
                      onClick={() => handleCardClick(memory)}
                      isSelectionMode={isSelectionMode}
                      isSelected={selectedIds.has(memory.id)}
                      canEdit={userRole === 'owner' || userRole === 'editor'}
                      onRename={handleOpenMemoryRename}
                      onDelete={handleOpenMemoryDelete}
                    />
                  )
                ))}
                </div>
              </div>
            ) : (
              /* Memory List - Uses memoized MemoryListCard */
              <div key={isArrangeMode ? "arrange-list" : "normal-list"} className={isArrangeMode ? "bg-white rounded-b-2xl shadow-lg p-6 mb-6 animate-fade-in relative" : ""}>
                {/* Arrange mode instruction banner - overlays content */}
                {isArrangeMode && dismissedBanners.arrange && (
                  <div className="absolute top-4 left-1/2 -translate-x-1/2 max-w-md w-full px-4 z-50 animate-in fade-in slide-in-from-top-2 duration-300">
                    {/* Pointer arrow pointing to Arrange tab (left) */}
                    <div className="absolute -top-3 left-16 w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-b-[12px] border-b-violet-500"></div>
                    <div className="bg-gradient-to-r from-violet-500 to-purple-500 text-white rounded-2xl px-6 py-3 shadow-2xl relative backdrop-blur-sm">
                      {/* Dismiss button */}
                      <button
                        onClick={() => setDismissedBanners(prev => ({ ...prev, arrange: true }))}
                        className="absolute top-2 right-2 text-white/70 hover:text-white transition-colors"
                        aria-label="Dismiss"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                      <p className="text-sm font-semibold text-center leading-snug pr-6">
                        Arrange memrys in order to tell your story
                      </p>
                    </div>
                  </div>
                )}
                <div ref={listParent} className="space-y-3">
                {(isArrangeMode ? arrangedMemories : displayedMemories).map((memory, index) => (
                  isArrangeMode ? (
                    // Arrange mode - show position and arrows (AutoAnimate handles animation)
                    <div key={memory.id} className="relative flex items-center gap-2">
                      {/* Position badge with trash button */}
                      <div className="flex flex-col gap-1 flex-shrink-0">
                        <div className="bg-primary-500 text-white rounded-full w-8 h-8 flex items-center justify-center text-sm font-bold">
                          {index + 1}
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenMemoryDelete(memory)
                          }}
                          className="bg-white rounded-full p-1.5 shadow-md hover:bg-red-50 transition-all active:scale-95 border border-warm-200"
                          aria-label="Delete"
                        >
                          <Trash2 className="w-4 h-4 text-red-600" />
                        </button>
                      </div>

                      {/* Memory card - constrained width */}
                      <div className="flex-1 min-w-0">
                        <MemoryListCard
                          key={memory.id}
                          memory={memory}
                          onClick={() => handleCardClick(memory)}
                          isSelectionMode={false}
                          isSelected={false}
                          canEdit={false}
                          onRename={() => {}}
                          onDelete={() => {}}
                          showUploader={false}
                          hideTitle={true}
                        />
                      </div>

                      {/* Up/Down arrows */}
                      <div className="flex flex-col gap-1 flex-shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleMoveMemoryUp(memory.id)
                          }}
                          disabled={index === 0}
                          className="bg-white rounded-full p-2 shadow-md hover:bg-warm-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95 border border-warm-200"
                          aria-label="Move up"
                        >
                          <ChevronUp className="w-5 h-5 text-warm-700" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleMoveMemoryDown(memory.id)
                          }}
                          disabled={index === arrangedMemories.length - 1}
                          className="bg-white rounded-full p-2 shadow-md hover:bg-warm-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95 border border-warm-200"
                          aria-label="Move down"
                        >
                          <ChevronDown className="w-5 h-5 text-warm-700" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    // Normal mode - existing card
                    <MemoryListCard
                      key={memory.id}
                      memory={memory}
                      onClick={() => handleCardClick(memory)}
                      isSelectionMode={isSelectionMode}
                      isSelected={selectedIds.has(memory.id)}
                      canEdit={userRole === 'owner' || userRole === 'editor'}
                      onRename={handleOpenMemoryRename}
                      onDelete={handleOpenMemoryDelete}
                      showUploader={hasMultipleEditors}
                    />
                  )
                ))}
                </div>

                {/* Save Arrangement Button removed - auto-saves every 500ms */}
              </div>
            )}


          </div>
          )}

          {/* Sticky Bottom Upload Encouragement Banner - Compact design */}
          {/* COMMENTED OUT: Replaced with FAB button */}
          {/* {(userRole === 'owner' || userRole === 'editor') && memories.length > 0 && !isArrangeMode && !isRecordMode && !isReviewMode && showUploadBanner && (
            <div className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-20 safe-area-bottom animate-slide-up">
              <div className="bg-gradient-to-r from-violet-500/95 to-purple-600/95 backdrop-blur-md rounded-full shadow-xl border border-violet-400/30 py-2.5 px-4 max-w-md mx-auto">
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => setShowUploadBanner(false)}
                    className="text-white/60 hover:text-white transition-colors flex-shrink-0 -ml-1"
                    aria-label="Dismiss"
                  >
                    <X className="w-4 h-4" />
                  </button>

                  <span
                    key={`banner-emoji-${emptyStatePromptIndex}`}
                    className="text-xl flex-shrink-0 animate-fade-in-up"
                  >
                    {emptyStatePrompts[emptyStatePromptIndex].emoji}
                  </span>

                  <p
                    key={`banner-prompt-${emptyStatePromptIndex}`}
                    className="text-white text-xs flex-1 animate-fade-in leading-tight line-clamp-2"
                  >
                    {emptyStatePrompts[emptyStatePromptIndex].text}
                  </p>

                  <button
                    onClick={handleAddMemory}
                    className="bg-white hover:bg-warm-50 text-violet-600 py-1.5 px-3 rounded-full font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all flex-shrink-0 active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" weight="bold" />
                    Add
                  </button>
                </div>
              </div>

              <style>{`
                @keyframes slide-up {
                  from {
                    opacity: 0;
                    transform: translateY(100%);
                  }
                  to {
                    opacity: 1;
                    transform: translateY(0);
                  }
                }
                @keyframes fade-in-up {
                  0% { opacity: 0; transform: translateY(8px) scale(0.9); }
                  100% { opacity: 1; transform: translateY(0) scale(1); }
                }
                @keyframes fade-in {
                  0% { opacity: 0; transform: translateY(4px); }
                  100% { opacity: 1; transform: translateY(0); }
                }
                .animate-slide-up {
                  animation: slide-up 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
                .animate-fade-in-up {
                  animation: fade-in-up 0.4s ease-out forwards;
                }
                .animate-fade-in {
                  animation: fade-in 0.4s ease-out forwards;
                }
              `}</style>
            </div>
          )} */}

          {/* Arrange Mode Prompt Banner - Shows during arrange mode with rotating prompts */}
          {/* COMMENTED OUT: Replaced with FAB button */}
          {/* {isArrangeMode && showUploadBanner && (
            <div className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-20 safe-area-bottom animate-slide-up">
              <div className="bg-gradient-to-r from-violet-500/95 to-purple-600/95 backdrop-blur-md rounded-full shadow-xl border border-violet-400/30 py-2.5 px-4 max-w-md mx-auto">
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => setShowUploadBanner(false)}
                    className="text-white/60 hover:text-white transition-colors flex-shrink-0 -ml-1"
                    aria-label="Dismiss"
                  >
                    <X className="w-4 h-4" />
                  </button>

                  <span
                    key={`arrange-emoji-${emptyStatePromptIndex}`}
                    className="text-xl flex-shrink-0 animate-fade-in-up"
                  >
                    {emptyStatePrompts[emptyStatePromptIndex].emoji}
                  </span>

                  <p
                    key={`arrange-prompt-${emptyStatePromptIndex}`}
                    className="text-white text-xs flex-1 animate-fade-in leading-tight line-clamp-2"
                  >
                    {emptyStatePrompts[emptyStatePromptIndex].text}
                  </p>

                  <button
                    onClick={handleAddMemory}
                    className="bg-white hover:bg-warm-50 text-violet-600 py-1.5 px-3 rounded-full font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all flex-shrink-0 active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" weight="bold" />
                    Add
                  </button>
                </div>
              </div>
            </div>
          )} */}

          {/* Preview button removed - now available in top toolbar as Step 3 */}

          {/* Floating Action Button - Show in arrange mode and normal modes, hide during active record/review */}
          {(() => {
            const condition1 = userRole === 'owner'
            const condition2 = memories.length > 0
            // Hide during active recording in Gallery mode
            const condition3 = !(isRecordMode && isGiverMode && association?.visibilityMode === 'public')
            // Hide during Step 3 (Review) workflow state UNLESS we're in arrange mode
            const condition4 = !(narrationData && isGiverMode && association?.visibilityMode === 'public' && !isArrangeMode)
            // Hide when viewing Published Gallery theater card (read-only preview mode)
            const condition5 = !(association?.visibilityMode === 'public' && galleryStatus === 'published' && !isEditingPublishedGallery)
            const shouldShow = condition1 && condition2 && condition3 && condition4 && condition5

            return shouldShow
          })() && (
            <button
              onClick={handleAddMemory}
              className={`fixed bottom-6 right-6 w-14 h-14 text-white rounded-full shadow-elevated flex items-center justify-center transition-all transform hover:scale-110 active:scale-95 ${
                isGiverMode
                  ? 'bg-violet-500 hover:bg-violet-600 active:bg-violet-700'
                  : 'bg-primary-500 hover:bg-primary-600 active:bg-primary-700'
              }`}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            </button>
          )}

          {/* Info Button - Bottom left, opens welcome modal, hide during arrange mode, record mode, or workflow focus */}
          {!isArrangeMode && !isRecordMode && !(arrangeComplete && !narrationData && isGiverMode && association?.visibilityMode === 'public') && !(narrationData && isGiverMode && association?.visibilityMode === 'public') && (
            <button
              onClick={() => setShowWelcomeModal(true)}
              className="fixed bottom-6 left-6 w-10 h-10 bg-warm-100/90 hover:bg-warm-200 text-warm-600 rounded-full shadow-soft border border-warm-200 flex items-center justify-center transition-all"
              title="About this MemryBox"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </button>
          )}

          {/* Delete Confirmation Modal */}
          {showDeleteConfirm && selectedMemory && (
            <div className="fixed inset-0 bg-black/50 flex items-end justify-center z-50 p-4">
              <div className="bg-warm-50/95 backdrop-blur-sm rounded-t-2xl w-full max-w-md">
                <div className="p-6">
                  <h3 className="text-lg font-semibold text-warm-900 mb-2">
                    Delete Memory?
                  </h3>
                  <p className="text-warm-600 mb-6">
                    This will permanently delete "{selectedMemory.fileName}" from your {getDisplayName(association)} MemryBox.
                  </p>

                  <div className="flex gap-3">
                    <button
                      onClick={() => setShowDeleteConfirm(false)}
                      className="flex-1 bg-warm-100 hover:bg-warm-200 text-warm-900 px-4 py-3 rounded-xl font-medium transition-colors border border-warm-200 shadow-soft"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleDeleteMemory(selectedMemory)}
                      className="flex-1 bg-error hover:bg-red-700 text-white px-4 py-3 rounded-xl font-medium transition-colors shadow-soft"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Bulk Delete Confirmation Modal */}
          {showBulkDeleteConfirm && (
            <div className="fixed inset-0 bg-black/50 flex items-end justify-center z-50 p-4">
              <div className="bg-warm-50/95 backdrop-blur-sm rounded-t-2xl w-full max-w-md">
                <div className="p-6">
                  <h3 className="text-lg font-semibold text-warm-900 mb-2">
                    Delete {selectedIds.size} {selectedIds.size === 1 ? 'Memory' : 'Memories'}?
                  </h3>
                  <p className="text-warm-600 mb-6">
                    This will permanently delete the selected {selectedIds.size === 1 ? 'memory' : 'memories'} from your {getDisplayName(association)} MemryBox. This action cannot be undone.
                  </p>

                  <div className="flex gap-3">
                    <button
                      onClick={() => setShowBulkDeleteConfirm(false)}
                      className="flex-1 bg-warm-100 hover:bg-warm-200 text-warm-900 px-4 py-3 rounded-xl font-medium transition-colors border border-warm-200 shadow-soft"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleBulkDelete}
                      className="flex-1 bg-error hover:bg-red-700 text-white px-4 py-3 rounded-xl font-medium transition-colors shadow-soft"
                    >
                      Delete All
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Media Viewer Modal */}
          <MediaViewerModal
            isOpen={showMediaViewer}
            onClose={() => setShowMediaViewer(false)}
            memories={memories}
            initialIndex={viewerInitialIndex}
            canDelete={userRole === 'owner'} // Only owners can delete (collaborator hidden)
            qrId={qrId}  // For cache invalidation on audio/name updates
            hideComments={association?.visibilityMode === 'public'}  // Hide comments in gallery mode
            onMemoryUpdated={(updatedMemory) => {
              // Update the memory in the local state
              setMemories(prev => prev.map(m =>
                m.id === updatedMemory.id ? updatedMemory : m
              ))
            }}
            onDelete={(memory) => {
              setSelectedMemory(memory)
              setShowMediaViewer(false)
              setShowDeleteConfirm(true)
            }}
          />

          {/* Crypto Claim Modal */}
          {selectedCryptoMemory && selectedCryptoMemory.cryptoGift && (
            <CryptoClaimModal
              isOpen={showCryptoClaimModal}
              memory={selectedCryptoMemory}
              cryptoGift={selectedCryptoMemory.cryptoGift}
              qrId={qrId}
              currentUserAddress={user?.address}
              onClose={() => {
                setShowCryptoClaimModal(false)
                setSelectedCryptoMemory(null)
              }}
              onClaimed={handleCryptoClaimed}
            />
          )}

          {/* Add Memory Modal */}
          <AddMemoryModal
            isOpen={showAddMemoryModal}
            onClose={() => setShowAddMemoryModal(false)}
            qrId={qrId}
            onUploadComplete={handleUploadComplete}
            visibilityMode={association?.visibilityMode}
          />

          {/* Share Modal (only for owners) */}
          {userRole === 'owner' && (
            <ShareModal
              isOpen={showShareModal}
              onClose={() => setShowShareModal(false)}
              qrId={qrId}
              memryBoxName={getDisplayName(association)}
              objectPhoto={association?.objectPhoto}
              currentUserAddress={user?.address || ''}
              visibilityMode={association?.visibilityMode || 'social'}
              onShareChange={() => loadMemryBoxData(true)}
            />
          )}

          {/* Test Scan Prompt Modal - shown when trying to share unverified object MemryBox */}
          {userRole === 'owner' && (
            <TestScanPromptModal
              isOpen={showTestScanPrompt}
              objectName={association ? getDisplayName(association) : undefined}
              objectPhoto={association?.objectPhoto}
              isIndexing={association?.triggerType === 'object' && association?.indexingComplete === false}
              onClose={() => setShowTestScanPrompt(false)}
              onTestScan={handleTestScan}
            />
          )}

          {/* Indexing Progress Modal - shown when tapping progress in header */}
          {userRole === 'owner' && association && qrId.startsWith('obj_') && (
            <IndexingProgressModal
              isOpen={showIndexingModal}
              qrId={qrId}
              objectName={getDisplayName(association)}
              objectPhoto={association.objectPhoto}
              indexingComplete={association.indexingComplete === true}
              hasBeenReviewed={!!association.testVerifiedAt}
              onClose={() => setShowIndexingModal(false)}
              onAddMemory={handleAddMemory}
              onReview={() => {
                setShowIndexingModal(false)
                setShowTestScanPrompt(true)
              }}
              onComplete={() => loadMemryBoxData(true)}
            />
          )}

          {/* Welcome Message Recorder */}
          <WelcomeMessageRecorder
            isOpen={showWelcomeRecorder}
            onClose={() => setShowWelcomeRecorder(false)}
            onRecordingComplete={async (file: File, duration: number) => {
              setShowWelcomeRecorder(false)
              // Upload the welcome message
              try {
                await api.uploadWelcomeMessage(qrId, file, duration)
                // Reload data to show the new welcome message
                await loadMemryBoxData(true)
              } catch (error) {
                console.error('Failed to upload welcome message:', error)
              }
            }}
          />

          {/* Welcome Modal - Info about this MemryBox */}
          {showWelcomeModal && createPortal(
            <div
              className="fixed inset-0 z-[100] flex items-start justify-center p-3 sm:p-4 pt-safe overflow-y-auto bg-black/50 backdrop-blur-sm"
              onClick={(e) => {
                e.stopPropagation()
                e.preventDefault()
                setShowWelcomeModal(false)
              }}
              onTouchEnd={(e) => e.stopPropagation()}
            >
              <div
                className="relative bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden max-h-[90dvh] flex flex-col my-auto"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header with object photo */}
                <div className="relative flex-shrink-0">
                  {association?.objectPhoto ? (
                    <div className="w-full h-24 sm:h-36 relative">
                      <img
                        src={association?.objectPhoto}
                        alt={association?.displayName || 'MemryBox'}
                        className="w-full h-full object-cover"
                        style={{ imageOrientation: 'from-image' }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-warm-50" />
                    </div>
                  ) : (
                    <div className="w-full h-16 sm:h-24 bg-gradient-to-br from-primary-100 to-warm-100" />
                  )}

                  {/* Gift icon badge */}
                  <div className="absolute -bottom-5 sm:-bottom-6 left-1/2 -translate-x-1/2">
                    <div className="w-10 h-10 sm:w-12 sm:h-12 bg-primary-100 rounded-full flex items-center justify-center shadow-medium border-4 border-warm-50">
                      <span className="text-xl sm:text-2xl">🎁</span>
                    </div>
                  </div>
                </div>

                {/* Content - Different for owners vs viewers */}
                <div className="p-4 sm:p-6 pt-8 sm:pt-10 text-center overflow-y-auto flex-1">
                  <p className="text-primary-600 font-semibold mb-4">
                    "{association?.displayName || association?.userObjectName || association?.objectName || 'Your MemryBox'}"
                  </p>

                  {/* Info bullets - different content for owner vs viewer */}
                  <div className="bg-warm-100/70 rounded-xl p-3 sm:p-4 mb-3 sm:mb-4 text-left space-y-2 sm:space-y-3">
                    {userRole === 'owner' ? (
                      <>
                        {/* Owner-specific content */}
                        <div className="flex items-start gap-2 sm:gap-3">
                          <div className="w-7 h-7 sm:w-8 sm:h-8 bg-primary-100 rounded-lg flex items-center justify-center flex-shrink-0">
                            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary-600" weight="duotone" />
                          </div>
                          <div>
                            <p className="text-warm-700 text-sm font-medium">Add Your Memories</p>
                            <p className="text-warm-500 text-xs">Photos, videos, voice notes, or text</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2 sm:gap-3">
                          <div className="w-7 h-7 sm:w-8 sm:h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600" />
                          </div>
                          <div>
                            <p className="text-warm-700 text-sm font-medium">24-Hour Windows</p>
                            <p className="text-warm-500 text-xs">Scan to unlock, rescan anytime</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2 sm:gap-3">
                          <div className="w-7 h-7 sm:w-8 sm:h-8 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0">
                            <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-green-600" weight="duotone" />
                          </div>
                          <div>
                            <p className="text-warm-700 text-sm font-medium">A Living Keepsake</p>
                            <p className="text-warm-500 text-xs">Add new memories anytime</p>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Viewer-specific content */}
                        <div className="flex items-start gap-2 sm:gap-3">
                          <div className="w-7 h-7 sm:w-8 sm:h-8 bg-primary-100 rounded-lg flex items-center justify-center flex-shrink-0">
                            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary-600" />
                          </div>
                          <div>
                            <p className="text-warm-700 text-sm font-medium">Shared With You</p>
                            <p className="text-warm-500 text-xs">Explore the memories inside</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2 sm:gap-3">
                          <div className="w-7 h-7 sm:w-8 sm:h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600" />
                          </div>
                          <div>
                            <p className="text-warm-700 text-sm font-medium">24-Hour Windows</p>
                            <p className="text-warm-500 text-xs">Scan to unlock, rescan anytime</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2 sm:gap-3">
                          <div className="w-7 h-7 sm:w-8 sm:h-8 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0">
                            <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-green-600" weight="duotone" />
                          </div>
                          <div>
                            <p className="text-warm-700 text-sm font-medium">Always Growing</p>
                            <p className="text-warm-500 text-xs">New memories may be added over time</p>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* CTA Button - different for owner vs viewer, purple in Create mode */}
                  <button
                    onClick={async () => {
                      if (dontShowWelcomeAgain) {
                        await api.updateUserPreferences({ hideWelcomeModal: true })
                        setHideWelcomePreference(true)
                      }
                      setShowWelcomeModal(false)
                    }}
                    className={`w-full text-white py-3 sm:py-4 px-4 sm:px-6 rounded-xl font-semibold text-base sm:text-lg flex items-center justify-center gap-2 sm:gap-3 shadow-medium transition-all duration-200 transform active:scale-98 ${
                      isGiverMode
                        ? 'bg-gradient-to-r from-violet-500 to-violet-600 hover:from-violet-600 hover:to-violet-700'
                        : 'bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700'
                    }`}
                  >
                    {userRole === 'owner' ? (
                      <>
                        <Plus className="w-4 h-4 sm:w-5 sm:h-5" weight="duotone" />
                        Start Adding Memories
                      </>
                    ) : (
                      <>
                        <Heart className="w-4 h-4 sm:w-5 sm:h-5" weight="duotone" />
                        Explore Memories
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}
        </div>
      </div>

      {/* Rename Modal */}
      {showRenameModal && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-safe overflow-y-auto bg-black/50 backdrop-blur-sm"
          onClick={(e) => {
            e.stopPropagation()
            e.preventDefault()
            setShowRenameModal(false)
          }}
          onTouchEnd={(e) => e.stopPropagation()}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full shadow-xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-warm-200">
              <h2 className="text-lg font-semibold text-warm-800">Rename MemryBox</h2>
            </div>
            <div className="p-6">
              <label className="block text-sm font-medium text-warm-700 mb-2">
                Name
              </label>
              <input
                type="text"
                value={newMemryBoxName}
                onChange={(e) => setNewMemryBoxName(e.target.value)}
                className="w-full px-4 py-3 bg-warm-50 border border-warm-200 rounded-xl text-warm-800 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-primary-400"
                placeholder="Enter a name for your MemryBox"
                maxLength={30}
                autoFocus
              />
            </div>
            <div className="px-6 pb-6 flex gap-3">
              <button
                onClick={() => setShowRenameModal(false)}
                className="flex-1 py-3 bg-warm-100 hover:bg-warm-200 rounded-xl font-medium text-warm-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleRenameMemryBox}
                disabled={isRenaming || !newMemryBoxName.trim()}
                className={`flex-1 py-3 rounded-xl font-semibold text-white transition-colors flex items-center justify-center gap-2 ${
                  isGiverMode
                    ? 'bg-violet-500 hover:bg-violet-600 disabled:bg-violet-300'
                    : 'bg-primary-500 hover:bg-primary-600 disabled:bg-primary-300'
                }`}
              >
                {isRenaming ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Saving...
                  </>
                ) : (
                  'Save'
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Delete MemryBox Confirmation Modal */}
      {showDeleteMemryBoxConfirm && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-safe overflow-y-auto bg-black/50 backdrop-blur-sm"
          onClick={(e) => {
            e.stopPropagation()
            e.preventDefault()
            setShowDeleteMemryBoxConfirm(false)
          }}
          onTouchEnd={(e) => e.stopPropagation()}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full shadow-xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-red-50 px-6 py-5 border-b border-red-200">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                  <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-warm-800">Delete MemryBox?</h2>
                  <p className="text-sm text-warm-500">This cannot be undone</p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-6">
              <p className="text-sm text-warm-700 mb-4">
                Are you sure you want to delete <strong>"{getDisplayName(association)}"</strong>?
              </p>
              <ul className="space-y-2 mb-6">
                <li className="flex items-start gap-2 text-sm text-warm-600">
                  <svg className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  All memories inside will be permanently deleted
                </li>
                <li className="flex items-start gap-2 text-sm text-warm-600">
                  <svg className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  Anyone you shared with will lose access
                </li>
                <li className="flex items-start gap-2 text-sm text-warm-600">
                  <svg className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  The physical object will no longer trigger this MemryBox
                </li>
              </ul>

              {/* Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeleteMemryBoxConfirm(false)}
                  className="flex-1 py-3 bg-warm-100 hover:bg-warm-200 rounded-xl font-medium text-warm-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteMemryBox}
                  disabled={isDeletingMemryBox}
                  className="flex-1 py-3 bg-red-500 hover:bg-red-600 disabled:bg-red-300 rounded-xl font-semibold text-white transition-colors flex items-center justify-center gap-2"
                >
                  {isDeletingMemryBox ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Deleting...
                    </>
                  ) : (
                    'Delete Forever'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Unpublish Gallery Confirmation Modal */}
      {showUnpublishConfirm && createPortal(
        <div className="fixed inset-0 z-[200] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full animate-slideUp">
            {/* Header */}
            <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-t-2xl p-6">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <EyeOff className="w-6 h-6 text-amber-600" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-amber-900">Unpublish Gallery?</h2>
                  <p className="text-sm text-amber-700">This will take your Gallery offline</p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-6">
              <p className="text-sm text-warm-700 mb-4">
                Your Gallery Experience will be hidden from all explorers until you re-publish.
              </p>
              <ul className="space-y-2 mb-6">
                <li className="flex items-start gap-2 text-sm text-warm-600">
                  <svg className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Explorers will see "This MemryBox is temporarily unavailable"
                </li>
                <li className="flex items-start gap-2 text-sm text-warm-600">
                  <svg className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Your Gallery data stays safe - you can re-publish anytime
                </li>
                <li className="flex items-start gap-2 text-sm text-warm-600">
                  <svg className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  You can edit freely while unpublished
                </li>
              </ul>

              {/* Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={() => setShowUnpublishConfirm(false)}
                  className="flex-1 py-3 bg-warm-100 hover:bg-warm-200 rounded-xl font-medium text-warm-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUnpublish}
                  disabled={isUnpublishing}
                  className="flex-1 py-3 bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 rounded-xl font-semibold text-white transition-colors flex items-center justify-center gap-2"
                >
                  {isUnpublishing ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Unpublishing...
                    </>
                  ) : (
                    'Unpublish'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Cancel Editing Confirmation Modal */}
      {showCancelEditConfirm && createPortal(
        <div className="fixed inset-0 z-[200] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full animate-slideUp">
            {/* Header */}
            <div className="bg-gradient-to-br from-violet-50 to-purple-50 rounded-t-2xl p-6">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 bg-violet-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <AlertCircle className="w-6 h-6 text-violet-600" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-violet-900">Cancel Editing?</h2>
                  <p className="text-sm text-violet-700">Your changes will be lost</p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-6">
              <p className="text-sm text-warm-700 mb-6">
                Any changes you made while editing (reordering, adding memories, recording narration) will be discarded. The published Gallery will remain unchanged.
              </p>

              {/* Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={() => setShowCancelEditConfirm(false)}
                  className="flex-1 py-3 bg-warm-100 hover:bg-warm-200 rounded-xl font-medium text-warm-700 transition-colors"
                >
                  Keep Editing
                </button>
                <button
                  onClick={async () => {
                    setShowCancelEditConfirm(false)
                    await handleCancelEditGallery()
                  }}
                  className="flex-1 py-3 bg-violet-500 hover:bg-violet-600 rounded-xl font-semibold text-white transition-colors"
                >
                  Discard Changes
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Individual Memory Rename Modal */}
      {showMemoryRenameModal && memoryToRename && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-safe overflow-y-auto bg-black/50 backdrop-blur-sm"
          onClick={(e) => {
            e.stopPropagation()
            e.preventDefault()
            setShowMemoryRenameModal(false)
            setMemoryToRename(null)
          }}
          onTouchEnd={(e) => e.stopPropagation()}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full shadow-xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-warm-200">
              <h2 className="text-lg font-semibold text-warm-800">Rename Memory</h2>
            </div>
            <div className="p-6">
              <label className="block text-sm font-medium text-warm-700 mb-2">
                Name
              </label>
              <input
                type="text"
                value={newMemoryName}
                onChange={(e) => setNewMemoryName(e.target.value)}
                className="w-full px-4 py-3 bg-warm-50 border border-warm-200 rounded-xl text-warm-800 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-primary-400"
                placeholder="Enter a name for this memory"
                maxLength={50}
                autoFocus
              />
            </div>
            <div className="px-6 pb-6 flex gap-3">
              <button
                onClick={() => {
                  setShowMemoryRenameModal(false)
                  setMemoryToRename(null)
                }}
                className="flex-1 py-3 bg-warm-100 hover:bg-warm-200 rounded-xl font-medium text-warm-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleRenameMemory}
                disabled={isRenamingMemory || !newMemoryName.trim()}
                className={`flex-1 py-3 rounded-xl font-semibold text-white transition-colors flex items-center justify-center gap-2 ${
                  isGiverMode
                    ? 'bg-violet-500 hover:bg-violet-600 disabled:bg-violet-300'
                    : 'bg-primary-500 hover:bg-primary-600 disabled:bg-primary-300'
                }`}
              >
                {isRenamingMemory ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Saving...
                  </>
                ) : (
                  'Save'
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Individual Memory Delete Confirmation Modal */}
      {showSingleMemoryDeleteConfirm && memoryToDelete && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-safe overflow-y-auto bg-black/50 backdrop-blur-sm"
          onClick={(e) => {
            e.stopPropagation()
            e.preventDefault()
            setShowSingleMemoryDeleteConfirm(false)
            setMemoryToDelete(null)
          }}
          onTouchEnd={(e) => e.stopPropagation()}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full shadow-xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-red-50 px-6 py-5 border-b border-red-200">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                  <Trash2 className="w-6 h-6 text-red-600" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-warm-800">Delete Memory?</h2>
                  <p className="text-sm text-warm-500">This cannot be undone</p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-6">
              <p className="text-sm text-warm-700 mb-6">
                Are you sure you want to delete <strong>"{getMemoryDisplayName(memoryToDelete)}"</strong>?
              </p>

              {/* Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowSingleMemoryDeleteConfirm(false)
                    setMemoryToDelete(null)
                  }}
                  className="flex-1 py-3 bg-warm-100 hover:bg-warm-200 rounded-xl font-medium text-warm-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteSingleMemory}
                  disabled={isDeletingSingleMemory}
                  className="flex-1 py-3 bg-red-500 hover:bg-red-600 disabled:bg-red-300 rounded-xl font-semibold text-white transition-colors flex items-center justify-center gap-2"
                >
                  {isDeletingSingleMemory ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Deleting...
                    </>
                  ) : (
                    'Delete'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Slideshow Modal */}
      <SlideshowModal
        isOpen={showSlideshow}
        onClose={() => {
          // In Explore mode, navigate back to Home instead of just closing
          // (prevents auto-reopen effect from triggering)
          if (!isGiverMode) {
            onNavigate('home')
          } else {
            setShowSlideshow(false)
          }
        }}
        memories={isArrangeMode ? arrangedMemories : displayedMemories}
        startIndex={0}
        narration={narrationData}
        narrationAudioUrl={narrationAudioUrl}
        showPublishButton={narrationData ? !narrationData.isPublished && reviewComplete : false}
        onPublish={handlePublish}
        isEditingDraft={false}
        isPublishing={_isUploadingNarration}
      />

      {/* Published Gallery Preview Modal - Shows what explorers see */}
      <SlideshowModal
        isOpen={showPublishedPreview}
        onClose={() => setShowPublishedPreview(false)}
        memories={displayedMemories}
        startIndex={0}
        narration={narrationData}
        narrationAudioUrl={narrationAudioUrl}
        showPublishButton={false}
        isEditingDraft={false}
        isPublishing={false}
      />

      {/* Narration Recorder Modal */}
      <NarrationRecorder
        isOpen={showNarrationRecorder}
        onClose={() => setShowNarrationRecorder(false)}
        memories={arrangedMemories.length > 0 ? arrangedMemories : displayedMemories}
        qrId={qrId}
        onComplete={handleRecordingComplete}
      />

      {/* Narration Preview Modal */}
      {recordedNarration && (
        <NarrationPreviewModal
          isOpen={showNarrationPreview}
          onClose={() => setShowNarrationPreview(false)}
          memories={arrangedMemories.length > 0 ? arrangedMemories : displayedMemories}
          audioFile={recordedNarration.audioFile}
          duration={recordedNarration.duration}
          navigationTimeline={recordedNarration.navigationTimeline}
          onReRecord={handleNarrationReRecord}
          onSave={handleNarrationSave}
        />
      )}

      {/* Success Modal - Mobile First */}
      {showSuccessModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-bold text-warm-800 mb-2">Success!</h3>
                <p className="text-sm text-warm-600 leading-relaxed">{successMessage}</p>
              </div>
              <button
                onClick={() => setShowSuccessModal(false)}
                className="w-full bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white py-3 px-6 rounded-xl font-semibold shadow-lg transition-all active:scale-95"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal - Review recording before publishing */}
      {showPreviewModal && narrationData && narrationAudioUrl && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-modal-title"
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={(e) => {
            e.stopPropagation()
            // Allow closing by clicking backdrop
            setShowPreviewModal(false)
            // Stop audio if playing
            if (isPreviewPlaying) {
              narrationAudioPreviewRef.current?.pause()
              setIsPreviewPlaying(false)
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative bg-warm-50 rounded-2xl shadow-2xl w-[min(500px,90vw)] max-h-[90vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
          >
            {/* Header - Cinema theatrical gradient */}
            <div className="relative bg-gradient-to-r from-amber-600 via-orange-600 to-red-700 p-5 text-center">
              {/* Close button */}
              <button
                onClick={() => {
                  setShowPreviewModal(false)
                  if (isPreviewPlaying) {
                    narrationAudioPreviewRef.current?.pause()
                    setIsPreviewPlaying(false)
                  }
                }}
                className="absolute top-3 right-3 w-9 h-9 flex items-center justify-center rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-sm transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5 text-white" />
              </button>

              <h2 id="preview-modal-title" className="text-xl font-bold text-white leading-tight">
                Preview Your MemryBox's Gallery Experience
              </h2>
              <p className="text-amber-100 text-xs mt-1.5 leading-snug">
                Viewers that scan your MemryBox will automatically see this Gallery Experience
              </p>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-hidden p-5 flex flex-col">
              {/* Slideshow preview */}
              <div className="w-full mb-4 bg-black rounded-xl overflow-hidden shadow-lg relative flex items-center justify-center" style={{ height: '40vh' }}>
                {(() => {
                  const memoriesToUse = arrangedMemories.length > 0 ? arrangedMemories : displayedMemories
                  const memory = memoriesToUse[previewSlideIndex]

                  if (!memory) return <div className="w-full h-full" />

                  if (memory.fileType === 'image') {
                    return (
                      <img
                        src={memory.thumbnail}
                        alt={memory.displayName || memory.fileName}
                        className="w-full h-full object-contain"
                      />
                    )
                  } else if (memory.fileType === 'video') {
                    return (
                      <video
                        src={memory.storageId}
                        className="w-full h-full object-contain"
                        muted={!isPreviewPlaying}
                      />
                    )
                  } else if (memory.fileType === 'audio') {
                    return (
                      <div className="w-full h-full flex items-center justify-center bg-warm-800">
                        <div className="text-8xl">🎵</div>
                      </div>
                    )
                  } else {
                    return (
                      <div className="w-full h-full flex items-center justify-center bg-warm-800">
                        <div className="text-8xl">📄</div>
                      </div>
                    )
                  }
                })()}

                {/* Slide counter overlay */}
                <div className="absolute top-4 right-4 bg-black/70 backdrop-blur-sm text-white px-3 py-1.5 rounded-full text-sm font-semibold shadow-lg">
                  {previewSlideIndex + 1} / {(arrangedMemories.length > 0 ? arrangedMemories : displayedMemories).length}
                </div>
              </div>

              {/* Hidden audio element for narration */}
              <audio
                ref={narrationAudioPreviewRef}
                src={narrationAudioUrl || undefined}
                className="hidden"
                onLoadedMetadata={() => {
                  console.log('🎵 [PreviewModal] Audio metadata loaded - ready to play')
                  console.log('🎵 [PreviewModal] Audio duration:', narrationAudioPreviewRef.current?.duration)
                }}
                onError={(e) => {
                  console.error('❌ [PreviewModal] Audio element error:', e)
                  console.error('❌ [PreviewModal] Audio src:', narrationAudioUrl)
                }}
                onEnded={() => {
                  console.log('✅ [PreviewModal] Audio playback ended')
                  setIsPreviewPlaying(false)
                  setPreviewSlideIndex(0) // Reset to first slide when ended
                }}
              />

              {/* Controls */}
              <div className="flex items-center justify-center gap-3">
                {/* Play/Pause button - Cinema orange gradient */}
                <button
                  onClick={() => {
                    if (isPreviewPlaying) {
                      console.log('⏸ [PreviewModal] Pausing audio')
                      narrationAudioPreviewRef.current?.pause()
                      setIsPreviewPlaying(false)
                    } else {
                      console.log('▶️ [PreviewModal] Attempting to play audio')
                      console.log('▶️ [PreviewModal] Audio src:', narrationAudioUrl)
                      console.log('▶️ [PreviewModal] Audio ref exists:', !!narrationAudioPreviewRef.current)

                      const playPromise = narrationAudioPreviewRef.current?.play()
                      if (playPromise !== undefined) {
                        playPromise.then(() => {
                          console.log('✅ [PreviewModal] Audio play() succeeded')
                          setIsPreviewPlaying(true)
                        }).catch((error) => {
                          console.error('❌ [PreviewModal] Audio play() failed:', error)
                        })
                      } else {
                        console.warn('⚠️ [PreviewModal] Audio play() returned undefined - ref might be null')
                      }
                    }
                  }}
                  className="bg-gradient-to-br from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-95"
                  style={{
                    boxShadow: '0 8px 24px rgba(255, 107, 53, 0.4), inset 0 2px 4px rgba(255, 255, 255, 0.2)'
                  }}
                  aria-label={isPreviewPlaying ? 'Pause' : 'Play'}
                >
                  {isPreviewPlaying ? (
                    <span className="text-2xl leading-none">⏸</span>
                  ) : (
                    <Play className="w-7 h-7" />
                  )}
                </button>

                {/* Publish button - Theatrical golden gradient */}
                <button
                  onClick={() => {
                    // Stop playback before publishing
                    if (isPreviewPlaying) {
                      narrationAudioPreviewRef.current?.pause()
                      setIsPreviewPlaying(false)
                    }
                    // Close modal
                    setShowPreviewModal(false)
                    // Trigger publish
                    handlePublish()
                  }}
                  disabled={_isUploadingNarration || narrationData.isPublished}
                  className="flex-1 max-w-[280px] bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-500 hover:from-emerald-600 hover:via-teal-600 hover:to-amber-600 disabled:from-gray-400 disabled:to-gray-500 disabled:cursor-not-allowed text-white px-6 py-3.5 rounded-xl font-bold text-base shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2"
                  style={{
                    boxShadow: '0 8px 24px rgba(16, 185, 129, 0.35)'
                  }}
                >
                  {_isUploadingNarration ? (
                    <>
                      <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Publishing...
                    </>
                  ) : narrationData.isPublished ? (
                    'Already Published'
                  ) : (
                    <>
                      <Check className="w-5 h-5" />
                      Publish Gallery
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Error Modal - Mobile First */}
      {showErrorModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-bold text-warm-800 mb-2">Error</h3>
                <p className="text-sm text-warm-600 leading-relaxed">{errorMessage}</p>
              </div>
              <button
                onClick={() => setShowErrorModal(false)}
                className="w-full bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white py-3 px-6 rounded-xl font-semibold shadow-lg transition-all active:scale-95"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Animation styles for tab transitions */}
      <style>{`
        @keyframes fade-in {
          from {
            opacity: 0;
            transform: translateY(-8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-fade-in {
          animation: fade-in 0.25s cubic-bezier(0.4, 0, 0.2, 1);
        }

        /* Smooth tab transitions */
        .tab-content-wrapper {
          transition: opacity 0.15s ease-in-out;
        }
      `}</style>

    </Layout>
  )
}