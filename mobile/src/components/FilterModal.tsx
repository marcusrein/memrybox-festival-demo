import { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { X, Search } from 'lucide-react'
import type { Tag, RecipientInfo } from '../types'

interface FilterState {
  // Status filters - can select multiple
  statuses: ('all' | 'sent' | 'draft' | 'received' | 'opened' | 'unopened')[]
  // Recipient filter - can select multiple emails
  recipients: string[]
  // Tag filter - can select multiple tags
  tags: Tag[]
  // Ownership filter - Explore mode only (single select)
  ownership: 'all' | 'mine' | 'shared'
}

type FilterTab = 'status' | 'people' | 'tags'

interface FilterModalProps {
  isOpen: boolean
  onClose: () => void
  filters: FilterState
  onApply: (filters: FilterState) => void
  // Data for filter options
  userTags: Tag[]
  recipients: RecipientInfo[]
  // Mode determines which status options to show
  mode: 'create' | 'explore'
  // Counts for status options
  statusCounts?: {
    all: number
    sent: number
    drafts: number
    opened: number
    unopened: number
  }
}

// Status options based on mode
const CREATE_STATUS_OPTIONS: { key: 'all' | 'sent' | 'draft'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'sent', label: 'Sent' },
  { key: 'draft', label: 'Drafts' },
]

const EXPLORE_STATUS_OPTIONS: { key: 'all' | 'opened' | 'unopened'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'opened', label: 'Opened' },
  { key: 'unopened', label: 'Unopened' },
]

