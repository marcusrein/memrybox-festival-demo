/**
 * Tests for fileUtils - file validation, type detection, and processing utilities
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  detectFileType,
  validateFile,
  formatFileSize,
  createTextFile,
  getAudioPlaceholder,
  getTextPlaceholder,
  FILE_LIMITS,
  SUPPORTED_IMAGE_TYPES,
  SUPPORTED_VIDEO_TYPES,
  SUPPORTED_AUDIO_TYPES,
  SUPPORTED_TEXT_TYPES
} from './fileUtils'

// Helper to create mock File objects
function createMockFile(
  name: string,
  type: string,
  size: number = 1024
): File {
  // For small sizes, create actual content. For large sizes, we'll mock it differently
  // since we're just testing validation logic, not actual file content
  const actualSize = Math.min(size, 10000) // Cap at 10KB for actual content
  const content = 'a'.repeat(actualSize)
  const blob = new Blob([content], { type })

  // Create a file with mocked size for large file tests
  const file = new File([blob], name, { type })
  if (size > actualSize) {
    // Override size property for testing large file validation
    Object.defineProperty(file, 'size', { value: size, writable: false })
  }
  return file
}

describe('fileUtils', () => {
  describe('detectFileType', () => {
    it('detects image types correctly', () => {
      expect(detectFileType(createMockFile('photo.jpg', 'image/jpeg'))).toBe('image')
      expect(detectFileType(createMockFile('photo.png', 'image/png'))).toBe('image')
      expect(detectFileType(createMockFile('photo.webp', 'image/webp'))).toBe('image')
      expect(detectFileType(createMockFile('photo.gif', 'image/gif'))).toBe('image')
      expect(detectFileType(createMockFile('photo.heic', 'image/heic'))).toBe('image')
    })

    it('detects video types correctly', () => {
      expect(detectFileType(createMockFile('video.mp4', 'video/mp4'))).toBe('video')
      expect(detectFileType(createMockFile('video.mov', 'video/quicktime'))).toBe('video')
      expect(detectFileType(createMockFile('video.webm', 'video/webm'))).toBe('video')
      expect(detectFileType(createMockFile('video.avi', 'video/avi'))).toBe('video')
    })

    it('detects audio types correctly', () => {
      expect(detectFileType(createMockFile('audio.webm', 'audio/webm'))).toBe('audio')
      expect(detectFileType(createMockFile('audio.mp3', 'audio/mpeg'))).toBe('audio')
      expect(detectFileType(createMockFile('audio.wav', 'audio/wav'))).toBe('audio')
      expect(detectFileType(createMockFile('audio.ogg', 'audio/ogg'))).toBe('audio')
      expect(detectFileType(createMockFile('audio.m4a', 'audio/m4a'))).toBe('audio')
    })

    it('detects text types correctly', () => {
      expect(detectFileType(createMockFile('note.txt', 'text/plain'))).toBe('text')
      // Files with .txt extension but no MIME type
      expect(detectFileType(createMockFile('note.txt', ''))).toBe('text')
      // Markdown files
      expect(detectFileType(createMockFile('readme.md', ''))).toBe('text')
    })

    it('returns unknown for unsupported types', () => {
      expect(detectFileType(createMockFile('file.exe', 'application/x-msdownload'))).toBe('unknown')
      expect(detectFileType(createMockFile('file.pdf', 'application/pdf'))).toBe('unknown')
      expect(detectFileType(createMockFile('file.zip', 'application/zip'))).toBe('unknown')
    })
  })

  describe('validateFile', () => {
    it('validates valid image files', () => {
      const file = createMockFile('photo.jpg', 'image/jpeg', 1024 * 1024) // 1MB
      const result = validateFile(file)
      expect(result.isValid).toBe(true)
      expect(result.fileType).toBe('image')
      expect(result.fileSize).toBe(file.size)
    })

    it('validates valid video files', () => {
      const file = createMockFile('video.mp4', 'video/mp4', 10 * 1024 * 1024) // 10MB
      const result = validateFile(file)
      expect(result.isValid).toBe(true)
      expect(result.fileType).toBe('video')
    })

    it('validates valid audio files', () => {
      const file = createMockFile('audio.webm', 'audio/webm', 5 * 1024 * 1024) // 5MB
      const result = validateFile(file)
      expect(result.isValid).toBe(true)
      expect(result.fileType).toBe('audio')
    })

    it('validates valid text files', () => {
      const file = createMockFile('note.txt', 'text/plain', 1024) // 1KB
      const result = validateFile(file)
      expect(result.isValid).toBe(true)
      expect(result.fileType).toBe('text')
    })

    it('rejects files exceeding image size limit', () => {
      const file = createMockFile('photo.jpg', 'image/jpeg', FILE_LIMITS.MAX_IMAGE_SIZE + 1)
      const result = validateFile(file)
      expect(result.isValid).toBe(false)
      expect(result.error).toContain('File too large')
      expect(result.error).toContain('10MB')
    })

    it('rejects files exceeding video size limit', () => {
      const file = createMockFile('video.mp4', 'video/mp4', FILE_LIMITS.MAX_VIDEO_SIZE + 1)
      const result = validateFile(file)
      expect(result.isValid).toBe(false)
      expect(result.error).toContain('File too large')
      expect(result.error).toContain('100MB')
    })

    it('rejects files exceeding audio size limit', () => {
      const file = createMockFile('audio.webm', 'audio/webm', FILE_LIMITS.MAX_AUDIO_SIZE + 1)
      const result = validateFile(file)
      expect(result.isValid).toBe(false)
      expect(result.error).toContain('File too large')
      expect(result.error).toContain('50MB')
    })

    it('rejects files exceeding text size limit', () => {
      const file = createMockFile('note.txt', 'text/plain', FILE_LIMITS.MAX_TEXT_SIZE + 1)
      const result = validateFile(file)
      expect(result.isValid).toBe(false)
      expect(result.error).toContain('File too large')
      expect(result.error).toContain('100KB')
    })

    it('rejects unsupported file types', () => {
      const file = createMockFile('file.exe', 'application/x-msdownload', 1024)
      const result = validateFile(file)
      expect(result.isValid).toBe(false)
      expect(result.error).toContain('Unsupported file type')
    })
  })

  describe('formatFileSize', () => {
    it('formats bytes correctly', () => {
      expect(formatFileSize(0)).toBe('0 B')
      expect(formatFileSize(500)).toBe('500 B')
      expect(formatFileSize(1023)).toBe('1023 B')
    })

    it('formats kilobytes correctly', () => {
      expect(formatFileSize(1024)).toBe('1 KB')
      expect(formatFileSize(1536)).toBe('1.5 KB')
      expect(formatFileSize(10 * 1024)).toBe('10 KB')
    })

    it('formats megabytes correctly', () => {
      expect(formatFileSize(1024 * 1024)).toBe('1 MB')
      expect(formatFileSize(5.5 * 1024 * 1024)).toBe('5.5 MB')
      expect(formatFileSize(100 * 1024 * 1024)).toBe('100 MB')
    })

    it('formats gigabytes correctly', () => {
      expect(formatFileSize(1024 * 1024 * 1024)).toBe('1 GB')
      expect(formatFileSize(2.5 * 1024 * 1024 * 1024)).toBe('2.5 GB')
    })
  })

  describe('createTextFile', () => {
    it('creates a text file with content', () => {
      const content = 'Hello, this is a test note!'
      const file = createTextFile(content)

      expect(file).toBeInstanceOf(File)
      expect(file.type).toBe('text/plain')
      expect(file.name).toMatch(/^note_\d+\.txt$/)
      expect(file.size).toBe(content.length)
    })

    it('creates a text file with custom filename', () => {
      const content = 'Test content'
      const filename = 'my-note.txt'
      const file = createTextFile(content, filename)

      expect(file.name).toBe(filename)
    })

    it('creates file with correct content', async () => {
      const content = 'This is the actual content\nWith multiple lines!'
      const file = createTextFile(content)

      // Read file content using FileReader since jsdom doesn't support file.text()
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsText(file)
      })
      expect(text).toBe(content)
    })
  })

  describe('getAudioPlaceholder', () => {
    it('returns a valid data URL', () => {
      const placeholder = getAudioPlaceholder()
      expect(placeholder).toMatch(/^data:image\/svg\+xml;base64,/)
    })

    it('returns valid base64-encoded SVG', () => {
      const placeholder = getAudioPlaceholder()
      const base64 = placeholder.replace('data:image/svg+xml;base64,', '')
      const decoded = atob(base64)

      expect(decoded).toContain('<svg')
      expect(decoded).toContain('Audio')
    })
  })

  describe('getTextPlaceholder', () => {
    it('returns a valid data URL', () => {
      const placeholder = getTextPlaceholder()
      expect(placeholder).toMatch(/^data:image\/svg\+xml;base64,/)
    })

    it('returns valid base64-encoded SVG', () => {
      const placeholder = getTextPlaceholder()
      const base64 = placeholder.replace('data:image/svg+xml;base64,', '')
      const decoded = atob(base64)

      expect(decoded).toContain('<svg')
      expect(decoded).toContain('Note')
    })
  })

  describe('FILE_LIMITS constants', () => {
    it('has correct image size limit', () => {
      expect(FILE_LIMITS.MAX_IMAGE_SIZE).toBe(10 * 1024 * 1024) // 10MB
    })

    it('has correct video size limit', () => {
      expect(FILE_LIMITS.MAX_VIDEO_SIZE).toBe(100 * 1024 * 1024) // 100MB
    })

    it('has correct audio size limit', () => {
      expect(FILE_LIMITS.MAX_AUDIO_SIZE).toBe(50 * 1024 * 1024) // 50MB
    })

    it('has correct text size limit', () => {
      expect(FILE_LIMITS.MAX_TEXT_SIZE).toBe(100 * 1024) // 100KB
    })

    it('has correct max audio duration', () => {
      expect(FILE_LIMITS.MAX_AUDIO_DURATION).toBe(5 * 60) // 5 minutes
    })
  })

  describe('SUPPORTED_*_TYPES arrays', () => {
    it('includes common image types', () => {
      expect(SUPPORTED_IMAGE_TYPES).toContain('image/jpeg')
      expect(SUPPORTED_IMAGE_TYPES).toContain('image/png')
      expect(SUPPORTED_IMAGE_TYPES).toContain('image/webp')
    })

    it('includes common video types', () => {
      expect(SUPPORTED_VIDEO_TYPES).toContain('video/mp4')
      expect(SUPPORTED_VIDEO_TYPES).toContain('video/quicktime')
      expect(SUPPORTED_VIDEO_TYPES).toContain('video/webm')
    })

    it('includes common audio types including webm', () => {
      expect(SUPPORTED_AUDIO_TYPES).toContain('audio/webm')
      expect(SUPPORTED_AUDIO_TYPES).toContain('audio/mpeg')
      expect(SUPPORTED_AUDIO_TYPES).toContain('audio/wav')
    })

    it('includes text/plain', () => {
      expect(SUPPORTED_TEXT_TYPES).toContain('text/plain')
    })
  })
})
