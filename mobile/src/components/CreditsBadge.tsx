interface CreditsBadgeProps {
  credits: number
  onClick?: () => void
}

export default function CreditsBadge({ credits, onClick }: CreditsBadgeProps) {
  if (credits <= 0) return null

  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-violet-100 to-purple-100 border border-violet-200 rounded-full text-sm font-medium text-violet-700 hover:from-violet-200 hover:to-purple-200 active:scale-95 transition-all"
    >
      <span className="text-base">🎁</span>
      <span>{credits} MemryBox{credits === 1 ? '' : 'es'}</span>
    </button>
  )
}
