// Demo data for MVP festival experience
// All data is static — no backend calls needed

export interface DemoMediaItem {
  id: string;
  title: string;
  type: 'photo' | 'video' | 'audio' | 'text';
  description: string;
  uploadedBy: string;
  timestamp: string;
  gradient: string;
  icon: string;
}

export interface DemoMessage {
  id: string;
  user: string;
  avatar: string;
  text: string;
  time: string;
}

export interface DemoFeedItem {
  id: string;
  icon: string;
  text: string;
  delayMs: number;
}

export interface DemoKPI {
  label: string;
  value: number;
  suffix?: string;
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
  const R = 6371000;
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
  localStorage.removeItem('demo-viewfinder-ref');
  localStorage.removeItem('demo-xp-progress');
}

// ─── XP & TIER SYSTEM ───

export interface Reward {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocksAt?: string; // ISO date for future rewards
  type: 'instant' | 'delayed';
}

export interface Gate {
  id: string;
  type: 'location-time' | 'shake' | 'melody' | 'qr' | 'object';
  title: string;
  description: string;
  config: Record<string, unknown>;
}

export interface Experience {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  icon: string;
  location?: {
    lat: number;
    lng: number;
    name: string;
  };
  timeWindow?: {
    start: string; // "20:00"
    end: string;   // "23:00"
  };
  gates: Gate[];
  rewards: Reward[];
  status: 'locked' | 'available' | 'in-progress' | 'completed';
  unlocksAtTier?: string; // e.g., 'Silver', 'Gold' - for locked experiences
}

export interface Tier {
  id: string;
  name: string;
  icon: string;
  xpRequired: number;
  rewards: Reward[];
}

export const TIERS: Tier[] = [
  {
    id: 'bronze',
    name: 'Bronze',
    icon: '🥉',
    xpRequired: 100,
    rewards: [
      { id: 'badge', title: 'Digital Festival Badge', description: 'Show off your TML experience', icon: '🎖️', type: 'instant' },
    ],
  },
  {
    id: 'silver',
    name: 'Silver',
    icon: '🥈',
    xpRequired: 500,
    rewards: [
      { id: 'merch', title: 'Exclusive Merch Access', description: 'Unlock the secret merch store', icon: '👕', type: 'instant' },
    ],
  },
  {
    id: 'gold',
    name: 'Gold',
    icon: '🥇',
    xpRequired: 1500,
    rewards: [
      { id: 'meetgreet', title: 'Meet & Greet Raffle', description: 'Enter to meet your favorite DJ', icon: '🎫', type: 'instant' },
      { id: 'vinyl', title: 'Limited Edition Vinyl', description: 'Shipped 3 months after festival', icon: '📦', type: 'delayed', unlocksAt: '2026-10-24' },
    ],
  },
  {
    id: 'legend',
    name: 'Legend',
    icon: '💎',
    xpRequired: 3000,
    rewards: [
      { id: 'vip2027', title: 'VIP 2027 Early Access', description: 'First access to next year tickets', icon: '🎟️', type: 'delayed', unlocksAt: '2027-01-15' },
      { id: 'community', title: 'Lifetime VIP Community', description: 'Exclusive events & calls forever', icon: '👑', type: 'delayed', unlocksAt: '2027-02-01' },
    ],
  },
];

