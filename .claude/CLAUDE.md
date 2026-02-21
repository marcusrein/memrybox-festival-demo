# MemryBox Developer Guide

> Transform physical objects into digital memory capsules using AI-powered object recognition

---

## Table of Contents

- [What is MemryBox?](#what-is-memrybox)
- [Quick Start](#quick-start)
- [Production Status](#production-status)
- [Core Concepts](#core-concepts)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Development](#development)
- [API Reference](#api-reference)
- [Database Schema](#database-schema)
- [Key Features](#key-features)
- [Testing & Quality](#testing--quality)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Development Principles](#development-principles)

---

## What is MemryBox?

MemryBox is a production-ready mobile web application that bridges the physical and digital worlds by allowing users to attach digital memories to physical objects.

**The Magic:**
- **Create**: Take 5 photos of a special object (gift, heirloom, photo, trophy)
- **Attach**: Upload photos, videos, audio messages, and notes as "Memrys"
- **Share**: Invite others via email to access the memories
- **Unlock**: Recipients scan the physical object to unlock and view all attached memories

**Perfect for:**
- Personalized gifts with hidden digital surprises
- Preserving family heirlooms with their stories
- Adding context to old photos and keepsakes
- Creating time capsules tied to physical objects
- Collaborative memory sharing across generations

---

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL (provided by Railway)
- Google Cloud Platform account (Vision API)
- SendGrid account (email service)

### Local Development Setup

```bash
# 1. Clone and install dependencies
git clone <repo-url>
cd memrybox/mobile
npm install

# 2. Set up environment variables (see Environment Variables section)
# Create mobile/server/.env with required keys

# 3. Run database migrations
cd server
node db/migrate.cjs

# 4. Start backend (from mobile/server)
node index.js
# Server runs on http://localhost:3001

# 5. Start frontend (from mobile/ in new terminal)
npm run dev
# Frontend runs on http://localhost:5173

# 6. Build check before committing
npm run build:strict  # Must pass with 0 errors
npm run lint          # Check for linting issues
```

### Production URLs
- **Frontend**: https://memrybox.co
- **API**: https://api.memrybox.co/api
- **Health Check**: https://api.memrybox.co/api/health
- **Admin Panel**: https://memrybox.co/#/admin (desktop only)

---

## Production Status

| Category | Score | Notes |
|----------|-------|-------|
| Backend Security | 9/10 | JWT auth, encrypted storage, rate limiting |
| Frontend Quality | 9/10 | TypeScript strict mode, responsive design |
| Infrastructure | 9/10 | Auto-scaling, backups, monitoring |
| **Overall Readiness** | **~92%** | Production-ready for public launch |

**Build Health:** `npm run build:strict` passes with 0 errors ✓

---

## Core Concepts

### MemryBox
A digital container linked to a physical object. Each MemryBox has:
- **Object Photos**: 5 reference images for AI recognition
- **Trigger Type**: `OBJECT` (AI-scanned) or `QR_CODE` (legacy)
- **Object Name**: User-friendly label (e.g., "Mom's Necklace")
- **QR ID**: Unique identifier
- **Indexing Status**: `PROCESSING` → `INDEXED` (takes ~30 min)
- **Access Control**: Owner, editors, viewers via email invites

### Memry
A piece of content inside a MemryBox:
- **Types**: Photo, video, audio recording, text note
- **Storage**: Encrypted in Google Cloud Storage
- **Metadata**: Name, description, timestamp, file type
- **Size Limit**: 3GB total per MemryBox

### Object Recognition Flow
1. **Registration**: User captures 5 photos from different angles
2. **ML Training**: Google Vision API indexes the object (~30 minutes)
3. **Verification**: Creator tests scanning before sharing
4. **Scanning**: Anyone with access takes a photo → API matches → unlocks
5. **Access Window**: 24-hour unlock window per scan

### Sharing & Permissions
- **Owner**: Full control, can delete MemryBox
- **Editor**: Can add/remove memories, cannot delete box
- **Viewer**: Can view memories only, no editing
- **Invites**: Email-based with acceptance flow

---

## Architecture

### User Flow Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                       HOME SCREEN                           │
│  ┌─────────────────────┐     ┌──────────────────────────┐  │
│  │ "Open MemryBox"     │     │ "Create MemryBox"        │  │
│  │  (Explore Mode)     │     │  (Create Mode)           │  │
│  └──────────┬──────────┘     └───────────┬──────────────┘  │
└─────────────┼────────────────────────────┼─────────────────┘
              │                            │
              v                            v
    ┌──────────────────┐      ┌─────────────────────────┐
    │ UnifiedScanScreen│      │ TriggerTypeSelectorScreen│
    │                  │      │                         │
    │ • QR Detection   │      │ "Take 5 photos of       │
    │ • Object Scan    │      │  your object"           │
    │ • Camera Feed    │      └────────────┬────────────┘
    └─────────┬────────┘                   │
              │                            v
              │              ┌──────────────────────────┐
              │              │ ObjectPhotoCaptureScreen │
              │              │                          │
              │              │ 1. Top view              │
              │              │ 2. Front view            │
              │              │ 3. Side view             │
              │              │ 4. Back view             │
              │              │ 5. Angled view           │
              │              └────────────┬─────────────┘
              │                           │
              v                           v
    ┌──────────────────┐      ┌──────────────────────────┐
    │ Match Found!     │      │ ObjectSetupConfirmScreen │
    │                  │      │                          │
    │ Confidence: 87%  │      │ • Name your object       │
    └─────────┬────────┘      │ • Add description        │
              │               │ • Submit for indexing    │
              │               └────────────┬─────────────┘
              │                            │
              v                            v
    ┌──────────────────┐      ┌──────────────────────────┐
    │ MemoryGallery    │      │ API: register-complete   │
    │ Screen           │      │                          │
    │                  │      │ → Google Vision API      │
    │ • View memories  │      │ → ML indexing (~30 min)  │
    │ • Add new memory │      │ → Status: PROCESSING     │
    │ • Share box      │      └────────────┬─────────────┘
    │ • Manage access  │                   │
    └──────────────────┘                   v
                              ┌──────────────────────────┐
                              │ Indexing complete        │
                              │ Status: INDEXED          │
                              │                          │
                              │ Ready for test scan!     │
                              └──────────────────────────┘
```

### Object Detection Pipeline

```
Registration (Creator):
┌──────────┐    ┌───────────────┐    ┌──────────────┐    ┌────────────┐
│ Capture  │ -> │ Upload to GCS │ -> │ Vision API   │ -> │ Indexing   │
│ 5 Photos │    │ (encrypted)   │    │ Product      │    │ (~30 min)  │
│          │    │               │    │ Search       │    │            │
└──────────┘    └───────────────┘    └──────────────┘    └────────────┘

Scanning (Anyone with Access):
┌──────────┐    ┌───────────────┐    ┌──────────────┐    ┌────────────┐
│ Take     │ -> │ POST /api/    │ -> │ Vision API   │ -> │ Match      │
│ Photo    │    │ object/detect │    │ matches      │    │ Found!     │
│          │    │               │    │ (confidence) │    │ Unlock 24h │
└──────────┘    └───────────────┘    └──────────────┘    └────────────┘
```

### State Management

```typescript
// Zustand Store (services/store.ts)
interface AppState {
  currentMemryBoxQrId: string | null
  currentMemryBox: MemryBox | null
  memories: Memory[]
  sharedMemryBoxes: SharedMemryBox[]
  mode: 'explore' | 'create'
  // ... plus actions
}
```

---

## Tech Stack

### Frontend
- **Framework**: React 18 with TypeScript (strict mode)
- **Build Tool**: Vite
- **State**: Zustand
- **Auth**: Dynamic.xyz (wallet + OAuth)
- **UI Library**: Lucide Icons, Phosphor Icons (duotone)
- **Animations**: AutoAnimate, Framer Motion
- **Camera**: react-camera-pro
- **QR Detection**: jsQR (client-side)
- **Styling**: Tailwind CSS
- **Hosting**: Vercel

### Backend
- **Runtime**: Node.js (CommonJS)
- **Framework**: Express.js
- **Database**: PostgreSQL (Railway)
- **ORM**: Raw SQL with pg client (connection pooling)
- **Auth**: JWT (jsonwebtoken)
- **File Storage**: Google Cloud Storage (encrypted)
- **Object Recognition**: Google Vision API Product Search
- **Email**: SendGrid
- **Hosting**: Railway (auto-scaling)

### Infrastructure
- **CI/CD**: GitHub Actions + Vercel + Railway auto-deploy
- **Monitoring**: Railway metrics, Vercel Analytics
- **Backups**: Automated PostgreSQL backups (Railway)
- **SSL**: Automatic via Vercel & Railway

---

## Project Structure

### Directory Overview

```
memrybox/
├── mobile/                          # Main application directory
│   ├── src/                         # Frontend source
│   │   ├── screens/                 # Full-page views
│   │   │   ├── HomeScreen.tsx           # Dashboard (create/explore modes)
│   │   │   ├── UnifiedScanScreen.tsx    # QR + Object scanner
│   │   │   ├── MemoryGalleryScreen.tsx  # View/manage memories
│   │   │   ├── ManageMemryBoxesScreen.tsx # CRUD for boxes
│   │   │   ├── ObjectPhotoCaptureScreen.tsx # 5-photo capture
│   │   │   ├── ObjectSetupConfirmScreen.tsx # Registration confirm
│   │   │   ├── ObjectSetupMetadataScreen.tsx # Name/description
│   │   │   ├── TriggerTypeSelectorScreen.tsx # Choose trigger type
│   │   │   ├── CheckoutScreen.tsx       # Payment flow
│   │   │   └── InfoScreen.tsx           # Landing page
│   │   │
│   │   ├── components/              # Reusable components
│   │   │   ├── ShareModal.tsx           # Email invite modal
│   │   │   ├── MediaViewerModal.tsx     # Image/video viewer
│   │   │   ├── AddMemoryModal.tsx       # Upload memories
│   │   │   ├── ConfidenceBar.tsx        # Detection confidence UI
│   │   │   ├── IndexingBanner.tsx       # Processing status
│   │   │   ├── BottomTabBar.tsx         # Navigation tabs
│   │   │   ├── ModeBar.tsx              # Create/explore toggle
│   │   │   └── UnifiedMemryBoxCard.tsx  # Box list item
│   │   │
│   │   ├── services/                # Business logic
│   │   │   ├── api.ts                   # API client (axios)
│   │   │   └── store.ts                 # Zustand state store
│   │   │
│   │   ├── hooks/                   # Custom React hooks
│   │   │   ├── useMediaDownload.ts      # Authenticated downloads
│   │   │   └── useResponsiveModal.ts    # Mobile bottom sheets
│   │   │
│   │   ├── config/                  # Configuration
│   │   │   └── constants.ts             # API_CONFIG, feature flags
│   │   │
│   │   ├── types/                   # TypeScript definitions
│   │   │   └── index.ts                 # Shared interfaces
│   │   │
│   │   └── App.tsx                  # Root component
│   │
│   ├── server/                      # Backend server
│   │   ├── index.js                     # Main Express server (~6000 lines)
│   │   │
│   │   ├── db/                      # Database layer
│   │   │   ├── client.cjs               # PostgreSQL connection pool
│   │   │   ├── DatabaseService.cjs      # All CRUD operations
│   │   │   └── migrations/              # SQL migration scripts
│   │   │       ├── 001_initial_schema.sql
│   │   │       ├── 002_add_shares.sql
│   │   │       └── ...
│   │   │
│   │   ├── services/                # External integrations
│   │   │   ├── productSearch.cjs        # Google Vision Product Search
│   │   │   ├── vision.cjs               # Vision API client setup
│   │   │   ├── memryboxStorage.cjs      # GCS encrypted storage
│   │   │   └── emailService.cjs         # SendGrid email templates
│   │   │
│   │   ├── routes/                  # API route modules
│   │   │   └── object-detection.js      # /api/object/* endpoints
│   │   │
│   │   ├── scripts/                 # Utility scripts
│   │   │   ├── cleanup-test-objects.cjs # Remove test data
│   │   │   └── verify-object-photos.cjs # Check Vision API status
│   │   │
│   │   └── docs/                    # Backend documentation
│   │       ├── BACKUP_RESTORE.md        # Railway backup procedures
│   │       └── OBJECT_SCANNING_STATUS.md # Detection system docs
│   │
│   ├── package.json                 # Frontend dependencies
│   ├── vite.config.ts               # Vite build config
│   ├── tsconfig.json                # TypeScript strict config
│   └── tailwind.config.js           # Tailwind CSS config
│
└── .claude/                         # AI assistant documentation
    ├── CLAUDE.md                    # This file
    └── MOBILE_APP_STATUS.md         # Feature status matrix
```

### Key Files Explained

#### Frontend Core
- **`App.tsx`**: Root component, routing logic, auth handling
- **`store.ts`**: Global state (current box, memories, mode)
- **`api.ts`**: All API calls with JWT auth headers
- **`constants.ts`**: `API_CONFIG.BASE_URL`, feature flags

#### Backend Core
- **`server/index.js`**: Express server, all routes, WebSocket, auth middleware
- **`DatabaseService.cjs`**: All database queries (users, boxes, memories, shares)
- **`productSearch.cjs`**: Vision API integration (register, detect, delete)
- **`memryboxStorage.cjs`**: GCS upload/download with encryption

---

## Development

### Environment Variables

Create `mobile/server/.env`:

```bash
# Database (Railway provides this)
DATABASE_URL=postgresql://postgres:password@host:port/database
DB_ENABLED=true

# Google Cloud Platform
GCP_PROJECT_ID=vision-api-product-memrybox
GCS_BUCKET_NAME=dec25-vision-bucket
GOOGLE_APPLICATION_CREDENTIALS_JSON='{"type":"service_account",...}'

# API Configuration
API_DOMAIN=https://api.memrybox.co  # or http://localhost:3001 for dev
JWT_SECRET=your-secret-key-here-generate-secure-random-string
PORT=3001

# Email Service (SendGrid)
SENDGRID_API_KEY=SG.xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
SENDGRID_FROM_EMAIL=noreply@memrybox.co

# Optional: Feature Flags
ENABLE_CRYPTO_GIFTS=true
ENABLE_VOICE_NOTES=true
```

### Common Commands

```bash
# Development Workflow
cd mobile
npm run dev                           # Start frontend dev server (Vite)
# In another terminal:
cd mobile/server && node index.js     # Start backend server

# Building & Quality Checks
npm run build:strict                  # TypeScript strict build (MUST PASS)
npm run lint                          # ESLint check
npm run type-check                    # TypeScript validation

# Database Management
cd mobile/server
node db/migrate.cjs                   # Run migrations
node db/migrate.cjs --rollback        # Rollback last migration

# Testing & Debugging
node scripts/verify-object-photos.cjs                    # Check Vision API status
node scripts/cleanup-test-objects.cjs --all-test         # Clean test data
node scripts/cleanup-test-objects.cjs --user email@test.com  # Clean user data

# Production Deployment (automatic via git push)
git push origin main                  # Deploy to production
git push origin staging               # Deploy to staging

# Manual Health Checks
curl https://api.memrybox.co/api/health
curl https://memrybox.co              # Should load landing page
```

### Development Workflow

1. **Create Feature Branch**
   ```bash
   git checkout staging
   git pull origin staging
   git checkout -b feature/your-feature-name
   ```

2. **Make Changes**
   - Edit code in `mobile/src/` or `mobile/server/`
   - Test locally with dev servers running
   - Check console for errors

3. **Quality Checks**
   ```bash
   npm run build:strict  # MUST PASS
   npm run lint          # Fix any issues
   ```

4. **Commit & Push**
   ```bash
   git add .
   git commit -m "feat: your feature description"
   git push origin feature/your-feature-name
   ```

5. **Merge to Staging**
   ```bash
   git checkout staging
   git merge feature/your-feature-name
   git push origin staging
   # Verify on staging deployment
   ```

6. **Deploy to Production**
   ```bash
   git checkout main
   git merge staging
   git push origin main
   # Automatic deployment to production
   ```

---

## API Reference

### Authentication
All authenticated endpoints require JWT token in header:
```
Authorization: Bearer <jwt_token>
```

### Core Endpoints

#### MemryBox Management
```bash
# Create new MemryBox (object detection)
POST /api/object/register-complete
Body: { name, description, objectPhotos: [base64...], userId }
Returns: { qrId, status: 'PROCESSING' }

# Get MemryBox details
GET /api/mobile/qr/:qrId
Auth: Required if private
Returns: { qrId, objectName, triggerType, memories, shares, indexingStatus }

# Update MemryBox
PATCH /api/mobile/qr/:qrId
Body: { name?, description?, tags? }
Returns: { success, memrybox }

# Delete MemryBox
DELETE /api/mobile/qr/:qrId
Returns: { success }

# Get user's MemryBoxes
GET /api/mobile/memryboxes
Returns: { memryboxes: [...], sharedMemryBoxes: [...] }

# Get shared MemryBoxes
GET /api/mobile/shared-with-me
Returns: { sharedMemryBoxes: [...] }
```

#### Object Detection
```bash
# Detect object from photo
POST /api/object/detect
Body: { image: base64, userId }
Returns: {
  success: true,
  memrybox: {...},
  confidence: 87.5,
  threshold: 70
}

# Verify detection (test scan)
POST /api/object/verify-detection
Body: { qrId, success: boolean, confidence?, attemptNumber }
Returns: { success, canReregister?, attemptsRemaining? }

# Re-register object photos
POST /api/object/reregister
Body: { qrId, objectPhotos: [base64...] }
Returns: { success, status: 'PROCESSING' }

# Get detection status
GET /api/object/status/:qrId
Returns: { qrId, indexingStatus, verified, verificationAttempts }
```

#### Memory Management
```bash
# Upload memory
POST /api/mobile/qr/:qrId/memory
Body: FormData { file, name, description, type }
Returns: { success, memory }

# Get memories for box
GET /api/mobile/qr/:qrId/memories
Returns: { memories: [...] }

# Download memory (authenticated)
GET /api/mobile/memory/:memoryId/download
Returns: Signed GCS URL (expires in 1 hour)

# Delete memory
DELETE /api/mobile/memory/:memoryId
Returns: { success }

# Bulk delete memories
POST /api/mobile/memories/bulk-delete
Body: { memoryIds: [id1, id2, ...] }
Returns: { success, deleted: count }
```

#### Sharing & Access
```bash
# Share MemryBox via email
POST /api/mobile/qr/:qrId/share
Body: { email, role: 'owner'|'editor'|'viewer' }
Returns: { success, invite }

# Get pending invites
GET /api/mobile/invites
Returns: { invites: [...] }

# Accept invite
POST /api/mobile/invites/:inviteId/accept
Returns: { success, share }

# Revoke access
DELETE /api/mobile/qr/:qrId/share/:shareId
Returns: { success }

# Update share permissions
PATCH /api/mobile/qr/:qrId/share/:shareId
Body: { role: 'editor'|'viewer' }
Returns: { success, share }
```

#### Notifications

```bash
# Get user notifications
GET /api/mobile/notifications
Returns: { success, data: [notifications] }

# Dismiss notification
POST /api/mobile/notifications/:notificationId/dismiss
Returns: { success }
```

**Notification Types:**
- `indexing_complete`: Object recognition finished processing
- `bypass_request`: Recipient having trouble scanning
- `bypass_enabled`: Owner granted temporary access
- `permissions_changed`: MemryBox type changed, affecting user's access

#### Unlocking
```bash
# Unlock MemryBox (after successful scan)
POST /api/mobile/qr/:qrId/unlock
Body: { userId }
Returns: { success, expiresAt: timestamp }

# Check unlock status
GET /api/mobile/qr/:qrId/unlock-status
Returns: { unlocked: boolean, expiresAt?: timestamp }

# Grant temporary access (owner only)
POST /api/mobile/qr/:qrId/grant-access
Body: { userId, duration: 86400 }
Returns: { success, expiresAt }
```

#### User Management
```bash
# Get user profile
GET /api/mobile/user/profile
Returns: { userId, email, name, createdAt }

# Update profile
PATCH /api/mobile/user/profile
Body: { name?, email? }
Returns: { success, user }
```

#### Health & Status
```bash
# API health check
GET /api/health
Returns: {
  status: 'ok',
  database: 'connected',
  timestamp,
  version
}

# Database status
GET /api/status/database
Auth: Admin only
Returns: { tables, counts, health }
```

### Error Responses

All errors follow this format:
```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "statusCode": 400
}
```

Common error codes:
- `AUTH_REQUIRED` (401): Missing or invalid JWT token
- `FORBIDDEN` (403): Insufficient permissions
- `NOT_FOUND` (404): Resource not found
- `VALIDATION_ERROR` (400): Invalid input data
- `RATE_LIMIT_EXCEEDED` (429): Too many requests
- `SERVER_ERROR` (500): Internal server error

---

## Database Schema

### Tables Overview

```sql
-- Users table
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(255),
  wallet_address VARCHAR(255),
  created_at TIMESTAMP DEFAULT NOW()
);

-- MemryBoxes table
CREATE TABLE memryboxes (
  id SERIAL PRIMARY KEY,
  qr_id VARCHAR(255) UNIQUE NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  object_name VARCHAR(255) NOT NULL,
  description TEXT,
  trigger_type VARCHAR(50) DEFAULT 'OBJECT',  -- 'OBJECT' or 'QR_CODE'
  indexing_status VARCHAR(50) DEFAULT 'PROCESSING',  -- 'PROCESSING' or 'INDEXED'
  verified BOOLEAN DEFAULT FALSE,
  verification_attempts INTEGER DEFAULT 0,
  tags TEXT[],
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Memories table (media files)
CREATE TABLE memories (
  id SERIAL PRIMARY KEY,
  memrybox_id INTEGER REFERENCES memryboxes(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  media_type VARCHAR(50),  -- 'image', 'video', 'audio', 'text'
  gcs_path VARCHAR(500),   -- Google Cloud Storage path
  file_size BIGINT,        -- bytes
  mime_type VARCHAR(100),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Shares table (access control)
CREATE TABLE shares (
  id SERIAL PRIMARY KEY,
  memrybox_id INTEGER REFERENCES memryboxes(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(50) NOT NULL,  -- 'owner', 'editor', 'viewer'
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(memrybox_id, user_id)
);

-- Invites table (pending shares)
CREATE TABLE invites (
  id SERIAL PRIMARY KEY,
  memrybox_id INTEGER REFERENCES memryboxes(id) ON DELETE CASCADE,
  inviter_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL,
  token VARCHAR(255) UNIQUE NOT NULL,
  accepted BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  expires_at TIMESTAMP
);

-- Unlocks table (24-hour access windows)
CREATE TABLE unlocks (
  id SERIAL PRIMARY KEY,
  memrybox_id INTEGER REFERENCES memryboxes(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMP DEFAULT NOW(),
  expires_at TIMESTAMP NOT NULL,
  UNIQUE(memrybox_id, user_id)  -- One active unlock per user per box
);
```

### Key Relationships

```
users (1) ─────< (N) memryboxes
  │
  └─< (N) memories
  │
  └─< (N) shares
  │
  └─< (N) unlocks

memryboxes (1) ─────< (N) memories
         │
         └─< (N) shares
         │
         └─< (N) invites
         │
         └─< (N) unlocks
```

---

## Key Features

### 1. AI-Powered Object Recognition
- **Technology**: Google Vision API Product Search
- **Training Time**: ~30 minutes per object
- **Accuracy**: 70%+ confidence threshold
- **Best Practices**:
  - Unique objects work best (handmade, heirlooms, photos)
  - Avoid generic items (soda cans, plain mugs)
  - 5 photos from different angles maximize accuracy

### 2. Test Scan Verification
- Creators must verify scanning works before sharing
- Progressive tips after each failed attempt
- Re-registration option after 3 failed attempts
- Confidence bar shows detection strength vs threshold

### 3. Secure Memory Storage
- All media files encrypted at rest in GCS
- Pull payment pattern (authenticated download URLs)
- Signed URLs expire after 1 hour
- SSL/TLS encryption in transit

### 4. Flexible Sharing Model
- **Owner**: Full control, can delete MemryBox
- **Editor**: Add/remove memories, manage content
- **Viewer**: View-only access
- Email invitations with token-based acceptance

### 5. 24-Hour Unlock Windows
- Must physically scan object to unlock
- Access expires after 24 hours
- Re-scan anytime to renew access
- Prevents unauthorized access without physical object

### 6. Gift Mode
- Hide messages/memories until first scan
- Perfect for birthday surprises, proposals, time capsules
- Recipient must have physical object to reveal

### 7. Bulk Operations
- Upload up to 10 photos/videos at once
- Optional naming for each file
- Multi-select for bulk delete
- Progress tracking for uploads

### 8. Mobile-First Design
- Responsive bottom sheets on mobile
- Desktop modals for larger screens
- Touch-optimized UI
- Progressive Web App (PWA) support

### 9. Real-Time Updates
- WebSocket connection for live updates
- Processing status notifications
- Share invitation alerts
- Memory upload progress

### 10. EXIF Orientation Handling
- Automatic rotation for vertical photos
- Preserves original quality
- Consistent display across devices

### 11. Flexible MemryBox Type Switching
- Switch between Personal, Gallery, and Collaborative anytime
- All data preserved: narrations, memories, arrangements
- Affected users notified via in-app notification + email
- Reversible changes: switch back without data loss

---

## Testing & Quality

### Pre-Commit Checklist

```bash
# 1. Build must pass
npm run build:strict  # Zero errors required

# 2. Linting must pass
npm run lint  # Fix all warnings

# 3. Manual testing
# - Test on mobile device (iPhone Safari, Android Chrome)
# - Test camera access permissions
# - Test object detection with real objects
# - Verify sharing flow end-to-end

# 4. Check console for errors
# - No React warnings
# - No network errors
# - No unhandled promise rejections
```

### Manual Testing Flows

#### Create MemryBox Flow
1. Navigate to Home → "Create MemryBox"
2. Take 5 photos of a unique object
3. Name and describe the object
4. Submit for indexing
5. Wait ~30 minutes
6. Check status shows "INDEXED"
7. Perform test scan verification
8. Add memories (photo, video, audio)
9. Share with email invite

#### Scan MemryBox Flow
1. Navigate to Home → "Open MemryBox"
2. Point camera at object
3. Take photo
4. Verify detection confidence > 70%
5. Access unlocked for 24 hours
6. View all memories
7. Verify cannot edit (if viewer role)

#### Sharing Flow
1. Owner opens MemryBox
2. Tap "Share" button
3. Enter recipient email
4. Select role (owner/editor/viewer)
5. Recipient receives email
6. Recipient accepts invite
7. Recipient scans object to unlock
8. Verify permissions match role

---

## Deployment

### Automatic Deployment

Both frontend and backend deploy automatically on git push:

```bash
# Deploy to production
git push origin main
# → Frontend deploys to Vercel (memrybox.co)
# → Backend deploys to Railway (api.memrybox.co)

# Deploy to staging
git push origin staging
# → Frontend deploys to Vercel staging
# → Backend deploys to Railway staging
```

### Deployment Checklist

#### Before Deploying to Production
- [ ] `npm run build:strict` passes
- [ ] `npm run lint` passes
- [ ] Manual testing complete on staging
- [ ] Database migrations tested
- [ ] Environment variables updated
- [ ] API health check passes
- [ ] Object detection working
- [ ] Email sending working

#### After Deployment
- [ ] Check health endpoint: `curl https://api.memrybox.co/api/health`
- [ ] Verify frontend loads: https://memrybox.co
- [ ] Test login flow
- [ ] Test object detection
- [ ] Test file uploads
- [ ] Check Railway logs for errors
- [ ] Check Vercel deployment logs

### Rollback Procedure

If production has critical issues:

```bash
# 1. Revert to previous commit
git revert HEAD
git push origin main

# 2. Or rollback to specific commit
git reset --hard <commit-hash>
git push -f origin main

# 3. Verify services are healthy
curl https://api.memrybox.co/api/health

# 4. Check Railway logs
# Go to Railway dashboard → memrybox-api → Deployments → Logs
```

### Environment-Specific URLs

| Environment | Frontend | Backend |
|-------------|----------|---------|
| **Production** | https://memrybox.co | https://api.memrybox.co/api |
| **Staging** | https://staging.memrybox.co | https://staging-api.memrybox.co/api |
| **Local** | http://localhost:5173 | http://localhost:3001/api |

---

## Troubleshooting

### Common Issues

#### Build Fails with TypeScript Errors
```bash
# Problem: `npm run build:strict` fails
# Solution: Fix TypeScript errors in strict mode

# Check specific errors
npx tsc --noEmit

# Common fixes:
# - Add type annotations to function parameters
# - Handle null/undefined cases
# - Fix implicit 'any' types
```

#### Object Detection Not Working
```bash
# Problem: Objects not being detected or confidence too low

# 1. Check Vision API status
node scripts/verify-object-photos.cjs

# 2. Verify indexing completed
# Check memrybox.indexing_status === 'INDEXED'

# 3. Check object photos quality
# - 5 photos from different angles
# - Good lighting
# - Unique object features visible

# 4. Check Vision API logs in GCP console
# Go to Google Cloud Console → Vision API → Logs
```

#### Database Connection Errors
```bash
# Problem: "Error connecting to database"

# 1. Check DATABASE_URL is set
echo $DATABASE_URL

# 2. Verify Railway database is running
# Go to Railway dashboard → Database → Status

# 3. Test connection locally
node -e "const { Pool } = require('pg'); const pool = new Pool({ connectionString: process.env.DATABASE_URL }); pool.query('SELECT NOW()').then(r => console.log(r.rows)).catch(console.error)"

# 4. Check SSL settings
# Railway requires SSL: { rejectUnauthorized: false }
```

#### File Upload Failures
```bash
# Problem: "Failed to upload memory"

# 1. Check GCS credentials
# Verify GOOGLE_APPLICATION_CREDENTIALS_JSON is set

# 2. Check bucket permissions
# Service account needs Storage Object Creator role

# 3. Check file size
# Max 100MB per file (check backend limits)

# 4. Check CORS settings
# GCS bucket needs CORS configured for memrybox.co

# 5. View server logs
# Railway dashboard → Logs → Filter "upload"
```

#### Email Invites Not Sending
```bash
# Problem: "Failed to send invite email"

# 1. Check SendGrid API key
echo $SENDGRID_API_KEY

# 2. Verify sender email
# Must be verified in SendGrid dashboard

# 3. Check SendGrid quota
# Free tier: 100 emails/day

# 4. View SendGrid logs
# SendGrid dashboard → Activity → Filter by status
```

#### WebSocket Connection Drops
```bash
# Problem: Real-time updates not working

# 1. Check WebSocket endpoint
# Should connect to wss://api.memrybox.co

# 2. Check Railway logs for WebSocket errors
# Railway dashboard → Logs → Filter "websocket"

# 3. Verify heartbeat working
# Client sends ping every 30s, server responds with pong

# 4. Check browser console
# Look for WebSocket disconnect errors
```

#### Camera Not Working
```bash
# Problem: "Camera access denied" or black screen

# 1. Check HTTPS
# Camera requires HTTPS (or localhost)

# 2. Check browser permissions
# Settings → Site permissions → Camera → Allow

# 3. Check device has camera
# navigator.mediaDevices.getUserMedia check

# 4. Try different browser
# Safari on iOS, Chrome on Android
```

### Debugging Tips

```bash
# Backend debugging
# Add console.log statements in server/index.js
# Check Railway logs in real-time
# Railway dashboard → Logs → Live tail

# Frontend debugging
# Open browser DevTools → Console
# Check Network tab for API calls
# Use React DevTools extension

# Database debugging
# Connect to Railway PostgreSQL
railway connect postgres
# Run queries to check data
SELECT * FROM memryboxes WHERE qr_id = 'xxx';
SELECT * FROM unlocks WHERE user_id = 123;

# Vision API debugging
# Check GCP console → Vision API → Metrics
# View API call logs and error rates
```

### Getting Help

1. **Check Documentation**
   - This file (CLAUDE.md)
   - `.claude/MOBILE_APP_STATUS.md`
   - `mobile/server/docs/`

2. **Review Logs**
   - Railway backend logs
   - Vercel frontend logs
   - Browser console errors
   - Google Cloud logs

3. **Test Locally**
   - Reproduce issue in local dev environment
   - Check for environment-specific problems

---

## Development Principles

### Code Quality Standards

1. **Keep Changes Minimal**
   - Only modify what's necessary
   - Avoid refactoring unrelated code
   - One feature per PR

2. **TypeScript Strict Mode**
   - `npm run build:strict` must pass
   - No implicit `any` types
   - Handle null/undefined cases
   - Type all function parameters

3. **No Over-Engineering**
   - Don't add features beyond requirements
   - Simple solutions over complex abstractions
   - Three similar lines > premature abstraction
   - No feature flags for one-time changes

4. **Consistent Patterns**
   - Use `API_CONFIG.BASE_URL` for all API calls
   - Follow existing component patterns
   - Match naming conventions
   - Backend uses `displayName` computed fields

5. **Security First**
   - JWT authentication on all sensitive endpoints
   - Rate limiting on API routes
   - Input validation server-side
   - Encrypted storage for media files
   - Pull payment pattern for downloads

6. **Mobile-First**
   - Test on real devices (iOS Safari, Android Chrome)
   - Touch-optimized UI (44px minimum tap targets)
   - Responsive design (mobile → desktop)
   - Handle slow networks gracefully

7. **Error Handling**
   - User-friendly error messages
   - Log errors server-side
   - Graceful degradation
   - Don't expose internal errors to users

### Git Workflow

```bash
# Feature development
staging → feature branch → staging → main

# Hotfix
main → hotfix branch → main (+ cherry-pick to staging)

# Commit messages
feat: add bulk memory upload
fix: correct EXIF orientation handling
chore: update dependencies
docs: improve API documentation
```

### Code Review Checklist

- [ ] TypeScript strict mode passes
- [ ] No console errors or warnings
- [ ] Mobile tested (iOS + Android)
- [ ] API endpoints secured with auth
- [ ] Error handling implemented
- [ ] Loading states shown
- [ ] Consistent with existing patterns
- [ ] No commented-out code
- [ ] Environment variables documented

---

## Additional Resources

### Documentation
- `.claude/MOBILE_APP_STATUS.md` - Feature status and roadmap
- `mobile/server/docs/BACKUP_RESTORE.md` - Database backup procedures
- `mobile/server/docs/OBJECT_SCANNING_STATUS.md` - Vision API details

### External Links
- [Google Vision API Docs](https://cloud.google.com/vision/docs/detecting-objects)
- [Railway Docs](https://docs.railway.app/)
- [Vercel Docs](https://vercel.com/docs)
- [PostgreSQL Docs](https://www.postgresql.org/docs/)

### Support
- **Production Issues**: Check Railway & Vercel dashboards
- **API Questions**: See API Reference section above
- **Feature Requests**: Create GitHub issue
- **Bug Reports**: Include reproduction steps, logs, environment

---

**Last Updated**: January 2026
**Version**: 1.0.0
**Status**: Production-ready (~92%)
