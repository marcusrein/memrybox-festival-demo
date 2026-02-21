# Improved MemryBox Type Switching Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Allow users to switch between any MemryBox type (Personal/Gallery/Collaborative), preserving all data while notifying affected users of permission changes.

**Architecture:** Enhance existing mode switching infrastructure to notify affected users via in-app notifications + email when their permissions change. All mode switches are allowed and reversible. Gallery narrations, memory arrangements, and collaborative content are preserved across switches.

**Tech Stack:** React, TypeScript, Node.js/Express, PostgreSQL, SendGrid

---

## Background: Current State

**What exists:**
- `ShareModal.tsx` - Has mode switching UI with `handleModeChange()`
- `ModeChangeWarningModal.tsx` - Shows warnings before switching
- Backend endpoint: `PATCH /api/mobile/qr/:qrId/visibility`
- Notification system: `NotificationBell.tsx`, `createNotification()` in DatabaseService
- Email service: `emailService.cjs` with SendGrid templates

**What's missing:**
- Notifications for affected users when permissions change
- Email notifications about permission changes
- Improved warning copy explaining what specifically changes
- Backend logic to create notifications when mode changes

---

## Task 1: Add permission_changed notification type

**Files:**
- Modify: `mobile/src/types/index.ts` (notification types)
- Modify: `mobile/server/services/emailService.cjs` (new email template)

**Step 1: Add TypeScript notification type**

Read `mobile/src/types/index.ts` to find the Notification interface, then add the new type to the union:

```typescript
export type NotificationType =
  | 'indexing_complete'
  | 'bypass_request'
  | 'bypass_enabled'
  | 'permissions_changed'  // NEW
```

**Step 2: Create email template for permission changes**

Add to `mobile/server/services/emailService.cjs` after existing templates:

```javascript
async function sendPermissionChangedNotification({
  recipientEmail,
  recipientName,
  memryBoxName,
  ownerName,
  oldMode,
  newMode,
  qrId
}) {
  const modeLabels = {
    private: 'Personal',
    public: 'Gallery',
    social: 'Collaborative'
  }

  const permissionDescriptions = {
    private: 'This MemryBox is now private and no longer shared.',
    public: 'You can now view memories but cannot edit or add new ones.',
    social: 'You can now add, edit, and comment on memories.'
  }

  const subject = `"${memryBoxName}" is now a ${modeLabels[newMode]} MemryBox`

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #654321;">MemryBox Updated</h2>

      <p>Hi${recipientName ? ` ${recipientName}` : ''},</p>

      <p><strong>${ownerName}</strong> changed the type of <strong>"${memryBoxName}"</strong>:</p>

      <div style="background: #f5f5f5; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0; color: #666;">
          <span style="text-decoration: line-through;">${modeLabels[oldMode]} MemryBox</span>
          →
          <strong style="color: #654321;">${modeLabels[newMode]} MemryBox</strong>
        </p>
      </div>

      <p><strong>What this means for you:</strong></p>
      <p>${permissionDescriptions[newMode]}</p>

      ${newMode !== 'private' ? `
        <a href="${process.env.API_DOMAIN}/#/memory-gallery?qrId=${qrId}"
           style="display: inline-block; background: #654321; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; margin: 20px 0;">
          View MemryBox
        </a>
      ` : ''}

      <p style="color: #666; font-size: 14px; margin-top: 40px;">
        — The MemryBox Team
      </p>
    </div>
  `

  const msg = {
    to: recipientEmail,
    from: process.env.SENDGRID_FROM_EMAIL,
    subject,
    html
  }

  try {
    await sgMail.send(msg)
    console.log(`📧 Sent permission change notification to ${recipientEmail}`)
    return { success: true }
  } catch (error) {
    console.error('📧 Failed to send permission change email:', error)
    return { success: false, error }
  }
}

