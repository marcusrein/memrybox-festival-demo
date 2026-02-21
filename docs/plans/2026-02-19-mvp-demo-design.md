# MVP Demo Design — 3 Trigger Types + Festival Experience

**Date:** 2026-02-19
**Author:** Marcus Rein + Claude
**Status:** Approved
**Branch:** `feature/mvp-demo`

---

## Goal

Build a live-demo-ready MVP showcasing all 3 MemryBox trigger types (Object AI, Location, QR) with a festival-themed multimedia experience. Dual perspective: attendee experience + business dashboard.

**Audience:** Partners, advisors, accelerators — live demo on Marcus's phone
**Theme:** "Soundwave 2026" music festival
**Mock depth:** Visual + interactive UI (no backend for mocked features, local state only)

---

## Architecture

### Approach: Demo Mode Branch

New `#/demo` route inside the existing app. Dedicated demo screens isolated from production code. Feature-flagged via `DEMO_MODE` constant.

### New Files

```
mobile/src/
├── demo/
│   ├── DemoScreen.tsx              # Hub: 3 trigger cards + dashboard link
│   ├── DemoGalleryScreen.tsx       # Post-unlock festival experience (4 tabs)
│   ├── DemoLocationUnlockScreen.tsx # Location-based unlock with map
│   ├── DemoQRUnlockScreen.tsx      # QR display + scan unlock
│   ├── DemoDashboardScreen.tsx     # Business portal (3 tabs)
│   ├── demoData.ts                 # All mock data: messages, metrics, content
│   └── components/
│       ├── DemoMediaTab.tsx        # Gallery grid with placeholder content
│       ├── DemoForumTab.tsx        # Chat thread with send capability
│       ├── DemoCryptoTab.tsx       # Token claim with animation
│       ├── DemoLiveFeedTab.tsx     # Ticking activity stream
│       ├── DashboardOverviewTab.tsx # KPI cards + chart
│       ├── DashboardAnalyticsTab.tsx # Funnel + breakdown
│       └── DashboardManageTab.tsx  # Trigger list + content library
```

### Routing Changes (App.tsx)

Add demo routes to existing hash-based router:
- `#/demo` → DemoScreen
- `#/demo/object` → existing UnifiedScanScreen with `demoMode=true`
- `#/demo/location` → DemoLocationUnlockScreen
- `#/demo/qr` → DemoQRUnlockScreen
- `#/demo/gallery` → DemoGalleryScreen
- `#/demo/dashboard` → DemoDashboardScreen

### Dependencies

- **Leaflet + react-leaflet** — map for location trigger (free, no API key)
- **No other new deps** — everything else uses existing libs (Framer Motion, Lucide, Tailwind)

---

## Screen Designs

### 1. Demo Hub (`DemoScreen.tsx`)

Entry point: 3 vertical cards, each for a trigger type. Toggle at top for Attendee ↔ Business view.

**Cards:**
1. **Object Recognition** — "Scan a physical object to unlock hidden content" → navigates to `#/demo/object`
2. **Location** — "Walk to a spot to unlock an experience" → navigates to `#/demo/location`
3. **QR Code** — "Scan a code to instantly unlock content" → navigates to `#/demo/qr`

Bottom link: "See the Business Dashboard →" → `#/demo/dashboard`

**Visual:** Purple/violet gradient background, glass-morphism cards, subtle animations on mount.

**State:** Tracks which triggers have been "unlocked" with checkmarks.

### 2. Object Recognition Unlock (`#/demo/object`)

Reuses existing `UnifiedScanScreen` with params:
- `demoMode: true` — skips auth checks
- `onDemoUnlock: () => navigate('#/demo/gallery')` — custom post-unlock navigation

Requires a pre-indexed demo object (Marcus needs to register one — a wristband, badge, or distinctive item).

Fallback: If no real object available, show a "demo bypass" button after 5 seconds: "Skip to experience →"

### 3. Location Unlock (`DemoLocationUnlockScreen.tsx`)

**Setup mode (first visit or tap "Set Location"):**
1. "Use My Current Location" button → browser Geolocation API
2. Drops pin on Leaflet map with OpenStreetMap tiles
3. Radius slider: 10m → 500m (default 50m)
4. "Save Demo Location" → stores in localStorage

