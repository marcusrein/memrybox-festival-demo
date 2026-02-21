# Gallery Photos-Only Launch

**Date:** 2026-01-15
**Status:** Ready for Implementation

## Problem

Gallery Experience is ready to launch publicly, but we want to start with photos-only to ensure a focused, polished experience. Video/audio/notes/links will be added later based on user feedback.

Currently, the "Add a Memry" modal shows all 8 media types (Photo, Video, Audio, Upload, Note, Link, Crypto) regardless of MemryBox type.

## Solution

Restrict Gallery MemryBoxes (`visibilityMode === 'public'`) to photos-only by conditionally hiding non-photo buttons in the AddMemoryModal.

## User Types

- **Gallery MemryBox** (`visibilityMode === 'public'`) → Photos only
- **Collaborative MemryBox** (`visibilityMode === 'social'`) → All media types
- **Personal MemryBox** (`visibilityMode === 'private'`) → All media types

## Design

### What Changes
1. Pass `visibilityMode` prop to AddMemoryModal
2. Hide Video, Audio, Upload, Note, Link, Crypto buttons when in Gallery mode
3. Keep Photo button (handles both camera capture AND library selection via iOS picker)

### What Stays the Same
- Layout structure unchanged
- Photo button behavior unchanged (opens native iOS picker with camera/library options)
- Collaborative and Personal MemryBoxes see all 8 options (no change)

## Implementation

### File 1: MemoryGalleryScreen.tsx
Pass `visibilityMode` to modal:
```typescript
<AddMemoryModal
  isOpen={showAddMemoryModal}
  onClose={() => setShowAddMemoryModal(false)}
  qrId={qrId}
  onUploadComplete={handleUploadComplete}
  visibilityMode={association?.visibilityMode}  // NEW
/>
```

### File 2: AddMemoryModal.tsx

**Add prop:**
```typescript
interface AddMemoryModalProps {
  isOpen: boolean
  onClose: () => void
  qrId: string
  onUploadComplete: (newMemory?: any) => void
  visibilityMode?: 'public' | 'social' | 'private'  // NEW
}
```

**Add conditional check:**
```typescript
const isGalleryMode = visibilityMode === 'public'
```

**Wrap non-photo buttons with conditional:**
```typescript
{/* Top row */}
<button onClick={() => photoInputRef.current?.click()}>
  Photo  {/* Always shown */}
</button>

{!isGalleryMode && (
  <button onClick={() => videoInputRef.current?.click()}>
    Video  {/* Hidden in Gallery */}
  </button>
)}

{!isGalleryMode && (
  <button onClick={() => setMode('audio')}>
    Audio  {/* Hidden in Gallery */}
  </button>
)}

{/* Bottom row - all hidden in Gallery */}
{!isGalleryMode && (
  <>
    <button onClick={() => genericFileInputRef.current?.click()}>
      Upload
    </button>
    <button onClick={() => setMode('text')}>
      Note
    </button>
    <button onClick={() => setMode('link')}>
      Link
    </button>
    <button onClick={handleEnterCryptoMode}>
      Crypto
    </button>
  </>
)}
```

## Result

### Gallery Mode
```
┌─────────────────────────────────┐
│ Add a Memry                ✕    │
│ 📸 Capture your photo story     │
├─────────────────────────────────┤
│                                 │
│  ┌─────────┐                    │
│  │ 📷      │                    │
│  │ Photo   │                    │
│  └─────────┘                    │
│                                 │
└─────────────────────────────────┘
```

### Collaborative Mode (unchanged)
```
┌─────────────────────────────────┐
│ Add a Memry                ✕    │
│ 🎬 Capture a moment in video    │
├─────────────────────────────────┤
│  ┌───────┐ ┌───────┐ ┌───────┐ │
│  │ Photo │ │ Video │ │ Audio │ │
│  └───────┘ └───────┘ └───────┘ │
│                                 │
│  ┌────┐ ┌────┐ ┌────┐ ┌─────┐  │
│  │Upld│ │Note│ │Link│ │Crypt│  │
│  └────┘ └────┘ └────┘ └─────┘  │
└─────────────────────────────────┘
```

## Future Expansion

When adding video/audio support to Gallery:
1. Remove `!isGalleryMode` conditionals
2. Test video timeline sync with narration
3. Update Gallery Experience preview to handle mixed media

## Success Criteria

- ✅ Gallery creators only see Photo button
- ✅ Collaborative creators see all 8 options
- ✅ Photo button opens iOS picker with camera + library options
- ✅ No backend changes needed
- ✅ Clean, focused launch experience