// Export at bottom
module.exports = {
  // ... existing exports
  sendPermissionChangedNotification
}
```

**Step 3: Commit**

```bash
git add mobile/src/types/index.ts mobile/server/services/emailService.cjs
git commit -m "feat: add permissions_changed notification type and email template"
```

---

## Task 2: Backend - Create notifications when mode changes

**Files:**
- Modify: `mobile/server/index.js` (visibility endpoint ~line 3413)

**Step 1: Import email service if not already imported**

At top of `mobile/server/index.js` (should already exist around line 40):

```javascript
const emailService = require('./services/emailService.cjs')
```

**Step 2: Enhance visibility change endpoint**

Find `app.patch('/api/mobile/qr/:qrId/visibility', async (req, res) => {` around line 3413.

Replace the entire endpoint with:

```javascript
app.patch('/api/mobile/qr/:qrId/visibility', async (req, res) => {
  try {
    const { qrId } = req.params
    const { visibilityMode } = req.body
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    console.log(`🔒 Update visibility mode request: ${qrId} -> ${visibilityMode}`)

    // Validate visibility mode
    const validModes = ['private', 'public', 'social']
    if (!visibilityMode || !validModes.includes(visibilityMode)) {
      return res.status(400).json({
        success: false,
        error: `Invalid visibilityMode. Must be one of: ${validModes.join(', ')}`
      })
    }

    // Check if user owns this MemryBox
    const ownerInfo = await dbService.findMemryBoxOwner(qrId)
    if (!ownerInfo || ownerInfo.userAddress !== userAddress) {
      return res.status(403).json({
        success: false,
        error: 'Only the owner can change visibility mode'
      })
    }

    // Get current visibility mode and memrybox info
    const memrybox = await dbService.getMemryBoxByQrId(qrId)
    const oldMode = memrybox?.visibilityMode || 'private'

    // Update visibility mode in database
    await dbService.updateMemryBox(qrId, { visibilityMode })

    console.log(`✅ Updated visibility mode for ${qrId}: ${oldMode} -> ${visibilityMode}`)

    // Get all shares for this MemryBox to notify affected users
    const sharesResult = await dbService.getShares(qrId)
    const activeShares = (sharesResult.shares || []).filter(
      s => s.status === 'accepted' && ['viewer', 'editor'].includes(s.role)
    )

    console.log(`📢 Notifying ${activeShares.length} users about permission change`)

    // Create notifications and send emails to all affected users
    const modeLabels = {
      private: 'Personal',
      public: 'Gallery',
      social: 'Collaborative'
    }

    const notificationMessages = {
      private: 'Access has been revoked',
      public: 'You now have view-only access',
      social: 'You can now add and edit memories'
    }

    for (const share of activeShares) {
      try {
        // Create in-app notification
        await dbService.createNotification({
          userAddress: share.sharedWith,
          type: 'permissions_changed',
          title: `"${memrybox.displayName}" is now a ${modeLabels[visibilityMode]} MemryBox`,
          message: notificationMessages[visibilityMode],
          qrId,
          objectPhoto: memrybox.objectPhoto
        })

        // Send email notification (non-blocking)
        emailService.sendPermissionChangedNotification({
          recipientEmail: share.sharedWith,
          recipientName: share.giftFromName,
          memryBoxName: memrybox.displayName,
          ownerName: ownerInfo.email || 'The owner',
          oldMode,
          newMode: visibilityMode,
          qrId
        }).catch(err => {
          console.error(`📧 Failed to send email to ${share.sharedWith}:`, err)
        })
      } catch (err) {
        console.error(`❌ Failed to notify ${share.sharedWith}:`, err)
      }
    }

    res.json({
      success: true,
      data: {
        qrId,
        visibilityMode,
        notifiedUsers: activeShares.length
      }
    })
  } catch (error) {
    console.error('❌ Update visibility mode error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to update visibility mode'
    })
  }
})
```

**Step 3: Test the endpoint**

Manually test by:
1. Creating a Collaborative MemryBox
2. Sharing it with a test user
3. Switching it to Gallery mode
4. Check that notification appears in NotificationBell
5. Check that email was sent (check SendGrid dashboard)

**Step 4: Commit**

```bash
git add mobile/server/index.js
git commit -m "feat: notify affected users when MemryBox type changes"
```

---

## Task 3: Frontend - Improve warning modal messages

**Files:**
- Modify: `mobile/src/components/ModeChangeWarningModal.tsx`

**Step 1: Make warning messages more specific**

Update the `getConfig()` function around line 31 to provide clearer explanations:

```typescript
const getConfig = () => {
  const hasShares = affectedUsers.length > 0

  switch (warningType) {
    case 'to-personal':
      return {
        icon: <AlertTriangle size={32} className="text-red-600" />,
        iconBg: 'bg-red-100',
        title: 'Switch to Personal MemryBox?',
        description: hasShares
          ? `This will revoke access for ${affectedUsers.length} ${affectedUsers.length === 1 ? 'person' : 'people'}`
          : 'This MemryBox will become private',
        details: hasShares
          ? 'They will receive a notification that access has been removed.'
          : 'You can share this MemryBox again later by switching to Gallery or Collaborative mode.',
        bullets: hasShares
          ? [
              '✗ They will lose all access',
              '✗ They cannot view or download anymore',
              '✓ You can re-share later by switching modes'
            ]
          : null,
        accentColor: 'red'
      }
    case 'to-gallery':
      return {
        icon: <Eye size={32} className="text-blue-600" />,
        iconBg: 'bg-blue-100',
        title: 'Switch to Gallery MemryBox?',
        description: hasShares
          ? `${affectedUsers.length} ${affectedUsers.length === 1 ? 'person' : 'people'} will be changed to view-only`
          : 'Create a narrated slideshow experience',
        details: hasShares
          ? 'They will receive a notification about this change.'
          : 'Everyone you share with will have view-only access. Perfect for polished photo galleries with narration.',
        bullets: hasShares
          ? [
              '✓ View and download memories',
              '✓ Experience narrated slideshow',
              '✗ Cannot add or edit anymore'
            ]
          : [
              '✓ Record narration over slideshow',
              '✓ Recipients can view and download',
              '✗ Recipients cannot add or edit'
            ],
        accentColor: 'blue'
      }
    case 'to-collaborative':
      return {
        icon: <Users size={32} className="text-violet-600" />,
        iconBg: 'bg-violet-100',
        title: 'Switch to Collaborative MemryBox?',
        description: hasShares
          ? `${affectedUsers.length} ${affectedUsers.length === 1 ? 'person' : 'people'} will gain edit access`
          : 'Allow everyone to contribute',
        details: hasShares
          ? 'They will receive a notification about their new permissions.'
          : 'Everyone you share with can add memories, edit content, and comment. Perfect for shared albums.',
        bullets: hasShares
          ? [
              '✓ Add new memories',
              '✓ Edit and delete content',
              '✓ Comment on memories'
            ]
          : [
              '✓ Recipients can add memories',
              '✓ Recipients can edit content',
              '✓ Recipients can comment'
            ],
        accentColor: 'violet'
      }
  }
}
```

**Step 2: Commit**

```bash
git add mobile/src/components/ModeChangeWarningModal.tsx
git commit -m "feat: improve mode switching warning messages with notification details"
```

---

## Task 4: Frontend - Handle permissions_changed notification in NotificationBell

**Files:**
- Modify: `mobile/src/components/NotificationBell.tsx`

**Step 1: Add icon/styling for permissions_changed type**

Update the notification rendering section around line 253 to handle the new type:

```typescript
{notifications.map((notification) => (
  <div
    key={`notif-${notification.id}`}
    className={`w-full px-4 py-3 text-left border-b border-warm-100 last:border-b-0 ${
      notification.type === 'bypass_request'
        ? 'bg-amber-50/50'
        : notification.type === 'bypass_enabled'
          ? 'bg-green-50/50'
          : notification.type === 'permissions_changed'
            ? 'bg-blue-50/50'  // NEW
            : ''
    }`}
  >
    <button
      onClick={() => handleNotificationClick(notification)}
      className="w-full flex items-center gap-3 hover:opacity-80 transition-opacity"
    >
      {/* Thumbnail or icon */}
      <div className={`w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 ${
        notification.type === 'bypass_request'
          ? 'bg-amber-100'
          : notification.type === 'bypass_enabled'
            ? 'bg-green-100'
            : notification.type === 'permissions_changed'
              ? 'bg-blue-100'  // NEW
              : 'bg-primary-100'
      }`}>
        {notification.objectPhoto && !failedImages.has(notification.id) ? (
          <img
            src={notification.objectPhoto}
            alt=""
            className="w-full h-full object-cover"
            onError={() => setFailedImages(prev => new Set([...prev, notification.id]))}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            {notification.type === 'bypass_request' ? (
              <span className="text-lg">📸❌</span>
            ) : notification.type === 'bypass_enabled' ? (
              <Unlock className="w-5 h-5 text-green-600" />
            ) : notification.type === 'permissions_changed' ? (
              <Users className="w-5 h-5 text-blue-600" />  // NEW
            ) : (
              <Sparkles className="w-5 h-5 text-primary-500" />
            )}
          </div>
        )}
      </div>
      {/* Rest stays the same */}
```

**Step 2: Import Users icon at top**

At the top of `NotificationBell.tsx` around line 2, update the import:

```typescript
import { Bell, Clock, X, Check, Sparkles, Unlock, Loader2, Users } from 'lucide-react'
```

**Step 3: Commit**

```bash
git add mobile/src/components/NotificationBell.tsx
git commit -m "feat: add UI support for permissions_changed notifications"
```

---

## Task 5: Manual Testing & Verification

**Test Case 1: Collaborative → Gallery**

1. Create a Collaborative MemryBox
2. Share with test user (editor access)
3. Test user adds a memory
4. Switch to Gallery mode
5. **Verify:**
   - Warning modal shows correct message
   - Test user receives notification in bell
   - Test user receives email
   - Test user can still view but not edit

**Test Case 2: Gallery → Collaborative**

1. Create a Gallery MemryBox with narration
2. Share with test user (view-only)
3. Switch to Collaborative mode
4. **Verify:**
   - Warning modal shows correct message
   - Test user receives notification
   - Test user receives email
   - Test user can now edit
   - Narration still exists (not deleted)

**Test Case 3: Any → Personal**

1. Create shared MemryBox (Gallery or Collaborative)
2. Share with test user
3. Switch to Personal mode
4. **Verify:**
   - Scary red warning shows user count
   - Test user receives notification
   - Test user receives email
   - Test user loses all access

**Step 1: Run all test cases**

Create 3 test accounts and run through all scenarios above.

**Step 2: Verify email appearance**

Check SendGrid dashboard for delivery, open rates, and rendering.

**Step 3: Test notification dismissal**

Click checkmark on notification → verify it disappears and doesn't reappear.

**Step 4: Commit any fixes discovered**

```bash
git add .
git commit -m "fix: [describe any issues found during testing]"
```

---

## Task 6: Update documentation

**Files:**
- Modify: `.claude/CLAUDE.md` (API Reference section)

**Step 1: Document the notification type**

Add to the API Reference section under "Sharing & Access":

```markdown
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
```

**Step 2: Document mode switching behavior**

Add to the "Key Features" section:

```markdown
### 11. Flexible MemryBox Type Switching
- Switch between Personal, Gallery, and Collaborative anytime
- All data preserved: narrations, memories, arrangements
- Affected users notified via in-app notification + email
- Reversible changes: switch back without data loss
```

**Step 3: Commit**

```bash
git add .claude/CLAUDE.md
git commit -m "docs: document mode switching and permissions_changed notification"
```

---

## Task 7: Push to staging

**Step 1: Push all commits**

```bash
git push origin staging
```

**Step 2: Verify deployment**

- Check Railway logs for successful deployment
- Visit staging URL and test mode switching
- Check SendGrid dashboard for email delivery

**Step 3: Notify team**

Post in team channel: "Mode switching improvements deployed to staging. All type switches now notify affected users via email + notification bell."

---

## Summary

**What was built:**
- New `permissions_changed` notification type
- Email template for permission changes
- Backend creates notifications when mode changes
- Improved warning modal messages
- NotificationBell handles new notification type
- All mode switches allowed and reversible
- Data preservation: Gallery narrations, collaborative memories all kept

**What to test:**
- All 3 mode switch paths (→Personal, →Gallery, →Collaborative)
- Notifications appear in bell
- Emails arrive and render correctly
- Clicking notification navigates to MemryBox
- Data is preserved across switches

**Future enhancements (out of scope):**
- Batch notifications (daily digest)
- In-app banner on MemryBox open (in addition to notification)
- Analytics tracking for mode switches
- Undo functionality (time-limited)
