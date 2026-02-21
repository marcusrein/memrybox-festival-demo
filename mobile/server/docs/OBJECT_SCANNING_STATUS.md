# Object Scanning System - Status & Roadmap

> **Last Updated:** December 19, 2025
> **Branch:** `main`

---

## Executive Summary

MemryBox now supports **object-based triggers** as the PRIMARY method for accessing memories. Users register physical objects (jewelry, toys, keepsakes) and scan them with their camera to unlock memories.

**🎉 STREAMLINED FLOW** - Detected objects go DIRECTLY to gallery. No more intermediate "Unknown Object" screens!

| Component | Status |
|-----------|--------|
| Google Vision API Integration | ✅ Complete (background) |
| GCS Photo Storage | ✅ Complete |
| Reference Image Linking | ✅ Complete |
| Frontend Scanner UI | ✅ Complete |
| Vision API Indexing | ⏳ 30 min delay (time-tracked) |
| **CLIP + Pinecone** | ⚠️ **Disabled** (returns 99.8% for all) |
| **Vision-Only Mode** | ✅ **Active** |
| **Direct-to-Gallery Flow** | ✅ Complete |
| **Multi-Match Selection** | ✅ Complete |
| **Manage MemryBoxes Screen** | ✅ Complete |
| **Full Delete (Vision+GCS)** | ✅ Complete |
| **Vision API Product Cleanup** | ✅ Complete |
| **Indexing Status Time-Tracking** | ✅ Complete |
| **ObjectRouterScreen** | ❌ DEPRECATED |
| **Gift Flow in Share** | ✅ Complete (Dec 14) |
| **DisplayName Architecture** | ✅ Complete (Dec 14) |
| **Test Scan Verification** | ✅ **NEW** (Dec 19) |
| **Admin Desktop Support** | ✅ **NEW** (Dec 19) |

---

## Current Architecture (Hybrid Mode)

```
┌─────────────────────────────────────────────────────────────────┐
│                 HYBRID OBJECT SCANNING FLOW                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  REGISTRATION (User creates MemryBox with object trigger)       │
│  ─────────────────────────────────────────────────────────      │
│                                                                 │
│  1. Capture 5 reference photos (different angles)               │
│     └─ ReferencePhotoCapture.tsx                                │
│                                                                 │
│  2. Upload to Google Cloud Storage                              │
│     └─ POST /api/object/register-complete                       │
│     └─ gs://dec25-vision-bucket/objects/{objectId}/ref_*.jpg    │
│                                                                 │
│  3. Create Vision API Product                                   │
│     └─ productSearch.cjs → createProduct()                      │
│                                                                 │
│  4. Link reference images to product                            │
│     └─ productSearch.cjs → addReferenceImages()                 │
│                                                                 │
│  5. ✨ Generate CLIP embeddings (INSTANT!)                      │
│     └─ clipEmbedding.cjs → getEmbeddings()                      │
│     └─ vectorStore.cjs → storeObject()                          │
│     └─ Stored in Pinecone: memrybox-objects index               │
│                                                                 │
│  6. Vision API indexes in background (20-30 min)                │
│     └─ No user wait required! CLIP provides instant search      │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  SCANNING (User scans object to unlock MemryBox)                │
│  ───────────────────────────────────────────────                │
│                                                                 │
│  1. User taps "Open MemryBox" on HomeScreen                     │
│     └─ Navigates to UnifiedScanScreen.tsx                       │
│                                                                 │
│  2. User presses "Scan" button (manual trigger)                 │
│     └─ Captures single frame from webcam                        │
│                                                                 │
│  3. Check for QR code first (fast, local)                       │
│     └─ jsQR library - instant client-side detection             │
│     └─ If found → navigate to QR router                         │
│                                                                 │
│  4. If no QR → Try object detection                             │
│     └─ POST /api/object/detect                                  │
│     └─ CLIP first (instant), Vision API backup                  │
│                                                                 │
│  5. Show results overlay                                        │
│     └─ Found: "Open MemryBox" button                            │
│     └─ Not found: "Create New" / "Scan Again" options           │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## GCP Configuration

### Current Setup

| Setting | Value |
|---------|-------|
| Project ID | `vision-api-product-memrybox` |
| Location | `us-east1` |
| GCS Bucket | `dec25-vision-bucket` |
| Product Set | `memrybox_objects_v1` |
| Service Account | `memrybox-vision-api@vision-api-product-memrybox.iam.gserviceaccount.com` |

### Environment Variables

```env
# .env (mobile/server/)

