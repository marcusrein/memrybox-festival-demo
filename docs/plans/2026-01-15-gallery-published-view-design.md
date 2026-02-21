# Gallery Published View Design

**Date:** 2026-01-15
**Status:** ✅ Implemented

## Problem

After publishing a Gallery, users remained stuck in "Editing Draft" mode with Arrange/Narrate tabs visible. There was no clear separation between:
- What's currently live (Published View)
- What's being edited (Edit Mode)

This made it unclear what explorers were actually seeing and provided poor mental model for the editing workflow.

## Solution

Implement two distinct modes with clear UI states:

### 1. Published View Mode
**When:** Gallery is published AND not editing
**Shows:**
- ✅ Green "Gallery Published v2" banner with "Edit Gallery" button
- ✅ Slideshow preview card (first memory thumbnail + play button + stats)
- ✅ Tap preview card → opens Gallery Experience modal (what explorers see)
- ❌ No Arrange/Narrate tabs
- ❌ No memory grid

**Purpose:** Clean, focused view showing what's live with easy preview access.

### 2. Edit Mode
**When:** User clicks "Edit Gallery" OR creating new Gallery
**Shows:**
- ✅ Blue "Editing Draft v3" banner ("Explorers still see v2")
- ✅ Arrange/Narrate tabs visible
- ✅ Memory grid editable (reorder, add, delete)
- ✅ Full editing workflow

**Purpose:** Clear editing environment with no confusion about what's live.

## User Flow

```
┌─────────────────────────────────┐
│   PUBLISHED VIEW                │
│   Green banner                  │
│   Preview card (tap to watch)   │
│   [Edit Gallery] button         │
└────────────┬────────────────────┘
             │ Click "Edit Gallery"
             ↓
┌─────────────────────────────────┐
│   EDIT MODE                     │
│   Blue banner                   │
│   Arrange/Narrate tabs          │
│   Memory grid editable          │
└────────────┬────────────────────┘
             │ Publish in modal
             ↓
┌─────────────────────────────────┐
│   BACK TO PUBLISHED VIEW        │
│   Green banner (v3 now)         │
│   Updated preview               │
└─────────────────────────────────┘
```

## Technical Implementation

### State Management
- Uses existing `isEditingPublishedGallery` boolean state
- `setIsEditingPublishedGallery(false)` after successful publish
- `setIsEditingPublishedGallery(true)` when entering edit mode

### Key Components
1. **Slideshow Preview Card** (lines 2959-3018)
   - Shows first memory thumbnail as background
   - Play button overlay (white circle, scales on hover)
   - Bottom info bar: memory count + narration duration
   - "Tap to Preview" badge
   - Tap handler: `setShowPublishedPreview(true)`

2. **Gallery Experience Modal** (lines 4427-4438)
   - Reuses existing `SlideshowModal` component
   - Shows exactly what explorers see (narration + slides)
   - No publish button (read-only preview)

3. **Memory Grid Visibility** (line 3021)
   - Conditionally hidden when in Published View
   - `!(visibilityMode === 'public' && galleryStatus === 'published' && !isEditingPublishedGallery)`

4. **Arrange/Narrate Tabs** (line 2881)
   - Already had correct condition
   - Hidden when: `galleryStatus === 'published' && !isEditingPublishedGallery`

### Files Changed
- `/mobile/src/screens/MemoryGalleryScreen.tsx` (+79 lines)
- `/mobile/src/components/GalleryStatusBanner.tsx` (fix unused prop warning)

## Design Principles Applied

1. **YAGNI:** No new routes/query params - reused existing state
2. **Minimal Changes:** Used existing `SlideshowModal` for preview
3. **Clear Mental Model:** Two modes = two distinct visual states
4. **Mobile-First:** Preview card is touch-optimized with large tap target

## Success Metrics

- ✅ Build passes: `npm run build:strict` (0 errors)
- ✅ Clear state separation: Published vs Edit modes
- ✅ User knows what's live at all times
- ✅ Easy preview access (tap card)
- ✅ Clean return to Published View after publish

## Future Considerations

- Could add animation transition when exiting edit mode
- Could show version history in Published View
- Could add "Share" button in Published View banner
