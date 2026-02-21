import { Sparkle, Camera } from '@phosphor-icons/react'
import Layout from '../components/Layout'
import BackButton from '../components/BackButton'
import type { Screen } from '../types'

interface TriggerTypeSelectorScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

export default function TriggerTypeSelectorScreen({ onNavigate }: TriggerTypeSelectorScreenProps) {
  return (
    <Layout showHeader={true} onTitleClick={() => onNavigate('home', { mode: 'create' })} onNavigate={onNavigate}>
      <div className="flex-1 relative overflow-hidden flex flex-col">
        <div className="absolute inset-0 bg-gradient-to-b from-create-bg-start via-create-bg-mid to-white"></div>

        {/* Giver Mode Banner */}
        <div className="relative z-10 bg-gradient-to-r from-violet-500 to-purple-600 text-white text-center py-2 px-4 text-sm font-medium flex items-center justify-center gap-2">
          <span className="text-base">🎁</span>
          Create Mode
        </div>

        <div className="relative z-10 flex-1 overflow-y-auto">
          {/* Back button only */}
          <div className="px-4 pt-3 pb-1">
            <BackButton onClick={() => onNavigate('home')} />
          </div>

          {/* Main Content - Focused on object selection */}
          <div className="px-5 pb-4">
            {/* Header */}
            <div className="text-center mb-4">
              <p className="text-xs text-violet-600 font-medium mb-2">Step 1 of 3</p>
              <div className="w-16 h-16 bg-gradient-to-br from-violet-100 to-violet-200 rounded-2xl flex items-center justify-center shadow-soft mx-auto mb-3">
                <span className="text-4xl">🎁</span>
              </div>
              <h2 className="text-xl font-bold text-warm-800 mb-2">
                Choose Your Object
              </h2>
              <p className="text-warm-600 text-sm">
                Any object can become a MemryBox — pick something meaningful to you.
              </p>
            </div>

            {/* What makes a good MemryBox */}
            <div className="bg-warm-50/95 backdrop-blur-sm rounded-xl p-4 shadow-soft border border-warm-200/50">
              <h3 className="text-sm font-semibold text-warm-800 mb-3 flex items-center gap-2">
                <Sparkle className="w-4 h-4 text-violet-500" weight="duotone" />
                Best objects for MemryBox
              </h3>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-green-500">✓</span>
                  <p className="text-warm-700 text-sm">Handmade gifts or heirlooms</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-green-500">✓</span>
                  <p className="text-warm-700 text-sm">Framed photos or artwork</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-green-500">✓</span>
                  <p className="text-warm-700 text-sm">Unique keepsakes with character</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-red-400">✗</span>
                  <p className="text-warm-500 text-sm">Plain mugs, bottles, or generic items</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Fixed bottom button */}
        <div className="relative z-10 px-5 py-4 bg-white border-t border-warm-100">
          <button
            onClick={() => onNavigate('object-setup-metadata')}
            className="w-full bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 active:from-violet-700 active:to-purple-800 text-white py-3.5 px-6 rounded-xl font-semibold flex items-center justify-center gap-2.5 shadow-btn transform transition-all duration-200 active:scale-[0.98]"
          >
            <Camera className="w-5 h-5" weight="duotone" />
            Get Started
          </button>
        </div>
      </div>
    </Layout>
  )
}