# Google Vision (Primary)
GCP_PROJECT_ID=vision-api-product-memrybox
GCP_LOCATION=us-east1
GOOGLE_APPLICATION_CREDENTIALS=./gcp-service-account.json
GCS_BUCKET_NAME=dec25-vision-bucket
DETECT_SCORE_THRESHOLD=0.5
DETECT_MAX_RESULTS=5

# CLIP + Pinecone (Instant Fallback)
REPLICATE_API_TOKEN=your-replicate-token    # https://replicate.com/account/api-tokens
PINECONE_API_KEY=your-pinecone-key          # https://app.pinecone.io/
PINECONE_INDEX=memrybox-objects             # 768 dimensions, cosine metric
```

### Required Permissions

The service account needs:
- **Storage Object Creator** - Upload reference images to GCS
- **Storage Object Viewer** - Read images from GCS (for Vision API to index)
- **Vision AI Admin** - Create products and search

**Important:** Run this command to grant Vision API read access to your bucket:
```bash
gsutil iam ch serviceAccount:memrybox-vision-api@vision-api-product-memrybox.iam.gserviceaccount.com:objectViewer gs://dec25-vision-bucket
```

---

## Registered Objects

Run `node scripts/verify-object-photos.cjs` to see current status.

**Note:** Test objects have been cleaned up. Use the cleanup script to remove test data:

```bash
# List all objects
node scripts/cleanup-test-objects.cjs

# Delete all test_* objects
node scripts/cleanup-test-objects.cjs --all-test

# Delete specific object
node scripts/cleanup-test-objects.cjs test_statue_of_liberty
```

---

## API Endpoints

### Detection
```
POST /api/object/detect
Body: { image: "<base64>", threshold: 0.5 }
Response: { success: true, matches: [...], threshold: 0.5 }
```

### Registration
```
POST /api/object/register-complete
Body: {
  objectId: "unique-id",
  objectName: "My Object",
  referenceImages: ["<base64>", "<base64>", ...],  // 3-5 images
  category: "general-v1"
}
Response: { success: true, productId, gcsUris: [...], referenceCount: 5 }
```

### Product Info
```
GET /api/object/product/:objectId
Response: { success: true, product: { productId, displayName, referenceImageCount } }
```

### Health Check
```
GET /api/object/health
Response: {
  success: true,
  googleVision: { status: "ok", projectId: "...", location: "us-east1" },
  clip: { status: "disabled", reason: "CLIP returns 99.8% for all objects" },
  hybridMode: false,
  message: "Google Vision only (CLIP disabled - better accuracy, ~30min indexing)"
}
```

### Indexing Status
```
GET /api/object/status/:objectId
Response: {
  success: true,
  objectId: "obj_123...",
  indexed: false,
  productExists: true,
  createdAt: "2025-12-11T...",
  remainingMinutes: 25,
  message: "Object is being indexed (~25 minutes remaining)"
}
```

### List All Vision API Products (Admin)
```
GET /api/object/products
Response: {
  success: true,
  count: 5,
  products: [
    { productId: "obj_...", displayName: "My Object", referenceImageCount: 5 },
    ...
  ]
}
```

### Delete All Vision API Products (Admin Cleanup)
```
DELETE /api/object/products/all
Response: {
  success: true,
  message: "All products deleted from Vision API",
  deleted: 20,
  failed: 0,
  errors: []
}
```

### Delete MemryBox (Full Cleanup)
```
DELETE /api/mobile/qr/:qrId
Headers: { "X-User-Address": "0x..." }
Response: { success: true, message: "MemryBox deleted successfully" }

