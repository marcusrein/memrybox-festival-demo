# MemryBox — Slide Deck Outline

> 15-slide deck for first meetings with partners, advisors, and accelerators
> Use this as a script to build in Google Slides, Keynote, or Pitch

---

## Deck Design Notes

**Visual identity:**
- Primary color: Deep violet (#7C3AED) — matches current app branding
- Accent: Warm orange (#F97316) — energy, festival vibes
- Background: Clean white or very light lavender (#F8F6FF)
- Typography: Modern sans-serif (Inter, Plus Jakarta Sans, or similar)
- Photography: Festival crowds, wristbands, people on phones, concert moments

**Tone:** Confident but honest. This is a technical founder with a live product, not a pitch-deck-first startup.

---

## Slide 1: Title

### MemryBox
**AI-Powered Digital Experiences for Physical Objects**

**Visual direction:**
- Large MemryBox logo (centered)
- Tagline below
- Bottom: Marcus Rein, Founder · memrybox.co · February 2026
- Background: Subtle gradient or a single hero image (festival crowd, blurred)

**Speaker notes:**
"MemryBox is a platform that turns any physical object into an interactive digital experience — using AI object recognition. No QR codes, no NFC chips, no stickers. Just point your phone at the object and unlock."

---

## Slide 2: The Moment

### "What if your festival wristband could show you every memory from the weekend?"

**Visual direction:**
- Full-bleed photo: Close-up of a festival wristband on someone's wrist, phone in other hand
- Single sentence as overlay text, large font
- No bullet points — this is an emotional hook

**Speaker notes:**
"Imagine you're at a music festival. You get a wristband. Three days of incredible experiences. Then you go home and that wristband sits in a drawer. What if you could point your phone at that wristband — months later — and relive the entire weekend? The videos, the setlist, a personal message from the headliner, your friends' photos. That's what MemryBox does."

---

## Slide 3: The Problem

### Experiences End. Objects Remain. Stories Are Lost.

**Visual direction:**
- Three-column layout with icons:
  - Column 1: "Billions spent creating moments" (festival stage icon)
  - Column 2: "Zero digital content attached to souvenirs" (wristband icon with X)
  - Column 3: "Current solutions require hardware" (QR sticker, NFC chip icons)
- Bottom callout: "QR codes are ugly and ignored. NFC chips cost $0.15–$1+ each. AR requires visual markers."

**Speaker notes:**
"The experiential economy is $128 billion. Festivals, theme parks, brand activations — they all create powerful moments. But when the event ends, the digital connection dies. Attendees leave with physical souvenirs that carry zero digital content.

The existing solutions — QR codes, NFC chips, AR markers — all require modifying the physical object. Sticking a QR code on a wristband is ugly and attendees ignore it. Embedding NFC costs money per unit and adds supply chain complexity. We asked: what if the object itself could be the trigger?"

---

## Slide 4: The Solution

### Three Triggers. One Platform. Zero Hardware.

**Visual direction:**
- Three cards side by side:
  - Card 1: **Object AI** (camera icon) — "Point your phone at any object. AI recognizes it." — Badge: "LIVE"
  - Card 2: **Location** (map pin icon) — "GPS/geofence triggers tied to places." — Badge: "ROADMAP"
  - Card 3: **QR Code** (QR icon) — "Traditional scanning for fallback." — Badge: "LIVE"
- Below: "All three trigger types → same multimedia content → same permission system"

**Speaker notes:**
"MemryBox supports three trigger types — and the magic one is Object AI. You photograph an object from five angles, our AI learns what it looks like, and then anyone can point their phone camera at it to unlock digital content. Photos, videos, audio messages, text notes — all encrypted, all shareable.

Location triggers are on the roadmap for Q3. QR is live today as a fallback. The point is: the platform handles the content, permissions, and analytics regardless of how the object is triggered."

---

## Slide 5: How It Works

### Four Steps. Thirty Minutes. Infinite Memories.

**Visual direction:**
- Horizontal flow diagram with 4 steps:
  1. **Capture** — Icon: camera with "5" badge — "Take 5 photos from different angles"
  2. **Train** — Icon: brain/AI chip — "AI learns the object (~30 min)"
  3. **Attach** — Icon: film strip + music note — "Upload photos, videos, audio, notes"
  4. **Scan** — Icon: phone + sparkles — "Anyone points their phone → content unlocked"
- Arrow connecting each step
- Small text below: "Content is encrypted. Access requires physical scanning. 24-hour unlock windows."

**Speaker notes:**
"Here's how it works in practice. Step one: you photograph the object from five angles — we guide you through top, front, side, back, and angled views. Step two: Google Vision API trains an AI model to recognize that specific object. This takes about 30 minutes. Step three: you attach content — photos, videos, audio recordings, text notes. Everything is encrypted. Step four: anyone with access points their phone camera at the object, the AI recognizes it, and the content unlocks for 24 hours.

For a festival, step one and two happen before the event. The wristband design is registered in bulk. Step three is where sponsors and artists upload their content. Step four happens when 50,000 attendees scan their wristbands."

---

## Slide 6: Live Product

### "This is not a prototype. This is live."

**Visual direction:**
- 3–4 actual screenshots from memrybox.co arranged in a phone-mockup layout:
  - Screenshot 1: Home dashboard showing MemryBox cards
  - Screenshot 2: Memory gallery with photos and videos
  - Screenshot 3: Object photo capture (guided 5-angle flow)
  - Screenshot 4: Share modal with role selection
- Bold text: "Production app at memrybox.co"
- Small stats bar: "TypeScript strict mode · 0 build errors · 92% production readiness · JWT auth · Encrypted storage"

**Speaker notes:**
"This is not a Figma mockup or a demo video. This is a production application at memrybox.co that you can use right now. Built with React, TypeScript in strict mode — zero build errors. Express.js backend on Railway, PostgreSQL database, Google Cloud Vision API for object recognition, encrypted file storage.

I built the entire thing myself. It's been through a security audit — 9/10 on backend security. JWT authentication, rate limiting, helmet security headers, encrypted uploads, signed download URLs. This isn't a weekend hackathon project. This is a real product."

---

## Slide 7: Use Cases

### From Festivals to Retail. Objects Everywhere.

**Visual direction:**
- 2x2 grid with large icons and photos:
  - **Festivals** (top-left): Wristband photo. "Scan your wristband → relive the weekend"
  - **Theme Parks** (top-right): Souvenir photo. "Scan your souvenir → see your ride photos"
  - **Retail** (bottom-left): Product packaging. "Scan the product → hear the maker's story"
  - **Hospitality** (bottom-right): Hotel keycard or gift. "Scan the welcome gift → local recommendations"
- Each quadrant: 1-sentence use case + relevant photo

**Speaker notes:**
"The technology works for any physical object, but we're starting with festivals — and I'll explain why in a moment. Here's the range of use cases.

Festivals: every attendee's wristband becomes a portal to the festival experience. Theme parks: the Mickey ears your kid buys can show ride photos and a personalized message from their favorite character. Retail: a bottle of wine can tell you about the vineyard, the winemaker, the vintage. Hospitality: the welcome gift in your hotel room can be a curated guide to the neighborhood.

Each of these is a multi-billion dollar market. We're starting with one."

---

## Slide 8: Beachhead — Festivals

### Why Music Festivals First

**Visual direction:**
- Hero image: Aerial festival crowd shot
- Five bullet points with icons:
  - "Universal artifact: every attendee gets a wristband" (wristband icon)
  - "Emotional peak: people want to remember" (heart icon)
  - "Sponsor demand: brands pay for measurable engagement" (chart icon)
  - "Concentrated market: ~50 producers control major festivals" (network icon)
  - "Seasonal rhythm: clear sales cycles" (calendar icon)
- Bottom box: **Scenario**
  - "Coachella 2027: 250,000 wristbands. Each one unlocks: artist video messages, your photos from each stage, sponsor experiences, a collaborative memory wall with everyone who attended."

**Speaker notes:**
"We're starting with music festivals for five strategic reasons. One: every single attendee already has a physical object — the wristband. No hardware to add. Two: festivals are emotional peaks. People desperately want to remember them. Three: sponsors are begging for measurable digital engagement beyond logo placement. Four: the market is concentrated — about 50 production companies control most major US festivals. That means 50 sales conversations could unlock the market. Five: festivals have predictable seasons, so sales cycles are clear.

Here's what it looks like in practice: imagine 250,000 Coachella wristbands, each linked to a personalized MemryBox. You scan yours months later and get: video messages from the artists you saw, the photos your friends uploaded, a Spotify playlist of every set, and a personalized message from the sponsor who made the stage possible. That sponsor can now measure exactly how many people engaged with their content."

---

## Slide 9: Market Size

### $128B Experiential Economy. $15B Event Tech. Our Entry Point.

**Visual direction:**
- Concentric circles (TAM/SAM/SOM) diagram:
  - Outer circle: TAM — Global experiential marketing ($128B)
  - Middle circle: SAM — Event technology platforms ($15B)
  - Inner circle: SOM — Festival digital engagement ($500M–$1B)
- Arrow pointing to SOM: "We start here"
- Side note: "[MARCUS: Verify market data with cited sources before presenting]"

**Speaker notes:**
"The experiential marketing market is $128 billion globally. Within that, event technology — the platforms that power ticketing, engagement, analytics — is a $15 billion market. Our entry point is the festival digital engagement layer, which we estimate at $500 million to $1 billion. That's our serviceable obtainable market — and with the technology proven, we just need to execute on sales.

The expansion path is clear: festivals first, then theme parks, then retail and hospitality. Each step widens the SOM significantly."

---

## Slide 10: Business Model

### How We Make Money

**Visual direction:**
- Two-column layout:
  - Left column: **Per-Event Pricing** (recommended starting model)
    - Platform fee: $X,000 per event
    - Per-object: $X.XX per registered wristband
    - Analytics: $X,000 add-on for sponsor reporting
  - Right column: **Future: SaaS Tiers**
    - Starter / Growth / Enterprise with feature matrix
- Bottom callout: "Pilot program: First event at cost in exchange for case study"
- [MARCUS: Fill in specific numbers before presenting]

**Speaker notes:**
"We're leading with per-event pricing because that's how festivals budget — they think in events, not monthly subscriptions. A base platform fee covers setup and support. A per-object fee scales with the size of the event. And an analytics add-on gives sponsors the engagement data they're paying for.

As clients become recurring — festivals happen every year — we'll transition to annual SaaS contracts. For our first 2–3 clients, we're offering a pilot program: we'll run the first event at cost in exchange for a detailed case study and testimonial."

---

## Slide 11: Technology

### No Stickers. Just AI.

**Visual direction:**
- Object detection pipeline diagram (horizontal):
  ```
  [5 Photos] → [Google Cloud Storage] → [Vision API Product Search] → [ML Indexing ~30min]
       ↓                                                                        ↓
  [User scans] → [POST /api/object/detect] → [Vision API matches] → [Content unlocked]
  ```
- Key stats in boxes:
  - "Configurable confidence threshold (default 30%)"
  - "5-angle registration for maximum accuracy"
  - "Verification flow with progressive tips"
  - "Re-registration if initial photos are poor"
- Bottom: "Google Vision API Product Search · AES-256 encryption · JWT auth · PostgreSQL"

**Speaker notes:**
"Under the hood, we use Google Vision API Product Search — the same enterprise-grade ML that powers Google Lens. When a creator registers an object, they take 5 photos from different angles. These are uploaded to Google Cloud Storage, encrypted at rest, and submitted to Vision API for indexing. In about 30 minutes, a trained model can recognize that specific object.

When anyone scans, their photo hits our API, Vision API matches it against all trained objects, and returns a confidence score. Above the threshold — content unlocks for 24 hours. Below it — we show helpful tips. After 3 failed attempts — we offer to re-register with better photos.

This isn't a demo. This pipeline is in production today, handling real users."

---

## Slide 12: Competition

### AI + Multimedia = Unoccupied Quadrant

**Visual direction:**
- 2x2 competitive matrix:
  - X-axis: "Hardware required" ← → "No hardware required"
  - Y-axis: "Basic content (links)" ← → "Rich multimedia"
  - Bottom-left: QR platforms (Beaconstac, QR Tiger) — links only, printed codes
  - Bottom-right: NFC platforms (Blue Bite, Popl, Tap) — rich content but chips needed
  - Top-left (where MemryBox sits alone): "AI recognition + full multimedia + no hardware"
  - Top-right: AR platforms (partial — requires markers)
- MemryBox logo in the top-left quadrant with a star
- Callout: "The only platform that combines AI object recognition with full multimedia — and zero hardware."

**Speaker notes:**
"When you map the competitive landscape on two axes — hardware required versus content richness — MemryBox occupies an uncontested quadrant. QR platforms are cheap but limited to links and easily ignored. NFC platforms deliver richer content but require embedding chips in every object — that's a cost and supply chain problem. AR platforms need visual markers and only deliver overlay content.

MemryBox is the only platform that uses AI to recognize the object itself — no modifications — and delivers full multimedia content: photos, videos, audio, text. With encrypted storage, role-based permissions, and 24-hour unlock windows.

The switching cost is high once you're in: a festival that registers 10,000 wristbands and sponsors upload content isn't going to re-do that with a competitor."

---

## Slide 13: Roadmap

### Now → 3 Months → 6 Months → 12 Months

**Visual direction:**
- Horizontal timeline with 4 milestones:

**Now (Live)**
- B2C app in production
- Object AI + QR triggers
- Full multimedia + sharing
- JWT auth, encryption, monitoring

**+3 Months**
- First festival pilot
- Multi-tenant dashboard (MVP)
- Bulk object registration
- Basic analytics

**+6 Months**
- Location triggers
- White-label / embed
- Sponsor analytics dashboard
- API for integrations

**+12 Months**
- 5–10 paying festival clients
- Theme park pilot
- Advanced analytics
- Hire: Sales, Design, Engineering

**Speaker notes:**
"Here's the roadmap. Today, we have a production B2C application with proven object recognition technology. In the next three months, we want to run our first festival pilot — which means building multi-tenant support, bulk registration, and basic analytics. In six months, we add location triggers, white-label capabilities, and a proper sponsor analytics dashboard. In twelve months, we're targeting 5 to 10 paying festival clients and our first theme park pilot.

The key point: the hard technology is built. What remains is product packaging for B2B — dashboards, bulk operations, analytics, white-labeling. That's execution work, not research."

---

## Slide 14: Team & Ask

### Solo Technical Founder. Ready for the Next Phase.

**Visual direction:**
- Left half: Founder profile
  - Photo of Marcus
  - Name, title
  - "Senior DevRel at Edge & Node (The Graph)"
  - "Built entire platform solo — frontend, backend, ML, infra"
  - [MARCUS: Add 2-3 bullet points of relevant background]
- Right half: **What we're looking for**
  - "Strategic introductions to festival producers and activation agencies"
  - "Head of Sales / BD (hire #1)"
  - "Advisor with event industry experience"
  - "[MARCUS: Add funding ask if applicable — 'Pre-seed: $XXXk for first 2 hires + 3 festival pilots']"

**Speaker notes:**
"I'm Marcus Rein. I'm a Senior Developer Relations engineer at Edge & Node, the core development team behind The Graph Protocol. I built MemryBox entirely solo — every line of frontend code, every backend endpoint, the database architecture, the Vision API integration, the security hardening, the deployment pipeline.

What I'm looking for right now: first, strategic introductions to festival producers and activation agencies. I need 5 conversations to validate the B2B thesis. Second, my first hire needs to be a Head of Sales with event industry relationships. Third, I'd love an advisor who's operated in the event tech space.

[MARCUS: If raising money] We're raising a pre-seed round of $XXXk to fund the first two hires and three festival pilots. The technology is built. The money goes to sales, not engineering."

---

## Slide 15: Contact

### Let's Connect

**Visual direction:**
- Clean, simple layout
- Large text:
  - **Marcus Rein**
  - Founder, MemryBox
  - [MARCUS: Email address]
  - [MARCUS: Phone number]
  - [MARCUS: LinkedIn URL]
  - memrybox.co
- QR code linking to memrybox.co (meta moment — scan this QR to see the product)
- Tagline: "The object is the key."

**Speaker notes:**
"Thank you. I'd love to hear your questions. And if you want to see it in action right now, go to memrybox.co on your phone — you can create a MemryBox in about 2 minutes."

---

## Appendix Slides (if needed)

### A1: Database Schema
- Show the 6-table schema diagram from CLAUDE.md
- Emphasize: "This is a real, normalized database — not a JSON file"

### A2: API Endpoints
- Highlight key endpoints: object/detect, register-complete, share, unlock
- "30+ production API endpoints with JWT auth"

### A3: Security Audit Results
- 9/10 backend security score
- Bullet list of security measures

### A4: B2C User Flow
- Full flow diagram from CLAUDE.md
- Shows the complete create → train → scan → unlock journey

---

## Slide-Building Checklist

- [ ] Choose slide tool (Google Slides, Keynote, Pitch, Canva)
- [ ] Set up brand template (violet/orange palette, clean sans-serif)
- [ ] Take 4–6 screenshots from memrybox.co for Slide 6
- [ ] Source festival/event stock photos for Slides 2, 3, 7, 8
- [ ] Create pipeline diagram for Slide 11
- [ ] Create 2x2 competitive matrix for Slide 12
- [ ] Create TAM/SAM/SOM concentric circle for Slide 9
- [ ] Add founder photo for Slide 14
- [ ] Fill in all [MARCUS: ...] placeholders
- [ ] Practice the talk track — aim for 15 minutes total
- [ ] Generate a QR code linking to memrybox.co for Slide 15
- [ ] Export as PDF for email follow-ups

---

*Deck outline prepared February 2026. All [MARCUS: ...] items require founder input before presenting. Speaker notes are written in first person for Marcus to deliver.*
