import { useState } from 'react'
import { Lock, Globe, Users } from 'lucide-react'
import Layout from '../components/Layout'
import BackButton from '../components/BackButton'
import type { VisibilityMode, Screen } from '../types'

interface IntentSelectionScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

const IntentSelectionScreen = ({ onNavigate }: IntentSelectionScreenProps) => {
  const [selectedMode, setSelectedMode] = useState<VisibilityMode | null>(null)

  const modes = [
    {
      value: 'private' as VisibilityMode,
      icon: Lock,
      label: 'Personal MemryBox',
      description: 'Just for me',
      details: 'Private collection. No sharing.',
      example: '📖 Daily thoughts and personal reflections',
      color: 'slate'
    },
    {
      value: 'public' as VisibilityMode,
      icon: Globe,
      label: 'Gallery MemryBox',
      description: 'View-only sharing',
      details: 'Share memories for others to view.',
      example: '🎁 Birthday gift reveal with hidden messages',
      color: 'blue'
    },
    {
      value: 'social' as VisibilityMode,
      icon: Users,
      label: 'Collaborative MemryBox',
      description: 'Everyone contributes',
      details: 'Invite others to add memories.',
      example: '👨‍👩‍👧‍👦 Family reunion photo collection',
      color: 'violet'
    }
  ]

  const handleContinue = () => {
    if (selectedMode) {
      onNavigate('object-setup-metadata', { visibilityMode: selectedMode })
    }
  }

  const getCardClasses = (mode: VisibilityMode) => {
    const isSelected = selectedMode === mode
    const modeConfig = modes.find(m => m.value === mode)!

    const baseClasses = 'relative p-4 rounded-2xl border-2 transition-all cursor-pointer bg-white'
    const selectedClasses = isSelected
      ? `border-${modeConfig.color}-500 bg-${modeConfig.color}-50 shadow-lg`
      : 'border-warm-200 hover:border-warm-300 hover:shadow-md'

    return `${baseClasses} ${selectedClasses}`
  }

  const getIconClasses = (mode: VisibilityMode) => {
    const modeConfig = modes.find(m => m.value === mode)!
    const isSelected = selectedMode === mode

    return isSelected
      ? `text-${modeConfig.color}-600`
      : 'text-warm-400'
  }

  return (
    <Layout showHeader={true} onTitleClick={() => onNavigate('home', { mode: 'create' })} onNavigate={onNavigate}>
      <div className="flex-1 relative overflow-hidden flex flex-col">
        <div className="absolute inset-0 bg-gradient-to-b from-create-bg-start via-create-bg-mid to-white"></div>

        {/* Create Mode Banner */}
        <div className="relative z-10 bg-gradient-to-r from-violet-500 to-purple-600 text-white text-center py-2 px-4 text-sm font-medium flex items-center justify-center gap-2">
          <span className="text-base">🎁</span>
          Create Mode
        </div>

        <div className="relative z-10 flex-1 overflow-y-auto">
          {/* Sub-header with back button */}
          <div className="flex items-center justify-between px-4 py-1.5">
            <BackButton onClick={() => onNavigate('home')} />
          </div>

          {/* Main Content */}
          <div className="px-4 pb-3 pt-1.5">
            <div className="max-w-md mx-auto">
              {/* Title - More compact */}
              <div className="mb-3 text-center">
                <h1 className="text-lg font-bold text-warm-800 mb-0.5">
                  Choose MemryBox Type
                </h1>
                <p className="text-xs text-warm-700 mb-1">
                  How will you use this MemryBox?
                </p>
                <p className="text-[11px] text-warm-500 italic">
                  Changing types will be available in future versions
                </p>
              </div>

              {/* Mode Cards - Compact */}
              <div className="space-y-2.5 mb-3">
                {modes.map((mode) => {
                  const Icon = mode.icon
                  const isSelected = selectedMode === mode.value

                  return (
                    <div
                      key={mode.value}
                      onClick={() => setSelectedMode(mode.value)}
                      className={getCardClasses(mode.value)}
                    >
                      {/* Selected indicator */}
                      {isSelected && (
                        <div className={`absolute top-2.5 right-2.5 w-5 h-5 rounded-full flex items-center justify-center ${
                          mode.value === 'private' ? 'bg-slate-500' :
                          mode.value === 'public' ? 'bg-blue-500' :
                          'bg-violet-500'
                        }`}>
                          <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                        </div>
                      )}

                      {/* Icon and content in flex row */}
                      <div className="flex items-start gap-3">
                        <Icon size={24} className={getIconClasses(mode.value)} />
                        <div className="flex-1">
                          <h3 className="text-base font-bold text-warm-800 mb-0.5">
                            {mode.label}
                          </h3>
                          <p className="text-xs text-warm-700 font-semibold mb-1">
                            {mode.description}
                          </p>
                          <p className="text-xs text-warm-700 leading-snug mb-1.5">
                            {mode.details}
                          </p>
                          {/* Single Example */}
                          <p className="text-xs text-warm-600 leading-tight">
                            {mode.example}
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Continue Button - Fixed at bottom */}
              <button
                onClick={handleContinue}
                disabled={!selectedMode}
                className={`w-full py-2.5 rounded-xl font-semibold text-base transition-all shadow-medium ${
                  selectedMode
                    ? 'bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white active:scale-[0.98]'
                    : 'bg-warm-200 text-warm-400 cursor-not-allowed'
                }`}
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  )
}

export default IntentSelectionScreen
