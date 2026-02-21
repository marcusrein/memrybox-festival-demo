import { useState } from 'react'

// Common emojis organized by category
const EMOJI_CATEGORIES = {
  'Gifts & Celebrations': ['🎁', '🎉', '🎂', '🎈', '🎊', '🥳', '🎄', '🎃'],
  'People & Family': ['👨‍👩‍👧‍👦', '👶', '👴', '👵', '💑', '👫', '🤝', '👨‍👩‍👧'],
  'Love & Hearts': ['❤️', '💕', '💗', '💖', '💝', '🥰', '😍', '💘'],
  'Travel & Places': ['✈️', '🏠', '🏖️', '⛰️', '🌴', '🗽', '🏰', '🌍'],
  'Events': ['💒', '🎓', '🏆', '🎯', '🏅', '🎪', '🎭', '🎤'],
  'Nature': ['🌸', '🌺', '🌻', '🌹', '🐕', '🐈', '🦋', '🌈'],
  'Objects': ['📷', '💎', '🔑', '📚', '🎵', '🎨', '⚽', '🎮'],
  'Symbols': ['⭐', '✨', '💫', '🌟', '❄️', '☀️', '🌙', '🔥'],
}

interface EmojiPickerProps {
  selectedEmoji: string | null
  onSelect: (emoji: string) => void
}

export default function EmojiPicker({ selectedEmoji, onSelect }: EmojiPickerProps) {
  const [activeCategory, setActiveCategory] = useState<string>(Object.keys(EMOJI_CATEGORIES)[0])

  const categories = Object.keys(EMOJI_CATEGORIES)

  return (
    <div className="space-y-3">
      {/* Category tabs */}
      <div className="flex gap-1 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-hide">
        {categories.map((category) => (
          <button
            key={category}
            onClick={() => setActiveCategory(category)}
            className={`px-2 py-1 text-[10px] font-medium rounded-full whitespace-nowrap transition-colors ${
              activeCategory === category
                ? 'bg-primary-100 text-primary-700'
                : 'bg-warm-100 text-warm-600 hover:bg-warm-200'
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      {/* Emoji grid */}
      <div className="grid grid-cols-8 gap-1">
        {EMOJI_CATEGORIES[activeCategory as keyof typeof EMOJI_CATEGORIES].map((emoji) => (
          <button
            key={emoji}
            onClick={() => onSelect(emoji)}
            className={`w-9 h-9 flex items-center justify-center text-xl rounded-lg transition-all ${
              selectedEmoji === emoji
                ? 'bg-primary-100 ring-2 ring-primary-400 scale-110'
                : 'hover:bg-warm-100 active:scale-95'
            }`}
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Quick access: Recently used would go here in future */}
    </div>
  )
}