// For object-triggered MemryBoxes, also deletes from:
// - Pinecone (CLIP embeddings)
// - Vision API (Product Search)
// - GCS (Reference images)
```

### Update MemryBox (Rename)
```
PATCH /api/mobile/qr/:qrId
Headers: { "X-User-Address": "0x..." }
Body: { userObjectName: "New Name" }
Response: { success: true, data: { ...association } }
```

---

## Key Files

### Backend
| File | Purpose |
|------|---------|
| `services/productSearch.cjs` | Vision API client (create, search, delete, **list all**, **delete all**) |
| `services/clipEmbedding.cjs` | CLIP embedding generation (⚠️ DISABLED) |
| `services/vectorStore.cjs` | Pinecone vector database client (⚠️ DISABLED) |
| `routes/object-detection.js` | API endpoints with Vision-only detection |
| `index.js` | Main server with DELETE/PATCH endpoints for full cleanup |
| `scripts/verify-object-photos.cjs` | Verify GCS + Vision API status |
| `scripts/check-index-status.cjs` | Check if Vision API indexing is complete |
| `scripts/cleanup-test-objects.cjs` | Delete test objects from all services |

### Frontend
| File | Purpose |
|------|---------|
| `screens/HomeScreen.tsx` | Home with "Create", "Open", and "Manage" buttons |
| `screens/UnifiedScanScreen.tsx` | QR + Object scanner with multi-match selection |
| `screens/ManageMemryBoxesScreen.tsx` | **NEW** - CRUD for viewing, renaming, deleting MemryBoxes |
| `screens/ScanScreen.tsx` | ~~DEPRECATED~~ - Old QR/Object toggle (kept for backward compat) |
| `components/ObjectScanner.tsx` | ~~DEPRECATED~~ - Auto-scanning component (replaced by UnifiedScanScreen) |
| `components/ObjectMatchList.tsx` | Display matches with confidence |
| `components/ReferencePhotoCapture.tsx` | 5-photo capture UI |
| `screens/ObjectSetupConfirmScreen.tsx` | Review & register flow |
| `utils/objectDetection.ts` | API utilities & TypeScript types |

---

## Known Limitation: 30 Minute Indexing Delay

**Problem:** Google Vision API requires ~30 minutes to index reference images.

**Why:** Google Vision Product Search uses batch indexing, not real-time indexing.

**Current Status:** Vision-only mode (CLIP disabled due to returning 99.8% similarity for all objects).

**Mitigation:**
- Frontend shows an indexing progress banner with countdown timer
- `/api/object/status/:objectId` endpoint tracks creation time and calculates remaining minutes
- MemryBox only becomes scannable after 30 minutes have passed
- Users see clear messaging about indexing status

**Result:** Users wait ~30 minutes but get accurate object matching!

---

## CLIP + Vector Database: DISABLED ⚠️

> **Status:** CLIP was implemented but is currently **disabled** because it returns 99.8% similarity for ALL objects, making it useless for differentiation.

### Why CLIP Was Disabled

During testing, CLIP embeddings via Replicate API consistently returned ~99.8% similarity for completely different objects. This made it impossible to distinguish between different MemryBoxes.

### Current Mode: Vision-Only

| Feature | Status |
|---------|--------|
| Google Vision API | ✅ Active (primary detection) |
| CLIP + Pinecone | ❌ Disabled |
| Indexing delay | ~30 minutes |
| Detection accuracy | High (once indexed) |

### Implementation Status

#### Phase 1: Proof of Concept ✅ COMPLETE (but disabled)
- [x] Set up Pinecone account (free tier)
- [x] Create `services/clipEmbedding.cjs` - Replicate API integration
- [x] Create `services/vectorStore.cjs` - Pinecone client
- [x] ⚠️ **DISABLED** - Returns 99.8% for all objects

#### Phase 2: Vision-Only Mode ✅ ACTIVE
- [x] Google Vision as sole detection method
- [x] 30-minute indexing time tracking
- [x] Frontend countdown timer during indexing
- [x] Clear status API endpoint

#### Phase 3: Future Options
- [ ] Try different CLIP model (DINOv2, OpenCLIP)
- [ ] Self-hosted CLIP with better accuracy
- [ ] Alternative instant recognition approach

### Code Preserved

CLIP code is preserved in the codebase but disabled via `CLIP_ENABLED = false` flag in `routes/object-detection.js`. Can be re-enabled for testing by setting to `true`.

---

## Cost Estimates

### Google Vision API (Current)
| Users | Scans/Day | Monthly Cost |
|-------|-----------|--------------|
| 100 | 10 | ~$45 |
| 1,000 | 10 | ~$450 |
| 1,000 | 10 (cached) | ~$150 |

### CLIP + Pinecone (Future)
| Users | Scans/Day | Monthly Cost |
|-------|-----------|--------------|
| 100 | 10 | ~$5 |
| 1,000 | 10 | ~$50 |
| Self-hosted | Any | ~$0 |

---

## Testing

### Verify Setup
```bash
# Check Vision API connectivity
curl http://localhost:3000/api/object/health

# List all registered objects
node scripts/verify-object-photos.cjs

# Check if indexing is complete
node scripts/check-index-status.cjs
```

### Simulate Scan (without camera)
```bash
# Test with a specific image
IMAGE_BASE64=$(base64 -i /path/to/test-image.jpg)
curl -X POST http://localhost:3000/api/object/detect \
  -H "Content-Type: application/json" \
  -d "{\"image\": \"$IMAGE_BASE64\", \"threshold\": 0.3}"
