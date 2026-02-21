import { useState, useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { api } from '../services/api'

interface PasswordProtectionProps {
  onPasswordCorrect: () => void
}

const PASSWORD_SESSION_KEY = 'memrybox_password_session'

export default function PasswordProtection({ onPasswordCorrect }: PasswordProtectionProps) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  // Check if user already entered password in this session
  useEffect(() => {
    const hasValidSession = sessionStorage.getItem(PASSWORD_SESSION_KEY) === 'valid'
    if (hasValidSession) {
      onPasswordCorrect()
    }
  }, [onPasswordCorrect])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError('')

    try {
      // Server-side password verification
      const result = await api.verifyPassword(password)

      if (result.success && result.data?.valid) {
        sessionStorage.setItem(PASSWORD_SESSION_KEY, 'valid')
        onPasswordCorrect()
      } else {
        setError('Incorrect password. Please check your invitation.')
        setPassword('')
      }
    } catch (err) {
      setError('Unable to verify password. Please try again.')
      console.error('Password verification error:', err)
    }

    setIsLoading(false)
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-95 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-8 max-w-md w-full mx-4 shadow-2xl">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">MemryBox</h1>
          <p className="text-gray-600">Invite Only Access</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
              Enter Invitation Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password from your invitation"
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
              disabled={isLoading}
              autoFocus
            />
            {error && (
              <p className="mt-1 text-sm text-red-600">{error}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading || !password.trim()}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-xl transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2 flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Checking...
              </>
            ) : (
              'Enter MemryBox'
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
