import { useState, useMemo, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, Clock, Lock, Check, Zap, RotateCcw, List, Map as MapIcon, MapPin } from 'lucide-react';
import type { Screen } from '../../types';
import { 
  EXPERIENCES, 
  TIERS, 
  getXPProgress, 
  getCurrentTier, 
  getNextTier,
  resetDemo,
  type Experience,
  type XPProgress
} from '../demoData';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';

// Fix Leaflet default icons
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Custom colored markers
const createColoredIcon = (color: string) => new L.Icon({
  iconUrl: `https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-${color}.png`,
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const greenIcon = createColoredIcon('green');
const violetIcon = createColoredIcon('violet');
const greyIcon = createColoredIcon('grey');

interface DemoExperienceTabProps {
  onNavigate: (screen: Screen, params?: Record<string, unknown>) => void;
}

type FilterType = 'all' | 'available' | 'completed' | 'locked';

export default function DemoExperienceTab({ onNavigate }: DemoExperienceTabProps) {
  const [view, setView] = useState<'list' | 'map'>('list');
  const [filter, setFilter] = useState<FilterType>('all');
  const [progress, setProgress] = useState<XPProgress>(getXPProgress);
  
  // Refresh progress when tab becomes visible
  useEffect(() => {
    setProgress(getXPProgress());
  }, []);
  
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

  // Filter experiences
  const filteredExperiences = useMemo(() => {
    if (filter === 'all') return experiences;
    return experiences.filter(exp => exp.status === filter);
  }, [experiences, filter]);

  // Count by status
  const counts = useMemo(() => ({
    all: experiences.length,
    available: experiences.filter(e => e.status === 'available').length,
    completed: experiences.filter(e => e.status === 'completed').length,
    locked: experiences.filter(e => e.status === 'locked').length,
  }), [experiences]);

  const handleReset = useCallback(() => {
    resetDemo();
    setProgress(getXPProgress());
  }, []);

  const handleSelectExperience = useCallback((experienceId: string) => {
    const exp = EXPERIENCES.find(e => e.id === experienceId);
    if (!exp) return;
    if (progress.completedExperiences.includes(experienceId)) return;
    if (exp.status === 'locked') return;
    
    onNavigate('demo-experience' as Screen, { experienceId });
  }, [onNavigate, progress.completedExperiences]);

  return (
    <div className="flex flex-col">
      {/* XP Progress - Minimal */}
      <div className="px-4 pt-4 pb-2">
        <div className="flex items-center gap-3">
          {/* Tier icon */}
          <span className="text-lg">{currentTier?.icon || '⭐'}</span>
          
          {/* Progress bar + labels */}
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between mb-1">
              <span className="text-[11px] font-medium text-white/70">{currentTier?.name || 'Newcomer'}</span>
              <span className="text-[10px] text-white/40">{progress.xp} / {nextTier?.xpRequired || '∞'}</span>
            </div>
            <div className="h-1 bg-white/10 rounded-full overflow-hidden">
              <motion.div 
                className="h-full bg-gradient-to-r from-violet-500/80 to-violet-400/80 rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="px-4 py-2 flex gap-1.5 overflow-x-auto no-scrollbar">
        {(['all', 'available', 'completed', 'locked'] as FilterType[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-medium transition-all ${
              filter === f
                ? 'bg-white text-black'
                : 'bg-white/5 text-white/50 hover:bg-white/10'
            }`}
          >
            {f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
            <span className="ml-1 opacity-60">{counts[f]}</span>
          </button>
        ))}
      </div>

      {/* View Toggle + Header */}
      <div className="px-4 pb-2 pt-1 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-white">Experiences</h3>
          <span className="text-[11px] text-white/40 bg-zinc-800 px-2 py-0.5 rounded-full">
            {filteredExperiences.length}
          </span>
          <button
            onClick={handleReset}
            className="text-[10px] text-white/30 hover:text-white/50 transition-colors flex items-center gap-1"
          >
            <RotateCcw size={10} />
          </button>
        </div>
        <div className="flex bg-zinc-900 rounded-lg p-0.5 border border-white/10">
          <button
            onClick={() => setView('list')}
            className={`p-1.5 rounded-md transition-all ${
              view === 'list' ? 'bg-zinc-700 text-white' : 'text-white/40 hover:text-white/60'
            }`}
          >
            <List size={14} />
          </button>
          <button
            onClick={() => setView('map')}
            className={`p-1.5 rounded-md transition-all ${
              view === 'map' ? 'bg-zinc-700 text-white' : 'text-white/40 hover:text-white/60'
            }`}
          >
            <MapIcon size={14} />
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 px-4 overflow-hidden">
        <AnimatePresence mode="wait">
          {view === 'list' ? (
            <motion.div
              key="list"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
              className="space-y-2.5 pb-2 overflow-y-auto"
              style={{ maxHeight: 'calc(100vh - 320px)' }}
            >
              {filteredExperiences.map((exp, i) => (
                <ExperienceCard 
                  key={exp.id} 
                  experience={exp}
                  progress={progress}
                  index={i}
                  onSelect={() => handleSelectExperience(exp.id)}
                />
              ))}
              {filteredExperiences.length === 0 && (
                <div className="text-center py-8 text-white/30 text-sm">
                  No experiences match this filter
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="map"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ duration: 0.2 }}
              className="h-[280px] rounded-2xl overflow-hidden border border-white/10 relative z-0"
            >
              <ExperienceMap 
                experiences={experiences} 
                progress={progress}
                onSelectExperience={handleSelectExperience}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

    </div>
  );
}

// Map component
interface ExperienceMapProps {
  experiences: Experience[];
  progress: XPProgress;
  onSelectExperience: (id: string) => void;
}

function MapCenterUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, 15);
  }, [map, center]);
  return null;
}

function ExperienceMap({ experiences, progress, onSelectExperience }: ExperienceMapProps) {
  // Center on Tomorrowland area (Belgium)
  const center: [number, number] = [51.0890, 4.3810];

  return (
    <MapContainer
      center={center}
      zoom={15}
      className="h-full w-full [&_.leaflet-pane]:z-[1] [&_.leaflet-control]:z-[1]"
      zoomControl={false}
      attributionControl={false}
    >
      <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
      <MapCenterUpdater center={center} />
      
      {experiences.map(exp => {
        if (!exp.location) return null;
        
        const isCompleted = exp.status === 'completed';
        const isLocked = exp.status === 'locked';
        const icon = isCompleted ? greenIcon : isLocked ? greyIcon : violetIcon;

        return (
          <Marker 
            key={exp.id}
            position={[exp.location.lat, exp.location.lng]}
            icon={icon}
          >
            <Popup className="experience-popup">
              <div className="p-1 min-w-[180px]">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-lg">{exp.icon}</span>
                  <div>
                    <p className="font-bold text-sm text-gray-900">{exp.title}</p>
                    <p className="text-[10px] text-gray-500">{exp.location.name}</p>
                  </div>
                </div>
                
                {isCompleted ? (
                  <div className="flex items-center gap-1 text-emerald-600 text-xs mb-2">
                    <Check size={12} />
                    <span>Completed</span>
                  </div>
                ) : isLocked ? (
                  <div className="flex items-center gap-1 text-gray-400 text-xs mb-2">
                    <Lock size={12} />
                    <span>Locked</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs mb-2">
                    <span className="text-violet-600 font-medium">+{exp.xpReward} XP</span>
                    <span className="text-amber-600">🎁 {exp.rewards.length}</span>
                  </div>
                )}

                {!isLocked && !isCompleted && (
                  <button
                    onClick={() => onSelectExperience(exp.id)}
                    className="w-full py-1.5 bg-violet-600 text-white text-xs font-medium rounded-lg hover:bg-violet-500 transition-colors"
                  >
                    Start Experience
                  </button>
                )}
              </div>
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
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
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      onClick={onSelect}
      disabled={isLocked || isCompleted}
      className={`
        w-full text-left rounded-xl border p-3 transition-all
        ${isCompleted 
          ? 'bg-emerald-950/30 border-emerald-500/30' 
          : isLocked 
            ? 'bg-zinc-900/50 border-zinc-800 opacity-50' 
            : isInProgress
              ? 'bg-violet-950/30 border-violet-500/30'
              : 'bg-zinc-900 border-white/10 hover:border-white/20 active:scale-[0.98]'
        }
      `}
    >
      <div className="flex items-center gap-3">
        {/* Icon */}
        <div className={`
          w-10 h-10 rounded-lg flex items-center justify-center text-xl shrink-0
          ${isCompleted 
            ? 'bg-emerald-500/20' 
            : isLocked 
              ? 'bg-zinc-800' 
              : 'bg-violet-500/20'
          }
        `}>
          {isLocked ? <Lock size={16} className="text-white/30" /> : experience.icon}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <h4 className="text-[13px] font-semibold text-white truncate">{experience.title}</h4>
            {isCompleted && <Check size={14} className="text-emerald-400 shrink-0" />}
          </div>

          {/* Meta row */}
          <div className="flex items-center gap-2 text-[11px]">
            {experience.timeWindow && !isCompleted && !isLocked && (
              <span className="flex items-center gap-1 text-white/40">
                <Clock size={10} />
                {experience.timeWindow.start}-{experience.timeWindow.end}
              </span>
            )}
            
            {!isLocked && (
              <>
                <span className="flex items-center gap-1 text-violet-300">
                  <Zap size={10} />
                  +{experience.xpReward}
                </span>
                <span className="text-amber-300">
                  🎁 {experience.rewards.length}
                </span>
              </>
            )}

            {isCompleted && (
              <span className="text-emerald-400/70">Completed</span>
            )}

            {isLocked && experience.unlocksAtTier && (
              <span className="flex items-center gap-1 text-white/30">
                <Lock size={9} />
                Unlocks at {experience.unlocksAtTier}
              </span>
            )}
          </div>

          {/* Progress bar for in-progress */}
          {isInProgress && (
            <div className="mt-1.5">
              <div className="h-1 bg-zinc-800 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-violet-400 rounded-full transition-all"
                  style={{ width: `${gateProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Arrow */}
        {!isLocked && !isCompleted && (
          <ChevronRight size={18} className="text-white/20 shrink-0" />
        )}
      </div>
    </motion.button>
  );
}
