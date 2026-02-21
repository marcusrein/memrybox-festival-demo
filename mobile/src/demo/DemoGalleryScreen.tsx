import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import DemoExperienceTab from './components/DemoExperienceTab';

import type { Screen } from '../types';

interface DemoGalleryScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, unknown>) => void;
  unlockedBy?: string;
}

// Top-level TML-style tabs
const MAIN_TABS = [
  { id: 'news', label: 'News' },
  { id: 'djsets', label: 'DJ Sets' },
  { id: 'experience', label: 'Experience' },
] as const;

type MainTabId = (typeof MAIN_TABS)[number]['id'];

// Placeholder news items with high-quality images
const NEWS_ITEMS = [
  {
    id: 'n1',
    title: '30 Days until Soundwave Winter... Get ready with One World Radio!',
    subtitle: 'Tune in and step closer to the magic awaiting in Alpe d\'Huez.',
    gradient: 'from-orange-900/80 via-amber-900/60 to-zinc-900',
    image: 'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=800&q=80',
    large: true,
  },
  {
    id: 'n2',
    title: 'Get tickets for Soundwave Medellín',
    subtitle: 'Soundwave is about to return to Medellín for its third edition on February 20 & 21, 2026.',
    gradient: 'from-violet-900/80 via-indigo-900/60 to-zinc-900',
    image: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=800&q=80',
    large: true,
  },
  {
    id: 'n3',
    title: 'CORE Los Angeles Line-Up revealed: Four Tet, Nina Kraviz, Eric Prydz...',
    subtitle: '',
    gradient: '',
    image: 'https://images.unsplash.com/photo-1493676304819-0d7a8d026dcf?w=200&q=80',
    large: false,
  },
  {
    id: 'n4',
    title: 'Dimitri Vegas & Like Mike return to Ushuaïa Ibiza this summer',
    subtitle: '',
    gradient: '',
    image: 'https://images.unsplash.com/photo-1429962714451-bb934ecdc4ec?w=200&q=80',
    large: false,
  },
];