```

---

## Troubleshooting

### "No matches found"
1. Check if object is registered: `node scripts/verify-object-photos.cjs`
2. Check if indexing is complete: `node scripts/check-index-status.cjs`
3. Wait 20-30 minutes after registration
4. Try lowering threshold to 0.3

### "PERMISSION_DENIED: Error opening file"
Vision API can't read from GCS. Grant read access:
```bash
gsutil iam ch serviceAccount:memrybox-vision-api@vision-api-product-memrybox.iam.gserviceaccount.com:objectViewer gs://dec25-vision-bucket
```

### "Product not found"
Object hasn't been registered. Use `/api/object/register-complete` to register.

### "Vision API connectivity failed"
1. Check `GOOGLE_APPLICATION_CREDENTIALS` path is correct
2. Verify `gcp-service-account.json` exists
3. Ensure Vision API is enabled in GCP Console

---

## Summary

**What's Working:**
- ✅ Upload reference photos to GCS
- ✅ Create Vision API products
- ✅ Link reference images
- ✅ Scan and detect objects
- ✅ Frontend UI (scanner, match list, registration flow)
- ✅ **Multi-match selection: user picks from multiple detected objects**
- ✅ **Manage MemryBoxes screen: view, rename, delete**
- ✅ **Full delete cleanup: removes from Vision API + GCS**
- ✅ **Cleanup script for test data**
- ✅ **Indexing status tracking with countdown timer**
- ✅ **Admin API to list/delete all Vision API products**

**What's Disabled:**
- ⚠️ CLIP embeddings (returns 99.8% for all objects)
- ⚠️ Pinecone vector storage (not useful without CLIP)

**What's Pending:**
- ⏳ Vision API indexing takes ~30 min (time-tracked with countdown)
- 📋 Investigate alternative instant recognition approaches

**Current Status:** 🎯 **VISION-ONLY MODE** - Objects searchable after 30-minute indexing with accurate matching!

---

## MemryBox Management (NEW)

Users can now manage their MemryBoxes from the home screen:

### Features
- **View all MemryBoxes**: See list with name, created date, memory count
- **Rename**: Custom names for each MemryBox
- **Delete**: Full cleanup removes data from ALL services

### Delete Flow
When a user deletes an object-triggered MemryBox:

1. **User association** removed from server storage
2. **Vision API product** deleted
3. **GCS images** deleted (reference photos)

This ensures the object can no longer be detected after deletion.

### API Endpoints
```
DELETE /api/mobile/qr/:qrId  # Full cleanup (single MemryBox)
PATCH  /api/mobile/qr/:qrId  # Rename
```

### Admin Cleanup Endpoints (NEW - Dec 2025)
For cleaning up orphaned/test Vision API products:

```bash
# List all products in Vision API
curl https://api.memrybox.co/api/object/products

# Delete ALL products (use with caution!)
curl -X DELETE https://api.memrybox.co/api/object/products/all

# Delete a single product
curl -X DELETE https://api.memrybox.co/api/object/product/<objectId>
```

### Cleanup Script
For cleaning up test data manually:

```bash
cd mobile/server

# List all objects in GCS
node scripts/cleanup-test-objects.cjs

# Delete all test_* objects
node scripts/cleanup-test-objects.cjs --all-test

# Delete specific object
node scripts/cleanup-test-objects.cjs <objectId>

# Preview without deleting
node scripts/cleanup-test-objects.cjs --all-test --dry-run
```

---

## Test Scan Verification (NEW - Dec 19, 2025)

Creators must successfully scan their own object before sharing, ensuring the gift recipient will be able to unlock it.

### Why This Matters

- Recipients can't unlock gifts if Vision API hasn't indexed the object yet (~30 min)
- Creators should verify their object is recognizable before sharing
- Prevents frustrating gift experiences where scan fails

### Database Schema

```sql
-- Migration 009_test_verification.sql
ALTER TABLE memryboxes
ADD COLUMN test_verified_at TIMESTAMPTZ DEFAULT NULL;
```

- `NULL` = not verified, non-NULL = verified
- Timestamp provides audit trail

### API Endpoints

**New Endpoint:**
```
POST /api/mobile/qr/:qrId/verify-test-scan
Body: { confidence: 0.85, objectId: "obj_123abc" }

Validation:
- User must own the MemryBox
- objectId must match qrId (scanned correct object)
- Confidence must meet threshold (0.30)

Response: { success: true, data: { testVerifiedAt: "2025-12-19T10:30:00Z" } }
```

**Modified Endpoint:**
```
POST /api/mobile/qr/:qrId/share

