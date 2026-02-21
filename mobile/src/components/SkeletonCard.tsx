/**
 * Skeleton loader components for loading states
 * Shows content-shaped placeholders instead of spinners
 */

interface SkeletonCardProps {
  className?: string
}

// Skeleton for MemryBox card (matches UnifiedMemryBoxCard shape)
export function SkeletonMemryBoxCard({ className = '' }: SkeletonCardProps) {
  return (
    <div className={`bg-white rounded-2xl border border-warm-200 overflow-hidden shadow-soft ${className}`}>
      <div className="animate-pulse">
        {/* Image placeholder */}
        <div className="h-32 bg-warm-200" />
        {/* Content placeholder */}
        <div className="p-3 space-y-2">
          {/* Title */}
          <div className="h-4 bg-warm-200 rounded w-3/4" />
          {/* Subtitle */}
          <div className="h-3 bg-warm-100 rounded w-1/2" />
          {/* Badge */}
          <div className="h-5 bg-warm-100 rounded-full w-20" />
        </div>
      </div>
    </div>
  )
}

// Skeleton for memory grid item
export function SkeletonMemoryItem({ className = '' }: SkeletonCardProps) {
  return (
    <div className={`aspect-square rounded-xl overflow-hidden ${className}`}>
      <div className="animate-pulse w-full h-full bg-warm-200" />
    </div>
  )
}

// Skeleton for a list of MemryBox cards
export function SkeletonMemryBoxList({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonMemryBoxCard key={i} />
      ))}
    </div>
  )
}

// Skeleton for memory grid
export function SkeletonMemoryGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonMemoryItem key={i} />
      ))}
    </div>
  )
}

// Generic skeleton line
export function SkeletonLine({ className = '', width = 'w-full' }: SkeletonCardProps & { width?: string }) {
  return (
    <div className={`animate-pulse h-4 bg-warm-200 rounded ${width} ${className}`} />
  )
}

// Avatar skeleton
export function SkeletonAvatar({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizes = {
    sm: 'w-8 h-8',
    md: 'w-10 h-10',
    lg: 'w-12 h-12'
  }
  return (
    <div className={`animate-pulse ${sizes[size]} bg-warm-200 rounded-full`} />
  )
}

export default {
  MemryBoxCard: SkeletonMemryBoxCard,
  MemoryItem: SkeletonMemoryItem,
  MemryBoxList: SkeletonMemryBoxList,
  MemoryGrid: SkeletonMemoryGrid,
  Line: SkeletonLine,
  Avatar: SkeletonAvatar
}
