/**
 * Tests for HomeScreen - focused on Leave MemryBox modal functionality
 *
 * Note: HomeScreen is a large component with many dependencies.
 * These tests focus specifically on the leave modal behavior.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { act } from 'react'

// Mock the stores and dependencies before importing HomeScreen
vi.mock('../services/store', () => ({
  useAppStore: vi.fn(() => ({
    getOwnedAssociations: vi.fn(() => []),
    updateQRAssociation: vi.fn(),
    user: { address: 'test@example.com', email: 'test@example.com' },
    sharedMemryBoxes: [
      {
        shareId: 'share_123',
        qrId: 'qr_abc',
        memryBoxName: 'Test Shared Box',
        ownerName: 'Alice',
        objectPhoto: undefined,
        role: 'viewer',
        status: 'accepted'
      }
    ],
    sharesSent: [],
    setSharesSent: vi.fn(),
    isGiverMode: false,
    setGiverMode: vi.fn(),
    credits: 0,
    setCredits: vi.fn(),
    shouldRefreshCredits: vi.fn(() => false),
    userMemryBoxMeta: {},
    setUserMemryBoxMeta: vi.fn(),
    updateUserMemryBoxMeta: vi.fn(),
    showToast: vi.fn(),
    setSharedMemryBoxes: vi.fn(),
  })),
}))

vi.mock('../services/api', () => ({
  api: {
    getUnlockedBoxes: vi.fn().mockResolvedValue({ success: true, data: [] }),
    getSharesSent: vi.fn().mockResolvedValue({ success: true, data: [] }),
    checkPayment: vi.fn().mockResolvedValue({ success: true, data: { hasUnusedPurchase: false } }),
    checkAdminStatus: vi.fn().mockResolvedValue({ success: false }),
    getUserTags: vi.fn().mockResolvedValue({ success: true, data: [] }),
    getRecipients: vi.fn().mockResolvedValue({ success: true, data: [] }),
    getMemryBoxMeta: vi.fn().mockResolvedValue({ success: true, data: {} }),
    toggleFavorite: vi.fn().mockResolvedValue({ success: true, data: { isFavorited: true } }),
    checkIndexStatus: vi.fn().mockResolvedValue({ success: false }),
    leaveShare: vi.fn(),
    getUserAddress: vi.fn(() => 'test@example.com'),
  },
}))

vi.mock('../components/Layout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div data-testid="layout">{children}</div>,
}))

vi.mock('../components/BottomTabBar', () => ({
  default: () => <div data-testid="bottom-tab-bar" />,
}))

vi.mock('../components/LockedModal', () => ({
  default: () => null,
}))

vi.mock('../components/FirstScanGuideModal', () => ({
  default: () => null,
}))

vi.mock('../components/CreditsConfirmModal', () => ({
  default: () => null,
}))

vi.mock('../components/FilterModal', () => ({
  default: () => null,
}))

vi.mock('../components/ShareModal', () => ({
  default: () => null,
}))

import HomeScreen from './HomeScreen'
import { api } from '../services/api'
import { useAppStore } from '../services/store'

describe('HomeScreen Leave Modal', () => {
  const mockOnNavigate = vi.fn()
  const mockShowToast = vi.fn()
  const mockSetSharedMemryBoxes = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()

    // Reset the store mock for each test
    ;(useAppStore as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      getOwnedAssociations: vi.fn(() => []),
      updateQRAssociation: vi.fn(),
      user: { address: 'test@example.com', email: 'test@example.com' },
      sharedMemryBoxes: [
        {
          shareId: 'share_123',
          qrId: 'qr_abc',
          memryBoxName: 'Test Shared Box',
          ownerName: 'Alice',
          objectPhoto: undefined,
          role: 'viewer',
          status: 'accepted'
        }
      ],
      sharesSent: [],
      setSharesSent: vi.fn(),
      isGiverMode: false,
      setGiverMode: vi.fn(),
      credits: 0,
      setCredits: vi.fn(),
      shouldRefreshCredits: vi.fn(() => false),
      userMemryBoxMeta: {},
      setUserMemryBoxMeta: vi.fn(),
      updateUserMemryBoxMeta: vi.fn(),
      showToast: mockShowToast,
      setSharedMemryBoxes: mockSetSharedMemryBoxes,
    })
  })

  it('renders in Explore mode with shared MemryBoxes', async () => {
    await act(async () => {
      render(<HomeScreen onNavigate={mockOnNavigate} initialMode="explore" />)
    })

    // Wait for the component to settle
    await waitFor(() => {
      expect(screen.getByText('Test Shared Box')).toBeInTheDocument()
    })
  })

  it('shows leave button on shared MemryBox cards in Explore mode', async () => {
    await act(async () => {
      render(<HomeScreen onNavigate={mockOnNavigate} initialMode="explore" />)
    })

    await waitFor(() => {
      expect(screen.getByTitle('Leave MemryBox')).toBeInTheDocument()
    })
  })

  it('opens leave modal when leave button is clicked', async () => {
    await act(async () => {
      render(<HomeScreen onNavigate={mockOnNavigate} initialMode="explore" />)
    })

    await waitFor(() => {
      expect(screen.getByTitle('Leave MemryBox')).toBeInTheDocument()
    })

    const leaveButton = screen.getByTitle('Leave MemryBox')
    await act(async () => {
      fireEvent.click(leaveButton)
    })

    // Modal should appear with the MemryBox name
    await waitFor(() => {
      expect(screen.getByText('Leave MemryBox?')).toBeInTheDocument()
      expect(screen.getByText('"Test Shared Box"')).toBeInTheDocument()
    })
  })

  it('shows re-invite warning in leave modal', async () => {
    await act(async () => {
      render(<HomeScreen onNavigate={mockOnNavigate} initialMode="explore" />)
    })

    const leaveButton = await screen.findByTitle('Leave MemryBox')
    await act(async () => {
      fireEvent.click(leaveButton)
    })

    await waitFor(() => {
      expect(screen.getByText(/re-invited/)).toBeInTheDocument()
    })
  })

  it('closes modal when Cancel is clicked', async () => {
    await act(async () => {
      render(<HomeScreen onNavigate={mockOnNavigate} initialMode="explore" />)
    })

    const leaveButton = await screen.findByTitle('Leave MemryBox')
    await act(async () => {
      fireEvent.click(leaveButton)
    })

    await waitFor(() => {
      expect(screen.getByText('Leave MemryBox?')).toBeInTheDocument()
    })

    const cancelButton = screen.getByText('Cancel')
    await act(async () => {
      fireEvent.click(cancelButton)
    })

    // Modal should be closed
    await waitFor(() => {
      expect(screen.queryByText('Leave MemryBox?')).not.toBeInTheDocument()
    })
  })

  it('calls API and updates state when Leave is clicked', async () => {
    ;(api.leaveShare as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true })

    await act(async () => {
      render(<HomeScreen onNavigate={mockOnNavigate} initialMode="explore" />)
    })

    const leaveButton = await screen.findByTitle('Leave MemryBox')
    await act(async () => {
      fireEvent.click(leaveButton)
    })

    await waitFor(() => {
      expect(screen.getByText('Leave MemryBox?')).toBeInTheDocument()
    })

    const confirmLeaveButton = screen.getByRole('button', { name: 'Leave' })
    await act(async () => {
      fireEvent.click(confirmLeaveButton)
    })

    await waitFor(() => {
      expect(api.leaveShare).toHaveBeenCalledWith('share_123')
      expect(mockSetSharedMemryBoxes).toHaveBeenCalled()
      expect(mockShowToast).toHaveBeenCalledWith('Left MemryBox', 'success')
    })
  })

  it('shows error toast when leave fails', async () => {
    ;(api.leaveShare as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: false,
      error: 'Failed to leave'
    })

    await act(async () => {
      render(<HomeScreen onNavigate={mockOnNavigate} initialMode="explore" />)
    })

    const leaveButton = await screen.findByTitle('Leave MemryBox')
    await act(async () => {
      fireEvent.click(leaveButton)
    })

    await waitFor(() => {
      expect(screen.getByText('Leave MemryBox?')).toBeInTheDocument()
    })

    const confirmLeaveButton = screen.getByRole('button', { name: 'Leave' })
    await act(async () => {
      fireEvent.click(confirmLeaveButton)
    })

    await waitFor(() => {
      expect(mockShowToast).toHaveBeenCalledWith('Failed to leave', 'error')
    })
  })
})
