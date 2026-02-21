# State Management Audit - MemryBox Mobile App

## Summary

Comprehensive audit of state management patterns across all screens and components. Identifies issues where local state becomes stale after mutations.

---

## Issues Found (By Priority)

### HIGH PRIORITY

#### 1. Credits Not Syncing After Purchase
**Affected Files:**
- `mobile/src/screens/HomeScreen.tsx` (lines 99-112)
- `mobile/src/screens/ProfileScreen.tsx` (lines 26-45)
- `mobile/src/screens/CheckoutSuccessScreen.tsx`

**Problem:** After successful Stripe checkout, credits state doesn't update in HomeScreen or ProfileScreen without page refresh.

**Root Cause:**
- `HomeScreen.fetchCredits()` runs on mount with `[user?.address]` dependency
- `ProfileScreen.fetchCreditsInfo()` runs only on mount `[]`
- `CheckoutSuccessScreen` navigates to `trigger-type-selector` but doesn't notify other screens

**User Action:** Complete Stripe checkout → navigate to Home → credits still show old value

**Fix Approach:**
1. Add `credits` to Zustand store (like we did with `uploadCompletedMemory`)
2. `CheckoutSuccessScreen` calls `setCredits(newCount)` after payment confirmed
3. `HomeScreen` and `ProfileScreen` subscribe to `credits` from store
4. OR: Add a `creditsLastUpdated` timestamp to force re-fetch

---

#### 2. SharesSent Not Refreshing After Creating Share
**Affected Files:**
- `mobile/src/screens/HomeScreen.tsx` (lines 237-250)
- `mobile/src/components/ShareModal.tsx` (line 135)

**Problem:** After sharing a MemryBox from gallery, HomeScreen's "sent to" subtitle shows stale data.

**Root Cause:**
- `HomeScreen.fetchSharesSent()` runs on mount only
- `ShareModal.confirmAndShare()` calls `loadShares()` locally but doesn't update store
- `setSharesSent` in store isn't called after new share

**User Action:** Open gallery → Share with someone → Go back to Home → "Not shared yet" still shows

**Fix Approach:**
1. `ShareModal` calls `onShareChange()` after successful share (not just revoke)
2. Parent (`MemoryGalleryScreen`) triggers a fresh API call to get updated shares
3. Store `sharesSent` when shares change so HomeScreen sees updates

---

#### 3. Unlock Status 60-Second Polling Too Slow
**Affected Files:**
- `mobile/src/screens/HomeScreen.tsx` (lines 221-235)

**Problem:** After scanning and unlocking a MemryBox, returning to HomeScreen may show locked status for up to 60s.

**Root Cause:**
- `fetchUnlockedBoxes()` polls every 60 seconds
- No immediate refresh when navigating back from scan

**User Action:** Scan to unlock → immediately go Home → box still shows locked

**Fix Approach:**
1. Add `forceRefreshUnlocks` parameter to navigation
2. OR: Reduce polling to 15-30 seconds
3. OR: Call `fetchUnlockedBoxes()` immediately when navigating to Home from scan

---

### MEDIUM PRIORITY

#### 4. SharedMemryBoxes Never Explicitly Refreshed
**Affected Files:**
- `mobile/src/screens/HomeScreen.tsx` (line 79)
- `mobile/src/services/store.ts`

**Problem:** `sharedMemryBoxes` comes from store but is never re-fetched from API after initial load.

**Root Cause:**
- Store is populated during login/auth flow
- No periodic refresh or pull-to-refresh for shared boxes
- If someone shares a box with you while app is open, you won't see it

**User Action:** Keep app open → someone shares box with you → never appears until refresh

**Fix Approach:**
1. Add `fetchSharedMemryBoxes()` call on HomeScreen mount
2. Add pull-to-refresh capability
3. OR: Use WebSocket for real-time share notifications

---

#### 5. CreditsConfirmModal Doesn't Update Credit Count After Use
**Affected Files:**
- `mobile/src/components/CreditsConfirmModal.tsx`
- `mobile/src/screens/HomeScreen.tsx`
- `mobile/src/screens/ObjectSetupConfirmScreen.tsx` (line 118)

**Problem:** After using a credit to create MemryBox, the credits badge on HomeScreen shows old count.

**Root Cause:**
- `ObjectSetupConfirmScreen.markPaymentUsed()` is called (line 118)
- But `HomeScreen.unusedCredits` state isn't updated
- User sees wrong credit count until they tap "Create MemryBox" again

