import { useState, useEffect } from 'react'

/**
 * DesktopWrapper - On desktop, renders the app inside a phone-shaped frame
 * with minimal branding around it. On mobile, renders children normally.
 */
export default function DesktopBlocker({ children }: { children: React.ReactNode }) {
  const [isDesktop, setIsDesktop] = useState(false)

  useEffect(() => {
    const checkIfDesktop = () => {
      setIsDesktop(window.innerWidth >= 768)
    }
    checkIfDesktop()
    window.addEventListener('resize', checkIfDesktop)
    return () => window.removeEventListener('resize', checkIfDesktop)
  }, [])

  // Check if on admin route or legal pages — render normally
  const isAdminRoute = window.location.hash.includes('/admin')
  const isLegalPage = window.location.pathname === '/privacy' || window.location.pathname === '/terms'

  if (!isDesktop || isAdminRoute || isLegalPage) {
    return <>{children}</>
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: '#0B0516',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      overflow: 'hidden',
    }}>
      {/* Subtle background gradient */}
      <div style={{
        position: 'fixed',
        inset: 0,
        background: 'radial-gradient(ellipse at 30% 40%, rgba(124,58,237,0.08) 0%, transparent 60%), radial-gradient(ellipse at 70% 70%, rgba(249,115,22,0.04) 0%, transparent 50%)',
        pointerEvents: 'none',
      }} />

      {/* Branding above phone */}
      <div style={{
        position: 'relative',
        zIndex: 1,
        textAlign: 'center',
        marginBottom: 24,
      }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          background: 'rgba(249,115,22,0.1)',
          border: '1px solid rgba(249,115,22,0.25)',
          borderRadius: 20,
          padding: '4px 14px',
          fontSize: 11,
          fontWeight: 700,
          color: '#F97316',
          textTransform: 'uppercase' as const,
          letterSpacing: '0.08em',
          marginBottom: 12,
        }}>
          B2B Platform
        </div>
        <h1 style={{
          fontSize: 28,
          fontWeight: 800,
          color: '#F8F6FF',
          margin: 0,
          letterSpacing: '-0.02em',
        }}>
          MemryBox
        </h1>
        <p style={{
          fontSize: 14,
          color: '#F97316',
          margin: '4px 0 0',
          fontWeight: 500,
        }}>
          AI-Powered Digital Experiences for Physical Objects
        </p>
      </div>

      {/* Phone frame */}
      <div style={{
        position: 'relative',
        zIndex: 1,
        width: 390,
        height: 760,
        borderRadius: 40,
        border: '4px solid rgba(255,255,255,0.1)',
        background: '#000',
        boxShadow: '0 25px 80px rgba(0,0,0,0.5), 0 0 0 1px rgba(124,58,237,0.1)',
        overflow: 'hidden',
        flexShrink: 0,
      }}>
        {/* Notch */}
        <div style={{
          position: 'absolute',
          top: 0,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 120,
          height: 28,
          background: '#000',
          borderRadius: '0 0 16px 16px',
          zIndex: 10,
        }} />

        {/* App content */}
        <div style={{
          width: '100%',
          height: '100%',
          overflow: 'auto',
          WebkitOverflowScrolling: 'touch',
        }}>
          {children}
        </div>
      </div>

      {/* Info below phone */}
      <div style={{
        position: 'relative',
        zIndex: 1,
        textAlign: 'center',
        marginTop: 20,
      }}>
        <p style={{
          fontSize: 13,
          color: 'rgba(248,246,255,0.35)',
          margin: 0,
        }}>
          Best experienced on mobile &middot; <a
            href="mailto:marcus.rein@gmail.com"
            style={{ color: 'rgba(167,139,250,0.7)', textDecoration: 'none' }}
          >marcus.rein@gmail.com</a>
        </p>
      </div>
    </div>
  )
}
