# MemryBox Mobile Interface - UI Specifications

## 🎯 Product Vision

Create a dead-simple mobile Progressive Web App where users scan QR code stickers to activate and manage "MemryBoxes" - physical objects that become digital memory storage containers.

## 🏗️ Technical Architecture

### Frontend Stack
- **Framework**: React + Vite + TypeScript
- **UI Library**: Tailwind CSS for rapid, clean styling
- **QR Scanner**: `@yudiel/react-qr-scanner` library
- **Camera**: Native browser Camera API
- **Type**: Progressive Web App (PWA)

### Authentication
- **Provider**: Dynamic SDK for Account Abstraction
- **Features**: Social OAuth, gasless transactions, seamless onboarding

### State Management
- **Local Storage**: Activated QR associations
- **IndexedDB**: Memory metadata and thumbnails
- **Cloud Sync**: Via existing smart contracts

## 📱 User Experience Flows

### 1. First Launch Flow
```
App Launch → Dynamic OAuth Login → Camera Permission Request → Ready to Scan
```

### 2. QR Code Scanning Flow
```
Camera Always Active → QR Code Detected → Validate Format:
├─ Valid MemryBox QR → Check activation status:
│  ├─ New QR Code → "Activate this MemryBox?" flow
│  └─ Existing QR Code → Navigate to Memory Gallery
└─ Invalid QR Code → "Not a MemryBox code" message
```

### 3. MemryBox Activation Flow
```
"What is this MemryBox attached to?"
├─ Text Input: Object name (e.g., "My grandmother's jewelry box")
├─ Photo Capture: Optional picture of the physical object
├─ Confirmation Screen: Review details
└─ Save → Create association → Navigate to Memory Gallery
```

### 4. Memory Management Flow
```
Memory Gallery Screen:
├─ Header: Object name + thumbnail photo
├─ Grid View: All memories for this QR code
├─ Floating Action Button: "Add Memory"
├─ Add Memory Options:
│  ├─ Take Photo
│  ├─ Take Video
│  └─ Choose from Gallery
└─ Memory Actions: Tap to view → Options to delete
```

## 🛠️ Implementation Phases

### Phase 1: Core App Foundation (Week 1)
**Goal**: Basic app shell with authentication

- [ ] Set up React PWA project with Vite
- [ ] Configure Tailwind CSS and basic routing
- [ ] Integrate Dynamic SDK for authentication
- [ ] Create basic navigation shell
- [ ] Implement login/logout functionality

### Phase 2: QR Code Integration (Week 1-2)
**Goal**: QR scanning and activation system

- [ ] Implement camera permissions handling
- [ ] Integrate QR code scanning library
- [ ] Create QR code format validation
- [ ] Build activation flow UI components
- [ ] Implement local storage for QR associations

### Phase 3: Memory CRUD Operations (Week 2)
**Goal**: Full memory management system

- [ ] Photo/video capture functionality
- [ ] Gallery selection interface
- [ ] Memory upload integration with MemryBoxCore
- [ ] Grid gallery view with thumbnails
- [ ] Delete functionality with confirmation

### Phase 4: Backend API Bridge (Week 2-3)
**Goal**: Connect to existing blockchain infrastructure

- [ ] Create mobile-optimized API endpoints
- [ ] Integrate with existing MemryBoxCore
- [ ] Handle file uploads to Walrus storage
- [ ] Implement error handling and loading states
- [ ] Add retry mechanisms for failed operations

### Phase 5: PWA Polish & Optimization (Week 3)
**Goal**: Production-ready mobile experience

- [ ] Offline support and caching strategies
- [ ] PWA manifest and installation prompts
- [ ] Performance optimizations
- [ ] Loading animations and micro-interactions
- [ ] Cross-platform testing (iOS/Android)

## 🔧 Technical Implementation Details

