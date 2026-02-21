import { useState } from 'react'

type FilterKey = 'all' | 'received' | 'sent' | 'drafts' | 'opened' | 'unopened'

interface FilterChipsProps {
  activeFilter: FilterKey
  onFilterChange: (filter: FilterKey) => void
  counts: {
    all: number
    received?: number
    sent: number
    drafts: number
    opened?: number
    unopened?: number
  }
  /** Optional: which filters to show. Defaults to all filters. */
  visibleFilters?: FilterKey[]
}

const emptyMessages: Record<string, string> = {
  received: "You haven't received any MemryBoxes yet",
  sent: "You haven't sent any MemryBoxes yet",
  drafts: "All your MemryBoxes have been sent",
  opened: "No MemryBoxes have been opened yet",
  unopened: "All your MemryBoxes have been opened!",
}

const allFilters: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'received', label: 'Received' },
  { key: 'sent', label: 'Sent' },
  { key: 'drafts', label: 'Drafts' },
  { key: 'unopened', label: 'Unopened' },
  { key: 'opened', label: 'Opened' },
]

export default function FilterChips({ activeFilter, onFilterChange, counts, visibleFilters }: FilterChipsProps) {
  const [tooltip, setTooltip] = useState<string | null>(null)

  // Filter to only visible filters (default: show all)
  const filters = visibleFilters
    ? allFilters.filter(f => visibleFilters.includes(f.key))
    : allFilters

  const handleChipClick = (key: FilterKey, isEmpty: boolean) => {
    if (isEmpty && key !== 'all') {
      // Show tooltip for empty chip
      setTooltip(key)
      // Auto-hide after 2.5 seconds
      setTimeout(() => setTooltip(null), 2500)
    } else {
      setTooltip(null)
      onFilterChange(key)
    }
  }

  return (
    <div className="relative">
      {/* Centered chips container */}
      <div className="flex gap-1.5 justify-center pb-2">
        {filters.map(({ key, label }) => {
          const count = counts[key as keyof typeof counts] ?? 0
          const isActive = activeFilter === key
          const isEmpty = count === 0 && key !== 'all'

          return (
            <button
              key={key}
              onClick={() => handleChipClick(key, isEmpty)}
              className={`
                flex-shrink-0 px-2.5 py-1 rounded-full text-sm font-medium
                transition-all duration-200 active:scale-95
                ${isActive
                  ? 'bg-primary-500 text-white shadow-btn'
                  : isEmpty
                    ? 'bg-warm-100 text-warm-400'
                    : 'bg-warm-100 text-warm-600 hover:bg-warm-200'
                }
              `}
            >
              {label} {count}
            </button>
          )
        })}
      </div>

      {/* Tooltip */}
      {tooltip && emptyMessages[tooltip] && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1 z-10">
          <div className="bg-warm-700 text-white text-xs rounded-lg px-3 py-2 shadow-lg whitespace-nowrap animate-fade-in">
            {emptyMessages[tooltip]}
          </div>
        </div>
      )}
    </div>
  )
}