**User Action:** Use credit to create box → return to Home → badge shows old count

**Fix Approach:**
1. Add `credits` to Zustand store
2. Decrement after `markPaymentUsed()` succeeds
3. HomeScreen subscribes to store instead of local state

---

### LOW PRIORITY

#### 6. indexingComplete Status Updates via Polling
**Affected Files:**
- `mobile/src/screens/HomeScreen.tsx` (lines 496-512)

**Problem:** Object indexing status checked on mount only, not periodically.

**Root Cause:**
- `checkPendingIndexing()` runs once on mount with `[]` dependency
- If user stays on Home for 30+ minutes, indexing status won't update

**Current Behavior:** Updates when user navigates away and back, which is acceptable.

**Fix (Optional):** Add periodic check every 5 minutes for pending indexing.

---

## Already Fixed (Recent Work)

### ShareModal Revoke → UI Update
- **File:** `mobile/src/components/ShareModal.tsx`
- **Fix:** Added `onShareChange` prop, called after `handleRevokeAccess`
- **Status:** ✅ COMPLETED

### Upload Memory → Gallery Update
- **Files:** `store.ts`, `UploadMemoryScreen.tsx`, `MemoryGalleryScreen.tsx`
- **Fix:** Added `uploadCompletedMemory` to store, gallery subscribes
- **Status:** ✅ COMPLETED

---

## Screens With Good State Handling

| Screen | Why It's Good |
|--------|---------------|
| `ManageMemryBoxesScreen.tsx` | Subscribes to `memryBoxes` directly, calls store actions on mutations |
| `ObjectSetupConfirmScreen.tsx` | Calls `addMemryBox()` and `updateMemryBoxStore()` correctly |
| `MemoryGalleryScreen.tsx` | Subscribes to `uploadCompletedMemory`, has `onShareChange` |

---

## Implementation Plan

### Phase 1: Credits Sync (High Impact)
1. Add to `store.ts`:
   ```typescript
   credits: number | null
   setCredits: (count: number) => void
   decrementCredits: () => void
   ```

2. Update `CheckoutSuccessScreen.tsx`:
   - After payment confirmed, fetch credits and call `setCredits()`

3. Update `ObjectSetupConfirmScreen.tsx`:
   - After `markPaymentUsed()`, call `decrementCredits()`

4. Update `HomeScreen.tsx` and `ProfileScreen.tsx`:
   - Subscribe to `credits` from store
   - Remove local state for `unusedCredits`

### Phase 2: Shares Sync (Medium Impact)
1. Update `ShareModal.tsx`:
   - Call `onShareChange()` after successful share creation (not just revoke)

2. Update `MemoryGalleryScreen.tsx`:
   - In `onShareChange`, also refresh `sharesSent` in store

3. Update `HomeScreen.tsx`:
   - Re-fetch `sharesSent` when navigating back to Home (use `refresh` param)

### Phase 3: Unlock Status (Medium Impact)
1. Update `HomeScreen.tsx`:
   - Reduce polling interval to 30 seconds
   - Add immediate fetch on mount/focus

2. Consider adding `forceRefresh` navigation param from scan screens

---

## Files to Modify

| File | Changes |
|------|---------|
| `mobile/src/services/store.ts` | Add `credits`, `setCredits`, `decrementCredits` |
| `mobile/src/screens/HomeScreen.tsx` | Subscribe to store credits, reduce polling interval |
| `mobile/src/screens/ProfileScreen.tsx` | Subscribe to store credits |
| `mobile/src/screens/CheckoutSuccessScreen.tsx` | Call `setCredits` after payment confirmed |
| `mobile/src/screens/ObjectSetupConfirmScreen.tsx` | Call `decrementCredits` after using credit |
| `mobile/src/components/ShareModal.tsx` | Call `onShareChange` on share creation (not just revoke) |
| `mobile/src/screens/MemoryGalleryScreen.tsx` | Update `onShareChange` handler to refresh shares |

---

## Testing Plan

1. **Credits After Purchase:**
   - Buy credit via Stripe → verify count updates immediately on Home and Profile

2. **Credits After Use:**
   - Use credit to create MemryBox → verify badge decrements on Home

3. **Share Creation Update:**
   - Share MemryBox → go back to Home → verify "sent to xxx" shows

4. **Unlock Status:**
   - Scan to unlock → immediately go to Home → verify unlocked status shows

5. **Share Revoke (Already Working):**
   - Revoke share → verify "Shared with xxx" disappears without refresh