### Project Structure
```
memrybox-mobile/
├─ src/
│  ├─ components/          # Reusable UI components
│  │  ├─ QRScanner.tsx
│  │  ├─ MemoryGallery.tsx
│  │  ├─ ActivationFlow.tsx
│  │  └─ MemoryUpload.tsx
│  ├─ screens/             # Main app screens
│  │  ├─ LoginScreen.tsx
│  │  ├─ ScannerScreen.tsx
│  │  └─ GalleryScreen.tsx
│  ├─ hooks/               # Custom React hooks
│  │  ├─ useQRScanner.ts
│  │  ├─ useLocalStorage.ts
│  │  └─ useMemoryUpload.ts
│  ├─ services/            # API calls and storage
│  │  ├─ api.ts
│  │  ├─ storage.ts
│  │  └─ memrybox.ts
│  ├─ utils/               # Helper functions
│  │  ├─ qrValidation.ts
│  │  └─ fileUtils.ts
│  └─ types/               # TypeScript definitions
│     └─ index.ts
├─ public/                 # PWA assets
│  ├─ manifest.json
│  └─ icons/
└─ api/                    # Backend API routes
   ├─ activate-qr.ts
   ├─ upload-memory.ts
   └─ get-memories.ts
```

### Key Components Specification

#### QRScanner Component
```typescript
interface QRScannerProps {
  onScanSuccess: (qrData: string) => void;
  onScanError: (error: string) => void;
  isActive: boolean;
}
```

#### ActivationFlow Component
```typescript
interface ActivationFlowProps {
  qrData: string;
  onComplete: (association: QRCodeAssociation) => void;
  onCancel: () => void;
}
```

#### MemoryGallery Component
```typescript
interface MemoryGalleryProps {
  qrId: string;
  memories: Memory[];
  onAddMemory: () => void;
  onDeleteMemory: (memoryId: string) => void;
}
```

### Data Models

```typescript
interface QRCodeAssociation {
  qrId: string;           // Extracted from QR code
  objectName: string;     // User-provided name
  objectPhoto?: string;   // Optional photo of physical object
  activatedAt: Date;      // When user first activated this QR
  lastAccessedAt: Date;   // Last time user viewed memories
  memoryCount: number;    // Number of memories stored
}

interface Memory {
  id: string;             // Unique memory identifier
  qrId: string;           // Associated QR code
  fileName: string;       // Original file name
  blobId: string;         // Walrus storage identifier
  thumbnail: string;      // Base64 encoded thumbnail
  uploadedAt: Date;       // Upload timestamp
  fileType: 'image' | 'video';
  fileSize: number;       // File size in bytes
  metadata?: {            // Optional metadata
    location?: string;
    description?: string;
  };
}
```

### API Endpoints

```typescript
// Activate new QR code
POST /api/mobile/activate-qr
Body: { qrId: string, objectName: string, objectPhoto?: string }
Response: { success: boolean, association: QRCodeAssociation }

// Get QR code info and memories
GET /api/mobile/qr/:id
Response: { association: QRCodeAssociation, memories: Memory[] }

// Upload new memory
POST /api/mobile/qr/:id/memory
Body: FormData with file and metadata
Response: { success: boolean, memory: Memory }

// Delete memory
DELETE /api/mobile/memory/:id
Response: { success: boolean }

// Get memory details
GET /api/mobile/memory/:id
Response: { memory: Memory, downloadUrl: string }
```

## 🎨 UI/UX Design Principles

### Visual Design
- **Ultra-minimal**: Large buttons, generous whitespace
- **Photo-first**: Memories are the primary content
- **Tactile feel**: Represents physical sticker → digital connection
- **High accessibility**: Strong contrast, large tap targets (44px minimum)
- **Consistent spacing**: 4px, 8px, 16px, 24px, 32px scale

### Color Palette
```css
/* Primary */
--primary: #2563eb;      /* Blue for actions */
--primary-light: #dbeafe;

/* Neutral */
--gray-50: #f9fafb;      /* Background */
--gray-100: #f3f4f6;     /* Card backgrounds */
--gray-500: #6b7280;     /* Secondary text */
--gray-900: #111827;     /* Primary text */

/* Semantic */
--success: #10b981;      /* Success states */
--error: #ef4444;        /* Error states */
--warning: #f59e0b;      /* Warning states */
```

