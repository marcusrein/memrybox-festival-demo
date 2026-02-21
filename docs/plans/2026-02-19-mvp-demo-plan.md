# MVP Demo Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a live-demo-ready MVP at `#/demo` with 3 unlock triggers (Object AI, Location, QR) + festival gallery + business dashboard.

**Architecture:** New `mobile/src/demo/` directory with isolated demo screens. Only `App.tsx` and `types/index.ts` are modified in existing code (add demo routes + Screen types). All demo state lives in component state or localStorage — no Zustand store changes, no backend changes.

**Tech Stack:** React 18, TypeScript strict, Tailwind, Framer Motion (existing), Leaflet + react-leaflet (new), qrcode.react (already installed), canvas-confetti (already installed).

**Design Doc:** `docs/plans/2026-02-19-mvp-demo-design.md`

---

## Task 0: Branch Setup & Dependencies

**Files:**
- Modify: `mobile/package.json`

**Step 1: Create feature branch**

```bash
cd /Users/marcusrein/Desktop/Projects/memrybox
git checkout staging
git checkout -b feature/mvp-demo
```

**Step 2: Install Leaflet dependencies**

```bash
cd /Users/marcusrein/Desktop/Projects/memrybox/mobile
npm install leaflet react-leaflet
npm install -D @types/leaflet
```

Note: `qrcode.react` and `canvas-confetti` are already in package.json.

**Step 3: Verify build still passes**

```bash
npm run build:strict
```

Expected: PASS with 0 errors.

**Step 4: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add leaflet deps for MVP demo location trigger"
```

---

## Task 1: Demo Data & Types

**Files:**
- Create: `mobile/src/demo/demoData.ts`
- Modify: `mobile/src/types/index.ts` (add demo Screen types)

**Step 1: Add demo screen types to Screen union**

In `mobile/src/types/index.ts`, add to the `Screen` type union (after `'profile'`):

```typescript
  | 'demo'
  | 'demo-object'
  | 'demo-location'
  | 'demo-qr'
  | 'demo-gallery'
  | 'demo-dashboard';
```

**Step 2: Create demo data file**

Create `mobile/src/demo/demoData.ts` with all mock data:

```typescript
// Demo data for MVP festival experience
// All data is static — no backend calls needed

export interface DemoMediaItem {
  id: string;
  title: string;
  type: 'photo' | 'video' | 'audio' | 'text';
  description: string;
  uploadedBy: string;
  timestamp: string;
  gradient: string; // Tailwind gradient classes for placeholder card
  icon: string;
}

export interface DemoMessage {
  id: string;
  user: string;
  avatar: string; // 2-letter initials
  text: string;
  time: string;
}

export interface DemoFeedItem {
  id: string;
  icon: string;
  text: string;
  delayMs: number; // Delay before appearing
}

export interface DemoKPI {
  label: string;
  value: number;
  suffix?: string;
  prefix?: string;
}

export interface DemoTriggerCard {
  id: string;
  name: string;
  type: 'object' | 'location' | 'qr';
  status: string;
  scans: number;
  detail: string;
}

// ─── MEDIA TAB ───

export const DEMO_MEDIA: DemoMediaItem[] = [
  {
    id: 'media-1',
    title: 'Main Stage Sunset',
    type: 'photo',
    description: 'Golden hour at the main stage — the crowd was electric.',
    uploadedBy: 'Festival Crew',
    timestamp: '2 hours ago',
    gradient: 'from-orange-400 via-pink-500 to-purple-600',
    icon: '🌅',
  },
  {
    id: 'media-2',
    title: 'Headliner Set Highlights',
    type: 'video',
    description: '3-minute recap of the headliner performance with crowd reactions.',
    uploadedBy: 'Official',
    timestamp: '1 hour ago',
    gradient: 'from-violet-600 via-purple-600 to-indigo-700',
    icon: '🎬',
  },
  {
    id: 'media-3',
    title: 'Backstage Pass',
    type: 'photo',
    description: 'Exclusive backstage photos — only for wristband holders.',
    uploadedBy: 'VIP Team',
    timestamp: '3 hours ago',
    gradient: 'from-emerald-400 via-teal-500 to-cyan-600',
    icon: '🎤',
  },
  {
    id: 'media-4',
    title: 'DJ Backstage Interview',
    type: 'video',
    description: 'Pre-show interview with the headliner. Hear about the setlist inspiration.',
    uploadedBy: 'Media Team',
    timestamp: '4 hours ago',
    gradient: 'from-rose-400 via-red-500 to-orange-500',
    icon: '🎧',
  },
  {
    id: 'media-5',
    title: 'Voice Note from DJ',
    type: 'audio',
    description: '"Thanks for being part of tonight. This set was for you."',
    uploadedBy: 'DJ Aurora',
    timestamp: '30 min ago',
    gradient: 'from-amber-400 via-yellow-500 to-orange-400',
    icon: '🔊',
  },
  {
    id: 'media-6',
    title: 'Crowd Shot',
    type: 'photo',
    description: 'Aerial view of 10,000 people during the drop.',
    uploadedBy: 'Drone Team',
    timestamp: '45 min ago',
    gradient: 'from-blue-400 via-indigo-500 to-violet-600',
    icon: '📸',
  },
  {
    id: 'media-7',
    title: 'Festival Schedule & Tips',
    type: 'text',
    description: 'Full lineup, set times, water stations, and insider tips from the crew.',
    uploadedBy: 'Soundwave Team',
    timestamp: '6 hours ago',
    gradient: 'from-slate-400 via-slate-500 to-slate-600',
    icon: '📋',
  },
  {
    id: 'media-8',
    title: 'Light Show Timelapse',
    type: 'video',
    description: '60 seconds of the most insane light show of the year.',
    uploadedBy: 'Production',
    timestamp: '20 min ago',
    gradient: 'from-fuchsia-500 via-pink-500 to-rose-500',
    icon: '✨',
  },
];