**Unlock mode:**
1. "Check If I'm In Range" button → get current GPS
2. Haversine distance calculation (client-side, ~5 lines of math)
3. If inside radius → success animation → navigate to Demo Gallery
4. If outside → shows distance remaining: "You're 127m away. Get closer!"
5. Map shows both target zone (red circle) and user position (blue dot)

**localStorage schema:**
```json
{
  "demoLocation": {
    "lat": 33.7756,
    "lng": -84.2963,
    "radius": 50,
    "setAt": "2026-02-19T10:00:00Z"
  }
}
```

### 4. QR Code Unlock (`DemoQRUnlockScreen.tsx`)

Two sections:

**Top: QR Display**
- Renders a QR code containing `memrybox-demo://soundwave-2026`
- "Print this or show on another screen" instruction
- Uses existing QR generation (or `qrcode` npm package)

**Bottom: QR Scanner**
- "Scan the QR Code" button → opens camera
- Uses existing jsQR detection
- On detect → validates it matches `memrybox-demo://` prefix
- Success → unlock animation → Demo Gallery

**Self-scan shortcut:** "Tap to simulate scan" button for when you can't point your phone at itself.

### 5. Demo Gallery — Attendee Experience (`DemoGalleryScreen.tsx`)

Post-unlock screen. Festival themed. 4 tabs at top.

**Header:**
- "SOUNDWAVE 2026" with music note icon
- "Your festival. Your memories."
- Shows which trigger unlocked this (icon badge)

#### Tab 1: Media

Grid of 6-9 cards:
- 3 "photos" — colorful gradient cards with festival scene titles ("Main Stage Sunset", "Backstage Pass", "Crowd Shot")
- 2 "videos" — cards with play button overlay ("Headliner Set Highlights", "DJ Backstage Interview")
- 1 "audio" — waveform visualization card ("Voice Note from DJ")
- 1 "text" — note card ("Festival Schedule & Tips")

Tap any card → modal with larger view, title, description, and mock metadata (uploaded by, timestamp).

No real media files — all rendered as styled placeholder cards with gradients + icons.

#### Tab 2: Forum

Chat-style vertical thread. Pre-populated messages in `demoData.ts`:

```typescript
const DEMO_MESSAGES = [
  { user: "Sarah M.", avatar: "SM", text: "OMG that headliner set!! 🔥", time: "2 min ago" },
  { user: "Marcus R.", avatar: "MR", text: "The light show was insane", time: "5 min ago" },
  { user: "Alex K.", avatar: "AK", text: "Anyone grab the setlist?", time: "12 min ago" },
  { user: "Jordan T.", avatar: "JT", text: "VIP area was worth it 💯", time: "18 min ago" },
  { user: "Sam L.", avatar: "SL", text: "That surprise guest though... no spoilers!", time: "25 min ago" },
]
```

Text input at bottom. Type + send → message appears at top of list with "Just now" timestamp. Component state only, no persistence.

#### Tab 3: Crypto

Full-screen collectible card with holographic CSS effect:
- Gradient border animation (rainbow shimmer)
- "SOUNDWAVE 2026 · VIP Commemorative Token"
- "#0042 of 500"
- Edition info + rarity

Below card:
- Status: "Available to Claim" (pulsing green)
- [Claim Token] button
- On tap → confetti animation (CSS particles) → status changes to "Claimed ✅" → button becomes "View in Wallet"
- Recent claims list ticking in every few seconds (fake activity)

#### Tab 4: Live Feed

Activity stream with items appearing on a timer:

```typescript
const DEMO_FEED = [
  { icon: "📸", text: "Sarah scanned her wristband", time: 0 },
  { icon: "💬", text: "New message in Festival Chat", time: 3000 },
  { icon: "🎁", text: "Alex claimed token #0041", time: 6000 },
  { icon: "🎬", text: "DJ posted backstage video", time: 9000 },
  { icon: "📍", text: "12 people unlocked VIP Lounge", time: 12000 },
]
```

- Items appear one at a time with slide-in animation
- Counter at top: "🟢 LIVE · 247 connected" (number slowly increments)
- After all items shown, loops with new random variations

