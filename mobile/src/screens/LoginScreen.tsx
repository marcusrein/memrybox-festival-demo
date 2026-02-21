import { DynamicWidget } from '@dynamic-labs/sdk-react-core'
import Layout from '../components/Layout'

interface LoginScreenProps {
  pendingInvite?: string | null
}

export default function LoginScreen({ pendingInvite }: LoginScreenProps) {
  return (
    <Layout showHeader={false}>
      {/* Gradient Background */}
      <div className="flex-1 relative overflow-hidden flex flex-col">
        <div className="absolute inset-0 bg-gradient-to-br from-warm-100 via-warm-50 to-sepia-50"></div>

        {/* Content - Center everything */}
        <div className="relative z-10 flex-1 flex items-center justify-center p-8">
          <div className="w-full max-w-sm flex flex-col items-center">
          {/* Hero Section */}
          <div className="text-center mb-12">
            {/* Character Illustration Placeholder */}
            <div className="w-32 h-32 mx-auto mb-8 bg-warm-50/90 rounded-2xl flex items-center justify-center shadow-medium backdrop-blur-sm border border-warm-200/50">
              <div className="text-6xl">🎁</div>
            </div>

            {/* Large Title */}
            <h1 className="text-5xl font-bold text-warm-900 mb-4">
              MemryBox
            </h1>
            <p className="text-lg text-warm-700 font-semibold">
              {pendingInvite
                ? "You've been invited!"
                : 'Your memories, beautifully preserved'}
            </p>
          </div>

          {/* Invite Banner */}
          {pendingInvite && (
            <div className="w-full mb-6">
              <div className="bg-primary-50 border border-primary-200 rounded-xl p-4 flex items-center gap-3">
                <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <span className="text-xl">🎁</span>
                </div>
                <div>
                  <p className="text-primary-900 font-semibold text-sm">
                    Someone sent you a MemryBox!
                  </p>
                  <p className="text-primary-700 text-xs">
                    Sign in or create an account to view it
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Login Card */}
          <div className="w-full">
            <div className="bg-warm-50/95 backdrop-blur-sm rounded-2xl p-8 shadow-elevated border border-warm-200/50">
              <div className="text-center mb-6">
                <h2 className="text-2xl font-bold text-warm-900 mb-2">
                  {pendingInvite ? 'Sign in to continue' : 'Welcome back'}
                </h2>
                <p className="text-warm-600 font-medium">
                  {pendingInvite
                    ? 'Create an account or sign in to accept your invitation'
                    : 'Sign in to access your memories'}
                </p>
              </div>

              <div className="flex justify-center">
                <DynamicWidget />
              </div>
            </div>
          </div>

          {/* Bottom Info */}
          <div className="mt-8 text-center">
            <p className="text-warm-700 font-medium">
              Secure • Private • Yours Forever
            </p>
          </div>
          </div>
        </div>
      </div>
    </Layout>
  )
}