// ─── FORUM TAB ───

export const DEMO_MESSAGES: DemoMessage[] = [
  { id: 'msg-1', user: 'Sarah M.', avatar: 'SM', text: 'OMG that headliner set!! 🔥', time: '2 min ago' },
  { id: 'msg-2', user: 'Marcus R.', avatar: 'MR', text: 'The light show was insane', time: '5 min ago' },
  { id: 'msg-3', user: 'Alex K.', avatar: 'AK', text: 'Anyone grab the setlist?', time: '12 min ago' },
  { id: 'msg-4', user: 'Jordan T.', avatar: 'JT', text: 'VIP area was worth it 💯', time: '18 min ago' },
  { id: 'msg-5', user: 'Sam L.', avatar: 'SL', text: 'That surprise guest though... no spoilers!', time: '25 min ago' },
  { id: 'msg-6', user: 'Taylor B.', avatar: 'TB', text: 'Can we do this every weekend?', time: '32 min ago' },
  { id: 'msg-7', user: 'Casey W.', avatar: 'CW', text: 'Merch booth is 🔥 go now before it sells out', time: '40 min ago' },
  { id: 'msg-8', user: 'Riley P.', avatar: 'RP', text: 'Water station by Stage B is the move', time: '48 min ago' },
];

// ─── LIVE FEED TAB ───

export const DEMO_FEED: DemoFeedItem[] = [
  { id: 'feed-1', icon: '📸', text: 'Sarah scanned her wristband', delayMs: 0 },
  { id: 'feed-2', icon: '💬', text: 'New message in Festival Chat', delayMs: 3000 },
  { id: 'feed-3', icon: '🎁', text: 'Alex claimed token #0041', delayMs: 6000 },
  { id: 'feed-4', icon: '🎬', text: 'DJ posted backstage video', delayMs: 9000 },
  { id: 'feed-5', icon: '📍', text: '12 people unlocked VIP Lounge', delayMs: 12000 },
  { id: 'feed-6', icon: '📸', text: 'Jordan shared a crowd photo', delayMs: 15000 },
  { id: 'feed-7', icon: '🎵', text: 'New voice note from DJ Aurora', delayMs: 18000 },
  { id: 'feed-8', icon: '🎁', text: 'Casey claimed token #0043', delayMs: 21000 },
];

// ─── CRYPTO TAB ───

export const DEMO_RECENT_CLAIMS = [
  { user: '@sarah_m', tokenNum: 41, timeAgo: '3m ago' },
  { user: '@dj_alex', tokenNum: 39, timeAgo: '8m ago' },
  { user: '@jordan_t', tokenNum: 38, timeAgo: '12m ago' },
  { user: '@casey_w', tokenNum: 36, timeAgo: '18m ago' },
];

// ─── DASHBOARD ───

export const DEMO_KPIS: DemoKPI[] = [
  { label: 'Scans Today', value: 2847 },
  { label: 'Active Users', value: 892 },
  { label: 'Unlock Rate', value: 94, suffix: '%' },
  { label: 'Forum Posts', value: 431 },
  { label: 'Photos Shared', value: 1247 },
  { label: 'Tokens Claimed', value: 67 },
];

export const DEMO_CHART_DATA = [
  { hour: '6am', scans: 45 },
  { hour: '8am', scans: 120 },
  { hour: '10am', scans: 280 },
  { hour: '12pm', scans: 410 },
  { hour: '2pm', scans: 380 },
  { hour: '4pm', scans: 520 },
  { hour: '6pm', scans: 640 },
  { hour: '8pm', scans: 890 },
  { hour: '10pm', scans: 720 },
  { hour: '12am', scans: 350 },
];

