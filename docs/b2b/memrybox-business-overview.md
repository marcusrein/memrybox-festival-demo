# MemryBox — Business Overview

> **Proof of Presence. Exclusive Access.**

*Transform objects, locations, time, and actions into gated exclusive experiences that drive long-tail engagement.*

**Prepared by**: Marcus Rein, Founder
**Date**: February 2026
**Stage**: Pre-seed / B2B pivot
**Status**: Production B2C app live at [memrybox.co](https://memrybox.co)

---

## Table of Contents

1. [Company Overview](#1-company-overview)
2. [Problem](#2-problem)
3. [Market / TAM](#3-market--tam)
4. [Product](#4-product)
5. [Business Model / GTM](#5-business-model--gtm)
6. [Traction / PMF](#6-traction--pmf)
7. [Competition & Defensibility](#7-competition--defensibility)
8. [Team](#8-team)
9. [Challenges & Concerns](#9-challenges--concerns)
10. [Tech Stack](#10-tech-stack)
11. [Operations](#11-operations)
12. [Data Driven](#12-data-driven)
13. [Customer Success](#13-customer-success)

---

## 1. Company Overview

**One-liner**: MemryBox transforms objects, locations, time, and actions into gated exclusive experiences that drive long-tail engagement — proof of presence that keeps paying off after the moment ends.

**Stage**: Solo technical founder with a production-ready B2C application. Pivoting the core technology to B2B, targeting experiential businesses (festivals, theme parks, retail activations).

**Founder**: Marcus Rein — Senior Developer Relations at Edge & Node (The Graph ecosystem). Full-stack engineer who designed, built, and shipped the entire platform solo.

**Live product**: [memrybox.co](https://memrybox.co) — a fully functional mobile web app where users create "MemryBoxes" by photographing physical objects, attaching multimedia memories (photos, videos, audio, text), and sharing with others via email invites. Recipients scan the physical object with their phone camera to unlock the attached content.

**Legal structure**: [MARCUS: Insert legal entity details — LLC/C-Corp, state of incorporation, EIN]

---

## 2. Problem

### The core tension

Experiential businesses spend billions creating unforgettable moments — concerts, theme parks, festivals, brand activations — but those moments evaporate the instant they end. Attendees leave with physical souvenirs (wristbands, lanyards, merchandise, tickets) that carry zero digital content.

### Why current solutions fail

| Approach | Problem |
|----------|---------|
| **QR codes** | Require printing/sticking onto objects. Ugly. Easily damaged. Users are trained to ignore them. |
| **NFC chips** | Expensive per-unit ($0.15–$1.00+). Require embedding hardware into objects. Supply chain complexity. |
| **AR markers** | Require specific visual patterns. Don't work on organic/irregular objects. |
| **Apps with manual lookup** | Friction kills adoption. Nobody downloads another app mid-festival. |
| **Social media** | Content is scattered, not tied to the object, not private or curated. |

### The gap

No existing solution lets a business say: "Your wristband is the password to everything that comes after." QR codes and NFC are just links anyone can share. MemryBox creates **shared experience passwords** — gated content that requires physical presence to access. The object, location, time, or action becomes the key. No hardware modification. No link forwarding. Proof of presence.

### Who feels this pain

- **Event producers** (festivals, conferences, expos): Want post-event engagement and sponsor ROI data — need proof that attendees physically engaged, not just clicked a link
- **Theme parks**: Want to extend the guest experience beyond the gates — souvenirs should be portals, not paperweights
- **Retail / CPG brands**: Want physical products to carry digital stories — unboxing should be an experience
- **Hospitality**: Want the physical space itself to deliver personalized content — the room, the lobby, the welcome gift
- **Sports teams**: Want 60,000 fans to engage simultaneously — game-day merch and stadium moments should live forever
- **Museums & galleries**: Want visitors to go deeper — the art itself should be the interface, not a placard

---

## 3. Market / TAM

### Market sizing

| Level | Market | Size | Source |
|-------|--------|------|--------|
| **TAM** | Global experiential marketing | $128B (2024) | [MARCUS: Cite source — EventTrack, Statista, or similar] |
| **SAM** | Event technology platforms | $15B (2024) | [MARCUS: Cite source] |
| **SOM** | Festival/event activations (digital engagement layer) | $500M–$1B | [MARCUS: Estimate based on festival count x activation spend] |

### Beachhead market: Music festivals

**Why festivals first:**
- **High volume**: 10,000–100,000+ attendees per event
- **Universal physical artifact**: Every attendee gets a wristband
- **Emotional peak**: People want to remember these moments
- **Sponsor demand**: Brands pay premium for measurable engagement
- **Concentrated buying**: ~50 major festival producers control the market
- **Seasonal rhythm**: Clear sales cycles (book Q4–Q1, deliver Q2–Q3)

**Market dynamics:**
- ~1,000 music festivals in the US with 10K+ attendance annually
- Average festival activation budget: [MARCUS: Research and insert — $50K–$500K range?]
- Post-event engagement is the #1 gap cited by festival producers
- Sponsor ROI measurement is an unsolved problem (brand activations can't prove recall)

### Expansion path

```
Phase 1: Music Festivals (Year 1)
  → Wristbands, artist merch, stage setups
  → 5 trigger types per event (object scan, viewfinder, location, melody, QR fallback)

Phase 2: Theme Parks + Live Events (Year 2)
  → Park souvenirs, ride photos, tickets
  → Proximity unlock (Bluetooth) for passive triggers

Phase 3: Retail + Hospitality (Year 3)
  → Product packaging, hotel amenities, luxury goods
```

---

## 4. Product

### Nine presence gates

MemryBox uses a composable suite of "gates" — ways to verify physical presence before unlocking content. No links, no URLs, no forwarding. Stack gates together (AND/OR/SEQUENCE logic) to create layered exclusive experiences.

| Trigger | Status | How it works |
|---------|--------|-------------|
| **Object AI** | **Live** | User photographs the object from 5 angles. Google Vision API trains a recognition model (~30 min). Anyone with access points their camera at the object → AI matches → content unlocked. |
| **Viewfinder** | **Live** | Align your camera with a specific view or scene to unlock. Uses image matching to verify the user is looking at the right thing from the right angle. |
| **Location + Time** | **Live** | GPS/geofence-based triggers with optional time windows. Be at the right place at the right time to unlock content. Configurable radius (10m–500m). |
| **Sing the Melody** | **Live** | Hum or sing a specific melody to unlock. Voice/audio matching verifies the user knows the song — perfect for festival anthems and brand jingles. |
| **QR Code** | **Fallback** | Traditional QR code scanning. Reliable fallback for accessibility. Already solved — not the innovation. |

**Exclusive by design:** Content cannot be accessed via a link. There is no URL to share, no screenshot that grants access, no way to forward the experience. You must physically engage — scan an object, be at a location, or sing the melody. This means sponsors get **guaranteed physical engagement**, not just clicks.

### Adaptable by design — trigger types as a menu, not a package

Every client picks the trigger types that fit their product, venue, or campaign. A festival might use all five. A wine brand might use one. The platform adapts — clients don't pay for capabilities they don't need.

| Client Type | Trigger(s) Used | Example Scenario |
|-------------|----------------|------------------|
| **Music Festival** (e.g., Coachella) | Object AI + Location + Melody + QR fallback | Attendees scan their **wristband** (Object AI) to unlock artist video messages. Walk into the **VIP lounge** (Location) to unlock sponsor content. **Sing the festival anthem** (Melody) at the main stage to claim a digital collectible. QR on merch booth as fallback. |
| **Wine/Spirits Brand** (e.g., a Napa Valley vineyard) | Object AI only | Buyer scans the **physical bottle** at home → unlocks a video of the winemaker describing the vintage, tasting notes, food pairings, and vineyard photos. One trigger, one product, lifetime engagement. |
| **Sneaker Drop** (e.g., limited-edition collab) | Object AI + Viewfinder | Buyer scans the **shoe** (Object AI) to unlock behind-the-scenes design process video. Holds the box up to a **specific mural** (Viewfinder) at the pop-up shop to claim a bonus digital collectible. |
| **Theme Park** (e.g., a regional park) | Location + Time | Guest is standing at a **ride exit** during park hours (Location + Time window) → phone unlocks their ride photo, a character video message, and a coupon for the gift shop. No object scanning needed — just being there. |
| **Sports Team** (e.g., NFL franchise) | Object AI + Melody | Fan scans their **game-day jersey or ticket stub** (Object AI) to unlock highlight reels and locker room footage. At halftime, the stadium prompts 60,000 fans to **sing the fight song** (Melody) to unlock an exclusive digital poster. |
| **Luxury Hotel** (e.g., boutique chain) | Location only | Guest walks into their **room** (Location, tight radius) → phone unlocks a personalized welcome message from the GM, curated neighborhood guide, and spa booking link. The room itself is the key. |
| **Museum or Gallery** | Viewfinder + Object AI | Visitor **frames a painting** through their camera (Viewfinder) → unlocks the artist's audio commentary and restoration process timelapse. Or scans a **physical exhibition catalog** (Object AI) at home to revisit the entire collection. |
| **Consumer Packaged Goods** (e.g., cereal brand promo) | Melody only | Kids **sing the jingle** from the TV commercial (Melody) → unlocks a mini-game, collectible sticker, or coupon. Zero hardware, zero scanning, pure brand engagement driven by audio. |

**The point:** MemryBox isn't a one-size-fits-all product. It's a configurable trigger platform. Clients choose the engagement modality that matches their physical product and customer behavior. A wine brand doesn't need Location triggers. A hotel doesn't need Object AI. Each client gets exactly what they need.

### What's built today (production-ready)

**Core platform:**
- AI-powered object recognition via Google Vision API Product Search
- 5 trigger types: Object AI, Viewfinder, Location + Time, Sing the Melody, QR (fallback)
- 5-photo multi-angle registration with guided capture UX
- ~30-minute ML indexing per object, configurable confidence threshold (default 30%)
- GPS/geofence location triggers with configurable radius (10m–500m)
- Test scan verification flow with progressive tips and re-registration
- Multimedia memory uploads: photos, videos, audio recordings, text notes
- Encrypted file storage (AES-256) in Google Cloud Storage with streaming encryption for large files
- 3GB storage per MemryBox
- Signed download URLs (1-hour expiry) for secure content delivery
- **Exclusivity enforcement:** Content only accessible via physical scan — no shareable URLs, no forwarding

**Live MVP demo (Soundwave 2026 festival):**
- Full interactive demo at `memrybox.co/#/demo` — no login required
- Showcases all 3 core trigger types: Object AI scan, Location unlock, QR scan
- Festival-themed attendee experience: media gallery, community forum, crypto collectible, live activity feed
- Business dashboard perspective: KPIs, engagement analytics, trigger management
- Dual-perspective demo script for live pitches (attendee view → organizer view)
- Proves the technology works end-to-end without needing pre-registered objects

**Sharing & access control:**
- Role-based permissions: Owner, Editor, Viewer
- Email-based invitation system with token acceptance flow
- 24-hour unlock windows (must physically scan to renew)
- Gift mode: hide content until first scan
- Temporary access grants (owner can bypass scan requirement)

**User experience:**
- Mobile-first responsive web app (works on any device with a camera)
- Real-time WebSocket updates for upload progress and processing status
- Bulk upload (up to 10 files at once)
- Gallery view with filtering (by type), sorting, multi-select, bulk delete
- Full-screen media viewer with zoom (photos) and playback controls (video/audio)
- EXIF orientation handling for consistent photo display
- MemryBox type switching (Personal/Gallery/Collaborative) with data preservation
- In-app notifications (indexing complete, permission changes, bypass requests)

**Infrastructure:**
- JWT authentication on all sensitive endpoints
- Rate limiting, helmet.js security headers, API timeouts
- PostgreSQL with connection pooling (migrated from JSON file storage)
- Automated backups via Railway
- Health check endpoint with database connectivity status
- Sentry error monitoring (frontend + backend)
- PostHog analytics integration

### What needs to be built for B2B

#### SDK (For Embedding into Client Apps)

| Feature | Effort | Priority | Why |
|---------|--------|----------|-----|
| **Gate Verification API** | 2 weeks | P0 | REST endpoints — client apps call our API to verify gate completion |
| **React SDK Components** | 3 weeks | P0 | Drop-in UI components for scanning/unlocking in client apps |
| **Webhooks** | 1 week | P0 | Real-time events when gates are passed (for client's reward systems) |
| **OAuth / API Key Management** | 2 weeks | P1 | Secure auth for platform partners (Whova, Bizzabo, Cvent) |
| **Event Tracking SDK** | 2 weeks | P1 | Capture engagement data client-side for MemryScore calculation |
| **White-Label Theming** | 1 week | P2 | Brand customization for embedded components |

#### Dashboard (For Organizers)

| Feature | Effort | Priority | Why |
|---------|--------|----------|-----|
| **Multi-tenant dashboard** | 2–3 months | P0 | Clients need their own admin panel |
| **MemryScore™ Dashboard** | 3 weeks | P0 | The composite metric — On-Site + Long-Tail components visualized |
| **On-Site Score Components** | 2 weeks | P0 | Scan rate, gate completion rate, dwell time |
| **Long-Tail Score Components** | 2 weeks | P0 | Re-engagement rate, return visits, content completion over time |
| **Benchmark Comparison** | 3 weeks | P1 | "Your 73% vs. industry 45%" — requires data network |
| **Achievement/Gate Builder** | 2 weeks | P1 | Configure what achievements exist and their requirements |
| **Reward Structure Config** | 2 weeks | P1 | Define commitment tiers and what each unlocks |
| **Engagement Group Manager** | 2 weeks | P2 | Define groups, set qualification rules, manage members |
| **Sponsor Attribution Reports** | 3 weeks | P1 | Prove ROI — scans at sponsor activations, downstream behavior |
| **Bulk object registration** | 1 month | P1 | Festivals need to register 1000s of wristbands |
| **Export / PDF Reports** | 1 week | P2 | Shareable reports for sponsors and stakeholders |

#### Data Network Backend

| Feature | Effort | Priority | Why |
|---------|--------|----------|-----|
| **Anonymized Data Aggregation** | 3 weeks | P1 | Collect industry-wide engagement patterns |
| **Benchmark Calculation Engine** | 2 weeks | P1 | Compute category averages (festivals vs. sports vs. conferences) |
| **Real-Time Analytics Pipeline** | 1 month | P2 | Stream processing for live event dashboards |
| **Data Contribution APIs** | 2 weeks | P2 | Standardized way clients feed into the network |

#### Infrastructure

| Feature | Effort | Priority | Why |
|---------|--------|----------|-----|
| **API for integrations** | 1 month | P1 | Connect to existing event tech stacks (Whova, Bizzabo, Cvent) |
| **Batch content assignment** | 2 weeks | P2 | Assign same content to all wristbands for an event |
| **Proximity unlock (Bluetooth)** | 1–2 months | P2 | Passive proximity detection without camera |

### Long-Tail Engagement Model

The core value proposition isn't just capturing engagement at the event — it's turning that engagement into ongoing relationships.

**The Flow:**
```
Gated Achievements → Engagement Evidence → Reward Structures
   (on-site actions)    (who did what)      (organizer's choice)
```

**Organizer Commitment Levels:**

| Level | What They Provide | Exclusivity Created |
|-------|------------------|---------------------|
| **Light** | Content drops, badges | Access tiers (who unlocked what) |
| **Medium** | Priority access, loyalty points | Qualified fan groups |
| **High** | Private community, ongoing perks | Inner circle membership |
| **Full** | Governance, real-world access, ambassador program | True superfan status |

**Long-Tail Engagement Group Options (Organizer Menu):**
- VIP Access Tier — Priority for future events
- Inner Circle — Private community access
- Loyalty Program — Points across events
- Ambassador Track — Top fans become reps
- Content Drip Access — Ongoing exclusive drops
- Governance Group — Input on future decisions
- Experience Access — Backstage, meetups, real-world perks
- Referral Network — Qualified users bring others in

**The Key Insight:** Off-site gates (presence) create authentic scarcity. On-site gates (participation) create ongoing engagement. Connecting them creates long-tail pull.

### MemryScore™ & Data Network

**MemryScore™** is a proprietary engagement metric with two components:

| Component | Metrics Included | What It Measures |
|-----------|-----------------|------------------|
| **On-Site Score** | Scan rate, gate completion rate, dwell time, content views | Engagement during the event |
| **Long-Tail Score** | Re-engagement rate, return visits, content completion over time | Engagement after the event ends |

**Benchmark Network** — The Data Moat:

Every client contributes anonymized engagement data to a shared benchmark pool:
- "Your 73% scan rate vs. 45% industry average"
- "Top 15% of festivals for long-tail re-engagement"
- Category comparisons (festivals vs. sports vs. conferences)

**Why this is defensible:**
1. More clients → better benchmarks → more clients want in (network effect)
2. Day One Value: New clients instantly access industry-wide learnings
3. Sponsors demand MemryScore as proof of ROI
4. Switching costs: lose access to benchmark data if you leave

**Metrics Valuable to Partners/Sponsors:**
- Verified engaged audience segments (not just followers — actual participants)
- Superfan density by geography, demo, behavior
- Brand affinity signals (what achievements/rewards they pursue)
- Cross-event loyalty patterns

---

## 5. Business Model / GTM

### Ideal Customer Profile (ICP)

**Primary**: Event producers and activation agencies managing 10,000+ attendees per event

**Characteristics:**
- Annual event portfolio (not one-offs)
- Existing sponsor relationships (sponsors fund activation budgets)
- In-house or agency creative team
- Pain around post-event engagement metrics

**Decision makers:**
- VP of Experience / Head of Digital
- Sponsorship/partnership leads
- Creative directors at activation agencies

### Beachhead: Festival circuit

**Why start here:**
1. Concentrated market — ~50 producers control most major US festivals
2. Wristbands are universal — every attendee already has the "hardware"
3. Clear budget line item — activation spend is a known category
4. Sponsor multiplier — sponsors will pay to be included in the experience
5. Word-of-mouth — attendees share experiences across social platforms

### Revenue model options

**Option A: SaaS Platform License**
```
Tier 1 (Starter):     $X,000/month — up to 5,000 objects, 50GB storage
Tier 2 (Growth):      $X,000/month — up to 25,000 objects, 250GB storage
Tier 3 (Enterprise):  Custom pricing — unlimited, SLA, dedicated support
```
[MARCUS: Fill in specific pricing after competitive research]

**Option B: Per-Event Pricing**
```
Base platform fee:     $X,000 per event
Per-object activation: $X.XX per registered object
Storage overage:       $X per GB beyond included
Analytics add-on:      $X,000 for sponsor reporting
```

**Option C: Platform + API (Hybrid)**
```
Platform access:       Monthly SaaS fee
API calls:             Per-scan pricing ($0.XX per detection)
White-label:           Premium tier add-on
Custom integrations:   Professional services
```

[MARCUS: Decide which model to lead with. Recommendation: Start with Option B (per-event) for festivals since it aligns with how they budget, then transition to SaaS as clients become recurring]

### Revenue projection framework

| Metric | Year 1 | Year 2 | Year 3 |
|--------|--------|--------|--------|
| Festival clients | [MARCUS] | [MARCUS] | [MARCUS] |
| Avg. revenue per client | [MARCUS] | [MARCUS] | [MARCUS] |
| Expansion (parks/retail) | — | [MARCUS] | [MARCUS] |
| **Total ARR** | **[MARCUS]** | **[MARCUS]** | **[MARCUS]** |

### GTM strategy

**Two Parallel Tracks:**

1. **Platform Partnerships** — Integrate with event app platforms (Whova, Bizzabo, Cvent, Swapcard). One integration = access to thousands of events.
2. **Direct Sales** — Sell directly to sports teams, conference organizers, event producers with existing apps.

**Phase 1: Founder-led sales (Months 1–3) — 90-Day First Customer Goal**

*Platform Track:*
- Research partnership programs at Whova, Bizzabo, Cvent, Swapcard, Eventbrite
- Apply to integration/partner programs
- LinkedIn outreach to BD/Partnerships teams at each platform
- Target: 1-2 platform partnership conversations

*Direct Track (Atlanta-focused):*
- Leverage ATDC (Advanced Technology Development Center) network for intros
- Target sports teams with existing apps: Atlanta Dream (WNBA), Georgia Tech Athletics, Georgia State Athletics
- Target conference organizers: Venture Atlanta, Atlanta Tech Village events
- Offer pilot program: free/discounted first event in exchange for case study
- Target: 2-3 pilot conversations, 1 signed pilot

**Phase 2: Case study scaling (Months 3–6)**
- Publish results from pilots (scan rates, engagement, sponsor feedback)
- Use pilot data to close platform partnership deals
- Conference circuit: XLIVE, Pollstar Live, Event Tech Live
- Activation agency partnerships
- Target: First paying client + 1 platform partnership

**Phase 3: Channel expansion (Months 6–12)**
- Scale through platform partnerships (Whova/Bizzabo clients get MemryBox automatically)
- Expand direct sales beyond Atlanta (Southeast region)
- Theme park pilot with one regional chain
- Target: 5-10 paying clients

**Requirement:** All direct sales targets must have existing mobile apps (custom or white-label platform). MemryBox SDK plugs into their app — we don't build standalone apps.

---

## 6. Traction / PMF

### What's validated

| Signal | Evidence |
|--------|----------|
| **Core technology works** | Google Vision API Product Search successfully identifies trained objects with configurable confidence thresholds. Production-tested. |
| **5 trigger types live** | Object AI, Viewfinder, Location + Time, Sing the Melody, and QR fallback — all functional. |
| **Full product is live** | [memrybox.co](https://memrybox.co) is deployed on Vercel + Railway, handling real users. 92% production readiness score. |
| **End-to-end flow works** | Create → Train → Scan → Unlock → Share. All functional in production. |
| **Live B2B demo built** | Interactive "Soundwave 2026" festival demo at `memrybox.co/#/demo` — shows attendee experience (media gallery, forum, crypto collectible, live feed) AND business dashboard (KPIs, analytics, trigger management). No login required. Ready for live pitches. |
| **Security is production-grade** | JWT auth, encrypted storage, rate limiting, helmet.js, email validation, ownership verification. Scored 9/10 on security audit. |
| **TypeScript strict mode** | 0 build errors. `npm run build:strict` passes consistently. |
| **Exclusivity model proven** | Content only accessible via physical scan — no shareable URLs. 24-hour unlock windows enforce re-engagement. |

### B2C usage

- [MARCUS: Insert current user count, MemryBoxes created, scans completed]
- [MARCUS: Any notable usage patterns — repeat users, sharing behavior, media types uploaded]
- [MARCUS: User feedback quotes if available]

### Honest gaps

| Area | Status |
|------|--------|
| **B2B product-market fit** | Not yet validated. No B2B clients. This is the pivot. |
| **B2B pricing** | Untested. Need to validate willingness to pay. |
| **Festival-specific features** | Not built yet (bulk registration, analytics dashboard, white-label). |
| **Multi-tenant architecture** | Not built. Current app is single-tenant B2C. |

### PMF thesis

The B2C product proves the technology works and users engage with it. The B2B hypothesis is: experiential businesses will pay for a **Proof of Presence** platform that transforms objects, locations, time, and actions into gated exclusive experiences — driving **long-tail engagement** that continues long after the event ends.

**The "shared experience password" angle:** Unlike QR/NFC solutions where content is just a URL that can be screenshotted and shared, MemryBox content requires physical presence to access. A festival wristband becomes a password only 250,000 attendees share. Sponsors get guaranteed in-person interaction, not just click metrics. And the engagement continues months later when attendees scan again for anniversary content, new drops, and sponsor experiences.

**What needs to be true for B2B PMF:**
1. Festival producers care about post-event digital engagement (evidence: they already invest in apps, social, email)
2. Wristband scanning works reliably at scale (evidence: Vision API handles batch indexing; needs field testing)
3. Attendees will actually scan (hypothesis: novelty + emotional incentive + exclusivity drives scans; needs validation)
4. Sponsors will pay premium for this channel (hypothesis: guaranteed physical engagement > traditional activations — no link sharing means every scan is a real person with the object)

---

## 7. Competition & Defensibility

### Competitive landscape

| Company / Approach | What they do | Digital content? | Hardware needed? | AI recognition? |
|---|---|---|---|---|
| **QR code platforms** (Beaconstac, QR Tiger) | Generate scannable QR codes | Links only | Stickers/prints | No |
| **NFC platforms** (Tap, Popl, Blue Bite) | Tap-to-read digital content | Yes | NFC chips ($0.15–$1+/unit) | No |
| **AR platforms** (Snap AR, 8th Wall) | Overlay digital content via camera | Yes (AR only) | Visual markers | Partial (image recognition) |
| **Event tech** (Bizzabo, Eventbrite, Hopin) | Event management, ticketing | No object linkage | Badges/tickets | No |
| **MemryBox** | AI-powered object → multimedia | **Yes (full multimedia)** | **None** | **Yes (Google Vision API)** |

### Competitive matrix (2x2)

```
                    Rich multimedia content
                           ↑
                           |
            MemryBox ★     |     AR Platforms
           (AI + Full      |    (AR overlay,
            multimedia,    |     requires markers)
            no hardware)   |
                           |
  ─────────────────────────┼─────────────────────────→
  No hardware required     |     Hardware required
                           |
           QR Platforms    |     NFC Platforms
          (links only,     |    (rich content,
           printed codes)  |     chip per object)
                           |
                    Basic content (links/text)
```

### Key differentiators

1. **Proof of Presence**: Physical presence — verified through objects, locations, time, or actions — is the password. Not links. Not QR codes anyone can screenshot. Actual presence.

2. **Nine composable gates**: Object AI, Viewfinder, Location, Date/Time, Melody, Shake, Beacon (NFC/Bluetooth), Group, and Weather. Stack them with AND/OR/SEQUENCE logic for layered experiences.

3. **Shared experience passwords**: Content cannot be accessed via a link. No URL to share, no screenshot that grants access, no forwarding. Every unlock is verified physical engagement. Sponsors get guaranteed in-person interaction, not just clicks.

4. **Long-tail engagement**: The event ends. The engagement doesn't. Attendees scan their wristband months later and unlock new content, anniversary drops, sponsor experiences. Proof of presence that keeps paying off.

5. **MemryBox supports QR and NFC too**: We're not anti-QR or anti-NFC — they're included as gates. But physical objects, locations, and actions are **untapped potential** that goes far beyond.

6. **Full multimedia + permissions**: Photos, videos, audio, text — all encrypted, all streamable. Owner/Editor/Viewer roles, 24-hour unlock windows, gift mode. Complete access control, not just a link shortener.

### Defensibility

| Moat | Strength | Notes |
|------|----------|-------|
| **MemryScore™ + Benchmark Network** | **HIGH** | Proprietary engagement metric becomes industry standard. Benchmark data pool creates network effect — more clients = better benchmarks = more clients want in. Day One Value: new clients instantly access industry-wide learnings. |
| **Sponsor Attribution Monopoly** | **HIGH** | The $128B experiential marketing industry can't prove ROI. We become the proof. Sponsors demand MemryScore at every event. |
| **Data Network Effect** | **HIGH** | Every client contributes anonymized data. Switching means losing access to benchmark comparisons. The data compounds — we get smarter with every event. |
| **Switching costs** | High (for B2B) | Once a client integrates SDK, configures reward structures, and builds engagement groups, migrating means re-building everything. Plus: lose benchmark data access. |
| **Technology** | Medium | Vision API is available to anyone, but the product integration (registration flow, verification, re-registration, confidence tuning) is substantial. The REAL moat is the data, not the tech. |
| **Platform Partnerships** | Growing | SDK embedded in Whova/Bizzabo/Cvent means automatic distribution. Switching costs for platforms are high once integrated. |
| **Brand/trust** | Early | First-mover in "Proof of Presence" category. If sponsors start asking "what's the MemryScore?", we win. |
| **Patents** | [MARCUS: Any provisional patents filed or planned?] | The method of using ML product search for user-generated object matching may be patentable. |

**What's NOT a Moat (Don't Build):**
- ❌ Social graph / cross-app social features — DOA, building a social network is a trap
- ❌ Crypto/NFTs — big companies don't care
- ❌ The tech alone — copyable in 6 months
- ❌ Consumer branding — takes too long, B2B is the path

---

## 8. Team

### Founder

**Marcus Rein** — Founder & CEO
- Senior Developer Relations at Edge & Node (The Graph Protocol ecosystem)
- Full-stack engineer: designed, built, and shipped the entire MemryBox platform solo
- Tech stack expertise: React, TypeScript, Node.js, PostgreSQL, Google Cloud, Vision API
- [MARCUS: Add relevant prior experience, education, notable projects]
- [MARCUS: LinkedIn URL]

### What Marcus brings

- **Technical depth**: Built a production-ready platform from zero — frontend, backend, database, ML integration, deployment, security hardening. Not a no-code prototype.
- **Developer ecosystem experience**: DevRel at Edge & Node means understanding APIs, developer experience, platform thinking, and ecosystem building.
- **Shipping velocity**: Solo founder who went from concept to production in [MARCUS: timeframe]. Evidence of execution speed.

### Hiring needs

| Role | When | Why |
|------|------|-----|
| **Head of Sales / BD** | Immediate | Founder-led sales won't scale. Need someone who knows event industry buyers. |
| **Product Designer** | Q2 2026 | B2B dashboard, white-label theming, analytics UX. Current design is functional but needs polish for enterprise. |
| **Backend Engineer** | Q2–Q3 2026 | Multi-tenancy, bulk operations, API layer. Scale the architecture for B2B. |
| **Frontend Engineer** | Q3 2026 | Client-facing dashboard, embed components, mobile optimization for high-traffic events. |

### Advisors

[MARCUS: List any advisors, mentors, or informal supporters. Include their background and what they contribute.]

---

## 9. Challenges & Concerns

Transparency about risks builds trust. Here's what keeps the founder up at night:

### Technical risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| **Object recognition at scale** | Medium | Vision API handles batch indexing, but 10,000+ wristbands at a single event hasn't been field-tested. Mitigation: pilot with smaller festival (1,000–5,000 attendees) first. |
| **Similar object confusion** | Medium | Identical mass-produced wristbands may not differentiate well. Mitigation: personalization (writing on bands, custom beads), location triggers as backup, QR fallback. |
| **Indexing time (~30 min)** | Low | Acceptable for pre-event setup. Bulk registration workflow will parallelize indexing. |
| **Vision API dependency** | Low | Google Cloud is enterprise-grade. If pricing changes, can explore alternatives (AWS Rekognition, custom models). |

### Business risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| **Solo founder** | High | Hiring Head of Sales is priority #1. Technical foundation is solid; need business development capacity. |
| **No B2B revenue** | High | This is pre-revenue for B2B. B2C product proves technology; B2B pricing is hypothesis. Pilots will validate. |
| **Long sales cycles** | Medium | Festival planning is 6–12 months ahead. Sales motion must start now for 2026 festival season. |
| **Location triggers not built** | Medium | Some use cases require location (theme parks, city tours). On roadmap for Q3 2026. Not needed for festival beachhead. |

### Market risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| **"Do festivals even want this?"** | High | Need to validate with 5+ conversations before building B2B features. The B2C product is the demo. |
| **Big tech could build it** | Low | Google/Apple could theoretically build this, but it's a niche application of Vision API. They build platforms, not vertical solutions. |
| **NFC costs drop** | Low | Even at $0.01/chip, NFC still requires hardware integration, supply chain changes, and physical embedding. AI recognition is zero marginal cost per object. |

---

## 10. Tech Stack

### Architecture overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND                                  │
│  React 18 + TypeScript (strict) + Vite + Tailwind CSS           │
│  Zustand (state) · Dynamic.xyz (auth) · PostHog (analytics)    │
│  Hosted on Vercel · PWA-ready                                   │
└──────────────────────────┬──────────────────────────────────────┘
                           │ HTTPS / WebSocket
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                        BACKEND                                   │
│  Node.js + Express.js · JWT authentication                      │
│  Helmet.js · Rate limiting · Compression                        │
│  Hosted on Railway (auto-scaling)                               │
└───────┬──────────────┬──────────────┬──────────────┬───────────┘
        │              │              │              │
        ▼              ▼              ▼              ▼
┌──────────────┐ ┌───────────┐ ┌───────────┐ ┌───────────────┐
│  PostgreSQL  │ │  Google   │ │  Google   │ │  Resend       │
│  (Railway)   │ │  Cloud    │ │  Vision   │ │   (Email)     │
│              │ │  Storage  │ │  API      │ │               │
│  Connection  │ │  (GCS)    │ │  Product  │ │  Invitation   │
│  pooling,    │ │  AES-256  │ │  Search   │ │  emails,      │
│  migrations, │ │  encrypted│ │  ML index │ │  notifications│
│  backups     │ │  at rest  │ │  + detect │ │               │
└──────────────┘ └───────────┘ └───────────┘ └───────────────┘
```

### Frontend dependencies (key)

| Package | Purpose |
|---------|---------|
| React 18 | UI framework |
| TypeScript 5 (strict mode) | Type safety — 0 build errors |
| Vite 5 | Build tool, dev server |
| Zustand 4 | Lightweight state management |
| Tailwind CSS 3 | Utility-first styling |
| Dynamic.xyz SDK | Authentication (Google OAuth) |
| Framer Motion | Animations |
| Lucide + Phosphor Icons | Icon libraries |
| jsQR | Client-side QR detection |
| react-webcam | Camera access |
| Sentry | Error monitoring |
| PostHog | Product analytics |
| Vitest | Unit testing |

### Backend dependencies (key)

| Package | Purpose |
|---------|---------|
| Express.js 4 | Web framework |
| pg (node-postgres) | PostgreSQL client with connection pooling |
| @google-cloud/vision 5 | Vision API Product Search |
| @google-cloud/storage 7 | GCS file management |
| jsonwebtoken | JWT authentication |
| helmet 8 | Security headers |
| express-rate-limit | Rate limiting |
| sharp | Image processing |
| ffmpeg-static | Video processing |
| Resend | Transactional email |
| Stripe | Payment processing |
| zod | Input validation |
| ws | WebSocket server |
| BullMQ + ioredis | Job queues (background processing) |
| Jest + Supertest | Testing |

### Production-readiness indicators

| Indicator | Status |
|-----------|--------|
| TypeScript strict mode | 0 errors |
| JWT auth on all sensitive endpoints | Yes |
| Rate limiting | Yes |
| Security headers (helmet) | Yes |
| Encrypted file storage (AES-256) | Yes |
| Signed download URLs (1-hour expiry) | Yes |
| Database connection pooling | Yes (10 connections) |
| Automated backups | Yes (Railway) |
| Error monitoring | Yes (Sentry) |
| Health check endpoint | Yes (`/api/health`) |
| SSL/TLS everywhere | Yes (Vercel + Railway) |
| WebSocket heartbeat | Yes (30s ping/pong) |
| Input validation | Yes (Zod + server-side) |
| Email validation on invites | Yes |

### Code metrics

| Metric | Value |
|--------|-------|
| Frontend screens | 19 TypeScript files, ~15,000 lines |
| Backend server | ~6,000 lines (index.js) + modular services |
| Database migrations | 7+ migration files |
| Total frontend dependencies | 28 production, 15 dev |
| Total backend dependencies | 26 production, 4 dev |

---

## 11. Operations

### Current structure

| Area | Status |
|------|--------|
| **Legal entity** | [MARCUS: LLC/C-Corp details] |
| **Bank account** | [MARCUS: Business banking status] |
| **Insurance** | [MARCUS: Any coverage?] |
| **Accounting** | [MARCUS: Bookkeeper/CPA?] |
| **IP protection** | [MARCUS: Any trademarks, provisional patents?] |

### Infrastructure costs (current)

| Service | Monthly cost | Notes |
|---------|-------------|-------|
| Vercel (frontend) | ~$0–20/mo | Free tier or Pro |
| Railway (backend + DB) | ~$5–25/mo | Usage-based |
| Google Cloud (Vision API + GCS) | ~$10–50/mo | Per-scan + storage |
| Resend (email) | ~$0–20/mo | Free tier for low volume |
| Domain (memrybox.co) | ~$15/yr | Annual |
| Sentry | ~$0–26/mo | Free tier or Team |
| PostHog | ~$0/mo | Free tier |
| **Total** | **~$30–150/mo** | Extremely lean |

### Gaps to address for B2B

| Area | Gap | Timeline |
|------|-----|----------|
| **Legal** | Terms of service for B2B clients, data processing agreements, SLA templates | Before first pilot |
| **Finance** | Revenue recognition, invoicing system, tax implications | Before first paying client |
| **Support** | SLA definitions, support channels, escalation procedures | Before first pilot |
| **Security** | SOC 2 readiness assessment, penetration testing | Before enterprise clients |
| **Compliance** | GDPR/CCPA considerations for attendee data | Before EU expansion |

---

## 12. Data Driven

### What we measure today

**Object detection metrics:**
- Confidence scores per scan (0–100%)
- Configurable threshold (default 30%, adjustable per deployment)
- Verification attempt tracking (progressive feedback after each attempt)
- Indexing status monitoring (PROCESSING → INDEXED)
- Re-registration success rates

**Product usage:**
- PostHog analytics integration for frontend events
- Sentry error tracking for reliability monitoring
- API response times (<500ms for memory retrieval)
- Upload success rates and file sizes
- WebSocket connection health (30s heartbeat)

### Analytics roadmap for B2B clients

What festival clients would want to see in their dashboard:

| Metric | Description | Value to client |
|--------|-------------|-----------------|
| **Total scans** | How many times attendees scanned their wristbands | Engagement proof for sponsors |
| **Unique scanners** | Distinct users who scanned | Reach measurement |
| **Scan-to-content ratio** | % of scanners who viewed content after unlocking | Content engagement quality |
| **Content uploads** | User-generated content volume | Community engagement signal |
| **Share rate** | % of users who shared their MemryBox | Viral coefficient |
| **Scan heatmap** | When/where scans happened during event | Operational insights |
| **Sponsor content views** | Views of sponsor-attached content | Direct sponsor ROI metric |
| **Return scans** | Users who scanned again after initial unlock | Repeat engagement |

### Data advantage

Every scan generates a data point: object ID, timestamp, confidence score, user action taken. At scale (10,000+ attendees per event), this becomes a valuable engagement dataset that no other physical-object platform captures — because QR and NFC don't know what the user did after scanning.

---

## 13. Customer Success

### Current state (B2C)

- Self-serve onboarding: users create accounts via Google OAuth, no manual setup
- In-app guided flows: 5-photo capture walkthrough, progressive scan tips
- Email notifications: share invitations, indexing completion, permission changes
- In-app notifications: processing status, bypass requests, access changes

### B2B vision: Festival client journey

```
Day 1: Sales call
  ↓ Demo the live B2C product
  ↓ Discuss wristband use case

Week 1: Pilot agreement
  ↓ Technical scoping (wristband type, attendee count, content plan)
  ↓ [MARCUS: Pricing discussion]

Month 1: Pre-event setup
  ↓ Bulk wristband registration (batch photo upload)
  ↓ Content creation (sponsor videos, artist messages, playlists)
  ↓ Staff training (how to explain scanning to attendees)
  ↓ Test scans with sample wristbands

Event day: Go live
  ↓ Attendees receive wristbands
  ↓ Signage/announcements: "Scan your wristband at memrybox.co"
  ↓ Real-time monitoring dashboard
  ↓ On-site support (Slack channel with MemryBox team)

Post-event: Analytics & renewal
  ↓ Engagement report delivered within 48 hours
  ↓ Sponsor ROI metrics
  ↓ Case study creation
  ↓ Renewal discussion for next year's event
```

### Support model for B2B

| Tier | Response time | Channels | Included in |
|------|-------------|----------|-------------|
| **Standard** | 24-hour | Email, in-app | All plans |
| **Priority** | 4-hour | Email, Slack | Growth+ |
| **Event-day** | 15-minute | Dedicated Slack, phone | Enterprise |

### Success metrics for clients

How we'd measure whether a festival client is getting value:

| Metric | Target | Measurement |
|--------|--------|-------------|
| Wristband scan rate | >15% of attendees scan | Unique scanners / total attendance |
| Content engagement | >60% of scanners view content | Content views / unlocks |
| Sponsor satisfaction | >8/10 NPS | Post-event survey |
| Repeat booking | >50% rebook for next year | Client retention rate |

---

## Appendix A: Product Screenshots

[MARCUS: Insert screenshots from memrybox.co showing:]
1. Home dashboard with MemryBox cards
2. Object photo capture flow (5 angles)
3. Memory gallery with photos/videos
4. Share modal with role selection
5. Scan screen with confidence indicator
6. Indexing progress indicator

## Appendix B: Technical Architecture Detail

See the full technical documentation at `.claude/CLAUDE.md` in the codebase, including:
- Complete API reference (30+ endpoints)
- Database schema (6 tables with relationships)
- Object detection pipeline diagrams
- State management architecture
- Deployment and CI/CD configuration

---

*This document was prepared in February 2026. Technical details reflect the current production codebase. Market data should be independently verified. Items marked `[MARCUS: ...]` require founder input before distribution.*
