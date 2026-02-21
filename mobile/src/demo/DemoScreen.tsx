import { useState, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MapPin, List, Map, ChevronRight, Clock, Lock, Check, Zap, RotateCcw, ArrowLeft } from 'lucide-react';
import type { Screen } from '../types';
import { 
  EXPERIENCES, 
  TIERS, 
  getXPProgress, 
  getCurrentTier, 
  getNextTier,
  resetDemo,
  type Experience,
  type XPProgress
} from './demoData';

interface DemoScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, unknown>) => void;
}

export default function DemoScreen({ onNavigate }: DemoScreenProps) {
  const [view, setView] = useState<'list' | 'map'>('list');
  const [progress, setProgress] = useState<XPProgress>(getXPProgress);
  
  const currentTier = getCurrentTier(progress.xp);
  const nextTier = getNextTier(progress.xp);
  
  const xpToNext = nextTier ? nextTier.xpRequired - progress.xp : 0;
  const progressPercent = nextTier 
    ? ((progress.xp - (currentTier?.xpRequired || 0)) / (nextTier.xpRequired - (currentTier?.xpRequired || 0))) * 100
    : 100;

  const experiences = useMemo(() => {
    return EXPERIENCES.map(exp => ({
      ...exp,
      status: progress.completedExperiences.includes(exp.id) 
        ? 'completed' as const
        : exp.status,
    }));
  }, [progress.completedExperiences]);

  const handleReset = useCallback(() => {
    resetDemo();
    setProgress(getXPProgress());
  }, []);

  const handleSelectExperience = useCallback((experienceId: string) => {
    const exp = EXPERIENCES.find(e => e.id === experienceId);
    if (!exp || exp.status === 'locked') return;
    
    // Navigate to the experience flow
    onNavigate('demo-experience' as Screen, { experienceId });
  }, [onNavigate]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-purple-950 to-slate-950 text-white">
      {/* Header */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-purple-600/20 to-transparent" />
        <div className="relative px-5 pt-5 pb-6">
          <div className="flex items-center gap-3 mb-4">
            <button
              onClick={() => onNavigate('demo-gallery')}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="flex-1">
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-purple-300">
                Soundwave 2026
              </span>
            </div>
            <span className="text-xs text-white/50">
              {progress.completedExperiences.length}/{EXPERIENCES.length}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Your Festival Journey</h1>
        </div>
      </div>

      {/* XP & Tier Progress */}
      <div className="px-5 -mt-2">
        <div className="bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 p-4">
          {/* Current Level */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-2xl">{currentTier?.icon || '⭐'}</span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {currentTier?.name || 'Newcomer'}
                </p>
                <p className="text-xs text-white/50">
                  {progress.xp.toLocaleString()} XP
                </p>
              </div>
            </div>
            {nextTier && (
              <div className="text-right">
                <p className="text-xs text-white/50">Next: {nextTier.name}</p>
                <p className="text-sm font-medium text-purple-300">
                  {xpToNext.toLocaleString()} XP to go
                </p>
              </div>
            )}
          </div>

          {/* Progress Bar */}
          <div className="h-3 bg-white/10 rounded-full overflow-hidden mb-4">
            <motion.div 
              className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
            />
          </div>

          {/* Tier Icons */}
          <div className="flex justify-between items-center">
            {TIERS.map((tier) => {
              const isUnlocked = progress.xp >= tier.xpRequired;
              const isCurrent = currentTier?.id === tier.id;
              
              return (
                <div 
                  key={tier.id}
                  className={`flex flex-col items-center ${
                    isUnlocked ? 'opacity-100' : 'opacity-40'
                  }`}
                >
                  <div className={`
                    w-10 h-10 rounded-full flex items-center justify-center text-lg
                    ${isCurrent 
                      ? 'bg-purple-500/30 ring-2 ring-purple-400' 
                      : isUnlocked 
                        ? 'bg-white/10' 
                        : 'bg-white/5'
                    }
                  `}>
                    {tier.icon}
                  </div>
                  <span className="text-[10px] text-white/50 mt-1">{tier.xpRequired}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tier Rewards Preview */}
      {nextTier && (
        <div className="px-5 mt-4">
          <div className="bg-gradient-to-r from-purple-900/40 to-pink-900/40 rounded-xl border border-purple-500/20 p-3">
            <div className="flex items-center gap-2 mb-2">
              <Zap size={14} className="text-purple-400" />
              <span className="text-xs font-semibold text-purple-300">
                UNLOCK AT {nextTier.name.toUpperCase()}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {nextTier.rewards.map(reward => (
                <span 
                  key={reward.id}
                  className="text-xs bg-white/10 px-2 py-1 rounded-full text-white/70"
                >
                  {reward.icon} {reward.title}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* View Toggle */}
      <div className="px-5 mt-6 mb-4">
        <div className="flex bg-white/5 rounded-xl p-1">
          <button
            onClick={() => setView('list')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-all ${
              view === 'list' 
                ? 'bg-white/10 text-white' 
                : 'text-white/50 hover:text-white/70'
            }`}
          >
            <List size={16} />
            List
          </button>
          <button
            onClick={() => setView('map')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-all ${
              view === 'map' 
                ? 'bg-white/10 text-white' 
                : 'text-white/50 hover:text-white/70'
            }`}
          >
            <Map size={16} />
            Map
          </button>
        </div>
      </div>

      {/* Experience List */}
      <div className="px-5 pb-8">
        <AnimatePresence mode="wait">
          {view === 'list' ? (
            <motion.div
              key="list"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-3"
            >
              {experiences.map((exp, i) => (
                <ExperienceCard 
                  key={exp.id} 
                  experience={exp}
                  progress={progress}
                  index={i}
                  onSelect={() => handleSelectExperience(exp.id)}
                />
              ))}
            </motion.div>
          ) : (
            <motion.div
              key="map"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="h-[400px] bg-white/5 rounded-2xl border border-white/10 flex items-center justify-center"
            >
              <div className="text-center text-white/40">
                <Map size={48} className="mx-auto mb-2 opacity-50" />
                <p className="text-sm">Map view coming soon</p>
                <p className="text-xs">Use list view for now</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Reset Button */}
      <div className="px-5 pb-8">
        <button
          onClick={handleReset}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-white/10 text-white/40 hover:text-white/60 hover:border-white/20 transition-colors text-sm"
        >
          <RotateCcw size={16} />
          Reset Demo Progress
        </button>
      </div>
    </div>
  );
}

interface ExperienceCardProps {
  experience: Experience;
  progress: XPProgress;
  index: number;
  onSelect: () => void;
}

function ExperienceCard({ experience, progress, index, onSelect }: ExperienceCardProps) {
  const isCompleted = experience.status === 'completed';
  const isLocked = experience.status === 'locked';
  const isInProgress = progress.currentExperience === experience.id;
  
  const gatesCompleted = isInProgress ? progress.currentGateIndex : isCompleted ? experience.gates.length : 0;
  const gateProgress = (gatesCompleted / experience.gates.length) * 100;

  return (
    <motion.button
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08 }}
      onClick={onSelect}
      disabled={isLocked}
      className={`
        w-full text-left rounded-2xl border p-4 transition-all
        ${isCompleted 
          ? 'bg-emerald-900/20 border-emerald-500/30' 
          : isLocked 
            ? 'bg-white/5 border-white/5 opacity-60' 
            : isInProgress
              ? 'bg-purple-900/30 border-purple-500/30'
              : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20'
        }
      `}
    >
      <div className="flex items-start gap-3">
        {/* Icon */}
        <div className={`
          w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0
          ${isCompleted 
            ? 'bg-emerald-500/20' 
            : isLocked 
              ? 'bg-white/5' 
              : 'bg-purple-500/20'
          }
        `}>
          {isLocked ? <Lock size={20} className="text-white/30" /> : experience.icon}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <h3 className="font-semibold text-white truncate">{experience.title}</h3>
            {isCompleted && <Check size={16} className="text-emerald-400 shrink-0" />}
          </div>
          
          <p className="text-xs text-white/50 mb-2 line-clamp-1">
            {experience.description}
          </p>

          {/* Meta row */}
          <div className="flex items-center gap-3 text-xs">
            {experience.timeWindow && !isCompleted && (
              <span className="flex items-center gap-1 text-white/40">
                <Clock size={12} />
                {experience.timeWindow.start}-{experience.timeWindow.end}
              </span>
            )}
            
            {!isLocked && (
              <>
                <span className="flex items-center gap-1 text-purple-300">
                  <Zap size={12} />
                  +{experience.xpReward} XP
                </span>
                <span className="flex items-center gap-1 text-amber-300">
                  🎁 +{experience.rewards.length}
                </span>
              </>
            )}
          </div>

          {/* Progress bar for in-progress or completed */}
          {(isInProgress || isCompleted) && (
            <div className="mt-2">
              <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div 
                  className={`h-full rounded-full transition-all ${
                    isCompleted ? 'bg-emerald-400' : 'bg-purple-400'
                  }`}
                  style={{ width: `${gateProgress}%` }}
                />
              </div>
              <p className="text-[10px] text-white/40 mt-1">
                {gatesCompleted}/{experience.gates.length} gates
              </p>
            </div>
          )}
        </div>

        {/* Arrow */}
        {!isLocked && !isCompleted && (
          <ChevronRight size={20} className="text-white/30 shrink-0 mt-1" />
        )}
      </div>
    </motion.button>
  );
}