export const DEMO_TOP_OBJECTS = [
  { name: 'Main Stage Wristband', scans: 1204, type: 'object' as const },
  { name: 'VIP Lanyard', scans: 892, type: 'location' as const },
  { name: 'Merch Booth Token', scans: 431, type: 'qr' as const },
];

export const DEMO_FUNNEL = [
  { stage: 'Scanned', value: 2847, pct: 100 },
  { stage: 'Unlocked', value: 2116, pct: 74 },
  { stage: 'Viewed Media', value: 1340, pct: 47 },
  { stage: 'Shared', value: 612, pct: 21 },
  { stage: 'Forum Post', value: 431, pct: 15 },
];

export const DEMO_TRIGGER_BREAKDOWN = [
  { type: 'Object', pct: 68, color: 'bg-violet-500' },
  { type: 'Location', pct: 22, color: 'bg-blue-500' },
  { type: 'QR Code', pct: 10, color: 'bg-emerald-500' },
];

export const DEMO_TRIGGERS: DemoTriggerCard[] = [
  {
    id: 'trigger-1',
    name: 'Main Stage Wristband',
    type: 'object',
    status: 'INDEXED',
    scans: 1204,
    detail: '94% match rate',
  },
  {
    id: 'trigger-2',
    name: 'VIP Lounge Entrance',
    type: 'location',
    status: 'Active',
    scans: 892,
    detail: '25m radius',
  },
  {
    id: 'trigger-3',
    name: 'Merch Booth QR',
    type: 'qr',
    status: 'Active',
    scans: 431,
    detail: 'Instant scan',
  },
];

export const DEMO_TOP_CONTENT = [
  { title: 'Headliner BTS Video', views: 892, type: 'video' },
  { title: 'VIP Photo Gallery', views: 634, type: 'photo' },
  { title: 'DJ Voice Note', views: 421, type: 'audio' },
  { title: 'Festival Schedule', views: 389, type: 'text' },
];

// ─── HELPERS ───

export const DEMO_QR_VALUE = 'memrybox-demo://soundwave-2026';

/** Haversine distance in meters between two lat/lng points */
export function haversineDistance(
  lat1: number, lng1: number,
  lat2: number, lng2: number
): number {
  const R = 6371000; // Earth radius in meters
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export interface DemoLocationConfig {
  lat: number;
  lng: number;
  radius: number;
  setAt: string;
}

export function getDemoLocation(): DemoLocationConfig | null {
  const stored = localStorage.getItem('demo-location');
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

export function setDemoLocation(config: DemoLocationConfig): void {
  localStorage.setItem('demo-location', JSON.stringify(config));
}

export function getDemoUnlockedTriggers(): string[] {
  const stored = localStorage.getItem('demo-unlocked-triggers');
  if (!stored) return [];
  try {
    return JSON.parse(stored);
  } catch {
    return [];
  }
}

export function addDemoUnlockedTrigger(trigger: string): void {
  const current = getDemoUnlockedTriggers();
  if (!current.includes(trigger)) {
    current.push(trigger);
    localStorage.setItem('demo-unlocked-triggers', JSON.stringify(current));
  }
}

export function isDemoTokenClaimed(): boolean {
  return localStorage.getItem('demo-token-claimed') === 'true';
}

export function claimDemoToken(): void {
  localStorage.setItem('demo-token-claimed', 'true');
}

export function resetDemo(): void {
  localStorage.removeItem('demo-unlocked-triggers');
  localStorage.removeItem('demo-location');
  localStorage.removeItem('demo-token-claimed');
}
```

**Step 3: Verify build**

```bash
npm run build:strict
```

Expected: PASS.

**Step 4: Commit**

```bash
git add mobile/src/demo/demoData.ts mobile/src/types/index.ts
git commit -m "feat: add demo data and types for MVP demo"
```

---

## Task 2: Demo Hub Screen

**Files:**
- Create: `mobile/src/demo/DemoScreen.tsx`

**Step 1: Create Demo Hub**

Create `mobile/src/demo/DemoScreen.tsx`:

```typescript
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Crosshair, MapPin, QrCode, BarChart3, ArrowRight, RotateCcw, Check } from 'lucide-react';
import { getDemoUnlockedTriggers, resetDemo } from './demoData';
import type { Screen } from '../types';

interface DemoScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, unknown>) => void;
}