# Now enforces test verification for object-triggered MemryBoxes:
if (triggerType === 'object' && !testVerifiedAt) {
  return 400 { error: 'TEST_SCAN_REQUIRED' }
}
```

### User Flow

```
Happy Path:
1. Creator creates MemryBox → waits for indexing (~30 min)
2. Creator taps "Send" button
3. TestScanPromptModal: "Let's make sure your gift can be scanned!"
4. Creator taps "Test Scan Now" → UnifiedScanScreen opens
5. Creator scans their object → detected with high confidence
6. Backend records test_verified_at
7. Return to gallery → ShareModal opens automatically
8. Creator enters email and sends

Edge Cases:
- Still indexing: Prompt shows "Please wait ~30 min" with disabled button
- Wrong object detected: Error + retry, show thumbnail of correct object
- Low confidence: Error + suggestions (better lighting/angle)
- Already verified: Share works immediately (no prompt)
```

### Pass Criteria

Test scan passes when:
1. Detected `objectId` matches the MemryBox's `qrId`
2. Confidence score >= threshold (0.30 / 30%)

### Key Files

| File | Purpose |
|------|---------|
| `server/db/migrations/009_test_verification.sql` | Add test_verified_at column |
| `server/index.js` | verify-test-scan endpoint, share enforcement |
| `src/components/TestScanPromptModal.tsx` | UI prompt before sharing |
| `src/screens/MemoryGalleryScreen.tsx` | Check verification, trigger prompt |
| `src/services/api.ts` | verifyTestScan() method |

---

## Admin Dashboard (NEW - Dec 19, 2025)

Admin dashboard now accessible on desktop browsers.

### Access

- **URL**: `https://memrybox.co/#/admin`
- **Works on**: Desktop and mobile
- **Whitelist**: `marcus.rein@gmail.com`

### Fixes Applied

1. **OAuth Auth Guard**: Fixed 401 errors during brief OAuth redirect window
   - Added guard to skip admin check when user is null

2. **Desktop Support**: DesktopBlocker bypasses `/admin` route
   - Admin dashboard works on wide screens

3. **Email Extraction**: Enhanced for multiple OAuth providers
   - Checks: `user.email`, `verifiedCredentials[].email`, `metadata.email`

### Key Files

| File | Change |
|------|--------|
| `src/components/DesktopBlocker.tsx` | Bypass for /admin route |
| `src/screens/HomeScreen.tsx` | Admin check guard + logging |
| `src/App.tsx` | Email extraction, /admin route handler |

---

## Future Roadmap: Enhanced Recognition

> **Goal:** Support both 3D objects AND flat items (photos, paintings, documents) with high precision.

### Current Limitations

CLIP excels at semantic matching but may struggle with:
- **Exact photo matching**: Distinguishing YOUR beach photo from other beach photos
- **Fine details**: Text, small patterns
- **Visually similar items**: Two similar-looking objects

### Planned Enhancements

#### Phase 1: Hybrid Matching (ORB/SIFT)
```
CLIP (semantic) → Top 10 candidates → ORB/SIFT (exact) → Best match
```
- Use OpenCV feature matching for precise verification
- Best for: photos, paintings, textured flat objects
- Adds ~100ms latency, runs server-side

#### Phase 2: Perceptual Hashing
- pHash/dHash for image fingerprinting
- Store hash alongside CLIP embedding in Pinecone metadata
- Instant exact-match for: trading cards, certificates, documents
- Check hash first (free), fall back to CLIP if no match

#### Phase 3: Background Removal (Optional)
- Use `rembg` or SAM to isolate object before embedding
- Improves accuracy when object is on busy backgrounds
- Could run at registration time only

### Technology Comparison

| Technology | Best For | Latency | Cost |
|------------|----------|---------|------|
| CLIP + Pinecone | 3D objects, semantic | ~200ms | $0.10/1K |
| ORB/SIFT (OpenCV) | Exact photo match | ~100ms | Free |
| Perceptual Hash | Exact image fingerprint | ~5ms | Free |
| DINOv2 | Fine-grained distinction | ~300ms | $0.10/1K |

### Implementation Priority

1. ✅ CLIP + Pinecone (done)
2. 📋 Test CLIP accuracy with photos/paintings
3. 📋 Add ORB/SIFT if CLIP accuracy < 85% for flat items
4. 📋 Add pHash for exact image matching use cases
5. 🔍 Evaluate DINOv2 if CLIP consistently fails

---

*Documentation consolidated from: OBJECT_SCANNING_INTEGRATION.md, GCP_SETUP.md, CLIP_VECTOR_DB_ROADMAP.md*
