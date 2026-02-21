import { ArrowLeft } from 'lucide-react'

interface BackButtonProps {
  onClick: () => void
  className?: string
}

export default function BackButton({ onClick, className = '' }: BackButtonProps) {
  return (
    <button
      onClick={onClick}
      className={`bg-warm-50/90 backdrop-blur text-warm-800 p-4 rounded-lg hover:bg-warm-50 active:scale-95 transition-all shadow-soft focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2 ${className}`}
      aria-label="Go back"
    >
      <ArrowLeft className="w-6 h-6" />
    </button>
  )
}