const TRIGGER_CARDS = [
  {
    id: 'object',
    title: 'Object Recognition',
    subtitle: 'Scan a physical object to unlock hidden content',
    icon: Crosshair,
    screen: 'demo-object' as Screen,
    gradient: 'from-violet-600 to-purple-700',
    iconBg: 'bg-violet-500/30',
  },
  {
    id: 'location',
    title: 'Location',
    subtitle: 'Walk to a spot to unlock an experience',
    icon: MapPin,
    screen: 'demo-location' as Screen,
    gradient: 'from-blue-600 to-cyan-700',
    iconBg: 'bg-blue-500/30',
  },
  {
    id: 'qr',
    title: 'QR Code',
    subtitle: 'Scan a code to instantly unlock content',
    icon: QrCode,
    screen: 'demo-qr' as Screen,
    gradient: 'from-emerald-600 to-teal-700',
    iconBg: 'bg-emerald-500/30',
  },
];

export default function DemoScreen({ onNavigate }: DemoScreenProps) {
  const [unlockedTriggers, setUnlockedTriggers] = useState<string[]>([]);

  useEffect(() => {
    setUnlockedTriggers(getDemoUnlockedTriggers());
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-violet-950 to-slate-950 p-4 pb-8">
      {/* Header */}
      <div className="text-center pt-8 mb-8">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <p className="text-violet-400 text-sm font-medium tracking-widest uppercase mb-2">
            MemryBox Demo
          </p>
          <h1 className="text-white text-3xl font-bold mb-2">
            Soundwave 2026
          </h1>
          <p className="text-white/60 text-sm">
            Experience 3 ways to unlock digital content from physical objects
          </p>
        </motion.div>
      </div>

      {/* Trigger Cards */}
      <div className="space-y-4 max-w-md mx-auto mb-8">
        {TRIGGER_CARDS.map((card, index) => {
          const isUnlocked = unlockedTriggers.includes(card.id);
          const Icon = card.icon;

          return (
            <motion.button
              key={card.id}
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.15, duration: 0.4 }}
              onClick={() => onNavigate(card.screen)}
              className={`w-full bg-gradient-to-r ${card.gradient} rounded-2xl p-5 text-left relative overflow-hidden group`}
            >
              {/* Glass overlay */}
              <div className="absolute inset-0 bg-white/5 group-hover:bg-white/10 transition-colors" />

              <div className="relative flex items-center gap-4">
                <div className={`w-12 h-12 ${card.iconBg} rounded-xl flex items-center justify-center flex-shrink-0`}>
                  {isUnlocked ? (
                    <Check className="w-6 h-6 text-emerald-300" />
                  ) : (
                    <Icon className="w-6 h-6 text-white" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <h3 className="text-white font-semibold text-lg flex items-center gap-2">
                    {card.title}
                    {isUnlocked && (
                      <span className="text-xs bg-emerald-500/30 text-emerald-300 px-2 py-0.5 rounded-full">
                        Unlocked
                      </span>
                    )}
                  </h3>
                  <p className="text-white/70 text-sm">{card.subtitle}</p>
                </div>

                <ArrowRight className="w-5 h-5 text-white/50 group-hover:text-white/80 transition-colors flex-shrink-0" />
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Dashboard Link */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
        className="max-w-md mx-auto"
      >
        <button
          onClick={() => onNavigate('demo-dashboard')}
          className="w-full bg-white/10 hover:bg-white/15 border border-white/20 rounded-2xl p-4 text-left transition-colors group"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-amber-500/20 rounded-xl flex items-center justify-center">
              <BarChart3 className="w-6 h-6 text-amber-400" />
            </div>
            <div className="flex-1">
              <h3 className="text-white font-semibold">Business Dashboard</h3>
              <p className="text-white/60 text-sm">See what the organizer sees</p>
            </div>
            <ArrowRight className="w-5 h-5 text-white/40 group-hover:text-white/70 transition-colors" />
          </div>
        </button>
      </motion.div>

      {/* Reset Demo */}
      {unlockedTriggers.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center mt-6"
        >
          <button
            onClick={() => {
              resetDemo();
              setUnlockedTriggers([]);
            }}
            className="text-white/40 hover:text-white/60 text-xs flex items-center gap-1 mx-auto transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            Reset Demo
          </button>
        </motion.div>
      )}
    </div>
  );
}
```

**Step 2: Verify build**

```bash
npm run build:strict
```

Expected: PASS (screen not routed yet, but type-checks).

**Step 3: Commit**

```bash
git add mobile/src/demo/DemoScreen.tsx
git commit -m "feat: add Demo Hub screen with 3 trigger cards"
```

---

## Task 3: Location Unlock Screen

**Files:**
- Create: `mobile/src/demo/DemoLocationUnlockScreen.tsx`

**Step 1: Create Location Unlock Screen**

Create `mobile/src/demo/DemoLocationUnlockScreen.tsx`. This screen has two modes:

1. **Setup mode**: User sets a demo location (drop pin + radius slider)
2. **Unlock mode**: User checks if they're in range, unlocks if yes

Uses Leaflet for the map. Haversine for distance. localStorage for persistence.

Key implementation details:
- Import Leaflet CSS inline or via `import 'leaflet/dist/leaflet.css'`
- Use `MapContainer`, `TileLayer`, `Circle`, `Marker`, `useMap` from react-leaflet
- Fix Leaflet's default marker icon issue in Vite (broken image paths) by setting `L.Icon.Default` options manually
- Radius slider: 10m-500m with step=10
- "Use My Current Location" → `navigator.geolocation.getCurrentPosition()`
- "Check If I'm In Range" → get GPS, compute haversine, compare to radius
- Success → call `addDemoUnlockedTrigger('location')` → navigate to `demo-gallery`
- Show distance remaining if outside range

The component should be ~200-250 lines. Use Framer Motion for the unlock success animation.

**Step 2: Verify build**

```bash
npm run build:strict
```

**Step 3: Commit**

```bash
git add mobile/src/demo/DemoLocationUnlockScreen.tsx
git commit -m "feat: add Location Unlock screen with Leaflet map"
```

---

## Task 4: QR Code Unlock Screen

**Files:**
- Create: `mobile/src/demo/DemoQRUnlockScreen.tsx`

**Step 1: Create QR Unlock Screen**

Create `mobile/src/demo/DemoQRUnlockScreen.tsx`. Two sections:

**Top section**: Display the demo QR code using `qrcode.react` (already installed). The QR encodes `DEMO_QR_VALUE` from demoData.ts. Show instruction: "Show this on another screen, then scan it with your camera below."

**Bottom section**:
- "Scan QR Code" button → opens camera via `react-webcam`
- On each frame, decode with `jsQR` (already installed)
- If decoded value starts with `memrybox-demo://` → success
- Call `addDemoUnlockedTrigger('qr')` → navigate to `demo-gallery`

**Self-scan shortcut**: "Tap to simulate scan" button — for when you can't point your phone at itself. Directly triggers unlock.

~150-200 lines. Use the existing `react-webcam` + `jsQR` pattern from UnifiedScanScreen.

**Step 2: Verify build**

```bash
npm run build:strict
```

**Step 3: Commit**

```bash
git add mobile/src/demo/DemoQRUnlockScreen.tsx
git commit -m "feat: add QR Unlock screen with scan + simulate"
```

---

## Task 5: Demo Gallery — Media Tab

**Files:**
- Create: `mobile/src/demo/components/DemoMediaTab.tsx`

**Step 1: Create Media Tab component**

Grid of 8 styled placeholder cards from `DEMO_MEDIA`. Each card:
- Aspect-square with gradient background
- Icon + title overlay at bottom
- Video cards get a play button badge
- Audio cards get a waveform icon
- Tap → modal with larger view, description, metadata

Modal: centered overlay with backdrop blur. Shows title, description, "Uploaded by X · Y ago". Close button.

~120 lines.

**Step 2: Verify build**

```bash
npm run build:strict
```

**Step 3: Commit**

```bash
git add mobile/src/demo/components/DemoMediaTab.tsx
git commit -m "feat: add demo Media tab with gradient cards + detail modal"
```

---

## Task 6: Demo Gallery — Forum Tab

**Files:**
- Create: `mobile/src/demo/components/DemoForumTab.tsx`

**Step 1: Create Forum Tab component**

Chat-style thread:
- Pre-populated with `DEMO_MESSAGES`
- Each message: avatar circle (initials), user name, text, relative time
- Alternating subtle background shading
- Text input at bottom with Send button
- On send → prepend new message to list with "Just now" timestamp
- Component state only, resets on unmount
- Scroll to bottom on new message

~100 lines.

**Step 2: Verify build**

```bash
npm run build:strict
```

**Step 3: Commit**

```bash
git add mobile/src/demo/components/DemoForumTab.tsx
git commit -m "feat: add demo Forum tab with interactive chat"
```

---

## Task 7: Demo Gallery — Crypto Tab

**Files:**
- Create: `mobile/src/demo/components/DemoCryptoTab.tsx`

**Step 1: Create Crypto Tab component**

Collectible card with holographic effect:
- Card container with animated gradient border (CSS `@keyframes` for rainbow shimmer)
- Inner card: "SOUNDWAVE 2026 · VIP Commemorative Token · #0042 of 500"
- Below card: status pill ("Available to Claim" pulsing green OR "Claimed" green check)
- "Claim Token" button → triggers `canvas-confetti` → sets `claimDemoToken()` → status changes
- Recent claims list from `DEMO_RECENT_CLAIMS`, items tick in on a 2-second interval
- Use `isDemoTokenClaimed()` to restore state on remount

Holographic effect: `background: linear-gradient(135deg, ...)` with `animation: shimmer 3s ease infinite` — rotating the gradient angle.

~150 lines.

**Step 2: Verify build**

```bash
npm run build:strict
```

**Step 3: Commit**

```bash
git add mobile/src/demo/components/DemoCryptoTab.tsx
git commit -m "feat: add demo Crypto tab with holographic card + confetti"
```

---

## Task 8: Demo Gallery — Live Feed Tab

**Files:**
- Create: `mobile/src/demo/components/DemoLiveFeedTab.tsx`

**Step 1: Create Live Feed Tab component**

Activity stream:
- Header: "LIVE" green dot + "247 connected" counter (increments by 1 every 5 seconds)
- Feed items from `DEMO_FEED` appear one at a time based on `delayMs`
- Each item slides in from left with Framer Motion `initial={{ x: -20, opacity: 0 }}`
- After all items shown, generate new random items by shuffling templates
- Each item: icon + text + "Just now" / "Xs ago" relative time

~100 lines.

**Step 2: Verify build**

```bash
npm run build:strict
```

**Step 3: Commit**

```bash
git add mobile/src/demo/components/DemoLiveFeedTab.tsx
git commit -m "feat: add demo Live Feed tab with ticking activity stream"
```

---

## Task 9: Demo Gallery Screen (Container)

**Files:**
- Create: `mobile/src/demo/DemoGalleryScreen.tsx`

**Step 1: Create Demo Gallery container**

Wraps the 4 tabs (Media, Forum, Crypto, Live Feed):
- Header: "SOUNDWAVE 2026" + "Your festival. Your memories."
- Tab bar: 4 tabs with icons, active tab has underline indicator
- Tab content area: renders selected tab component
- Back button → navigates to `demo` hub
- Uses Framer Motion `AnimatePresence` for tab transitions

~100 lines.

**Step 2: Verify build**

```bash
npm run build:strict
```

**Step 3: Commit**

```bash
git add mobile/src/demo/DemoGalleryScreen.tsx
git commit -m "feat: add Demo Gallery screen with 4-tab festival experience"
```

---

## Task 10: Dashboard — Overview Tab

**Files:**
- Create: `mobile/src/demo/components/DashboardOverviewTab.tsx`

**Step 1: Create Overview Tab**

6 KPI cards in 2-col grid:
- Each card animates count-up from 0 to target value on mount (use `useEffect` + `requestAnimationFrame` or simple interval)
- Formatted with suffix (e.g., "94%", "1.2K")
- Below cards: SVG line chart of `DEMO_CHART_DATA`
  - Simple SVG `<polyline>` on a 300x150 viewBox
  - X-axis labels (hours)
  - Gradient fill under the line
- Below chart: "Top Scanned Objects" list from `DEMO_TOP_OBJECTS`

~180 lines.

**Step 2: Verify build**

```bash
npm run build:strict
```

**Step 3: Commit**

```bash
git add mobile/src/demo/components/DashboardOverviewTab.tsx
git commit -m "feat: add dashboard Overview tab with animated KPIs + chart"
```

---

## Task 11: Dashboard — Analytics Tab

**Files:**
- Create: `mobile/src/demo/components/DashboardAnalyticsTab.tsx`

**Step 1: Create Analytics Tab**

Three sections:
1. **Trigger Type Breakdown**: 3 horizontal bars from `DEMO_TRIGGER_BREAKDOWN`. Each bar animates width on mount.
2. **Engagement Funnel**: Stacked bars from `DEMO_FUNNEL`. Show value + percentage.
3. **Top Content**: Ranked list from `DEMO_TOP_CONTENT` with type icon + view count.
4. **Bottom metrics**: "Avg Session: 4m 12s" and "Return Rate: 34%"

~130 lines.

**Step 2: Verify build**

```bash
npm run build:strict
```

**Step 3: Commit**

```bash
git add mobile/src/demo/components/DashboardAnalyticsTab.tsx
git commit -m "feat: add dashboard Analytics tab with funnel + breakdowns"
```

---

## Task 12: Dashboard — Manage Tab

**Files:**
- Create: `mobile/src/demo/components/DashboardManageTab.tsx`

**Step 1: Create Manage Tab**

Two sections:
1. **Active Triggers**: 3 cards from `DEMO_TRIGGERS`. Each shows icon (by type), name, status badge, scan count, detail. [Edit] and [Pause] buttons show a toast "Coming soon in beta" on tap.
2. **Content Library**: Summary bar: "12 photos · 3 videos · 2 audio · 847 MB / 3 GB" with a progress bar for storage. [+ Add New Trigger] button → toast.

For toasts, use a simple `useState`-based toast that auto-dismisses after 2 seconds, or reuse the app's existing `ToastContainer` if it's accessible from demo code.

~120 lines.

**Step 2: Verify build**

```bash
npm run build:strict
```

**Step 3: Commit**

```bash
git add mobile/src/demo/components/DashboardManageTab.tsx
git commit -m "feat: add dashboard Manage tab with trigger cards"
```

---

## Task 13: Dashboard Screen (Container)

**Files:**
- Create: `mobile/src/demo/DemoDashboardScreen.tsx`

**Step 1: Create Dashboard container**

Wraps the 3 tabs (Overview, Analytics, Manage):
- Header: "MEMRYBOX BUSINESS PORTAL" + "Soundwave Festival 2026"
- Tab bar: 3 tabs (Overview, Analytics, Manage) with active indicator
- Back button → navigates to `demo` hub
- Dark theme (slate-950 background, white text, colored accents)

~80 lines.

**Step 2: Verify build**

```bash
npm run build:strict
```

**Step 3: Commit**

```bash
git add mobile/src/demo/DemoDashboardScreen.tsx
git commit -m "feat: add Demo Dashboard screen with 3-tab business portal"
```

---

## Task 14: Wire Up Routing in App.tsx

**Files:**
- Modify: `mobile/src/App.tsx`

**Step 1: Add lazy imports for demo screens**

Near the other lazy imports (around line 30-38), add:

```typescript
// Demo screens - lazy loaded
const DemoScreen = lazy(() => import('./demo/DemoScreen'))
const DemoLocationUnlockScreen = lazy(() => import('./demo/DemoLocationUnlockScreen'))
const DemoQRUnlockScreen = lazy(() => import('./demo/DemoQRUnlockScreen'))
const DemoGalleryScreen = lazy(() => import('./demo/DemoGalleryScreen'))
const DemoDashboardScreen = lazy(() => import('./demo/DemoDashboardScreen'))
```

**Step 2: Add demo route parsing**

In the `parseURL` function (around line 404-466), add BEFORE the default home route:

```typescript
      // Demo routes (no auth required)
      if (path === '/demo') {
        setNavigationState({ currentScreen: 'demo', params: {} })
        return
      }
      if (path === '/demo/object') {
        setNavigationState({ currentScreen: 'demo-object', params: {} })
        return
      }
      if (path === '/demo/location') {
        setNavigationState({ currentScreen: 'demo-location', params: {} })
        return
      }
      if (path === '/demo/qr') {
        setNavigationState({ currentScreen: 'demo-qr', params: {} })
        return
      }
      if (path === '/demo/gallery') {
        setNavigationState({ currentScreen: 'demo-gallery', params: {} })
        return
      }
      if (path === '/demo/dashboard') {
        setNavigationState({ currentScreen: 'demo-dashboard', params: {} })
        return
      }
```

**Step 3: Add demo screens to renderScreen switch**

In the `renderScreen` function (around line 548-672), add before the `default` case:

```typescript
      // Demo screens
      case 'demo':
        return <DemoScreen onNavigate={handleNavigate} />
      case 'demo-object':
        return (
          <UnifiedScanScreen
            onNavigate={(screen, params) => {
              // Override navigation: on successful scan, go to demo gallery
              if (screen === 'memory-gallery') {
                // Mark object as unlocked
                import('./demo/demoData').then(m => m.addDemoUnlockedTrigger('object'))
                handleNavigate('demo-gallery')
              } else if (screen === 'home') {
                handleNavigate('demo')
              } else {
                handleNavigate(screen, params)
              }
            }}
          />
        )
      case 'demo-location':
        return <DemoLocationUnlockScreen onNavigate={handleNavigate} />
      case 'demo-qr':
        return <DemoQRUnlockScreen onNavigate={handleNavigate} />
      case 'demo-gallery':
        return <DemoGalleryScreen onNavigate={handleNavigate} />
      case 'demo-dashboard':
        return <DemoDashboardScreen onNavigate={handleNavigate} />
```

**Step 4: Handle demo URL updates in handleNavigate**

In the `handleNavigate` function (around line 522-542), add URL handling for demo screens:

```typescript
    } else if (screen.startsWith('demo')) {
      const demoPath = screen === 'demo' ? '/demo' : `/${screen.replace('demo-', 'demo/')}`
      window.history.pushState(null, '', `#${demoPath}`)
    }
```

**Step 5: Allow demo routes without authentication**

The demo routes need to work WITHOUT being logged in. In the `parseURL` function, demo routes are already parsed before auth checks. But the rendering logic (line 487-499) shows InfoScreen when not authenticated. We need to make demo screens bypass this.

IMPORTANT: Add a check before the `if (!isAuthenticated || isAuthSyncing)` block (around line 487):

```typescript
  // Demo routes bypass auth — always render demo screens
  const isDemoRoute = currentScreen.startsWith('demo') || navigationState.currentScreen.startsWith('demo')
  if (isDemoRoute) {
    // Skip auth check, render demo screens directly
  } else if (!isAuthenticated || isAuthSyncing) {
    return (
      <InfoScreen ... />
    )
  }
```

Actually, since `parseURL` runs in a useEffect and the rendering happens afterward, we need to check `navigationState.currentScreen` for demo routes. Restructure the auth gate:

```typescript
  // Demo routes bypass authentication
  const isDemoScreen = navigationState.currentScreen.startsWith('demo');

  if (!isDemoScreen && (!isAuthenticated || isAuthSyncing)) {
    return (
      <InfoScreen
        onNavigate={(screen, params) => {
          if (screen === 'intent-selection' || screen === 'trigger-type-selector' || screen === 'unified-scan' || screen === 'checkout' || screen === 'home') {
            sessionStorage.setItem('postAuthRedirect', JSON.stringify({ screen, params }))
          }
        }}
        isAuthenticated={isAuthenticated}
      />
    )
  }
```

**Step 6: Verify build**

```bash
npm run build:strict
```

Expected: PASS with 0 errors.

**Step 7: Test locally**

```bash
npm run dev
```

Visit `http://localhost:5173/#/demo` — should see Demo Hub without needing to log in.

**Step 8: Commit**

```bash
git add mobile/src/App.tsx
git commit -m "feat: wire up demo routes in App.tsx, bypass auth for demo"
```

---

## Task 15: Visual Polish & Playwright Verification

**Files:**
- No new files — polish existing demo screens

**Step 1: Start dev server**

```bash
cd /Users/marcusrein/Desktop/Projects/memrybox/mobile
npm run dev
```

**Step 2: Use Playwright to navigate through all demo screens**

Verify each screen renders correctly:
1. `#/demo` — Hub with 3 cards + dashboard link
2. `#/demo/location` — Map loads, radius slider works
3. `#/demo/qr` — QR code displays, simulate button works
4. `#/demo/gallery` — All 4 tabs render with content
5. `#/demo/dashboard` — All 3 tabs render with data

**Step 3: Fix any visual issues**

Adjust spacing, colors, animations as needed. Ensure mobile-friendly (test at 390x844).

**Step 4: Final build check**

```bash
npm run build:strict
```

**Step 5: Commit**

```bash
git add -A
git commit -m "feat: MVP demo — visual polish and verification"
```

---

## Task 16: Add Leaflet CSS

**Files:**
- Modify: `mobile/src/demo/DemoLocationUnlockScreen.tsx` (or `mobile/src/index.css`)

**Important:** Leaflet requires its CSS to be loaded for the map to render correctly. Add at the top of `DemoLocationUnlockScreen.tsx`:

```typescript
import 'leaflet/dist/leaflet.css';
```

Also fix Leaflet's broken default marker icons in Vite/Webpack by setting the icon URLs manually:

```typescript
import L from 'leaflet';

// Fix Leaflet default marker icon paths (broken in Vite builds)
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});
```

This is folded into Task 3 (Location Unlock Screen) — noting here as a reminder.

---

## Summary: Task Dependency Graph

```
Task 0: Branch + deps
  ↓
Task 1: Demo data + types
  ↓
Task 2: Demo Hub screen ───────────────────────────┐
  ↓                                                 │
Task 3: Location Unlock (+ Leaflet CSS fix)         │
Task 4: QR Unlock                                   │
  ↓                                                 │
Task 5: Media Tab                                   │
Task 6: Forum Tab           (all independent)       │
Task 7: Crypto Tab                                  │
Task 8: Live Feed Tab                               │
  ↓                                                 │
Task 9: Demo Gallery (container)                    │
  ↓                                                 │
Task 10: Dashboard Overview                         │
Task 11: Dashboard Analytics   (all independent)    │
Task 12: Dashboard Manage                           │
  ↓                                                 │
Task 13: Demo Dashboard (container)                 │
  ↓                                                 ↓
Task 14: Wire up routing in App.tsx ←───────────────┘
  ↓
Task 15: Visual polish + Playwright verification
```

**Tasks 3-4 can run in parallel.**
**Tasks 5-8 can run in parallel.**
**Tasks 10-12 can run in parallel.**

**Estimated total: 16 tasks, ~13 files created, 2 modified.**
