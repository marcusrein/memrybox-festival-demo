import Avatar from './Avatar'
import NavigationBar from './NavigationBar'
import NotificationBell from './NotificationBell'
import HelpButton from './HelpButton'
import type { Screen, Tag } from '../types'

interface LayoutProps {
  children: React.ReactNode
  showHeader?: boolean
  showNavigation?: boolean
  navigationTitle?: string
  navigationSubtitle?: string
  navigationSubtitleInfoIcon?: boolean
  navigationSubtitleInfoTooltip?: string
  navigationThumbnail?: string
  navigationThumbnailIsOwner?: boolean  // Whether viewer is owner (for anchor photo modal context)
  navigationTags?: Tag[]
  navigationIsFavorited?: boolean
  navigationOnToggleFavorite?: () => void
  navigationShowProgressBar?: boolean
  navigationOnSubtitleTap?: () => void  // Makes subtitle tappable (for indexing progress)
  navigationBottomSection?: React.ReactNode  // Content below main nav row (e.g., welcome message, storage)
  navigationSubtitlePrefix?: React.ReactNode  // Optional element before subtitle (e.g., privacy badge)
  onBack?: () => void
  rightAction?: React.ReactNode
  onTitleClick?: () => void
  headerIcon?: string
  onNavigate?: (screen: Screen, params?: Record<string, any>) => void
}

export default function Layout({
  children,
  showHeader = true,
  showNavigation = false,
  navigationTitle,
  navigationSubtitle,
  navigationSubtitleInfoIcon,
  navigationSubtitleInfoTooltip,
  navigationThumbnail,
  navigationThumbnailIsOwner,
  navigationTags,
  navigationIsFavorited,
  navigationOnToggleFavorite,
  navigationShowProgressBar,
  navigationOnSubtitleTap,
  navigationBottomSection,
  navigationSubtitlePrefix,
  onBack,
  rightAction,
  onTitleClick,
  headerIcon,
  onNavigate
}: LayoutProps) {
  return (
    <div className="min-h-screen bg-warm-50 flex flex-col">
      {showHeader && (
        <header className="fixed top-0 left-0 right-0 z-40 px-4 py-4 shadow-subtle bg-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {onTitleClick ? (
                <button
                  onClick={onTitleClick}
                  className="flex items-center gap-2 hover:opacity-80 transition-opacity"
                >
                  <span className="text-xl">{headerIcon || '🎁'}</span>
                  <span className="text-xl font-semibold text-warm-900 hover:text-violet-600 transition-colors">
                    MemryBox
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xl">{headerIcon || '🎁'}</span>
                  <h1 className="text-xl font-semibold text-warm-900">MemryBox</h1>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <HelpButton onNavigate={onNavigate} />
              {onNavigate && <NotificationBell onNavigate={onNavigate} />}
              <Avatar onNavigate={onNavigate} />
            </div>
          </div>
        </header>
      )}
      {/* Spacer for fixed header - matches header height (py-4 + content = 68px) */}
      {showHeader && <div className="h-[68px]" />}

      {showNavigation && (
        <NavigationBar
          title={navigationTitle}
          subtitle={navigationSubtitle}
          subtitleInfoIcon={navigationSubtitleInfoIcon}
          subtitleInfoTooltip={navigationSubtitleInfoTooltip}
          thumbnail={navigationThumbnail}
          thumbnailIsOwner={navigationThumbnailIsOwner}
          tags={navigationTags}
          isFavorited={navigationIsFavorited}
          onToggleFavorite={navigationOnToggleFavorite}
          onBack={onBack}
          rightAction={rightAction}
          showBorder={!showHeader}
          showProgressBar={navigationShowProgressBar}
          onSubtitleTap={navigationOnSubtitleTap}
          bottomSection={navigationBottomSection}
          subtitlePrefix={navigationSubtitlePrefix}
        />
      )}

      <main className="flex-1 flex flex-col animate-page-enter">
        {children}
      </main>
    </div>
  )
}