### 6. Business Dashboard (`DemoDashboardScreen.tsx`)

Organizer perspective. 3 tabs.

#### Tab 1: Overview

6 KPI cards in 2x3 grid — numbers animate (count up) on load:
- Scans Today: 2,847
- Active Users: 892
- Unlock Rate: 94%
- Forum Posts: 431
- Photos Shared: 1.2K
- Tokens Claimed: 67

Below: SVG line chart showing scan activity over 24h. Simple hand-drawn path, no charting library.

"Top Scanned Objects" list:
1. Main Stage Wristband — 1,204 scans
2. VIP Lanyard — 892 scans
3. Merch Booth Token — 431 scans

#### Tab 2: Analytics

**Trigger Type Breakdown** — horizontal bars with percentages:
- Object: 68% (purple bar)
- Location: 22% (blue bar)
- QR Code: 10% (green bar)

**Engagement Funnel** — stacked horizontal bars:
- Scanned → Unlocked → Viewed Media → Shared → Forum Post
- Shows drop-off at each stage

**Top Content** — ranked list with view/play counts

**Metrics:** Avg Session 4m 12s, Return Rate 34%

#### Tab 3: Manage

**Active Triggers** — 3 cards (matching the demo triggers):
- Main Stage Wristband (Object AI · INDEXED ✅ · 1,204 scans · 94% match)
- VIP Lounge Entrance (Location · 25m radius · 892 unlocks · Active ✅)
- Merch Booth QR (QR Code · Active ✅ · 431 scans)

Each has [Edit] and [Pause] buttons (show toast on tap, don't actually do anything).

**Content Library** summary: 12 photos · 3 videos · 2 audio · 847 MB / 3 GB

[+ Add New Trigger] button → shows a "Coming soon" toast.

---

## Demo Flow Script

### The Pitch Sequence

1. **Open `#/demo`** — "Let me show you what MemryBox does for festivals"
2. **Object Recognition** — Hold up wristband → scan → unlock → "Your attendees scan their wristband and get THIS" → show gallery
3. **Back to hub** — "But what if they're walking around the venue?"
4. **Location** — "We set a geo-fence around the VIP lounge" → walk in range → unlock → same gallery
5. **Back to hub** — "And for merch booths, we have QR"
6. **QR Code** — Scan → instant unlock
7. **Show gallery tabs** — Media, Forum, Crypto, Live Feed — "This is all tied to ONE physical experience"
8. **Flip to Dashboard** — "Now here's what YOU see as the organizer" → metrics, analytics, management
9. **Close** — "Object recognition is our moat. No stickers, no hardware. Just AI."

---

## Technical Notes

### No Backend Changes

Everything runs client-side. Demo data lives in `demoData.ts`. No new API endpoints.

Exception: Object Recognition still uses the real backend API for detection — this is a FEATURE (proves the tech works).

### Leaflet Map

```bash
npm install leaflet react-leaflet @types/leaflet
```

Lightweight (~40KB gzipped). Free tiles from OpenStreetMap. No API key needed.

### QR Code Generation

```bash
npm install qrcode.react
```

Or use existing QR infrastructure if available.

### Animations

Use Framer Motion (already in deps) for:
- Card entrance animations
- Tab transitions
- Confetti on token claim
- Counter tick-up on dashboard
- Live feed item slide-in

### State Management

All demo state lives in component state or localStorage. No Zustand store changes.

```typescript
// localStorage keys
"demo-unlocked-triggers" → ["object", "location", "qr"]
"demo-location" → { lat, lng, radius, setAt }
"demo-token-claimed" → boolean
```

### Build Safety

- All demo code in `mobile/src/demo/` — cleanly separable
- No modifications to existing production screens (except App.tsx routing)
- `npm run build:strict` must still pass
- Demo route can be disabled by removing routes from App.tsx

---

## Open Questions for Marcus

- [ ] What physical object will you use for the Object AI demo? (Wristband? Badge? Something you can bring to meetings?)
- [ ] Do you already have a demo object registered/indexed in the system?
- [ ] Color scheme: stick with existing violet/purple or go festival-specific (neon, dark mode)?