export const EXPERIENCES: Experience[] = [
  // ─── COMPLETED (5) ───
  { id: 'welcome-gate', title: 'Welcome to Tomorrow', description: 'Check in at the festival entrance', xpReward: 50, icon: '🚪', location: { lat: 51.0875, lng: 4.3850, name: 'Main Entrance' }, gates: [{ id: 'location', type: 'location-time', title: 'Arrive', description: 'Check in at the entrance', config: { radius: 50 } }], rewards: [{ id: 'welcome-pack', title: 'Digital Welcome Pack', description: 'Festival map & schedule', icon: '🗺️', type: 'instant' }], status: 'completed' },
  { id: 'first-dance', title: 'First Dance', description: 'Get moving at any stage', xpReward: 75, icon: '💃', location: { lat: 51.0890, lng: 4.3820, name: 'Any Stage' }, gates: [{ id: 'shake', type: 'shake', title: 'Dance!', description: 'Move to the music', config: { threshold: 10, duration: 2000 } }], rewards: [{ id: 'dance-badge', title: 'First Dance Badge', description: 'You\'ve got moves!', icon: '🕺', type: 'instant' }], status: 'completed' },
  { id: 'hydration-station', title: 'Stay Hydrated', description: 'Find a water station', xpReward: 25, icon: '💧', location: { lat: 51.0888, lng: 4.3825, name: 'Water Station' }, gates: [{ id: 'location', type: 'location-time', title: 'Hydrate', description: 'Visit any water station', config: { radius: 30 } }], rewards: [{ id: 'hydration-badge', title: 'Hydration Hero', description: 'Stay refreshed!', icon: '💦', type: 'instant' }], status: 'completed' },
  { id: 'festival-friend', title: 'Festival Friend', description: 'Meet someone new', xpReward: 50, icon: '🤝', location: { lat: 51.0892, lng: 4.3815, name: 'Anywhere' }, gates: [{ id: 'shake', type: 'shake', title: 'High Five', description: 'Shake to connect', config: { threshold: 8, duration: 1000 } }], rewards: [{ id: 'social-badge', title: 'Social Butterfly', description: 'Making friends!', icon: '🦋', type: 'instant' }], status: 'completed' },
  { id: 'photo-op', title: 'Picture Perfect', description: 'Find the iconic photo spot', xpReward: 60, icon: '📷', location: { lat: 51.0897, lng: 4.3830, name: 'Photo Wall' }, gates: [{ id: 'location', type: 'location-time', title: 'Strike a Pose', description: 'Find the photo wall', config: { radius: 20 } }], rewards: [{ id: 'photo-frame', title: 'Digital Frame', description: 'TML-themed frame for your pics', icon: '🖼️', type: 'instant' }], status: 'completed' },
  
  // ─── AVAILABLE (22) ───
  { id: 'mainstage-moment', title: 'Mainstage Moment', description: 'Capture the energy of the legendary Mainstage', xpReward: 150, icon: '🎪', location: { lat: 51.0899, lng: 4.3817, name: 'Mainstage' }, timeWindow: { start: '20:00', end: '23:00' }, gates: [{ id: 'location-time', type: 'location-time', title: 'Be at Mainstage', description: 'Get within 100m between 8-11pm', config: { radius: 100 } }, { id: 'shake', type: 'shake', title: 'Feel the Bass', description: 'Shake to the beat!', config: { threshold: 15, duration: 3000 } }, { id: 'melody', type: 'melody', title: 'Sing the Anthem', description: 'Hum the TML anthem', config: { melodyId: 'tml-anthem' } }], rewards: [{ id: 'backstage-photo', title: 'Backstage Photo Pack', description: 'Exclusive BTS photos', icon: '📸', type: 'instant' }, { id: 'dj-shoutout', title: 'DJ Shoutout Raffle', description: 'Win a personal video', icon: '🎤', type: 'instant' }], status: 'available' },
  { id: 'food-village', title: 'Taste of Tomorrow', description: 'Explore the culinary delights', xpReward: 100, icon: '🍔', location: { lat: 51.0882, lng: 4.3835, name: 'Food Village' }, gates: [{ id: 'location', type: 'location-time', title: 'Find Food Village', description: 'Discover the food area', config: { radius: 60 } }], rewards: [{ id: 'food-discount', title: '20% Food Voucher', description: 'Valid at any food stand', icon: '🎟️', type: 'instant' }], status: 'available' },
  { id: 'freedom-sunrise', title: 'Freedom Sunrise', description: 'Experience the magical sunrise set', xpReward: 200, icon: '🌅', location: { lat: 51.0912, lng: 4.3801, name: 'Freedom Stage' }, timeWindow: { start: '05:00', end: '07:00' }, gates: [{ id: 'location-time', type: 'location-time', title: 'Catch the Sunrise', description: 'Be at Freedom Stage at dawn', config: { radius: 80 } }, { id: 'shake', type: 'shake', title: 'Morning Energy', description: 'Show you\'re awake!', config: { threshold: 12, duration: 2000 } }], rewards: [{ id: 'sunrise-nft', title: 'Sunrise Moment NFT', description: 'Commemorative collectible', icon: '🖼️', type: 'instant' }], status: 'available' },
  { id: 'core-techno', title: 'CORE Underground', description: 'Feel the raw energy of techno', xpReward: 175, icon: '🖤', location: { lat: 51.0905, lng: 4.3788, name: 'CORE Stage' }, timeWindow: { start: '00:00', end: '04:00' }, gates: [{ id: 'location-time', type: 'location-time', title: 'Enter the CORE', description: 'Find the underground stage', config: { radius: 50 } }, { id: 'shake', type: 'shake', title: 'Techno Heartbeat', description: 'Move to the 4/4 beat', config: { threshold: 18, duration: 4000 } }], rewards: [{ id: 'core-pass', title: 'CORE Insider Pass', description: 'Future CORE events access', icon: '🎫', type: 'instant' }], status: 'available' },
  { id: 'melody-garden', title: 'Melody Garden', description: 'Discover the acoustic stage', xpReward: 80, icon: '🌸', location: { lat: 51.0878, lng: 4.3810, name: 'Garden Stage' }, gates: [{ id: 'location', type: 'location-time', title: 'Find the Garden', description: 'Locate the hidden garden', config: { radius: 40 } }], rewards: [{ id: 'garden-badge', title: 'Garden Explorer', description: 'Found the secret garden', icon: '🌺', type: 'instant' }], status: 'available' },
  { id: 'bass-drop', title: 'Bass Drop Challenge', description: 'Survive the heaviest drop', xpReward: 125, icon: '💥', location: { lat: 51.0901, lng: 4.3822, name: 'Bass Stage' }, gates: [{ id: 'shake', type: 'shake', title: 'Feel the Drop', description: 'Shake through the bass drop', config: { threshold: 20, duration: 5000 } }], rewards: [{ id: 'bass-warrior', title: 'Bass Warrior Badge', description: 'Survived the drop!', icon: '⚡', type: 'instant' }], status: 'available' },
  { id: 'sunset-chill', title: 'Sunset Session', description: 'Catch the golden hour vibes', xpReward: 90, icon: '🌇', location: { lat: 51.0910, lng: 4.3815, name: 'Chill Zone' }, timeWindow: { start: '18:00', end: '20:00' }, gates: [{ id: 'location-time', type: 'location-time', title: 'Golden Hour', description: 'Be at the chill zone at sunset', config: { radius: 50 } }], rewards: [{ id: 'sunset-filter', title: 'Sunset Photo Filter', description: 'Exclusive camera filter', icon: '🌅', type: 'instant' }], status: 'available' },
  { id: 'merch-hunt', title: 'Merch Hunter', description: 'Find the pop-up merch booth', xpReward: 75, icon: '👕', location: { lat: 51.0885, lng: 4.3842, name: 'Merch Booth' }, gates: [{ id: 'location', type: 'location-time', title: 'Find the Merch', description: 'Locate the exclusive booth', config: { radius: 25 } }], rewards: [{ id: 'merch-discount', title: '15% Merch Discount', description: 'Valid on any item', icon: '🏷️', type: 'instant' }], status: 'available' },
  { id: 'art-installation', title: 'Art Explorer', description: 'Discover all art installations', xpReward: 110, icon: '🎨', location: { lat: 51.0893, lng: 4.3805, name: 'Art Zone' }, gates: [{ id: 'location', type: 'location-time', title: 'Find the Art', description: 'Explore the installations', config: { radius: 60 } }], rewards: [{ id: 'art-guide', title: 'Digital Art Guide', description: 'Artist interviews & stories', icon: '📖', type: 'instant' }], status: 'available' },
  { id: 'crowd-surf', title: 'Crowd Energy', description: 'Be part of the crowd wave', xpReward: 100, icon: '🌊', location: { lat: 51.0899, lng: 4.3817, name: 'Mainstage' }, gates: [{ id: 'shake', type: 'shake', title: 'Ride the Wave', description: 'Move with the crowd', config: { threshold: 15, duration: 3000 } }], rewards: [{ id: 'crowd-badge', title: 'Crowd Surfer', description: 'One with the crowd', icon: '🏄', type: 'instant' }], status: 'available' },
  { id: 'night-owl', title: 'Night Owl', description: 'Still going after 3am', xpReward: 150, icon: '🦉', timeWindow: { start: '03:00', end: '05:00' }, gates: [{ id: 'shake', type: 'shake', title: 'Still Dancing', description: 'Prove you\'re awake!', config: { threshold: 10, duration: 2000 } }], rewards: [{ id: 'owl-badge', title: 'Night Owl Status', description: 'True festival warrior', icon: '🌙', type: 'instant' }], status: 'available' },
  { id: 'anthem-master', title: 'Anthem Master', description: 'Know every TML anthem', xpReward: 130, icon: '🎵', gates: [{ id: 'melody', type: 'melody', title: 'Sing Along', description: 'Hum the classic anthems', config: { melodyId: 'anthems' } }], rewards: [{ id: 'anthem-playlist', title: 'Official Playlist', description: 'Curated by TML DJs', icon: '🎧', type: 'instant' }], status: 'available' },
  { id: 'fireworks-show', title: 'Fireworks Finale', description: 'Witness the closing fireworks', xpReward: 175, icon: '🎆', location: { lat: 51.0899, lng: 4.3817, name: 'Mainstage' }, timeWindow: { start: '23:30', end: '00:00' }, gates: [{ id: 'location-time', type: 'location-time', title: 'Front Row', description: 'Be at Mainstage for fireworks', config: { radius: 100 } }], rewards: [{ id: 'fireworks-video', title: 'HD Fireworks Video', description: 'Professional recording', icon: '🎥', type: 'instant' }], status: 'available' },
  { id: 'wellness-break', title: 'Wellness Warrior', description: 'Take a mindful break', xpReward: 60, icon: '🧘', location: { lat: 51.0870, lng: 4.3800, name: 'Wellness Area' }, gates: [{ id: 'location', type: 'location-time', title: 'Find Peace', description: 'Visit the wellness zone', config: { radius: 30 } }], rewards: [{ id: 'wellness-tips', title: 'Festival Wellness Guide', description: 'Stay healthy tips', icon: '💚', type: 'instant' }], status: 'available' },
  { id: 'silent-disco', title: 'Silent Disco', description: 'Dance in silence', xpReward: 95, icon: '🎧', location: { lat: 51.0908, lng: 4.3795, name: 'Silent Disco' }, timeWindow: { start: '22:00', end: '02:00' }, gates: [{ id: 'location-time', type: 'location-time', title: 'Join the Silence', description: 'Find the silent disco', config: { radius: 30 } }, { id: 'shake', type: 'shake', title: 'Silent Moves', description: 'Dance without sound', config: { threshold: 12, duration: 3000 } }], rewards: [{ id: 'headphone-discount', title: 'Headphone Rental Free', description: 'Next silent disco free', icon: '🎁', type: 'instant' }], status: 'available' },
  { id: 'confetti-moment', title: 'Confetti Shower', description: 'Be under the confetti drop', xpReward: 85, icon: '🎊', location: { lat: 51.0899, lng: 4.3817, name: 'Mainstage' }, gates: [{ id: 'location', type: 'location-time', title: 'Confetti Zone', description: 'Stand where it falls', config: { radius: 50 } }], rewards: [{ id: 'confetti-badge', title: 'Confetti Catcher', description: 'Covered in magic!', icon: '✨', type: 'instant' }], status: 'available' },
  { id: 'dj-meet', title: 'DJ Encounter', description: 'Spot a DJ in the crowd', xpReward: 200, icon: '🎛️', gates: [{ id: 'location', type: 'location-time', title: 'Lucky Encounter', description: 'Be at the right place', config: { radius: 20 } }], rewards: [{ id: 'dj-selfie', title: 'DJ Selfie Spot', description: 'Photo op location', icon: '🤳', type: 'instant' }], status: 'available' },
  { id: 'flags-united', title: 'Flags United', description: 'Find your country\'s flag', xpReward: 70, icon: '🏳️', location: { lat: 51.0895, lng: 4.3825, name: 'Flag Zone' }, gates: [{ id: 'location', type: 'location-time', title: 'Find Your Flag', description: 'Locate your nation', config: { radius: 40 } }], rewards: [{ id: 'flag-badge', title: 'Global Citizen', description: 'Part of TML nation', icon: '🌍', type: 'instant' }], status: 'available' },
  { id: 'balloon-drop', title: 'Balloon Paradise', description: 'Catch the balloon drop', xpReward: 65, icon: '🎈', location: { lat: 51.0902, lng: 4.3812, name: 'Atmosphere Stage' }, gates: [{ id: 'location', type: 'location-time', title: 'Balloon Zone', description: 'Be under the drop', config: { radius: 40 } }], rewards: [{ id: 'balloon-badge', title: 'Balloon Hunter', description: 'Caught the magic!', icon: '🎈', type: 'instant' }], status: 'available' },
  { id: 'laser-maze', title: 'Laser Labyrinth', description: 'Navigate the laser show', xpReward: 115, icon: '🔦', location: { lat: 51.0905, lng: 4.3788, name: 'CORE Stage' }, timeWindow: { start: '22:00', end: '04:00' }, gates: [{ id: 'location-time', type: 'location-time', title: 'Enter the Lasers', description: 'Experience the light show', config: { radius: 60 } }], rewards: [{ id: 'laser-badge', title: 'Laser Legend', description: 'Survived the maze', icon: '💫', type: 'instant' }], status: 'available' },
  { id: 'vip-peek', title: 'VIP Glimpse', description: 'Get close to the VIP area', xpReward: 55, icon: '👀', location: { lat: 51.0895, lng: 4.3840, name: 'Near VIP' }, gates: [{ id: 'location', type: 'location-time', title: 'Peek Inside', description: 'Get close to VIP', config: { radius: 50 } }], rewards: [{ id: 'vip-preview', title: 'VIP Preview', description: 'See what awaits', icon: '🔮', type: 'instant' }], status: 'available' },
  { id: 'closing-ceremony', title: 'Closing Ceremony', description: 'Be there for the final moment', xpReward: 250, icon: '🙏', location: { lat: 51.0899, lng: 4.3817, name: 'Mainstage' }, timeWindow: { start: '00:00', end: '01:00' }, gates: [{ id: 'location-time', type: 'location-time', title: 'Final Moment', description: 'Witness the closing', config: { radius: 100 } }, { id: 'melody', type: 'melody', title: 'One Last Song', description: 'Sing the finale', config: { melodyId: 'finale' } }], rewards: [{ id: 'closing-nft', title: 'Closing Ceremony NFT', description: 'Rare commemorative token', icon: '💎', type: 'instant' }], status: 'available' },
  
  // ─── LOCKED (8) ───
  { id: 'secret-booth', title: 'Secret DJ Booth', description: 'Find the hidden stage', xpReward: 300, icon: '🔮', location: { lat: 51.0885, lng: 4.3795, name: '???' }, gates: [{ id: 'location', type: 'location-time', title: 'Find the Secret', description: 'Discover the hidden location', config: { radius: 30, hideLocation: true } }, { id: 'melody', type: 'melody', title: 'Know the Code', description: 'Hum the secret melody', config: { melodyId: 'secret-hint' } }], rewards: [{ id: 'secret-access', title: 'Secret Society Access', description: 'Permanent TML secrets', icon: '🗝️', type: 'instant' }], status: 'locked', unlocksAtTier: 'Gold' },
  { id: 'vip-lounge', title: 'VIP Experience', description: 'Exclusive access to VIP lounge', xpReward: 250, icon: '👑', location: { lat: 51.0895, lng: 4.3840, name: 'VIP Lounge' }, gates: [{ id: 'location', type: 'location-time', title: 'Enter VIP', description: 'Check in at VIP entrance', config: { radius: 30 } }], rewards: [{ id: 'vip-photo', title: 'VIP Photo Session', description: 'Professional lounge photos', icon: '📷', type: 'instant' }, { id: 'champagne', title: 'Champagne Toast', description: 'Complimentary bottle', icon: '🍾', type: 'instant' }], status: 'locked', unlocksAtTier: 'Silver' },
  { id: 'backstage-tour', title: 'Backstage Tour', description: 'Go behind the scenes', xpReward: 400, icon: '🎬', gates: [{ id: 'location', type: 'location-time', title: 'Backstage Access', description: 'Enter the backstage area', config: { radius: 20 } }], rewards: [{ id: 'backstage-badge', title: 'Backstage Legend', description: 'Seen it all', icon: '⭐', type: 'instant' }], status: 'locked', unlocksAtTier: 'Gold' },
  { id: 'founder-meet', title: 'Meet the Founders', description: 'Meet the TML creators', xpReward: 500, icon: '🤴', gates: [{ id: 'location', type: 'location-time', title: 'Exclusive Meet', description: 'Private meeting room', config: { radius: 15 } }], rewards: [{ id: 'founder-badge', title: 'Founder\'s Circle', description: 'Inner circle access', icon: '💫', type: 'instant' }], status: 'locked', unlocksAtTier: 'Legend' },
  { id: 'helicopter-view', title: 'Helicopter View', description: 'See TML from above', xpReward: 350, icon: '🚁', gates: [{ id: 'location', type: 'location-time', title: 'Take Flight', description: 'Helicopter pad access', config: { radius: 50 } }], rewards: [{ id: 'aerial-video', title: 'Aerial Video', description: 'Personal drone footage', icon: '🎥', type: 'instant' }], status: 'locked', unlocksAtTier: 'Gold' },
  { id: 'dj-booth-visit', title: 'DJ Booth Visit', description: 'Stand in the DJ booth', xpReward: 450, icon: '🎚️', gates: [{ id: 'location', type: 'location-time', title: 'The Booth', description: 'Enter the holy ground', config: { radius: 10 } }], rewards: [{ id: 'booth-photo', title: 'Booth Photo', description: 'Photo from the booth', icon: '📸', type: 'instant' }], status: 'locked', unlocksAtTier: 'Legend' },
  { id: 'private-set', title: 'Private Set', description: 'Exclusive private performance', xpReward: 600, icon: '🎹', gates: [{ id: 'location', type: 'location-time', title: 'Private Show', description: 'Secret location reveal', config: { radius: 20 } }], rewards: [{ id: 'private-recording', title: 'Private Set Recording', description: 'Exclusive audio file', icon: '💿', type: 'instant' }], status: 'locked', unlocksAtTier: 'Legend' },
  { id: 'next-year-preview', title: '2027 Preview', description: 'Sneak peek at next year', xpReward: 350, icon: '🔜', gates: [{ id: 'location', type: 'location-time', title: 'Future Zone', description: 'Preview area access', config: { radius: 25 } }], rewards: [{ id: 'early-access', title: '2027 Early Access', description: 'First ticket access', icon: '🎟️', type: 'delayed', unlocksAt: '2027-01-15' }], status: 'locked', unlocksAtTier: 'Silver' },
];

