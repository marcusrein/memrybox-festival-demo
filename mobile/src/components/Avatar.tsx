import { useState } from 'react'
import { useDynamicContext } from '@dynamic-labs/sdk-react-core'
import { User, LogOut } from 'lucide-react'
import type { Screen } from '../types'

// Generate a deterministic avatar URL using DiceBear
function getAvatarUrl(seed: string): string {
  // Use "thumbs" style for friendly, colorful avatars
  return `https://api.dicebear.com/7.x/thumbs/svg?seed=${encodeURIComponent(seed)}&backgroundColor=ffdfbf,ffd5dc,d1d4f9,c0aede,b6e3f4`
}

interface AvatarProps {
  onNavigate?: (screen: Screen) => void
}

export default function Avatar({ onNavigate }: AvatarProps) {
  const [showDropdown, setShowDropdown] = useState(false)
  const [imgError, setImgError] = useState(false)
  const { handleLogOut, user } = useDynamicContext()

  const handleLogout = () => {
    handleLogOut()
    setShowDropdown(false)
  }

  const handleProfileClick = () => {
    setShowDropdown(false)
    onNavigate?.('profile')
  }

  // Try to get user's profile photo (from Google/social login)
  // Dynamic stores this in user.verifiedCredentials or user metadata
  const userEmail = user?.email
  const userAvatar = (user as any)?.verifiedCredentials?.find(
    (cred: any) => cred.oauthProvider === 'google'
  )?.oauthAccountPhotos?.[0]

  // Use Google avatar if available, otherwise generate one from email
  const avatarSrc = (!imgError && userAvatar) || getAvatarUrl(userEmail || 'default')

  return (
    <div className="relative ml-1">
      {/* Avatar Button - ml-1 compensates for other header buttons having p-2 padding */}
      <button
        onClick={() => setShowDropdown(!showDropdown)}
        className="w-9 h-9 rounded-full flex items-center justify-center hover:ring-2 hover:ring-primary-300 transition-all overflow-hidden bg-warm-100"
      >
        <img
          src={avatarSrc}
          alt="Avatar"
          className="w-full h-full object-cover"
          onError={() => setImgError(true)}
        />
      </button>

      {/* Dropdown Menu */}
      {showDropdown && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40"
            onClick={(e) => {
              e.stopPropagation()
              e.preventDefault()
              setShowDropdown(false)
            }}
          />

          {/* Dropdown */}
          <div className="absolute right-0 top-full mt-2 w-44 bg-white rounded-xl shadow-lg border border-gray-200 z-50 overflow-hidden">
            {onNavigate && (
              <button
                onClick={handleProfileClick}
                className="w-full px-4 py-3 text-left text-sm text-gray-700 hover:bg-violet-50 flex items-center gap-2 border-b border-gray-100"
              >
                <User className="w-4 h-4 text-violet-500" />
                Profile & MemryBoxes
              </button>
            )}
            <button
              onClick={handleLogout}
              className="w-full px-4 py-3 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
            >
              <LogOut className="w-4 h-4 text-gray-500" />
              Log out
            </button>
          </div>
        </>
      )}
    </div>
  )
}