// Placeholder DJ set items with images
const DJ_SETS = [
  { name: 'Charlotte de Witte', venue: 'Mainstage', time: 'Fri 22:00 - 00:00', tag: 'TECHNO', image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=200&q=80' },
  { name: 'Armin van Buuren', venue: 'Freedom Stage', time: 'Sat 20:00 - 22:00', tag: 'TRANCE', image: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=200&q=80' },
  { name: 'Amelie Lens', venue: 'Core Stage', time: 'Sat 00:00 - 02:00', tag: 'TECHNO', image: 'https://images.unsplash.com/photo-1504680177321-2e6a879aac86?w=200&q=80' },
  { name: 'Martin Garrix', venue: 'Mainstage', time: 'Sat 22:00 - 00:00', tag: 'EDM', image: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=200&q=80' },
  { name: 'DJ Aurora', venue: 'VIP Lounge', time: 'Fri 18:00 - 20:00', tag: 'MELODIC', image: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=200&q=80' },
  { name: 'Adam Beyer', venue: 'Core Stage', time: 'Fri 02:00 - 04:00', tag: 'TECHNO', image: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=200&q=80' },
];

export default function DemoGalleryScreen({ onNavigate, unlockedBy, initialTab }: DemoGalleryScreenProps & { initialTab?: MainTabId }) {
  const hasUnlocked = !!unlockedBy;
  const [mainTab, setMainTab] = useState<MainTabId>(initialTab || (hasUnlocked ? 'experience' : 'news'));

  return (
    <div className="h-full bg-black flex flex-col overflow-hidden">
      {/* ── Sticky header ── */}
      <header className="sticky top-0 z-30 bg-black/95 backdrop-blur-md">
        {/* Top row */}
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <button
            onClick={() => onNavigate('demo')}
            className="text-white/50 hover:text-white text-sm transition-colors"
          >
            ‹
          </button>
          <span className="text-[15px] font-bold text-white tracking-wide">
            SOUNDWAVE 2026
          </span>
          <div className="w-4" />
        </div>

        {/* Main TML-style tabs */}
        <nav className="flex justify-center gap-8 px-4">
          {MAIN_TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setMainTab(tab.id)}
              className={`pb-3 text-[13px] font-medium transition-colors border-b-2 ${
                mainTab === tab.id
                  ? 'text-white border-white'
                  : 'text-white/40 border-transparent hover:text-white/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {/* ── Content ── */}
      <div className="flex-1 overflow-y-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={mainTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="flex flex-col"
          >
            {/* ── NEWS TAB ── */}
            {mainTab === 'news' && (
              <div className="px-4 pt-6 pb-8 space-y-5">
                <div>
                  <h2 className="text-2xl font-bold text-white">News and updates</h2>
                  <p className="text-white/40 text-sm mt-1">Stay up-to-date about the world of Soundwave.</p>
                </div>
                {NEWS_ITEMS.map((item) =>
                  item.large ? (
                    <div
                      key={item.id}
                      className="relative rounded-2xl overflow-hidden aspect-[4/3]"
                    >
                      <img 
                        src={item.image} 
                        alt={item.title}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                      <div className="absolute bottom-0 left-0 right-0 p-5">
                        <h3 className="text-lg font-bold text-white leading-snug">{item.title}</h3>
                        {item.subtitle && (
                          <p className="text-sm text-white/60 mt-1 line-clamp-2">{item.subtitle}</p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div key={item.id} className="flex items-center gap-3 py-2">
                      <img 
                        src={item.image} 
                        alt={item.title}
                        className="w-16 h-16 rounded-xl object-cover shrink-0"
                      />
                      <p className="text-sm font-semibold text-white leading-snug line-clamp-2">{item.title}</p>
                    </div>
                  )
                )}
              </div>
            )}

            {/* ── DJ SETS TAB ── */}
            {mainTab === 'djsets' && (
              <div className="px-4 pt-6 pb-8 space-y-4">
                <div>
                  <h2 className="text-2xl font-bold text-white">DJ Sets</h2>
                  <p className="text-white/40 text-sm mt-1">Catch every set. Relive the magic.</p>
                </div>
                {DJ_SETS.map((dj, i) => (
                  <div key={i} className="flex items-center gap-4 bg-zinc-900/80 rounded-2xl p-4">
                    <img 
                      src={dj.image} 
                      alt={dj.name}
                      className="w-14 h-14 rounded-full object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <h4 className="text-[15px] font-bold text-white truncate">{dj.name}</h4>
                      <p className="text-xs text-white/40 mt-0.5">{dj.venue} &middot; {dj.time}</p>
                    </div>
                    <span className="text-[10px] font-bold tracking-wider text-white/30 bg-white/5 px-2 py-1 rounded-full">
                      {dj.tag}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* ── EXPERIENCE TAB ── */}
            {mainTab === 'experience' && (
              <DemoExperienceTab onNavigate={onNavigate} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* ── Bottom mini-player (fixed at bottom, never scrolls) ── */}
      <div className="shrink-0 z-50 bg-gradient-to-t from-black via-zinc-900/98 to-zinc-900/95 backdrop-blur-md border-t border-white/[0.08]">
        <div className="flex items-center gap-3 px-3 py-2.5">
          {/* Album art */}
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-violet-500 to-cyan-500 shrink-0 flex items-center justify-center shadow-lg shadow-violet-500/20">
            <span className="text-base">🎵</span>
          </div>
          {/* Track info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[9px] font-bold text-red-400 bg-red-400/15 px-1.5 py-0.5 rounded">
                <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
                LIVE
              </span>
              <span className="text-xs font-medium text-white/80 truncate">One World Radio</span>
            </div>
            <p className="text-[11px] text-white/40 truncate mt-0.5">Soundwave Winter Mix • DJ Aurora</p>
          </div>
          {/* Play button */}
          <button className="w-9 h-9 rounded-full bg-white flex items-center justify-center shrink-0 shadow-lg hover:scale-105 transition-transform">
            <div className="w-0 h-0 border-t-[6px] border-t-transparent border-b-[6px] border-b-transparent border-l-[10px] border-l-black ml-0.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
