/**
 * Tests for UnifiedMemryBoxCard component - MemryBox card display
 * Focus on leave button functionality for Explore mode
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import UnifiedMemryBoxCard from './UnifiedMemryBoxCard'

describe('UnifiedMemryBoxCard', () => {
  const defaultProps = {
    qrId: 'test-qr-123',
    displayName: 'Test MemryBox',
    type: 'received-opened' as const,
    subtitle: 'from: Test User',
    onClick: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('basic rendering', () => {
    it('renders the display name', () => {
      render(<UnifiedMemryBoxCard {...defaultProps} />)
      expect(screen.getByText('Test MemryBox')).toBeInTheDocument()
    })

    it('renders as a button element', () => {
      render(<UnifiedMemryBoxCard {...defaultProps} />)
      expect(screen.getByRole('button')).toBeInTheDocument()
    })

    it('calls onClick when card is clicked', () => {
      render(<UnifiedMemryBoxCard {...defaultProps} />)
      fireEvent.click(screen.getByRole('button'))
      expect(defaultProps.onClick).toHaveBeenCalledTimes(1)
    })
  })

  describe('leave button', () => {
    it('shows leave button when onLeaveClick is provided', () => {
      const mockOnLeaveClick = vi.fn()
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          onLeaveClick={mockOnLeaveClick}
        />
      )

      const leaveButton = screen.getByTitle('Leave MemryBox')
      expect(leaveButton).toBeInTheDocument()
    })

    it('hides leave button when onLeaveClick is undefined', () => {
      render(<UnifiedMemryBoxCard {...defaultProps} />)

      expect(screen.queryByTitle('Leave MemryBox')).not.toBeInTheDocument()
    })

    it('calls onLeaveClick when leave button is clicked', () => {
      const mockOnLeaveClick = vi.fn()
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          onLeaveClick={mockOnLeaveClick}
        />
      )

      const leaveButton = screen.getByTitle('Leave MemryBox')
      fireEvent.click(leaveButton)

      expect(mockOnLeaveClick).toHaveBeenCalledTimes(1)
    })

    it('does not trigger card onClick when leave button is clicked (stopPropagation)', () => {
      const mockOnClick = vi.fn()
      const mockOnLeaveClick = vi.fn((e: React.MouseEvent) => {
        e.stopPropagation()
      })

      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          onClick={mockOnClick}
          onLeaveClick={mockOnLeaveClick}
        />
      )

      const leaveButton = screen.getByTitle('Leave MemryBox')
      fireEvent.click(leaveButton)

      expect(mockOnLeaveClick).toHaveBeenCalledTimes(1)
      // The card onClick should NOT be called since we stopPropagation
      expect(mockOnClick).not.toHaveBeenCalled()
    })

    it('leave button has correct aria-label for accessibility', () => {
      const mockOnLeaveClick = vi.fn()
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          onLeaveClick={mockOnLeaveClick}
        />
      )

      const leaveButton = screen.getByLabelText('Leave MemryBox')
      expect(leaveButton).toBeInTheDocument()
    })
  })

  describe('type badges', () => {
    it('shows "Shared" badge for sent type', () => {
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          type="sent"
        />
      )

      expect(screen.getByText('Shared')).toBeInTheDocument()
    })

    it('shows "Scan to open" for received-unopened type', () => {
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          type="received-unopened"
        />
      )

      expect(screen.getByText('Scan to open')).toBeInTheDocument()
    })

    it('shows "Scan to unlock" for received-opened type when not unlocked', () => {
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          type="received-opened"
          isUnlocked={false}
        />
      )

      expect(screen.getByText('Scan to unlock')).toBeInTheDocument()
    })
  })

  describe('unlock status', () => {
    it('shows remaining time when unlocked with time remaining', () => {
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          isUnlocked={true}
          remainingMs={7200000} // 2 hours
        />
      )

      expect(screen.getByText('2h 0m')).toBeInTheDocument()
    })

    it('shows "Learning..." badge when indexing', () => {
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          type="draft"
          isIndexing={true}
        />
      )

      expect(screen.getByText('Learning...')).toBeInTheDocument()
    })

    it('shows "Ready" badge when newly ready (not indexing)', () => {
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          type="draft"
          isNewlyReady={true}
          isIndexing={false}
          triggerType="object"
        />
      )

      // Badge now shows "Ready" since verification is optional
      expect(screen.getByText('Ready')).toBeInTheDocument()
    })

    it('shows "Learning..." badge when indexing even if marked newly ready', () => {
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          type="draft"
          isNewlyReady={true}
          isIndexing={true}
          triggerType="object"
        />
      )

      // Indexing takes priority over newlyReady
      expect(screen.getByText('Learning...')).toBeInTheDocument()
      expect(screen.queryByText('Ready')).not.toBeInTheDocument()
    })
  })

  describe('favorite button', () => {
    it('shows favorite button when onToggleFavorite is provided', () => {
      const mockOnToggleFavorite = vi.fn()
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          type="draft"
          isGiverMode={true}
          onToggleFavorite={mockOnToggleFavorite}
        />
      )

      const favoriteButton = screen.getByTitle('Add to favorites')
      expect(favoriteButton).toBeInTheDocument()
    })

    it('shows filled star when favorited', () => {
      const mockOnToggleFavorite = vi.fn()
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          type="draft"
          isGiverMode={true}
          isFavorited={true}
          onToggleFavorite={mockOnToggleFavorite}
        />
      )

      expect(screen.getByTitle('Remove from favorites')).toBeInTheDocument()
    })
  })

  describe('object photo', () => {
    it('renders object photo when provided', () => {
      render(
        <UnifiedMemryBoxCard
          {...defaultProps}
          objectPhoto="https://example.com/photo.jpg"
        />
      )

      const img = screen.getByAltText('Test MemryBox')
      expect(img).toHaveAttribute('src', 'https://example.com/photo.jpg')
    })

    it('renders placeholder when no object photo', () => {
      render(<UnifiedMemryBoxCard {...defaultProps} />)

      // Should not find an img with the display name alt
      expect(screen.queryByAltText('Test MemryBox')).not.toBeInTheDocument()
    })
  })
})
