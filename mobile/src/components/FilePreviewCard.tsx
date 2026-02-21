import { File, FileText, Music, Video, Image, FileSpreadsheet, X } from 'lucide-react'
import { formatFileSize, type FileType } from '../utils/fileUtils'

interface FilePreviewCardProps {
  file: File
  preview: string | null
  thumbnail?: string | null // Video thumbnail (extracted frame)
  fileType: FileType
  onRemove?: () => void
  compact?: boolean // For multi-file grid view
}

/**
 * Reusable file preview card component
 * - Shows visual preview for images/videos
 * - Shows icon + name + size for other file types
 * - Supports compact mode for grid layouts
 */
export default function FilePreviewCard({
  file,
  preview,
  thumbnail,
  fileType,
  onRemove,
  compact = false
}: FilePreviewCardProps) {

  const getFileIcon = () => {
    switch (fileType) {
      case 'image': return <Image className="w-6 h-6 text-primary-600" />
      case 'video': return <Video className="w-6 h-6 text-red-600" />
      case 'audio': return <Music className="w-6 h-6 text-purple-600" />
      case 'text': return <FileText className="w-6 h-6 text-blue-600" />
      case 'document': return <FileSpreadsheet className="w-6 h-6 text-green-600" />
      default: return <File className="w-6 h-6 text-warm-600" />
    }
  }

  const getSmallIcon = () => {
    switch (fileType) {
      case 'image': return <Image className="w-4 h-4 text-primary-600" />
      case 'video': return <Video className="w-4 h-4 text-red-600" />
      case 'audio': return <Music className="w-4 h-4 text-purple-600" />
      case 'text': return <FileText className="w-4 h-4 text-blue-600" />
      case 'document': return <FileSpreadsheet className="w-4 h-4 text-green-600" />
      default: return <File className="w-4 h-4 text-warm-600" />
    }
  }

  // Can show visual preview for images and videos
  // For videos, prefer thumbnail (extracted frame) over video element
  const hasVideoThumbnail = fileType === 'video' && thumbnail && !thumbnail.startsWith('data:image/svg')
  const canShowVisualPreview = (fileType === 'image' && preview && !preview.startsWith('data:image/svg')) || hasVideoThumbnail

  // Compact mode - grid view for multi-file selection
  if (compact) {
    return (
      <div className="relative bg-warm-100 rounded-xl overflow-hidden aspect-square flex flex-col items-center justify-center">
        {onRemove && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              onRemove()
            }}
            className="absolute -top-1 -right-1 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center shadow-md z-10 hover:bg-red-600 transition-colors"
            aria-label="Remove file"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        {canShowVisualPreview ? (
          <>
            <img
              src={hasVideoThumbnail ? thumbnail! : preview!}
              alt={file.name}
              className="w-full h-full object-cover"
            />
            {hasVideoThumbnail && (
              <div className="absolute bottom-1 right-1">
                <div className="w-4 h-4 bg-black/60 rounded-full flex items-center justify-center">
                  <svg className="w-2 h-2 text-white ml-px" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                  </svg>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center p-2 text-center">
            {getFileIcon()}
            <p className="text-[10px] text-warm-600 mt-1 truncate w-full px-1" title={file.name}>
              {file.name.length > 12 ? file.name.slice(0, 10) + '...' : file.name}
            </p>
            <p className="text-[9px] text-warm-400">{formatFileSize(file.size)}</p>
          </div>
        )}
      </div>
    )
  }

  // Full card view - single file preview
  return (
    <div className="bg-warm-100 rounded-xl overflow-hidden">
      {canShowVisualPreview ? (
        <div className="aspect-video bg-warm-200 relative">
          {hasVideoThumbnail ? (
            <>
              <img
                src={thumbnail!}
                alt={file.name}
                className="w-full h-full object-cover"
              />
              {/* Video play overlay - small corner badge */}
              <div className="absolute bottom-2 right-2">
                <div className="w-8 h-8 bg-black/60 rounded-full flex items-center justify-center shadow-sm">
                  <svg className="w-4 h-4 text-white ml-0.5" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                  </svg>
                </div>
              </div>
            </>
          ) : (
            <img
              src={preview!}
              alt={file.name}
              className="w-full h-full object-contain"
            />
          )}
        </div>
      ) : (
        <div className="aspect-video bg-warm-200 flex items-center justify-center">
          <div className="text-center p-4">
            <div className="w-16 h-16 bg-white rounded-xl mx-auto mb-3 flex items-center justify-center shadow-sm">
              {getFileIcon()}
            </div>
            <p className="text-warm-800 font-medium truncate max-w-[200px]" title={file.name}>
              {file.name}
            </p>
            <p className="text-warm-500 text-sm">{formatFileSize(file.size)}</p>
          </div>
        </div>
      )}

      {/* File info bar */}
      <div className="p-3 flex items-center gap-3">
        {getSmallIcon()}
        <div className="flex-1 min-w-0">
          <p className="font-medium text-warm-900 truncate text-sm" title={file.name}>
            {file.name}
          </p>
          <p className="text-xs text-warm-500">
            {formatFileSize(file.size)} • {fileType}
          </p>
        </div>
        {onRemove && (
          <button
            onClick={onRemove}
            className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
            aria-label="Remove file"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  )
}
