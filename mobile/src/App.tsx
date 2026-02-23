import { useState, useEffect, lazy, Suspense } from 'react'
import {
  DynamicContextProvider,
  useDynamicContext,
} from '@dynamic-labs/sdk-react-core'
import { WagmiProvider } from 'wagmi'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@rainbow-me/rainbowkit/styles.css'
import { RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit'
import { wagmiConfig } from './config/chains'
import { analytics } from './config/posthog'
import { Sentry } from './config/sentry'

// Core screens - eagerly loaded (frequently used)
import LoginScreen from './screens/LoginScreen'
import HomeScreen from './screens/HomeScreen'
import DesktopBlocker from './components/DesktopBlocker'
import UnifiedScanScreen from './screens/UnifiedScanScreen'
import MemoryGalleryScreen from './screens/MemoryGalleryScreen'
// ModeBar removed — unified dashboard (v4) has no mode toggle

// InfoScreen - eagerly loaded (landing page, needs to show immediately)
import InfoScreen from './screens/InfoScreen'

// Legal pages - eagerly loaded for SEO and Google OAuth verification
import PrivacyPolicyPage from './screens/PrivacyPolicyPage'
import TermsOfServicePage from './screens/TermsOfServicePage'

// Lazy-loaded screens (less frequently used, reduces initial bundle)
const QRRouterScreen = lazy(() => import('./screens/QRRouterScreen'))
const UploadMemoryScreen = lazy(() => import('./screens/UploadMemoryScreen'))
const IntentSelectionScreen = lazy(() => import('./screens/IntentSelectionScreen'))
const TriggerTypeSelectorScreen = lazy(() => import('./screens/TriggerTypeSelectorScreen'))
const ObjectSetupMetadataScreen = lazy(() => import('./screens/ObjectSetupMetadataScreen'))
const ObjectPhotoCaptureScreen = lazy(() => import('./screens/ObjectPhotoCaptureScreen'))
const ObjectSetupConfirmScreen = lazy(() => import('./screens/ObjectSetupConfirmScreen'))
const AdminDashboardScreen = lazy(() => import('./screens/AdminDashboardScreen'))
const CheckoutScreen = lazy(() => import('./screens/CheckoutScreen'))
const CheckoutSuccessScreen = lazy(() => import('./screens/CheckoutSuccessScreen'))
const ProfileScreen = lazy(() => import('./screens/ProfileScreen'))

// Demo screens (lazy-loaded — only needed for #/demo routes)
const DemoScreen = lazy(() => import('./demo/DemoScreen'))
const DemoExperienceScreen = lazy(() => import('./demo/DemoExperienceScreen'))
const DemoLocationUnlockScreen = lazy(() => import('./demo/DemoLocationUnlockScreen'))
const DemoQRUnlockScreen = lazy(() => import('./demo/DemoQRUnlockScreen'))
const DemoGalleryScreen = lazy(() => import('./demo/DemoGalleryScreen'))
const DemoDashboardScreen = lazy(() => import('./demo/DemoDashboardScreen'))
const DemoObjectScanWrapper = lazy(() => import('./demo/DemoObjectScanWrapper'))
const DemoViewfinderScreen = lazy(() => import('./demo/DemoViewfinderScreen'))
const DemoMelodyScreen = lazy(() => import('./demo/DemoMelodyScreen'))
import { ToastContainer } from './components/ToastNotification'
import UploadProgressBanner from './components/UploadProgressBanner'
import ErrorBoundary from './components/ErrorBoundary'
import SetDisplayNameModal from './components/SetDisplayNameModal'
import { useAppStore } from './services/store'
import { api } from './services/api'
import { extractWalletAddress, getUserIdentifier, type DynamicUser } from './utils/walletUtils'

import type { Screen, NavigationState, CapturedPhoto } from './types'

// Unified loading screen component - prevents flickering between different loading states
// All loading screens now use the same component for visual consistency
export const AppLoadingScreen = ({ message = "Loading..." }: { message?: string }) => (
  <div className="min-h-screen bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950 flex items-center justify-center">
    <div className="text-center">
      {/* Refined spinner with brand colors */}
      <div className="relative w-14 h-14 mx-auto mb-5">
        {/* Outer ring - subtle pulse */}
        <div className="absolute inset-0 rounded-full border-2 border-violet-500/20 animate-pulse" />
        {/* Inner spinning ring */}
        <div className="absolute inset-1 rounded-full border-2 border-transparent border-t-violet-400 border-r-violet-400/50 animate-spin" 
          style={{ animationDuration: '0.8s' }} 
        />
        {/* Center dot */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-2 h-2 bg-violet-400 rounded-full animate-pulse" />
        </div>
      </div>
      <p className="text-white/70 text-sm font-medium tracking-wide">{message}</p>
    </div>
  </div>
)

// Error screen shown when data sync fails after login
const DataSyncErrorScreen = ({ onRetry }: { onRetry: () => void }) => (
  <div className="min-h-screen bg-gradient-to-br from-violet-950 via-violet-900 to-violet-950 flex items-center justify-center p-4">
    <div className="text-center max-w-md">
      <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-4">
        <span className="text-3xl">📡</span>
      </div>
      <h2 className="text-white text-xl font-semibold mb-2">Sync Issue</h2>
      <p className="text-white/70 mb-6">
        We couldn't load your MemryBoxes. Please check your connection and try again.
      </p>
      <button
        onClick={onRetry}
        className="bg-white hover:bg-white/90 text-violet-900 font-semibold px-6 py-3 rounded-xl transition-colors"
      >
        Try Again
      </button>
    </div>
  </div>
)

function AppContent() {
  // Check for legal pages first (before any hooks)
  const pathname = window.location.pathname

  // Render standalone legal pages for Google OAuth verification
  if (pathname === '/privacy') {
    return <PrivacyPolicyPage />
  }
  if (pathname === '/terms') {
    return <TermsOfServicePage />
  }

  const { primaryWallet, user, handleLogOut } = useDynamicContext()
  // In Dynamic SDK v4, derive auth state from user object
  const isAuthenticated = !!user
  const { setAuthenticated } = useAppStore()
  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(null)
  const [inviteProcessing, setInviteProcessing] = useState(false)
  const [isDataReady, setIsDataReady] = useState(false)
  const [hasEverLoaded, setHasEverLoaded] = useState(false) // Prevent re-loading on auth flicker
  const [syncFailed, setSyncFailed] = useState(false) // Data sync failure state
  const [dataSyncTimedOut, setDataSyncTimedOut] = useState(false) // Data sync timeout
  const [navigationState, setNavigationState] = useState<NavigationState>({
    currentScreen: 'home',
    params: {}
  })

  // Display name check state - show modal if user has no name set
  const [needsDisplayName, setNeedsDisplayName] = useState<boolean | null>(null) // null = checking, true = needs name, false = has name
  const [displayNameChecked, setDisplayNameChecked] = useState(false)

  // Check for /invite/:token URL path on mount (email magic links)
  useEffect(() => {
    const pathname = window.location.pathname
    const inviteMatch = pathname.match(/^\/invite\/(.+)$/)

    if (inviteMatch) {
      const token = inviteMatch[1]
      setPendingInviteToken(token)
      // Store in sessionStorage in case of page refresh during login
      sessionStorage.setItem('pendingInviteToken', token)
      // Clear the URL path to prevent re-processing
      window.history.replaceState(null, '', '/')
    } else {
      // Check sessionStorage for pending invite (in case of page refresh)
      const storedToken = sessionStorage.getItem('pendingInviteToken')
      if (storedToken) {
        setPendingInviteToken(storedToken)
      }
    }
  }, [])

  // Handle Dynamic authentication state changes
  // IMPORTANT: We use Dynamic's userId as the primary identifier to ensure
  // the same user identity regardless of login method (magic link, Google, etc.)
  // NOTE: This effect ALSO sets API auth context to prevent race condition
  // where data sync starts before auth is set
  useEffect(() => {
    if (!isAuthenticated) {
      setAuthenticated(false)
      api.setUserAuth(null, null) // Clear API auth on logout
      // Reset analytics on logout
      analytics.signOut()
      analytics.reset()
      Sentry.setUser(null)
      // Reset display name check so it runs again for next user
      setNeedsDisplayName(null)
      setDisplayNameChecked(false)
      return
    }

    if (!user) {
      return // Wait for user object to be available
    }

    // Get the consistent user identifier (prioritizes userId from Dynamic)
    const dynamicUser = user as DynamicUser | undefined
    const identifier = getUserIdentifier(primaryWallet, dynamicUser, isAuthenticated)

    // Extract email from multiple possible locations in Dynamic user object
    // Google OAuth and other social providers may store email differently
    const userEmail = dynamicUser?.email ||
      dynamicUser?.verifiedCredentials?.find(cred => cred.email)?.email ||
      null

    // Debug logging to diagnose email extraction
    if (!userEmail && dynamicUser) {
      console.warn('❌ [Auth] Failed to extract email from Dynamic user:', {
        hasEmail: !!dynamicUser?.email,
        verifiedCredentials: dynamicUser?.verifiedCredentials,
        userId: dynamicUser?.userId
      })
    }

    if (identifier) {
      // Set API auth FIRST before any other operations
      // This ensures data sync effect will have proper auth context
      api.setUserAuth(identifier, userEmail)

      const userObj = {
        address: identifier,
        email: dynamicUser?.email,
        // Also store wallet address separately if available (for blockchain ops)
        walletAddress: primaryWallet?.address || extractWalletAddress(dynamicUser)
      }
      setAuthenticated(true, userObj)

      // Identify user for analytics and error tracking
      analytics.signIn('google') // Dynamic uses Google OAuth primarily
      analytics.identify(identifier, { email: dynamicUser?.email })
      Sentry.setUser({ id: identifier, email: dynamicUser?.email })
    } else {
      // Log warning when identifier extraction fails for debugging
      console.warn('🔐 [Auth] Failed to extract user identifier - all strategies failed', {
        hasWallet: !!primaryWallet,
        hasUser: !!user,
        isAuthenticated
      })
    }
  }, [isAuthenticated, primaryWallet, user])

  // Data sync timeout - show error if sync takes too long
  useEffect(() => {
    if (isDataReady || !isAuthenticated) {
      setDataSyncTimedOut(false)
      return
    }

    const timeout = setTimeout(() => {
      if (!isDataReady && isAuthenticated) {
        console.error('Data sync timed out after 15 seconds')
        setDataSyncTimedOut(true)
      }
    }, 15000) // 15 second timeout for data sync

    return () => clearTimeout(timeout)
  }, [isAuthenticated, isDataReady])

  // Sync MemryBoxes from server when authenticated
  // This ensures cross-device sync - MemryBoxes created on other devices appear
  useEffect(() => {
    const syncFromServer = async () => {
      // Only reset data state on explicit logout (not auth flicker during init)
      if (!isAuthenticated) {
        // Only reset if we had previously loaded data (real logout)
        if (hasEverLoaded) {
          setIsDataReady(false)
          setHasEverLoaded(false)
          setSyncFailed(false)
        }
        return
      }

      // Skip if we've already loaded (prevents re-sync on auth state flicker)
      if (hasEverLoaded) {
        return
      }

      let hadError = false
      try {
        // Fetch owned MemryBoxes
        const result = await api.getUserData()

        if (result.success && result.data?.activeQRAssociations) {
          useAppStore.getState().syncFromServer(result.data.activeQRAssociations)
        } else if (!result.success) {
          console.error('Sync getUserData failed:', result.error)
          hadError = true
        }

        // Fetch shared MemryBoxes (boxes others have shared with this user)
        const sharedResult = await api.getSharedWithMe()

        if (sharedResult.success && sharedResult.data) {
          useAppStore.getState().setSharedMemryBoxes(sharedResult.data)
        } else if (!sharedResult.success) {
          console.error('Sync getSharedWithMe failed:', sharedResult.error)
          hadError = true
        }
      } catch (error) {
        console.error('Sync error:', error)
        hadError = true
      } finally {
        setSyncFailed(hadError)
        setIsDataReady(true)
        setHasEverLoaded(true)
      }
    }

    syncFromServer()
  }, [isAuthenticated, hasEverLoaded])

  // Check if user has display name set after data is ready
  // If not, we'll show the SetDisplayNameModal
  useEffect(() => {
    const checkDisplayName = async () => {
      if (!isAuthenticated || !isDataReady || displayNameChecked) return

      try {
        const result = await api.getUserProfile()

        if (result.success && result.data) {
          const hasName = !!(result.data.displayName && result.data.displayName.trim())
          setNeedsDisplayName(!hasName)

          // If user has a name, update the store
          if (hasName && result.data.displayName) {
            useAppStore.getState().setUserDisplayName(result.data.displayName)
          }
        } else {
          // API failed - assume no name needed to not block the app
          setNeedsDisplayName(false)
        }
      } catch (error) {
        console.error('Failed to check display name:', error)
        // On error, assume no name needed to not block the app
        setNeedsDisplayName(false)
      } finally {
        setDisplayNameChecked(true)
      }
    }

    checkDisplayName()
  }, [isAuthenticated, isDataReady, displayNameChecked])

  // Process pending invite after authentication
  useEffect(() => {
    const processInvite = async () => {
      if (!isAuthenticated || !pendingInviteToken || inviteProcessing) return

      setInviteProcessing(true)

      try {
        const result = await api.acceptInvite(pendingInviteToken)

        if (result.success && result.data) {
          // Clear the pending invite
          setPendingInviteToken(null)
          sessionStorage.removeItem('pendingInviteToken')
          // Navigate to home with shared MemryBox info
          // User needs to scan the physical gift to unlock it
          setNavigationState({
            currentScreen: 'home',
            params: {
              sharedMemryBox: {
                qrId: result.data.qrId,
                objectName: result.data.memryBoxName,
                role: result.data.role
              }
            }
          })
          // Keep URL on home
          window.history.pushState(null, '', '#/')
        } else {
          console.error('❌ Failed to accept invite:', result.error)
          // Clear the invite token even on failure to prevent loops
          setPendingInviteToken(null)
          sessionStorage.removeItem('pendingInviteToken')
          // Navigate home and show error
          setNavigationState({
            currentScreen: 'home',
            params: { inviteError: result.error || 'Failed to accept invite' }
          })
        }
      } catch (error) {
        console.error('❌ Invite processing error:', error)
        setPendingInviteToken(null)
        sessionStorage.removeItem('pendingInviteToken')
      } finally {
        setInviteProcessing(false)
      }
    }

    processInvite()
  }, [isAuthenticated, pendingInviteToken])

  // Handle post-auth redirect (user clicked CTA before logging in)
  useEffect(() => {
    if (!isAuthenticated || !isDataReady) return

    const postAuthRedirect = sessionStorage.getItem('postAuthRedirect')
    if (postAuthRedirect) {
      try {
        const { screen, params: redirectParams } = JSON.parse(postAuthRedirect)
        sessionStorage.removeItem('postAuthRedirect')
        // Set navigation state to the intended destination
        setNavigationState({
          currentScreen: screen,
          params: redirectParams || {}
        })
      } catch {
        sessionStorage.removeItem('postAuthRedirect')
      }
    }
  }, [isAuthenticated, isDataReady])

  // Handle URL routing and browser navigation
  useEffect(() => {
    const parseURL = () => {
      // Skip URL parsing if there's a pending post-auth redirect
      // The postAuthRedirect effect will handle navigation instead
      const hasPendingRedirect = sessionStorage.getItem('postAuthRedirect')
      if (hasPendingRedirect && isAuthenticated) {
        return // Let postAuthRedirect effect handle this
      }

      const hash = window.location.hash.substring(1) // Remove #
      const path = hash.split('?')[0] || ''
      const search = hash.split('?')[1] || ''

      // Parse URL parameters
      const params: Record<string, any> = {}
      if (search) {
        search.split('&').forEach(param => {
          const [key, value] = param.split('=')
          if (key && value) {
            params[decodeURIComponent(key)] = decodeURIComponent(value)
          }
        })
      }

      // Route based on path
      if (path.startsWith('/memrybox/')) {
        const qrId = path.split('/memrybox/')[1]
        if (qrId) {
          setNavigationState({
            currentScreen: 'memory-gallery',
            params: { qrId, ...params }
          })
          return
        }
      }

      // Admin dashboard route
      if (path === '/admin') {
        setNavigationState({
          currentScreen: 'admin',
          params: {}
        })
        return
      }

      // Checkout routes (Stripe redirects back with session_id)
      if (path === '/checkout') {
        setNavigationState({
          currentScreen: 'checkout',
          params: {}
        })
        return
      }

      if (path === '/checkout-success') {
        setNavigationState({
          currentScreen: 'checkout-success',
          params: { sessionId: params.session_id }
        })
        return
      }

      // Profile route
      if (path === '/profile') {
        setNavigationState({
          currentScreen: 'profile',
          params: {}
        })
        return
      }

      // Info route (landing page)
      if (path === '/info') {
        setNavigationState({
          currentScreen: 'info',
          params: {}
        })
        return
      }

      // Demo routes — bypass auth, parsed before default
      if (path === '/demo') {
        setNavigationState({ currentScreen: 'demo', params: {} })
        return
      }
      if (path === '/demo/object') {
        setNavigationState({ currentScreen: 'demo-object', params: {} })
        return
      }
      if (path === '/demo/location') {
        setNavigationState({ currentScreen: 'demo-location', params: {} })
        return
      }
      if (path === '/demo/qr') {
        setNavigationState({ currentScreen: 'demo-qr', params: {} })
        return
      }
      if (path === '/demo/viewfinder') {
        setNavigationState({ currentScreen: 'demo-viewfinder', params: {} })
        return
      }
      if (path === '/demo/melody') {
        setNavigationState({ currentScreen: 'demo-melody', params: {} })
        return
      }
      if (path === '/demo/gallery') {
        setNavigationState({ currentScreen: 'demo-gallery', params: { unlockedBy: params.trigger } })
        return
      }
      if (path === '/demo/dashboard') {
        setNavigationState({ currentScreen: 'demo-dashboard', params: {} })
        return
      }
      if (path.startsWith('/demo/experience/')) {
        const experienceId = path.split('/demo/experience/')[1]
        if (experienceId) {
          setNavigationState({ currentScreen: 'demo-experience', params: { experienceId } })
          return
        }
      }

      // Default to landing page for gift pivot
      if (!path || path === '/') {
        setNavigationState({
          currentScreen: 'info',
          params: {}
        })
      }
    }

    // Parse URL on mount
    parseURL()

    // Listen for hash changes
    window.addEventListener('hashchange', parseURL)
    return () => window.removeEventListener('hashchange', parseURL)
  }, [isAuthenticated])

  // Determine if we're in a "not fully ready" state
  const isAuthSyncing = isAuthenticated && !isDataReady && !dataSyncTimedOut

  // Navigation handler — defined early so demo bypass can use it
  const handleNavigate = (screen: Screen, params?: Record<string, any>) => {
    // Track page view for analytics
    analytics.pageView(screen)

    // Update browser URL for certain screens
    if (screen === 'memory-gallery' && params?.qrId) {
      const url = `#/memrybox/${params.qrId}`
      window.history.pushState(null, '', url)
    } else if (screen === 'home') {
      window.history.pushState(null, '', '#/')
    } else if (screen === 'info') {
      window.history.pushState(null, '', '#/info')
    } else if (screen === 'demo') {
      window.history.pushState(null, '', '#/demo')
    } else if (screen === 'demo-object') {
      window.history.pushState(null, '', '#/demo/object')
    } else if (screen === 'demo-location') {
      window.history.pushState(null, '', '#/demo/location')
    } else if (screen === 'demo-qr') {
      window.history.pushState(null, '', '#/demo/qr')
    } else if (screen === 'demo-viewfinder') {
      window.history.pushState(null, '', '#/demo/viewfinder')
    } else if (screen === 'demo-melody') {
      window.history.pushState(null, '', '#/demo/melody')
    } else if (screen === 'demo-gallery') {
      const trigger = params?.unlockedBy ? `?trigger=${params.unlockedBy}` : ''
      window.history.pushState(null, '', `#/demo/gallery${trigger}`)
    } else if (screen === 'demo-dashboard') {
      window.history.pushState(null, '', '#/demo/dashboard')
    } else if (screen === 'demo-experience') {
      const expId = params?.experienceId || ''
      window.history.pushState(null, '', `#/demo/experience/${expId}`)
    }

    setNavigationState({
      previousScreen: navigationState.currentScreen,
      currentScreen: screen,
      params: params || {}
    })
  }

  // Show data sync error if authenticated but sync timed out
  if (dataSyncTimedOut) {
    return <DataSyncErrorScreen onRetry={() => window.location.reload()} />
  }

  // Demo routes bypass auth — render demo screens without login
  const isDemoRoute = navigationState.currentScreen.startsWith('demo');
  if (isDemoRoute) {
    const demoScreen = (() => {
      switch (navigationState.currentScreen) {
        case 'demo':
          return <DemoScreen onNavigate={handleNavigate} />;
        case 'demo-object':
          return <DemoObjectScanWrapper onNavigate={handleNavigate} />;
        case 'demo-location':
          return <DemoLocationUnlockScreen onNavigate={handleNavigate} />;
        case 'demo-qr':
          return <DemoQRUnlockScreen onNavigate={handleNavigate} />;
        case 'demo-viewfinder':
          return <DemoViewfinderScreen onNavigate={handleNavigate} />;
        case 'demo-melody':
          return <DemoMelodyScreen onNavigate={handleNavigate} />;
        case 'demo-gallery':
          return <DemoGalleryScreen onNavigate={handleNavigate} unlockedBy={navigationState.params?.unlockedBy as string | undefined} />;
        case 'demo-dashboard':
          return <DemoDashboardScreen onNavigate={handleNavigate} />;
        case 'demo-experience':
          return <DemoExperienceScreen experienceId={navigationState.params?.experienceId as string} onNavigate={handleNavigate} />;
        default:
          return <DemoScreen onNavigate={handleNavigate} />;
      }
    })();
    return (
      <Suspense fallback={<AppLoadingScreen />}>
        <ErrorBoundary key={navigationState.currentScreen}>
          {demoScreen}
        </ErrorBoundary>
      </Suspense>
    );
  }

  // If not authenticated OR still syncing data, show InfoScreen
  // No more purple loading screen - everyone sees InfoScreen until fully ready
  if (!isAuthenticated || isAuthSyncing) {
    return (
      <InfoScreen
        onNavigate={(screen, params) => {
          // When user clicks a CTA, store the intended destination
          // After auth/sync, they'll be redirected.
          if (screen === 'intent-selection' || screen === 'trigger-type-selector' || screen === 'unified-scan' || screen === 'checkout' || screen === 'home') {
            sessionStorage.setItem('postAuthRedirect', JSON.stringify({ screen, params }))
          }
        }}
        isAuthenticated={isAuthenticated}
      />
    )
  }

  // Show loading while processing invite (this is a specific action, not auth transition)
  if (inviteProcessing) {
    return <AppLoadingScreen message="Accepting your invitation..." />
  }

  // Show error screen if data sync failed (with retry option)
  if (syncFailed) {
    return <DataSyncErrorScreen onRetry={() => {
      setSyncFailed(false)
      setHasEverLoaded(false) // Allow re-sync
      setIsDataReady(false)
    }} />
  }

  // Show loading while checking display name (brief, usually fast)
  if (needsDisplayName === null && !displayNameChecked) {
    return <AppLoadingScreen message="Getting ready..." />
  }

  // Get current parameters
  const { currentScreen, params } = navigationState

  // If authenticated, show main app screens
  const renderScreen = () => {

    switch (currentScreen) {
      case 'home':
        // Always show HomeScreen - it handles empty state internally
        // Removed: InfoScreen redirect for new users (caused extra screen flicker during OAuth)
        return (
          <HomeScreen
            onNavigate={handleNavigate}
            sharedMemryBox={params?.sharedMemryBox as { qrId: string; objectName?: string; role?: string } | undefined}
            initialMode={params?.mode as 'explore' | 'create' | undefined}
          />
        )

      case 'scan':
      case 'unified-scan':
        // Both 'scan' and 'unified-scan' routes now use UnifiedScanScreen
        return (
          <UnifiedScanScreen
            onNavigate={handleNavigate}
            testMode={params?.testMode as boolean | undefined}
            testQrId={params?.testQrId as string | undefined}
            testObjectName={params?.testObjectName as string | undefined}
            testObjectPhoto={params?.testObjectPhoto as string | undefined}
            targetQrId={params?.targetQrId as string | undefined}
          />
        )

      case 'qr-router':
        return (
          <QRRouterScreen
            qrData={(params?.qrData as string) || ''}
            onNavigate={handleNavigate}
          />
        )

      // 'object-router' case removed - object detection goes directly to memory-gallery

      case 'memory-gallery':
        return (
          <MemoryGalleryScreen
            qrId={(params?.qrId as string) || ''}
            isNewlyCreated={(params?.isNewlyCreated as boolean) || false}
            isReregistered={(params?.isReregistered as boolean) || false}
            triggerType={params?.triggerType as 'qr' | 'object' | undefined}
            refresh={(params?.refresh as boolean) || false}
            refreshTimestamp={params?.refreshTimestamp as number | undefined}
            onNavigate={handleNavigate}
          />
        )

      // Legacy screens that need Screen type
      case 'login':
        return <LoginScreen />

      case 'memory-detail':
        // TODO: Implement memory detail screen or redirect to existing ones
        handleNavigate('home')
        return <HomeScreen onNavigate={handleNavigate} />

      case 'upload-memory':
        return <UploadMemoryScreen qrId={params?.qrId as string | undefined} startWithCrypto={params?.startWithCrypto as boolean | undefined} onNavigate={handleNavigate} />

      case 'intent-selection':
        return <IntentSelectionScreen onNavigate={handleNavigate} />

      // Legacy route - kept for backward compatibility
      case 'trigger-type-selector':
        return <TriggerTypeSelectorScreen onNavigate={handleNavigate} />

      case 'object-setup-metadata':
        return (
          <ObjectSetupMetadataScreen
            initialObjectId={params?.initialObjectId as string | undefined}
            initialObjectName={params?.initialObjectName as string | undefined}
            initialDescription={params?.initialDescription as string | undefined}
            initialVisibilityMode={params?.visibilityMode as 'private' | 'public' | 'social' | undefined}
            onNavigate={handleNavigate}
          />
        )

      case 'object-photo-capture':
        return (
          <ObjectPhotoCaptureScreen
            objectId={(params?.objectId as string) || ''}
            objectName={(params?.objectName as string) || ''}
            description={params?.description as string | undefined}
            visibilityMode={params?.visibilityMode as 'private' | 'public' | 'social' | undefined}
            onNavigate={handleNavigate}
            reregisterQrId={params?.reregisterQrId as string | undefined}
            initialPhotos={params?.initialPhotos as CapturedPhoto[] | undefined}
          />
        )

      case 'object-setup-confirm':
        return (
          <ObjectSetupConfirmScreen
            objectId={(params?.objectId as string) || ''}
            objectName={(params?.objectName as string) || ''}
            description={params?.description as string | undefined}
            referencePhotos={(params?.referencePhotos as CapturedPhoto[]) || []}
            visibilityMode={params?.visibilityMode as 'private' | 'public' | 'social' | undefined}
            onNavigate={handleNavigate}
            isReregistration={params?.isReregistration as boolean | undefined}
          />
        )

      case 'info':
        return <InfoScreen onNavigate={handleNavigate} isAuthenticated={true} />

      case 'admin':
        return <AdminDashboardScreen onNavigate={handleNavigate} />

      case 'checkout':
        return <CheckoutScreen onNavigate={handleNavigate} />

      case 'checkout-success':
        return <CheckoutSuccessScreen onNavigate={handleNavigate} sessionId={params?.sessionId as string | undefined} />

      case 'profile':
        return <ProfileScreen onNavigate={handleNavigate} onLogout={handleLogOut} />

      default:
        return <HomeScreen onNavigate={handleNavigate} />
    }
  }

  // Loading fallback for lazy-loaded screens - uses same styling as AppLoadingScreen
  // to prevent jarring background color flash during screen transitions
  const LoadingFallback = () => <AppLoadingScreen />

  return (
    <>
      <Suspense fallback={<LoadingFallback />}>
        {/* Per-screen ErrorBoundary with key to reset on navigation */}
        <ErrorBoundary key={currentScreen}>
          {renderScreen()}
        </ErrorBoundary>
      </Suspense>
      <ToastContainer />
      <UploadProgressBanner />

      {/* Display Name Modal - shown if user has no name set */}
      <SetDisplayNameModal
        isOpen={needsDisplayName === true}
        onComplete={(name) => {
          setNeedsDisplayName(false)
          // Name is already updated in store by the modal
          console.log('Display name set:', name)
        }}
      />
    </>
  )
}

// React Query client for wagmi (created outside component to prevent re-creation)
const queryClient = new QueryClient()

// Demo-only app wrapper - bypasses all auth/wallet providers
function DemoApp() {
  const [currentScreen, setCurrentScreen] = useState<string>('demo-gallery');
  const [params, setParams] = useState<Record<string, unknown>>({});

  useEffect(() => {
    const parseURL = () => {
      const hash = window.location.hash.substring(1);
      const path = hash.split('?')[0] || '';
      const search = hash.split('?')[1] || '';

      const urlParams: Record<string, unknown> = {};
      if (search) {
        search.split('&').forEach(param => {
          const [key, value] = param.split('=');
          if (key && value) {
            urlParams[decodeURIComponent(key)] = decodeURIComponent(value);
          }
        });
      }

      if (path === '/demo') setCurrentScreen('demo');
      else if (path === '/demo/object') setCurrentScreen('demo-object');
      else if (path === '/demo/location') setCurrentScreen('demo-location');
      else if (path === '/demo/qr') setCurrentScreen('demo-qr');
      else if (path === '/demo/viewfinder') setCurrentScreen('demo-viewfinder');
      else if (path === '/demo/melody') setCurrentScreen('demo-melody');
      else if (path === '/demo/dashboard') setCurrentScreen('demo-dashboard');
      else if (path.startsWith('/demo/experience/')) {
        const experienceId = path.split('/demo/experience/')[1];
        setCurrentScreen('demo-experience');
        setParams({ experienceId });
      }
      else if (path === '/demo/gallery' || path === '/' || !path) {
        setCurrentScreen('demo-gallery');
        setParams({ unlockedBy: urlParams.trigger });
      }
    };

    parseURL();
    window.addEventListener('hashchange', parseURL);
    return () => window.removeEventListener('hashchange', parseURL);
  }, []);

  const handleNavigate = (screen: Screen, navParams?: Record<string, unknown>) => {
    if (screen === 'demo') window.history.pushState(null, '', '#/demo');
    else if (screen === 'demo-object') window.history.pushState(null, '', '#/demo/object');
    else if (screen === 'demo-location') window.history.pushState(null, '', '#/demo/location');
    else if (screen === 'demo-qr') window.history.pushState(null, '', '#/demo/qr');
    else if (screen === 'demo-viewfinder') window.history.pushState(null, '', '#/demo/viewfinder');
    else if (screen === 'demo-melody') window.history.pushState(null, '', '#/demo/melody');
    else if (screen === 'demo-gallery') {
      const trigger = navParams?.unlockedBy ? `?trigger=${navParams.unlockedBy}` : '';
      window.history.pushState(null, '', `#/demo/gallery${trigger}`);
    }
    else if (screen === 'demo-dashboard') window.history.pushState(null, '', '#/demo/dashboard');
    else if (screen === 'demo-experience') {
      const expId = navParams?.experienceId || '';
      window.history.pushState(null, '', `#/demo/experience/${expId}`);
    }

    setCurrentScreen(screen);
    setParams(navParams || {});
  };

  const renderScreen = () => {
    switch (currentScreen) {
      case 'demo':
        return <DemoScreen onNavigate={handleNavigate} />;
      case 'demo-object':
        return <DemoObjectScanWrapper onNavigate={handleNavigate} />;
      case 'demo-location':
        return <DemoLocationUnlockScreen onNavigate={handleNavigate} />;
      case 'demo-qr':
        return <DemoQRUnlockScreen onNavigate={handleNavigate} />;
      case 'demo-viewfinder':
        return <DemoViewfinderScreen onNavigate={handleNavigate} />;
      case 'demo-melody':
        return <DemoMelodyScreen onNavigate={handleNavigate} />;
      case 'demo-gallery':
        return <DemoGalleryScreen onNavigate={handleNavigate} unlockedBy={params?.unlockedBy as string | undefined} initialTab={params?.initialTab as 'news' | 'djsets' | 'experience' | undefined} />;
      case 'demo-dashboard':
        return <DemoDashboardScreen onNavigate={handleNavigate} />;
      case 'demo-experience':
        return <DemoExperienceScreen experienceId={params?.experienceId as string} onNavigate={handleNavigate} />;
      default:
        return <DemoGalleryScreen onNavigate={handleNavigate} />;
    }
  };

  return (
    <Suspense fallback={<AppLoadingScreen message="Loading demo..." />}>
      <ErrorBoundary key={currentScreen}>
        {renderScreen()}
      </ErrorBoundary>
    </Suspense>
  );
}

// Check if we're on a demo route BEFORE loading wallet providers
function isDemoRoute(): boolean {
  const hash = window.location.hash;
  // Only treat explicit /demo routes as demo - root should go to landing page
  return hash.startsWith('#/demo');
}

function App() {
  const envId = import.meta.env.VITE_DYNAMIC_ENVIRONMENT_ID || 'demo-env'

  // For demo routes, skip all the wallet/auth provider complexity
  if (isDemoRoute()) {
    return (
      <ErrorBoundary>
        <DesktopBlocker>
          <DemoApp />
        </DesktopBlocker>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      {/* Dynamic Labs - OAuth authentication only (Google, email) */}
      <DynamicContextProvider
        settings={{
          environmentId: envId,
          // No walletConnectors - using RainbowKit for wallet connection
          walletConnectors: [],
        }}
      >
        {/* Wagmi + RainbowKit - Wallet connection & blockchain interactions */}
        <WagmiProvider config={wagmiConfig}>
          <QueryClientProvider client={queryClient}>
            <RainbowKitProvider
              theme={darkTheme({
                accentColor: '#8b5cf6', // MemryBox purple
                accentColorForeground: 'white',
                borderRadius: 'large',
                fontStack: 'system',
              })}
            >
              <DesktopBlocker>
                <AppContent />
              </DesktopBlocker>
            </RainbowKitProvider>
          </QueryClientProvider>
        </WagmiProvider>
      </DynamicContextProvider>
    </ErrorBoundary>
  )
}

export default App