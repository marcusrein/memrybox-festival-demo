import { useState, useEffect } from 'react'
import { Lightbulb } from 'lucide-react'

const PROMPTS = [
  "How does this object make you feel when you hold it?",
  "What memory does this represent?",
  "Record a voice message about why this matters",
  "Who will receive this? What should they know?",
  "Add the date or location of this memory",
  "What story does this object tell?"
]

const ROTATION_INTERVAL_MS = 8000 // 8 seconds

interface RotatingPromptsProps {
  className?: string
}

export default function RotatingPrompts({ className = '' }: RotatingPromptsProps) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isTransitioning, setIsTransitioning] = useState(false)

  useEffect(() => {
    const interval = setInterval(() => {
      setIsTransitioning(true)

      // Wait for fade out, then change prompt
      setTimeout(() => {
        setCurrentIndex((prev) => (prev + 1) % PROMPTS.length)
        setIsTransitioning(false)
      }, 300) // Match the CSS transition duration
    }, ROTATION_INTERVAL_MS)

    return () => clearInterval(interval)
  }, [])

  return (
    <div className={`flex items-start gap-2 ${className}`}>
      <div className="w-6 h-6 bg-amber-100 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
        <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
      </div>
      <p
        className={`text-sm text-warm-600 italic transition-opacity duration-300 ${
          isTransitioning ? 'opacity-0' : 'opacity-100'
        }`}
      >
        "{PROMPTS[currentIndex]}"
      </p>
    </div>
  )
}
