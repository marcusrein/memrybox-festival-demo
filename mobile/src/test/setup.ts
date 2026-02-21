/**
 * Vitest setup file for React component testing
 */
import '@testing-library/jest-dom'
import { vi } from 'vitest'

// Mock MediaRecorder API
class MockMediaRecorder {
  state: 'inactive' | 'recording' | 'paused' = 'inactive'
  ondataavailable: ((event: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  onerror: ((event: Event) => void) | null = null

  constructor(_stream: MediaStream, _options?: MediaRecorderOptions) {}

  start(_timeslice?: number) {
    this.state = 'recording'
  }

  stop() {
    this.state = 'inactive'
    if (this.onstop) {
      this.onstop()
    }
  }

  pause() {
    this.state = 'paused'
  }

  resume() {
    this.state = 'recording'
  }

  static isTypeSupported(_mimeType: string): boolean {
    return true
  }
}

// Set global MediaRecorder mock
;(global as any).MediaRecorder = MockMediaRecorder

// Mock navigator.mediaDevices
const mockMediaStream = {
  getTracks: () => [{
    stop: vi.fn(),
    kind: 'audio',
    label: 'Mock Audio Track',
  }],
}

Object.defineProperty(navigator, 'mediaDevices', {
  value: {
    getUserMedia: vi.fn().mockResolvedValue(mockMediaStream),
    enumerateDevices: vi.fn().mockResolvedValue([]),
  },
  configurable: true,
})

// Mock URL.createObjectURL and URL.revokeObjectURL
Object.defineProperty(URL, 'createObjectURL', {
  value: vi.fn(() => 'blob:mock-url'),
  configurable: true,
})

Object.defineProperty(URL, 'revokeObjectURL', {
  value: vi.fn(),
  configurable: true,
})

// Mock HTMLMediaElement play/pause
Object.defineProperty(HTMLMediaElement.prototype, 'play', {
  value: vi.fn().mockResolvedValue(undefined),
  configurable: true,
})

Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
  value: vi.fn(),
  configurable: true,
})

Object.defineProperty(HTMLMediaElement.prototype, 'load', {
  value: vi.fn(),
  configurable: true,
})

// Mock canvas for thumbnail generation
const mockCanvasContext = {
  drawImage: vi.fn(),
  getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4) })),
  putImageData: vi.fn(),
  imageSmoothingEnabled: true,
  imageSmoothingQuality: 'high',
}

HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(mockCanvasContext)
HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/jpeg;base64,mock')
HTMLCanvasElement.prototype.toBlob = vi.fn((callback: (blob: Blob | null) => void) => {
  callback(new Blob(['mock'], { type: 'image/jpeg' }))
})

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
  configurable: true,
})

// Mock ResizeObserver
class MockResizeObserver {
  observe = vi.fn()
  unobserve = vi.fn()
  disconnect = vi.fn()
}

;(global as any).ResizeObserver = MockResizeObserver

// Mock IntersectionObserver
class MockIntersectionObserver {
  observe = vi.fn()
  unobserve = vi.fn()
  disconnect = vi.fn()
}

;(global as any).IntersectionObserver = MockIntersectionObserver

// Mock crypto for tests that need it
Object.defineProperty(global, 'crypto', {
  value: {
    randomUUID: () => 'mock-uuid-' + Math.random().toString(36).substr(2, 9),
    getRandomValues: (arr: Uint8Array) => {
      for (let i = 0; i < arr.length; i++) {
        arr[i] = Math.floor(Math.random() * 256)
      }
      return arr
    },
  },
  configurable: true,
})