// User XP progress
export interface XPProgress {
  xp: number;
  completedExperiences: string[];
  currentExperience?: string;
  currentGateIndex: number;
  unlockedRewards: string[];
}

const XP_STORAGE_KEY = 'demo-xp-progress';

export function getXPProgress(): XPProgress {
  const saved = localStorage.getItem(XP_STORAGE_KEY);
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch {
      // fall through
    }
  }
  return {
    xp: 260, // Completed: welcome-gate(50) + first-dance(75) + hydration(25) + friend(50) + photo(60)
    completedExperiences: ['welcome-gate', 'first-dance', 'hydration-station', 'festival-friend', 'photo-op'],
    currentGateIndex: 0,
    unlockedRewards: ['welcome-pack', 'dance-badge', 'hydration-badge', 'social-badge', 'photo-frame'],
  };
}

export function saveXPProgress(progress: XPProgress): void {
  localStorage.setItem(XP_STORAGE_KEY, JSON.stringify(progress));
}

export function getCurrentTier(xp: number): Tier | null {
  const sorted = [...TIERS].sort((a, b) => b.xpRequired - a.xpRequired);
  return sorted.find(t => xp >= t.xpRequired) || null;
}

export function getNextTier(xp: number): Tier | null {
  const sorted = [...TIERS].sort((a, b) => a.xpRequired - b.xpRequired);
  return sorted.find(t => xp < t.xpRequired) || null;
}