export default function FilterModal({
  isOpen,
  onClose,
  filters,
  onApply,
  userTags: _userTags, // Unused - tags feature deprecated
  recipients,
  mode,
  statusCounts,
}: FilterModalProps) {
  // Local state for editing
  const [localFilters, setLocalFilters] = useState<FilterState>(filters)
  const [recipientSearch, setRecipientSearch] = useState('')
  const [activeTab, setActiveTab] = useState<FilterTab>('status')

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [isOpen])

  // Reset local state when modal opens
  useEffect(() => {
    if (isOpen) {
      setLocalFilters(filters)
      setRecipientSearch('')
      setActiveTab('status')
    }
  }, [isOpen, filters])

  // Handle Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose()
      }
    }
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  // Toggle a status filter
  const toggleStatus = (status: FilterState['statuses'][number]) => {
    if (status === 'all') {
      // 'all' clears other status filters
      setLocalFilters(prev => ({
        ...prev,
        statuses: prev.statuses.includes('all') ? [] : ['all']
      }))
    } else {
      setLocalFilters(prev => {
        // Remove 'all' if selecting a specific status
        const withoutAll = prev.statuses.filter(s => s !== 'all')
        const hasStatus = withoutAll.includes(status)
        return {
          ...prev,
          statuses: hasStatus
            ? withoutAll.filter(s => s !== status)
            : [...withoutAll, status]
        }
      })
    }
  }

  // Toggle a recipient filter
  const toggleRecipient = (email: string) => {
    setLocalFilters(prev => ({
      ...prev,
      recipients: prev.recipients.includes(email)
        ? prev.recipients.filter(r => r !== email)
        : [...prev.recipients, email]
    }))
  }

  // Toggle a tag filter - commented out as tags feature deprecated
  // const toggleTag = (tag: Tag) => {
  //   const exists = localFilters.tags.some(t => t.emoji === tag.emoji && t.label === tag.label)
  //   setLocalFilters(prev => ({
  //     ...prev,
  //     tags: exists
  //       ? prev.tags.filter(t => !(t.emoji === tag.emoji && t.label === tag.label))
  //       : [...prev.tags, tag]
  //   }))
  // }

  // Filter recipients by search
  const filteredRecipients = useMemo(() => {
    if (!recipientSearch.trim()) return recipients
    const search = recipientSearch.toLowerCase()
    return recipients.filter(r => r.email.toLowerCase().includes(search))
  }, [recipients, recipientSearch])

  // Clear all filters (preserve ownership since it's controlled via inline segmented control in explore mode)
  const clearAll = () => {
    setLocalFilters(prev => ({ statuses: [], recipients: [], tags: [], ownership: prev.ownership }))
  }

  // Check if any filters are active (ownership is now controlled via inline segmented control in explore mode)
  const hasActiveFilters = localFilters.statuses.length > 0 ||
    localFilters.recipients.length > 0 ||
    localFilters.tags.length > 0

  // Count active filters per tab
  const statusCount = localFilters.statuses.filter(s => s !== 'all').length
  const peopleCount = localFilters.recipients.length
  // const tagsCount = localFilters.tags.length // Unused - tags feature deprecated

  const handleApply = () => {
    onApply(localFilters)
    onClose()
  }

  // Get status options based on mode
  const statusOptions = mode === 'create' ? CREATE_STATUS_OPTIONS : EXPLORE_STATUS_OPTIONS

  // Get count for a status option
  const getStatusCount = (key: string): number | undefined => {
    if (!statusCounts) return undefined
    if (key === 'all') return statusCounts.all
    if (key === 'sent') return statusCounts.sent
    if (key === 'draft') return statusCounts.drafts
    if (key === 'opened') return statusCounts.opened
    if (key === 'unopened') return statusCounts.unopened
    return undefined
  }

  if (!isOpen) return null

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

      {/* Modal */}
      <div
        className="relative w-full max-w-md bg-white rounded-t-2xl p-4 pb-safe animate-slide-up max-h-[80dvh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-warm-900">Filter</h2>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-warm-100 rounded-full transition-colors"
            aria-label="Close filter modal"
          >
            <X className="w-5 h-5 text-warm-500" />
          </button>
        </div>

        {/* Segmented Control Tabs */}
        <div className="flex rounded-xl bg-warm-100 p-1 mb-4">
          {/* Status Tab */}
          <button
            onClick={() => setActiveTab('status')}
            className={`flex-1 py-2.5 px-2 rounded-lg text-sm font-medium transition-all duration-200 flex flex-col items-center gap-0.5 ${
              activeTab === 'status'
                ? 'bg-white text-primary-600 shadow-sm'
                : 'text-warm-600 hover:text-warm-800'
            }`}
          >
            <span>Status</span>
            {statusCount > 0 && (
              <span className={`text-[10px] font-bold ${
                activeTab === 'status' ? 'text-primary-500' : 'text-warm-400'
              }`}>
                ({statusCount})
              </span>
            )}
          </button>

          {/* People Tab - only in Create mode */}
          {mode === 'create' && (
            <button
              onClick={() => setActiveTab('people')}
              className={`flex-1 py-2.5 px-2 rounded-lg text-sm font-medium transition-all duration-200 flex flex-col items-center gap-0.5 ${
                activeTab === 'people'
                  ? 'bg-white text-primary-600 shadow-sm'
                  : 'text-warm-600 hover:text-warm-800'
              }`}
            >
              <span>People</span>
              {peopleCount > 0 && (
                <span className={`text-[10px] font-bold ${
                  activeTab === 'people' ? 'text-primary-500' : 'text-warm-400'
                }`}>
                  ({peopleCount})
                </span>
              )}
            </button>
          )}

          {/* Tags Tab - commented out as tags feature may be deprecated
          <button
            onClick={() => setActiveTab('tags')}
            className={`flex-1 py-2.5 px-2 rounded-lg text-sm font-medium transition-all duration-200 flex flex-col items-center gap-0.5 ${
              activeTab === 'tags'
                ? 'bg-white text-primary-600 shadow-sm'
                : 'text-warm-600 hover:text-warm-800'
            }`}
          >
            <span>Tags</span>
            {tagsCount > 0 && (
              <span className={`text-[10px] font-bold ${
                activeTab === 'tags' ? 'text-primary-500' : 'text-warm-400'
              }`}>
                ({tagsCount})
              </span>
            )}
          </button>
          */}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto pb-4 min-h-[200px]">
          {/* Status Tab Content */}
          {activeTab === 'status' && (
            <div className="space-y-2">
              {statusOptions.map(option => {
                const count = getStatusCount(option.key)
                const isSelected = localFilters.statuses.includes(option.key)
                const isEmpty = count === 0 && option.key !== 'all'

                return (
                  <button
                    key={option.key}
                    onClick={() => toggleStatus(option.key)}
                    disabled={isEmpty}
                    className={`w-full flex items-center justify-between p-3.5 rounded-xl border transition-all duration-200 ${
                      isSelected
                        ? 'border-primary-400 bg-primary-50'
                        : isEmpty
                          ? 'border-warm-100 bg-warm-50 opacity-50 cursor-not-allowed'
                          : 'border-warm-200 hover:bg-warm-50 hover:border-warm-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'border-primary-500 bg-primary-500'
                          : 'border-warm-300'
                      }`}>
                        {isSelected && (
                          <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                      <span className={`text-sm font-medium ${
                        isSelected ? 'text-primary-700' : 'text-warm-800'
                      }`}>
                        {option.label}
                      </span>
                    </div>
                    {count !== undefined && (
                      <span className={`text-sm ${
                        isSelected ? 'text-primary-500 font-medium' : 'text-warm-400'
                      }`}>
                        {count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {/* People Tab Content - only in Create mode */}
          {activeTab === 'people' && mode === 'create' && (
            <div>
              {recipients.length > 0 ? (
                <>
                  {/* Search */}
                  <div className="relative mb-3">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-400" />
                    <input
                      type="text"
                      value={recipientSearch}
                      onChange={(e) => setRecipientSearch(e.target.value)}
                      placeholder="Search recipients..."
                      className="w-full pl-9 pr-3 py-2.5 bg-warm-50 border border-warm-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent"
                    />
                  </div>
                  {/* List */}
                  <div className="space-y-1.5 max-h-[250px] overflow-y-auto">
                    {filteredRecipients.map(recipient => {
                      const isSelected = localFilters.recipients.includes(recipient.email)
                      return (
                        <button
                          key={recipient.email}
                          onClick={() => toggleRecipient(recipient.email)}
                          className={`w-full flex items-center gap-3 p-3 rounded-xl transition-all duration-200 ${
                            isSelected
                              ? 'bg-primary-50 border border-primary-200'
                              : 'hover:bg-warm-50 border border-transparent'
                          }`}
                        >
                          <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                            isSelected
                              ? 'border-primary-500 bg-primary-500'
                              : 'border-warm-300'
                          }`}>
                            {isSelected && (
                              <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            )}
                          </div>
                          <span className="flex-1 text-sm text-warm-700 truncate text-left">{recipient.email}</span>
                          <span className="text-xs text-warm-400">({recipient.count})</span>
                        </button>
                      )
                    })}
                  </div>
                </>
              ) : (
                <div className="text-center py-8">
                  <div className="w-12 h-12 bg-warm-100 rounded-full flex items-center justify-center mx-auto mb-3">
                    <span className="text-xl">👥</span>
                  </div>
                  <p className="text-warm-600 font-medium">No shared recipients yet</p>
                  <p className="text-warm-400 text-sm mt-1">Share a MemryBox to filter by recipient</p>
                </div>
              )}
            </div>
          )}

          {/* Tags Tab Content - commented out as tags feature may be deprecated
          {activeTab === 'tags' && (
            <div>
              {userTags.length > 0 ? (
                <div className="flex flex-wrap gap-2 overflow-x-auto pb-1">
                  {userTags.map((tag, index) => {
                    const isSelected = localFilters.tags.some(t => t.emoji === tag.emoji && t.label === tag.label)
                    return (
                      <button
                        key={`${tag.emoji}-${tag.label}-${index}`}
                        onClick={() => toggleTag(tag)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-sm transition-all duration-200 max-w-[200px] flex-shrink-0 ${
                          isSelected
                            ? 'bg-primary-100 text-primary-700 ring-2 ring-primary-400 ring-offset-1'
                            : 'bg-warm-100 text-warm-700 hover:bg-warm-200'
                        }`}
                      >
                        <span className="text-base flex-shrink-0">{tag.emoji}</span>
                        {tag.label && <span className="font-medium truncate">{tag.label}</span>}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="text-center py-8">
                  <div className="w-12 h-12 bg-warm-100 rounded-full flex items-center justify-center mx-auto mb-3">
                    <span className="text-xl">🏷️</span>
                  </div>
                  <p className="text-warm-600 font-medium">No tags yet</p>
                  <p className="text-warm-400 text-sm mt-1 max-w-[200px] mx-auto">
                    Add tags to your MemryBoxes to filter and organize them here
                  </p>
                </div>
              )}
            </div>
          )}
          */}
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-4 border-t border-warm-200">
          <button
            onClick={clearAll}
            disabled={!hasActiveFilters}
            className={`flex-1 py-3 rounded-xl font-medium transition-all duration-200 active:scale-[0.98] ${
              hasActiveFilters
                ? 'bg-warm-100 hover:bg-warm-200 text-warm-700'
                : 'bg-warm-50 text-warm-300 cursor-not-allowed'
            }`}
          >
            Clear All
          </button>
          <button
            onClick={handleApply}
            className="flex-1 py-3 bg-primary-500 hover:bg-primary-600 text-white rounded-xl font-medium transition-all duration-200 active:scale-[0.98]"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// Export filter state type for use in other components
export type { FilterState }
