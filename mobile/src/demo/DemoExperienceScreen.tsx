import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Check, Gift, Zap } from 'lucide-react';
import type { Screen } from '../types';
import { 
  EXPERIENCES, 
  getXPProgress, 
  saveXPProgress,
  type Experience,
  type Gate 
} from './demoData';
import DemoLocationTimeGate from './gates/DemoLocationTimeGate';
import DemoShakeGate from './gates/DemoShakeGate';
import DemoMelodyGate from './gates/DemoMelodyGate';

interface DemoExperienceScreenProps {
  experienceId: string;
  onNavigate: (screen: Screen, params?: Record<string, unknown>) => void;
}

export default function DemoExperienceScreen({ experienceId, onNavigate }: DemoExperienceScreenProps) {
  const experience = EXPERIENCES.find(e => e.id === experienceId);
  const [progress, setProgress] = useState(getXPProgress);
  const [activeGateIndex, setActiveGateIndex] = useState(0);
  const [completedGates, setCompletedGates] = useState<string[]>([]);
  const [showingRewards, setShowingRewards] = useState(false);
  const [allComplete, setAllComplete] = useState(false);

  // Initialize from saved progress
  useEffect(() => {
    if (progress.currentExperience === experienceId) {
      setActiveGateIndex(progress.currentGateIndex);
      const completed = experience?.gates.slice(0, progress.currentGateIndex).map(g => g.id) || [];
      setCompletedGates(completed);
    }
  }, [experienceId, progress.currentExperience, progress.currentGateIndex, experience?.gates]);

  const handleGateComplete = useCallback((gateId: string) => {
    if (!experience) return;

    const newCompleted = [...completedGates, gateId];
    setCompletedGates(newCompleted);

    const nextIndex = activeGateIndex + 1;

    if (nextIndex >= experience.gates.length) {
      // All gates complete!
      setAllComplete(true);
      
      const newProgress = {
        ...progress,
        xp: progress.xp + experience.xpReward,
        completedExperiences: [...progress.completedExperiences, experienceId],
        currentExperience: undefined,
        currentGateIndex: 0,
        unlockedRewards: [...progress.unlockedRewards, ...experience.rewards.map(r => r.id)],
      };
      saveXPProgress(newProgress);
      setProgress(newProgress);

      setTimeout(() => setShowingRewards(true), 1500);
    } else {
      setActiveGateIndex(nextIndex);
      
      const newProgress = {
        ...progress,
        currentExperience: experienceId,
        currentGateIndex: nextIndex,
      };
      saveXPProgress(newProgress);
      setProgress(newProgress);
    }
  }, [experience, activeGateIndex, completedGates, experienceId, progress]);

  if (!experience) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <p className="text-white/50">Experience not found</p>
      </div>
    );
  }

  const currentGate = experience.gates[activeGateIndex];
  const isAlreadyCompleted = progress.completedExperiences.includes(experienceId);

  return (
    <div className="min-h-screen bg-black text-white relative" style={{ isolation: 'isolate' }}>
      {/* Header - with safe area */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="sticky top-0 z-30 bg-black/95 backdrop-blur-md border-b border-white/[0.06] pt-safe-area-top"
      >
        <div className="flex items-center gap-3 px-4 py-3">
          <button
            onClick={() => onNavigate('demo-gallery', { initialTab: 'experience' })}
            className="p-2 -ml-2 rounded-xl hover:bg-white/10 transition-colors active:scale-95"
          >
            <ArrowLeft size={20} className="text-white/70" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xl">{experience.icon}</span>
              <h1 className="text-[15px] !font-bold truncate !text-white !font-sans">{experience.title}</h1>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <Zap size={12} className="text-violet-400" />
            <span className="text-violet-300">+{experience.xpReward}</span>
          </div>
        </div>
      </motion.div>

      {/* Gate Progress Steps - Fixed continuous line */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
        className="px-4 py-4 border-b border-white/[0.06]"
      >
        <div className="relative">
          {/* Background line - continuous */}
          <div className="absolute top-3.5 left-0 right-0 h-0.5 bg-zinc-800" style={{ marginLeft: '16.67%', marginRight: '16.67%' }} />
          
          {/* Progress line - fills based on completion */}
          <div 
            className="absolute top-3.5 left-0 h-0.5 bg-emerald-500 transition-all duration-500" 
            style={{ 
              marginLeft: '16.67%',
              width: `${Math.max(0, (completedGates.length / (experience.gates.length - 1)) * 66.67)}%`
            }} 
          />
          
          {/* Steps */}
          <div className="relative flex justify-between">
            {experience.gates.map((gate, i) => {
              const isComplete = completedGates.includes(gate.id) || allComplete;
              const isActive = i === activeGateIndex && !allComplete;

              return (
                <div key={gate.id} className="flex flex-col items-center" style={{ width: '33.33%' }}>
                  {/* Step circle */}
                  <motion.div 
                    initial={{ scale: 0.8 }}
                    animate={{ scale: isActive ? 1.1 : 1 }}
                    className={`
                      relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all
                      ${isComplete 
                        ? 'bg-emerald-500 text-white' 
                        : isActive 
                          ? 'bg-violet-500 text-white ring-2 ring-violet-400/50' 
                          : 'bg-zinc-800 text-white/30'
                      }
                    `}
                  >
                    {isComplete ? <Check size={14} /> : i + 1}
                  </motion.div>
                  {/* Label */}
                  <span className="text-[10px] text-white/40 mt-1.5 text-center truncate w-full px-1">
                    {gate.title}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </motion.div>

      {/* Rewards Preview */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.15 }}
        className="px-4 py-3 border-b border-white/[0.06]"
      >
        <div className="flex items-center gap-2 mb-2">
          <Gift size={12} className="text-amber-400" />
          <span className="text-[11px] font-medium text-white/50 uppercase tracking-wide">Rewards</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {experience.rewards.map((reward, i) => (
            <motion.span 
              key={reward.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2, delay: 0.2 + i * 0.05 }}
              className="text-[11px] bg-zinc-900 border border-white/10 px-2 py-1 rounded-lg text-white/70"
            >
              {reward.icon} {reward.title}
            </motion.span>
          ))}
        </div>
      </motion.div>

      {/* Active Gate */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.25 }}
        className="px-4 py-5"
      >
        <AnimatePresence mode="wait">
          {!allComplete && !isAlreadyCompleted && currentGate && (
            <motion.div
              key={currentGate.id}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
            >
              <GateRenderer 
                gate={currentGate} 
                experience={experience}
                onComplete={() => handleGateComplete(currentGate.id)} 
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Already Completed State */}
        {isAlreadyCompleted && !showingRewards && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="bg-zinc-900 rounded-2xl border border-emerald-500/30 p-6 text-center"
          >
            <div className="w-14 h-14 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-3">
              <Check size={28} />
            </div>
            <h3 className="text-lg !font-bold !font-sans !text-white mb-1">Already Completed!</h3>
            <p className="text-white/50 text-sm mb-4">
              You earned {experience.xpReward} XP and {experience.rewards.length} rewards.
            </p>
            <button
              onClick={() => onNavigate('demo-gallery', { initialTab: 'experience' })}
              className="px-5 py-2 bg-zinc-800 hover:bg-zinc-700 rounded-xl text-sm font-medium transition-all active:scale-95"
            >
              Back to Experiences
            </button>
          </motion.div>
        )}
      </motion.div>

      {/* Completion & Rewards Overlay - THE WOW MOMENT */}
      <AnimatePresence>
        {showingRewards && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 z-50 flex items-start justify-center pt-16 p-4"
          >
            {/* Animated background */}
            <div className="absolute inset-0 bg-black/95" />
            
            {/* Radial glow */}
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className="absolute inset-0 bg-gradient-radial from-violet-600/20 via-transparent to-transparent"
              style={{ background: 'radial-gradient(circle at 50% 30%, rgba(139, 92, 246, 0.3) 0%, transparent 50%)' }}
            />
            
            {/* Floating particles - FULL PAGE, behind modal but in front of everything else */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 100 }}>
              {[...Array(30)].map((_, i) => (
                <motion.div
                  key={i}
                  initial={{ 
                    y: '120vh', 
                    opacity: 0,
                    scale: 0
                  }}
                  animate={{ 
                    y: '-20vh',
                    opacity: [0, 1, 1, 0],
                    scale: [0, 1.5, 1.5, 0.5]
                  }}
                  transition={{ 
                    duration: 4 + Math.random() * 3,
                    delay: Math.random() * 1.5,
                    repeat: Infinity,
                    ease: 'easeOut'
                  }}
                  className="absolute rounded-full"
                  style={{
                    background: ['#fbbf24', '#a78bfa', '#34d399', '#f472b6', '#60a5fa', '#fcd34d', '#c084fc', '#6ee7b7'][i % 8],
                    left: `${(i * 3.3) % 100}%`,
                    width: `${8 + (i % 4) * 4}px`,
                    height: `${8 + (i % 4) * 4}px`,
                    filter: 'blur(1px)',
                    boxShadow: `0 0 ${10 + (i % 3) * 5}px currentColor`
                  }}
                />
              ))}
            </div>

            {/* Main content card - compact, above sparkles */}
            <motion.div
              initial={{ scale: 0.8, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ delay: 0.2, type: 'spring', stiffness: 200, damping: 20 }}
              className="relative bg-gradient-to-b from-zinc-800/60 to-zinc-900/70 backdrop-blur-md border border-white/20 rounded-2xl p-5 max-w-xs w-full shadow-2xl"
              style={{ zIndex: 200 }}
            >
              {/* Top glow accent */}
              <div className="absolute -top-px left-1/2 -translate-x-1/2 w-24 h-px bg-gradient-to-r from-transparent via-violet-400 to-transparent" />
              
              {/* Success icon with rings - smaller */}
              <div className="text-center mb-4">
                <div className="relative inline-block">
                  {/* Outer pulsing ring */}
                  <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: [1, 1.3, 1], opacity: [0.5, 0, 0.5] }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute inset-0 rounded-full bg-emerald-400/30"
                    style={{ margin: '-8px' }}
                  />
                  {/* Main icon - smaller */}
                  <motion.div
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ delay: 0.4, type: 'spring', stiffness: 200, damping: 15 }}
                    className="w-16 h-16 bg-gradient-to-br from-emerald-400 to-emerald-600 rounded-full flex items-center justify-center shadow-lg shadow-emerald-500/30"
                  >
                    <Check size={32} strokeWidth={3} className="text-white" />
                  </motion.div>
                </div>
                
                {/* Title */}
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 }}
                >
                  <h2 className="text-xl !font-bold !font-sans !text-white mt-3 mb-1">
                    Experience Complete!
                  </h2>
                  
                  {/* XP earned with animation */}
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.7, type: 'spring' }}
                    className="inline-flex items-center gap-1.5 bg-violet-500/20 border border-violet-500/30 rounded-full px-3 py-1 mt-1"
                  >
                    <Zap size={14} className="text-violet-400" />
                    <span className="text-violet-300 font-bold text-sm">+{experience.xpReward} XP</span>
                  </motion.div>
                </motion.div>
              </div>

              {/* Rewards section - compact */}
              <div className="mb-4">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.8 }}
                  className="flex items-center gap-2 mb-2"
                >
                  <Gift size={12} className="text-amber-400" />
                  <span className="text-[10px] font-semibold text-amber-400 uppercase tracking-wider">
                    Rewards Unlocked
                  </span>
                  <div className="flex-1 h-px bg-gradient-to-r from-amber-400/30 to-transparent" />
                </motion.div>
                
                <div className="space-y-2">
                  {experience.rewards.map((reward, i) => (
                    <motion.div
                      key={reward.id}
                      initial={{ x: -20, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ delay: 0.9 + i * 0.1 }}
                      className="flex items-center gap-2.5 bg-white/5 border border-white/10 rounded-lg p-2.5"
                    >
                      <div className="w-9 h-9 bg-gradient-to-br from-amber-500/20 to-orange-500/20 rounded-lg flex items-center justify-center shrink-0">
                        <span className="text-lg">{reward.icon}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-xs text-white truncate">{reward.title}</p>
                        <p className="text-[10px] text-white/50 truncate">{reward.description}</p>
                      </div>
                      <Check size={14} className="text-emerald-400 shrink-0" />
                    </motion.div>
                  ))}
                </div>
                
                {/* Delivery note */}
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 1 + experience.rewards.length * 0.1 }}
                  className="text-[10px] text-white/40 text-center mt-3 italic"
                >
                  Rewards will be delivered after the event
                </motion.p>
              </div>

              {/* CTA Button */}
              <motion.button
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 1 + experience.rewards.length * 0.1 }}
                onClick={() => onNavigate('demo-gallery', { initialTab: 'experience' })}
                className="w-full py-3 bg-gradient-to-r from-violet-600 to-violet-500 hover:from-violet-500 hover:to-violet-400 font-semibold text-sm rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-violet-500/25"
              >
                Continue Your Journey
              </motion.button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* All Complete Animation - Dramatic transition */}
      <AnimatePresence>
        {allComplete && !showingRewards && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/95"
          >
            {/* Burst rays */}
            <div className="absolute inset-0 overflow-hidden">
              {[...Array(12)].map((_, i) => (
                <motion.div
                  key={i}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 2, opacity: [0, 0.3, 0] }}
                  transition={{ duration: 1, delay: i * 0.05 }}
                  className="absolute top-1/2 left-1/2 w-1 h-40 bg-gradient-to-t from-emerald-500/50 to-transparent origin-bottom"
                  style={{ transform: `rotate(${i * 30}deg)` }}
                />
              ))}
            </div>
            
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 200, damping: 15 }}
              className="flex flex-col items-center gap-4 relative"
            >
              {/* Pulsing background circle */}
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ duration: 1, repeat: Infinity }}
                className="absolute w-32 h-32 rounded-full bg-emerald-500/20 blur-xl"
              />
              
              <motion.div
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 200, delay: 0.2 }}
                className="relative w-24 h-24 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-2xl shadow-emerald-500/50"
              >
                <Check size={48} strokeWidth={3} className="text-white" />
              </motion.div>
              
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="text-2xl font-bold text-white"
              >
                All Gates Cleared!
              </motion.p>
              
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6 }}
                className="flex items-center gap-2 text-white/60"
              >
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                  className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full"
                />
                <span className="text-sm">Unlocking rewards...</span>
              </motion.div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface GateRendererProps {
  gate: Gate;
  experience: Experience;
  onComplete: () => void;
}

function GateRenderer({ gate, experience, onComplete }: GateRendererProps) {
  switch (gate.type) {
    case 'location-time':
      return (
        <DemoLocationTimeGate 
          gate={gate}
          location={experience.location}
          timeWindow={experience.timeWindow}
          onComplete={onComplete}
        />
      );
    case 'shake':
      return (
        <DemoShakeGate 
          gate={gate}
          onComplete={onComplete}
        />
      );
    case 'melody':
      return (
        <DemoMelodyGate 
          gate={gate}
          onComplete={onComplete}
        />
      );
    default:
      return (
        <div className="bg-zinc-900 rounded-2xl p-6 text-center border border-white/10">
          <p className="text-white/50">Unknown gate type: {gate.type}</p>
          <button 
            onClick={onComplete}
            className="mt-4 px-6 py-2 bg-violet-600 rounded-xl"
          >
            Skip (Demo)
          </button>
        </div>
      );
  }
}
