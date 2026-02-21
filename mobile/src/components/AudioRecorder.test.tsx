/**
 * Tests for AudioRecorder component - in-browser audio recording
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import AudioRecorder from './AudioRecorder'

// Mock MediaRecorder
const mockMediaRecorder = {
  start: vi.fn(),
  stop: vi.fn(),
  state: 'inactive' as 'inactive' | 'recording' | 'paused',
  ondataavailable: null as ((e: any) => void) | null,
  onstop: null as (() => void) | null,
  onerror: null as ((e: any) => void) | null,
}

const mockMediaStream = {
  getTracks: () => [{ stop: vi.fn() }],
}

describe('AudioRecorder', () => {
  const mockOnRecordingComplete = vi.fn()
  const mockOnCancel = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()

    // Reset MediaRecorder mock
    mockMediaRecorder.state = 'inactive'
    mockMediaRecorder.ondataavailable = null
    mockMediaRecorder.onstop = null
    mockMediaRecorder.onerror = null

    // Setup global MediaRecorder mock
    global.MediaRecorder = vi.fn().mockImplementation(() => mockMediaRecorder) as any
    ;(global.MediaRecorder as any).isTypeSupported = vi.fn().mockReturnValue(true)

    // Setup navigator.mediaDevices mock
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue(mockMediaStream),
      },
      configurable: true,
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders initial state with record button', () => {
    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    expect(screen.getByText('Record Audio')).toBeInTheDocument()
    expect(screen.getByText('0:00')).toBeInTheDocument()
    expect(screen.getByText('Tap the button to start recording')).toBeInTheDocument()
  })

  it('shows not supported message when MediaRecorder is unavailable', () => {
    // Remove MediaRecorder
    ;(global as any).MediaRecorder = undefined

    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    expect(screen.getByText('Recording Not Supported')).toBeInTheDocument()
    expect(screen.getByText(/Your browser doesn't support audio recording/)).toBeInTheDocument()
    expect(screen.getByText('Go Back')).toBeInTheDocument()
  })

  it('calls onCancel when Go Back is clicked on not supported screen', () => {
    ;(global as any).MediaRecorder = undefined

    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    fireEvent.click(screen.getByText('Go Back'))
    expect(mockOnCancel).toHaveBeenCalled()
  })

  it('starts recording when record button is clicked', async () => {
    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    // Find the record button (large red button with mic)
    const buttons = screen.getAllByRole('button')
    const recordButton = buttons.find(btn => btn.classList.contains('w-20'))

    expect(recordButton).toBeDefined()

    await act(async () => {
      fireEvent.click(recordButton!)
    })

    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({ audio: true })
    expect(mockMediaRecorder.start).toHaveBeenCalledWith(1000)
  })

  it('shows recording indicator when recording', async () => {
    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    const buttons = screen.getAllByRole('button')
    const recordButton = buttons.find(btn => btn.classList.contains('w-20'))

    await act(async () => {
      fireEvent.click(recordButton!)
    })

    expect(screen.getByText('Recording...')).toBeInTheDocument()
  })

  it('updates duration timer while recording', async () => {
    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    const buttons = screen.getAllByRole('button')
    const recordButton = buttons.find(btn => btn.classList.contains('w-20'))

    await act(async () => {
      fireEvent.click(recordButton!)
    })

    // Advance timer by 5 seconds
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })

    expect(screen.getByText('0:05')).toBeInTheDocument()
  })

  it('stops recording when stop button is clicked', async () => {
    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    let buttons = screen.getAllByRole('button')
    const recordButton = buttons.find(btn => btn.classList.contains('w-20'))

    await act(async () => {
      fireEvent.click(recordButton!)
    })

    // Update mock state
    mockMediaRecorder.state = 'recording'

    // Click stop button (same large button, now shows stop)
    buttons = screen.getAllByRole('button')
    const stopButton = buttons.find(btn => btn.classList.contains('w-20'))
    await act(async () => {
      fireEvent.click(stopButton!)
    })

    expect(mockMediaRecorder.stop).toHaveBeenCalled()
  })

  it('shows playback controls after recording is complete', async () => {
    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    const buttons = screen.getAllByRole('button')
    const recordButton = buttons.find(btn => btn.classList.contains('w-20'))

    await act(async () => {
      fireEvent.click(recordButton!)
    })

    // Simulate recording complete by calling onstop callback
    await act(async () => {
      if (mockMediaRecorder.onstop) {
        // First trigger ondataavailable with some data
        if (mockMediaRecorder.ondataavailable) {
          mockMediaRecorder.ondataavailable({ data: new Blob(['test'], { type: 'audio/webm' }) })
        }
        mockMediaRecorder.onstop()
      }
    })

    expect(screen.getByText('Redo')).toBeInTheDocument()
    expect(screen.getByText('Use Recording')).toBeInTheDocument()
    expect(screen.getByText('Preview your recording before saving')).toBeInTheDocument()
  })

  it('calls onRecordingComplete with file when Use Recording is clicked', async () => {
    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    const buttons = screen.getAllByRole('button')
    const recordButton = buttons.find(btn => btn.classList.contains('w-20'))

    await act(async () => {
      fireEvent.click(recordButton!)
    })

    // Simulate recording complete
    await act(async () => {
      if (mockMediaRecorder.ondataavailable) {
        mockMediaRecorder.ondataavailable({ data: new Blob(['test audio'], { type: 'audio/webm' }) })
      }
      if (mockMediaRecorder.onstop) {
        mockMediaRecorder.onstop()
      }
    })

    // Click save button
    fireEvent.click(screen.getByText('Use Recording'))

    expect(mockOnRecordingComplete).toHaveBeenCalledWith(expect.any(File))
    const file = mockOnRecordingComplete.mock.calls[0][0] as File
    expect(file.name).toMatch(/^recording_\d+\.webm$/)
    expect(file.type).toBe('audio/webm')
  })

  it('resets state when Redo is clicked', async () => {
    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    const buttons = screen.getAllByRole('button')
    const recordButton = buttons.find(btn => btn.classList.contains('w-20'))

    await act(async () => {
      fireEvent.click(recordButton!)
    })

    // Simulate recording complete
    await act(async () => {
      if (mockMediaRecorder.ondataavailable) {
        mockMediaRecorder.ondataavailable({ data: new Blob(['test'], { type: 'audio/webm' }) })
      }
      if (mockMediaRecorder.onstop) {
        mockMediaRecorder.onstop()
      }
    })

    // Click Redo
    fireEvent.click(screen.getByText('Redo'))

    // Should be back to initial state
    expect(screen.getByText('0:00')).toBeInTheDocument()
    expect(screen.getByText('Tap the button to start recording')).toBeInTheDocument()
    expect(screen.queryByText('Redo')).not.toBeInTheDocument()
  })

  it('shows permission denied message when microphone access is denied', async () => {
    // Mock getUserMedia to reject with NotAllowedError
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockRejectedValue({ name: 'NotAllowedError' }),
      },
      configurable: true,
    })

    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    const buttons = screen.getAllByRole('button')
    const recordButton = buttons.find(btn => btn.classList.contains('w-20'))

    await act(async () => {
      fireEvent.click(recordButton!)
    })

    expect(screen.getByText('Microphone Access Required')).toBeInTheDocument()
    expect(screen.getByText(/Please enable microphone access/)).toBeInTheDocument()
    expect(screen.getByText('Cancel')).toBeInTheDocument()
    expect(screen.getByText('Try Again')).toBeInTheDocument()
  })

  it('calls onCancel when Cancel is clicked on permission denied screen', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockRejectedValue({ name: 'NotAllowedError' }),
      },
      configurable: true,
    })

    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    const buttons = screen.getAllByRole('button')
    const recordButton = buttons.find(btn => btn.classList.contains('w-20'))

    await act(async () => {
      fireEvent.click(recordButton!)
    })

    fireEvent.click(screen.getByText('Cancel'))
    expect(mockOnCancel).toHaveBeenCalled()
  })

  it('respects custom maxDuration prop', async () => {
    const shortMaxDuration = 10 // 10 seconds

    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
        maxDuration={shortMaxDuration}
      />
    )

    expect(screen.getByText('/ 0:10')).toBeInTheDocument()
  })

  it('auto-stops recording at maxDuration', async () => {
    const shortMaxDuration = 5 // 5 seconds

    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
        maxDuration={shortMaxDuration}
      />
    )

    const buttons = screen.getAllByRole('button')
    const recordButton = buttons.find(btn => btn.classList.contains('w-20'))

    await act(async () => {
      fireEvent.click(recordButton!)
    })

    mockMediaRecorder.state = 'recording'

    // Advance to max duration
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })

    expect(mockMediaRecorder.stop).toHaveBeenCalled()
  })

  it('calls onCancel when X button is clicked', () => {
    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
      />
    )

    // Find the X button in the header (second button)
    const buttons = screen.getAllByRole('button')
    const closeButton = buttons.find(btn => btn.querySelector('.lucide-x'))

    if (closeButton) {
      fireEvent.click(closeButton)
      expect(mockOnCancel).toHaveBeenCalled()
    }
  })

  it('formats duration correctly', () => {
    render(
      <AudioRecorder
        onRecordingComplete={mockOnRecordingComplete}
        onCancel={mockOnCancel}
        maxDuration={300}
      />
    )

    // Max duration should be formatted as 5:00
    expect(screen.getByText('/ 5:00')).toBeInTheDocument()
  })
})
