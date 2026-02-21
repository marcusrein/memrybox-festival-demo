import { useState, useEffect } from 'react'

/**
 * Hook to detect mobile viewport for responsive modal behavior
 * Returns true for mobile (< 768px), false for desktop
 *
 * Used to decide between:
 * - Mobile: Bottom sheet (Vaul drawer)
 * - Desktop: Center dialog (traditional modal)
 */
export function useResponsiveModal() {
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    // Check if mobile on mount
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768)
    }

    // Initial check
    checkMobile()

    // Listen for resize
    window.addEventListener('resize', checkMobile)

    return () => {
      window.removeEventListener('resize', checkMobile)
    }
  }, [])

  return { isMobile }
}
