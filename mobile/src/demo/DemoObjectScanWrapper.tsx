import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import UnifiedScanScreen from '../screens/UnifiedScanScreen';
import type { Screen } from '../types';

interface Props {
  onNavigate: (screen: Screen, params?: Record<string, unknown>) => void;
}

/**
 * Wraps UnifiedScanScreen for demo mode.
 * The /api/object/detect endpoint works without auth, so real scanning
 * works if a pre-indexed object (e.g. Tomorrowland bracelet) is present.
 * Shows a "Skip" fallback after 20s in case no physical object is available.
 */
export default function DemoObjectScanWrapper({ onNavigate }: Props) {
  const [showBypass, setShowBypass] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setShowBypass(true), 20000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="relative min-h-screen">
      <UnifiedScanScreen
        demoMode
        onNavigate={(screen, navParams) => {
          if (screen === 'memory-gallery') {
            onNavigate('demo-gallery', { unlockedBy: 'object' });
          } else if (screen === 'home') {
            onNavigate('demo');
          } else {
            onNavigate(screen, navParams);
          }
        }}
      />

      {/* Bypass button — appears after 5s for demo since API requires auth */}
      <AnimatePresence>
        {showBypass && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed bottom-8 left-4 right-4 z-50"
          >
            <button
              onClick={() => onNavigate('demo-gallery', { unlockedBy: 'object' })}
              className="w-full py-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-base shadow-lg shadow-violet-600/30 transition-colors"
            >
              Skip to experience →
            </button>
            <p className="text-center text-white/40 text-xs mt-2">
              No physical object? Skip to see the experience
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