### Typography
- **Primary**: System font stack for native feel
- **Sizes**: 12px, 14px, 16px, 18px, 24px, 32px
- **Weights**: Regular (400), Medium (500), Semibold (600)

### Component Design Patterns

#### Button Hierarchy
```css
/* Primary Action */
.btn-primary: Large, full-width, blue background

/* Secondary Action */
.btn-secondary: Large, outlined, gray border

/* Tertiary Action */
.btn-tertiary: Text only, small, gray color
```

#### Card Layouts
```css
/* Memory Card */
.memory-card: Square aspect ratio, rounded corners, shadow

/* Info Card */
.info-card: Full width, subtle background, padding
```

### Interaction Design
- **Camera-first**: App opens directly to scanning mode
- **Gesture-driven**: Swipe navigation, tap interactions
- **Immediate feedback**: Loading states, success animations
- **Error recovery**: Clear messages with retry options
- **Progressive disclosure**: Show complex features gradually

## 📊 Success Metrics & MVP Criteria

### Core Functionality Checklist
- [ ] Dynamic SDK authentication works seamlessly
- [ ] QR code scanning detects MemryBox codes accurately
- [ ] Activation flow saves object associations locally
- [ ] Photo/video upload integrates with MemryBoxCore
- [ ] Memory gallery displays thumbnails correctly
- [ ] App works offline for viewing cached memories
- [ ] PWA installation prompt appears on supported devices

### User Experience Benchmarks
- [ ] < 3 taps to add a memory to activated QR code
- [ ] < 10 seconds from QR scan to memory gallery
- [ ] < 5 seconds to load memory gallery with thumbnails
- [ ] Works reliably on iOS Safari and Android Chrome
- [ ] Intuitive enough for non-technical users
- [ ] Handles network failures gracefully

### Performance Targets
- [ ] Initial page load < 3 seconds
- [ ] QR scan detection < 2 seconds
- [ ] Memory upload < 10 seconds for 5MB file
- [ ] Gallery scroll smooth at 60fps
- [ ] App size < 500KB initial bundle

## 🔄 Integration with Existing Infrastructure

### MemryBoxCore Integration
The mobile app will integrate with the existing MemryBoxCore system:

```typescript
// Existing MemryBoxCore methods to use
interface MemryBoxCoreIntegration {
  uploadMemory(filePath: string, familyMembers: string[]): Promise<UploadResult>;
  retrieveMemory(tokenId: string, userAddress: string): Promise<Buffer>;
  validateQRAccess(tokenId: string, qrCode: string): Promise<boolean>;
  grantAccess(tokenId: string, viewerAddress: string): Promise<string>;
}
```

### QR Code Format
The mobile app will work with the existing QR code format:
```
memrybox://access/{blobId}/{timestamp}
```

### Blockchain Integration
- Use existing smart contracts for access control
- Leverage current Walrus storage for file persistence
- Maintain compatibility with Seal encryption system

## 🚀 Future Enhancements (Post-MVP)

### Phase 2 Features
- [ ] Multiple user access control (family sharing)
- [ ] Memory organization with tags/categories
- [ ] Search functionality across memories
- [ ] Bulk memory operations
- [ ] Memory sharing via links

### Phase 3 Features
- [ ] AI-powered memory organization
- [ ] Voice memos and transcription
- [ ] Location-based memory triggers
- [ ] Timeline view of memories
- [ ] Advanced privacy controls

### Phase 4 Features
- [ ] NFC tag support (alternative to QR codes)
- [ ] Augmented Reality memory viewing
- [ ] Social features and family timelines
- [ ] Integration with cloud storage providers
- [ ] Advanced analytics and insights

---

*Last updated: 2025-09-22*
*Version: 1.0 - Initial specification*