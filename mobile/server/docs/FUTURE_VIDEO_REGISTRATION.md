# Future Enhancement: Video-Based Object Registration

## Overview

Replace the current 5-photo capture flow with a single video capture where the user spins the object in their hand. This naturally captures lighting variance, background variance, and 360° angle coverage.

## Current Approach (5 Static Photos)
- User takes 5 separate photos
- Relies on user to vary angles/lighting
- Often results in 5 similar photos
- More taps, more friction

## Proposed Approach (Video Spin)

### User Flow
1. User taps "Record" and holds object in center of frame
2. Records 5-10 second video while:
   - Slowly spinning the object 360°
   - Optionally moving around to vary background
3. System extracts best frames automatically
4. Generates CLIP embeddings from extracted frames

### Why This is Better
- **Natural augmentation**: Spinning creates lighting/shadow variance automatically
- **Better angle coverage**: Continuous rotation vs 5 discrete angles
- **Simpler UX**: One action instead of 5
- **Background variance**: User naturally moves, changing background
- **Hand-in-frame is OK**: CLIP learns "object often held by hand"

### Technical Implementation

#### 1. Video Capture UI
```tsx
// Use existing Webcam component with video recording
const mediaRecorderRef = useRef<MediaRecorder>(null)

const startRecording = async () => {
  const stream = webcamRef.current.video.srcObject
  const mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm' })
  // ... record for 5-10 seconds
}
```

#### 2. Frame Extraction (Server-Side)
```javascript
// Use ffmpeg to extract frames every 0.5 seconds
const extractFrames = async (videoBuffer, fps = 2) => {
  // ffmpeg -i input.webm -vf fps=2 frame_%03d.jpg
  // Returns array of frame buffers
}
```

#### 3. Blur Detection
```javascript
// Calculate Laplacian variance to detect blur
const isBlurry = (imageBuffer, threshold = 100) => {
  // Use sharp or opencv.js to compute Laplacian
  // Return true if variance < threshold
}
```

#### 4. Best Frame Selection
```javascript
const selectBestFrames = async (frames, targetCount = 10) => {
  // 1. Filter out blurry frames
  // 2. Score remaining by sharpness
  // 3. Select evenly distributed across video duration
  // 4. Return top N frames
}
```

#### 5. Updated Registration Flow
```javascript
router.post('/register-video', async (req, res) => {
  const { objectId, objectName, videoBase64 } = req.body

  // 1. Extract frames from video
  const allFrames = await extractFrames(videoBase64)

  // 2. Select best frames (skip blurry ones)
  const bestFrames = await selectBestFrames(allFrames, 10)

  // 3. Generate CLIP embeddings
  const embeddings = await clipService.getEmbeddings(bestFrames)

  // 4. Store in Pinecone (including centroid)
  await vectorStore.storeObject(objectId, embeddings, { objectName })

  // 5. Upload frames to GCS for Vision API
  // ...
})
```

### Dependencies Needed
- `fluent-ffmpeg` - For frame extraction
- `sharp` - For blur detection and image processing
- Already have: `@google-cloud/storage`, CLIP service, Pinecone

### UI Changes

#### ReferencePhotoCapture.tsx → ReferenceVideoCapture.tsx
- Switch from photo capture to video recording
- Add circular progress indicator during recording
- Show "Spin your object slowly" instruction
- Preview extracted frames before confirming

#### Visual Guide
```
┌─────────────────────────────────┐
│                                 │
│     ┌───────────────────┐       │
│     │                   │       │
│     │    [Object in     │       │
│     │     center]       │       │
│     │                   │       │
│     │   ↻ Spin slowly   │       │
│     └───────────────────┘       │
│                                 │
│     Recording: 3s / 5s          │
│     ████████░░░░░░░░░░░░░░      │
│                                 │
│         [ Stop ]                │
│                                 │
└─────────────────────────────────┘
```

### Considerations

#### Pros
- Better reference diversity with less user effort
- Natural handling of lighting/background variance
- More intuitive for users ("spin your object")
- Can extract 10-20 frames vs current 5 photos

#### Cons
- Requires ffmpeg on server (or WASM in browser)
- Motion blur is common, need robust filtering
- Video files larger to upload (~5MB for 5s video)
- More server processing time

#### Mobile Considerations
- iOS Safari: MediaRecorder support is good now
- Android Chrome: Full support
- File size: 5s video at 720p ≈ 2-5MB
- Consider client-side frame extraction to reduce upload

### Migration Path

1. **Phase 1**: Keep current 5-photo flow, add threshold/centroid improvements
2. **Phase 2**: Add video capture as alternative option ("Quick Setup")
3. **Phase 3**: If video works well, make it the default

### Estimated Effort
- Backend frame extraction: 2-3 hours
- Blur detection: 1-2 hours
- UI changes: 3-4 hours
- Testing: 2-3 hours
- **Total: ~10-12 hours**

---

*Created: December 2024*
*Status: Future Enhancement*
*Priority: Medium - implement after current improvements are tested*
