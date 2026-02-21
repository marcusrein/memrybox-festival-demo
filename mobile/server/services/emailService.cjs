/**
 * Email Service using Resend
 * Handles sending share invitation emails for MemryBox
 */

const { Resend } = require('resend');

class EmailService {
  constructor() {
    this.resend = null;
    this.fromEmail = process.env.RESEND_FROM_EMAIL || 'MemryBox <noreply@memrybox.co>';
    this.isConfigured = false;
    
    this.initialize();
  }

  initialize() {
    const apiKey = process.env.RESEND_API_KEY || process.env.RESEND_API;
    
    if (!apiKey) {
      console.warn('⚠️ RESEND_API_KEY/RESEND_API not set - email sending disabled');
      return;
    }

    try {
      this.resend = new Resend(apiKey);
      this.isConfigured = true;
      console.log('📧 Email service initialized with Resend');
    } catch (error) {
      console.error('❌ Failed to initialize Resend:', error.message);
    }
  }

  /**
   * Check if email service is configured
   */
  canSendEmail() {
    return this.isConfigured && this.resend !== null;
  }

  /**
   * Send a share invitation email
   * @param {Object} options
   * @param {string} options.to - Recipient email
   * @param {string} options.inviteUrl - Magic link URL
   * @param {string} options.memryBoxName - Name of the MemryBox being shared
   * @param {string} options.ownerName - Name/email of the person sharing
   * @param {string} options.role - Access role (collaborator/viewer)
   */
  async sendShareInvitation({ to, inviteUrl, memryBoxName, ownerName, role }) {
    if (!this.canSendEmail()) {
      console.log(`📧 [MOCK] Would send share invitation to ${to}`);
      console.log(`   MemryBox: ${memryBoxName}`);
      console.log(`   From: ${ownerName}`);
      console.log(`   Role: ${role}`);
      console.log(`   URL: ${inviteUrl}`);
      return { success: true, mock: true };
    }

    const roleDescription = role === 'editor'
      ? 'add, edit, and delete your own memories'
      : 'view memories';

    try {
      const { data, error } = await this.resend.emails.send({
        from: this.fromEmail,
        to: [to],
        subject: `${ownerName} shared a MemryBox with you`,
        html: this.getShareInvitationHTML({
          memryBoxName,
          ownerName,
          role,
          roleDescription,
          inviteUrl
        }),
        text: this.getShareInvitationText({
          memryBoxName,
          ownerName,
          role,
          roleDescription,
          inviteUrl
        })
      });

      if (error) {
        console.error('❌ Failed to send share invitation:', error);
        return { success: false, error: error.message };
      }

      console.log(`\n📧 EMAIL SENT: Share Invitation`);
      console.log(`   📬 To: ${to}`);
      console.log(`   📦 MemryBox: ${memryBoxName}`);
      console.log(`   👤 From: ${ownerName}`);
      console.log(`   🆔 Email ID: ${data?.id}`);
      return { success: true, emailId: data?.id };

    } catch (error) {
      console.error('❌ Error sending share invitation:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Generate HTML email template for share invitation
   */
  getShareInvitationHTML({ memryBoxName, ownerName, role, roleDescription, inviteUrl }) {
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>MemryBox Invitation</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f0fdf4;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; border-collapse: collapse; background-color: #ffffff; border-radius: 16px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 20px; text-align: center;">
              <div style="font-size: 48px; margin-bottom: 16px;">🎁</div>
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #1f2937;">
                You've been invited to a MemryBox!
              </h1>
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td style="padding: 20px 40px;">
              <p style="margin: 0 0 16px; font-size: 16px; line-height: 1.6; color: #4b5563;">
                <strong style="color: #1f2937;">${this.escapeHtml(ownerName)}</strong> has shared
                <strong style="color: #059669;">"${this.escapeHtml(memryBoxName)}"</strong> with you.
              </p>

              <p style="margin: 0 0 24px; font-size: 14px; color: #6b7280;">
                You've been invited as ${role === 'editor' ? 'an <strong style="color: #0d9488;">Editor</strong>' : 'a <strong style="color: #6b7280;">Viewer</strong>'} &mdash; you can ${roleDescription}.
              </p>

              <p style="margin: 0 0 24px; font-size: 14px; color: #6b7280;">
                Scan to discover the memories inside.
              </p>

              <!-- CTA Button -->
              <table role="presentation" style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td align="center">
                    <a href="${inviteUrl}"
                       style="display: inline-block; background: linear-gradient(135deg, #10b981 0%, #14b8a6 100%); color: #ffffff; text-decoration: none; padding: 16px 32px; border-radius: 12px; font-size: 16px; font-weight: 600; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.4);">
                      Open MemryBox
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 24px 0 0; font-size: 13px; color: #9ca3af; text-align: center;">
                Or copy this link: <br>
                <a href="${inviteUrl}" style="color: #10b981; word-break: break-all;">${inviteUrl}</a>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px 40px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; font-size: 12px; color: #9ca3af;">
                This invitation link expires in 7 days.
              </p>
              <p style="margin: 8px 0 0; font-size: 12px; color: #9ca3af;">
                MemryBox - Preserve your memories forever
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim();
  }

  /**
   * Generate plain text email for share invitation
   */
  getShareInvitationText({ memryBoxName, ownerName, role, roleDescription, inviteUrl }) {
    const roleLabel = role === 'editor' ? 'an Editor' : 'a Viewer';
    return `
${ownerName} shared a MemryBox with you!

"${memryBoxName}" is waiting for you.

You've been invited as ${roleLabel} — you can ${roleDescription}.

Scan to discover the memories inside.

Open MemryBox: ${inviteUrl}

This invitation link expires in 7 days.

---
MemryBox - Preserve your memories forever
    `.trim();
  }

  /**
   * Send notification when access level changes
   */
  async sendAccessUpdatedNotification({ to, memryBoxName, ownerName, newRole }) {
    if (!this.canSendEmail()) {
      console.log(`📧 [MOCK] Would send access update notification to ${to}`);
      return { success: true, mock: true };
    }

    const roleDescription = newRole === 'editor'
      ? 'add, edit, and delete your own memories'
      : 'view memories';

    try {
      const { data, error } = await this.resend.emails.send({
        from: this.fromEmail,
        to: [to],
        subject: `Your MemryBox access has been updated`,
        html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f0fdf4;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 16px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          <tr>
            <td style="padding: 40px; text-align: center;">
              <div style="font-size: 48px; margin-bottom: 16px;">🔄</div>
              <h1 style="margin: 0 0 16px; font-size: 20px; color: #1f2937;">Access Level Updated</h1>
              <p style="margin: 0 0 24px; font-size: 16px; color: #4b5563;">
                ${this.escapeHtml(ownerName)} has updated your access to "${this.escapeHtml(memryBoxName)}".
              </p>
              <div style="background-color: #f0fdf4; border-radius: 8px; padding: 16px;">
                <p style="margin: 0; font-size: 14px; color: #166534;">
                  New role: <strong style="text-transform: capitalize;">${newRole}</strong>
                </p>
                <p style="margin: 8px 0 0; font-size: 13px; color: #4b5563;">
                  You can now ${roleDescription}.
                </p>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
        `.trim(),
        text: `Your MemryBox access has been updated\n\n${ownerName} has updated your access to "${memryBoxName}".\n\nNew role: ${newRole}\nYou can now ${roleDescription}.`
      });

      if (error) {
        console.error('❌ Failed to send access update notification:', error);
        return { success: false, error: error.message };
      }

      console.log(`✅ Access update notification sent to ${to}`);
      return { success: true, emailId: data?.id };

    } catch (error) {
      console.error('❌ Error sending access update notification:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send notification when MemryBox processing is complete
   * @param {Object} options
   * @param {string} options.to - Recipient email
   * @param {string} options.memryBoxName - Name of the MemryBox
   * @param {string} options.appUrl - URL to open the app
   */
  async sendProcessingCompleteNotification({ to, memryBoxName, appUrl }) {
    if (!this.canSendEmail()) {
      console.log(`📧 [MOCK] Would send processing complete notification to ${to}`);
      console.log(`   MemryBox: ${memryBoxName}`);
      return { success: true, mock: true };
    }

    try {
      const { data, error } = await this.resend.emails.send({
        from: this.fromEmail,
        to: [to],
        subject: `Your MemryBox "${memryBoxName}" is ready!`,
        html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #FFF8F3;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 16px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          <tr>
            <td style="padding: 40px; text-align: center;">
              <div style="font-size: 48px; margin-bottom: 16px;">🎁</div>
              <h1 style="margin: 0 0 16px; font-size: 24px; color: #1f2937;">Your MemryBox is Ready!</h1>
              <p style="margin: 0 0 24px; font-size: 16px; color: #4b5563;">
                Great news! <strong style="color: #ea580c;">"${this.escapeHtml(memryBoxName)}"</strong> has finished processing and is now ready to use.
              </p>
              <p style="margin: 0 0 32px; font-size: 14px; color: #6b7280;">
                Your MemryBox can now be recognized when you or your recipient scans it with the app.
              </p>
              <a href="${appUrl}"
                 style="display: inline-block; background: linear-gradient(135deg, #ea580c 0%, #f97316 100%); color: #ffffff; text-decoration: none; padding: 16px 32px; border-radius: 12px; font-size: 16px; font-weight: 600; box-shadow: 0 4px 14px rgba(234, 88, 12, 0.4);">
                Open MemryBox
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 40px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; font-size: 12px; color: #9ca3af;">
                MemryBox - Attach memories to meaningful objects
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
        `.trim(),
        text: `Your MemryBox is Ready!\n\nGreat news! "${memryBoxName}" has finished processing and is now ready to use.\n\nYour MemryBox can now be recognized when you or your recipient scans it with the app.\n\nOpen MemryBox: ${appUrl}\n\n---\nMemryBox - Attach memories to meaningful objects`
      });

      if (error) {
        console.error('❌ Failed to send processing complete notification:', error);
        return { success: false, error: error.message };
      }

      console.log(`✅ Processing complete notification sent to ${to}`);
      return { success: true, emailId: data?.id };

    } catch (error) {
      console.error('❌ Error sending processing complete notification:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send notification to owner when their MemryBox is opened for the first time
   * @param {Object} options
   * @param {string} options.to - Owner's email
   * @param {string} options.memryBoxName - Name of the MemryBox
   * @param {string} options.recipientName - Name of person who opened it
   * @param {string} options.appUrl - URL to view the MemryBox
   */
  async sendMemryBoxOpenedNotification({ to, memryBoxName, recipientName, appUrl }) {
    if (!this.canSendEmail()) {
      console.log(`📧 [MOCK] Would send MemryBox opened notification to ${to}`);
      console.log(`   MemryBox: ${memryBoxName}, Opened by: ${recipientName}`);
      return { success: true, mock: true };
    }

    try {
      const { data, error } = await this.resend.emails.send({
        from: this.fromEmail,
        to: [to],
        subject: `${recipientName} opened your MemryBox! 🎉`,
        html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #FFF8F3;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 16px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          <tr>
            <td style="padding: 40px; text-align: center;">
              <div style="font-size: 48px; margin-bottom: 16px;">🎉</div>
              <h1 style="margin: 0 0 16px; font-size: 24px; color: #1f2937;">Your MemryBox Was Opened!</h1>
              <p style="margin: 0 0 24px; font-size: 16px; color: #4b5563;">
                <strong style="color: #ea580c;">${this.escapeHtml(recipientName)}</strong> just opened
                <strong style="color: #059669;">"${this.escapeHtml(memryBoxName)}"</strong> for the first time!
              </p>
              <p style="margin: 0 0 32px; font-size: 14px; color: #6b7280;">
                They're now discovering the memories inside.
              </p>
              <a href="${appUrl}"
                 style="display: inline-block; background: linear-gradient(135deg, #ea580c 0%, #f97316 100%); color: #ffffff; text-decoration: none; padding: 16px 32px; border-radius: 12px; font-size: 16px; font-weight: 600; box-shadow: 0 4px 14px rgba(234, 88, 12, 0.4);">
                View MemryBox
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 40px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; font-size: 12px; color: #9ca3af;">
                MemryBox - Preserve your memories forever
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
        `.trim(),
        text: `Your MemryBox Was Opened!\n\n${recipientName} just opened "${memryBoxName}" for the first time!\n\nThey're now discovering the memories inside.\n\nView MemryBox: ${appUrl}\n\n---\nMemryBox - Preserve your memories forever`
      });

      if (error) {
        console.error('❌ Failed to send MemryBox opened notification:', error);
        return { success: false, error: error.message };
      }

      console.log(`✅ MemryBox opened notification sent to ${to}`);
      return { success: true, emailId: data?.id };

    } catch (error) {
      console.error('❌ Error sending MemryBox opened notification:', error);
      return { success: false, error: error.message };
    }
  }

  // Alias for backwards compatibility
  async sendGiftOpenedNotification(options) {
    return this.sendMemryBoxOpenedNotification(options);
  }

  /**
   * Send notification when a new memory is added to a shared MemryBox
   * @param {Object} options
   * @param {string} options.to - Recipient's email
   * @param {string} options.memryBoxName - Name of the MemryBox
   * @param {string} options.adderName - Name of person who added the memory
   * @param {string} options.memoryType - Type of memory (photo, video, audio, note)
   * @param {string} options.appUrl - URL to view the MemryBox
   */
  async sendNewMemoryNotification({ to, memryBoxName, adderName, memoryType, appUrl }) {
    if (!this.canSendEmail()) {
      console.log(`📧 [MOCK] Would send new memory notification to ${to}`);
      console.log(`   MemryBox: ${memryBoxName}, Added by: ${adderName}, Type: ${memoryType}`);
      return { success: true, mock: true };
    }

    const memoryTypeEmoji = {
      'image': '📸',
      'video': '🎬',
      'audio': '🎙️',
      'note': '📝'
    }[memoryType] || '✨';

    const memoryTypeText = {
      'image': 'a photo',
      'video': 'a video',
      'audio': 'an audio message',
      'note': 'a note'
    }[memoryType] || 'a memory';

    try {
      const { data, error } = await this.resend.emails.send({
        from: this.fromEmail,
        to: [to],
        subject: `${adderName} added ${memoryTypeText} to "${memryBoxName}"`,
        html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #FFF8F3;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 16px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          <tr>
            <td style="padding: 40px; text-align: center;">
              <div style="font-size: 48px; margin-bottom: 16px;">${memoryTypeEmoji}</div>
              <h1 style="margin: 0 0 16px; font-size: 24px; color: #1f2937;">New Memory Added!</h1>
              <p style="margin: 0 0 24px; font-size: 16px; color: #4b5563;">
                <strong style="color: #ea580c;">${this.escapeHtml(adderName)}</strong> added ${memoryTypeText} to
                <strong style="color: #059669;">"${this.escapeHtml(memryBoxName)}"</strong>
              </p>
              <p style="margin: 0 0 32px; font-size: 14px; color: #6b7280;">
                Scan the object to see the new memory!
              </p>
              <a href="${appUrl}"
                 style="display: inline-block; background: linear-gradient(135deg, #ea580c 0%, #f97316 100%); color: #ffffff; text-decoration: none; padding: 16px 32px; border-radius: 12px; font-size: 16px; font-weight: 600; box-shadow: 0 4px 14px rgba(234, 88, 12, 0.4);">
                Open App
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 40px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; font-size: 12px; color: #9ca3af;">
                MemryBox - Preserve your memories forever
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
        `.trim(),
        text: `New Memory Added!\n\n${adderName} added ${memoryTypeText} to "${memryBoxName}"\n\nScan the object to see the new memory!\n\nOpen App: ${appUrl}\n\n---\nMemryBox - Preserve your memories forever`
      });

      if (error) {
        console.error('❌ Failed to send new memory notification:', error);
        return { success: false, error: error.message };
      }

      console.log(`✅ New memory notification sent to ${to}`);
      return { success: true, emailId: data?.id };

    } catch (error) {
      console.error('❌ Error sending new memory notification:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send notification to owner when a recipient is having trouble scanning
   * Allows owner to grant temporary access without scanning
   * @param {string} to - Owner's email
   * @param {Object} options
   * @param {string} options.recipientName - Name of the recipient having trouble
   * @param {string} options.memryBoxName - Name of the MemryBox
   * @param {string} options.qrId - MemryBox ID for building the enable URL
   * @param {string} options.shareId - Share ID for building the enable URL
   * @param {number} options.failedScanCount - Number of failed scan attempts
   */
  async sendBypassRequest(to, { recipientName, memryBoxName, qrId, shareId, failedScanCount }) {
    if (!this.canSendEmail()) {
      console.log(`📧 [MOCK] Would send bypass request to ${to}`);
      console.log(`   Recipient: ${recipientName}, MemryBox: ${memryBoxName}`);
      console.log(`   Failed scans: ${failedScanCount}`);
      return { success: true, mock: true };
    }

    const appUrl = process.env.APP_URL || 'https://memrybox.co';
    const manageUrl = `${appUrl}/#/my-memryboxes`;

    try {
      const { data, error } = await this.resend.emails.send({
        from: this.fromEmail,
        to: [to],
        subject: `${recipientName} needs access to "${memryBoxName}"`,
        html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #FEF3C7;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 16px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          <tr>
            <td style="padding: 40px; text-align: center;">
              <div style="font-size: 48px; margin-bottom: 16px;">📸❌</div>
              <h1 style="margin: 0 0 16px; font-size: 24px; color: #1f2937;">Scan Trouble</h1>
              <p style="margin: 0 0 24px; font-size: 16px; color: #4b5563;">
                <strong style="color: #ea580c;">${this.escapeHtml(recipientName)}</strong> tried to scan
                <strong style="color: #059669;">"${this.escapeHtml(memryBoxName)}"</strong>
                but couldn't get it to work (${failedScanCount} attempts).
              </p>

              <div style="background-color: #FEF3C7; border-radius: 12px; padding: 20px; margin-bottom: 24px; border: 1px solid #FCD34D; text-align: left;">
                <p style="margin: 0 0 12px; font-size: 14px; font-weight: 600; color: #92400E;">
                  This sometimes happens when:
                </p>
                <ul style="margin: 0; padding-left: 20px; font-size: 13px; color: #78350F;">
                  <li style="margin-bottom: 4px;">The object is damaged or lost</li>
                  <li style="margin-bottom: 4px;">Lighting conditions are different</li>
                  <li style="margin-bottom: 4px;">The object has changed appearance</li>
                </ul>
              </div>

              <p style="margin: 0 0 24px; font-size: 14px; color: #6b7280;">
                You can grant ${this.escapeHtml(recipientName)} temporary access (24 hours) without requiring a scan.
              </p>

              <a href="${manageUrl}"
                 style="display: inline-block; background: linear-gradient(135deg, #F59E0B 0%, #D97706 100%); color: #ffffff; text-decoration: none; padding: 16px 32px; border-radius: 12px; font-size: 16px; font-weight: 600; box-shadow: 0 4px 14px rgba(245, 158, 11, 0.4);">
                Open for 24 Hours
              </a>

              <p style="margin: 24px 0 0; font-size: 12px; color: #9ca3af;">
                After 24 hours, ${this.escapeHtml(recipientName)} will need to scan again to access.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 40px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; font-size: 12px; color: #9ca3af;">
                MemryBox - Preserve your memories forever
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
        `.trim(),
        text: `${recipientName} needs access to "${memryBoxName}"

${recipientName} tried to scan "${memryBoxName}" but couldn't get it to work (${failedScanCount} attempts).

This sometimes happens when:
- The object is damaged or lost
- Lighting conditions are different
- The object has changed appearance

You can grant ${recipientName} temporary access (24 hours) without requiring a scan.

Open for 24 Hours: ${manageUrl}

After 24 hours, ${recipientName} will need to scan again to access.

---
MemryBox - Preserve your memories forever`
      });

      if (error) {
        console.error('❌ Failed to send bypass request:', error);
        return { success: false, error: error.message };
      }

      console.log(`✅ Bypass request email sent to ${to} for ${recipientName}`);
      return { success: true, emailId: data?.id };

    } catch (error) {
      console.error('❌ Error sending bypass request:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send daily comment digest email
   * @param {Object} options
   * @param {string} options.to - Recipient email
   * @param {string} options.recipientName - Recipient's display name
   * @param {Array} options.memryBoxDigests - Array of MemryBox digest objects
   *   Each: { name, objectPhoto, totalComments, previewComments: [{commenterName, text, isVoice}], viewUrl }
   */
  async sendCommentDigest({ to, recipientName, memryBoxDigests }) {
    if (!this.canSendEmail()) {
      console.log(`📧 [MOCK] Would send comment digest to ${to}`);
      console.log(`   MemryBoxes with comments: ${memryBoxDigests.length}`);
      return { success: true, mock: true };
    }

    const totalComments = memryBoxDigests.reduce((sum, mb) => sum + mb.totalComments, 0);
    const subject = totalComments === 1
      ? `You have a new comment on your MemryBox`
      : `You have ${totalComments} new comments on your MemryBoxes`;

    try {
      const { data, error } = await this.resend.emails.send({
        from: this.fromEmail,
        to: [to],
        subject,
        html: this.getCommentDigestHTML({ recipientName, memryBoxDigests, totalComments }),
        text: this.getCommentDigestText({ recipientName, memryBoxDigests, totalComments })
      });

      if (error) {
        console.error('❌ Failed to send comment digest:', error);
        return { success: false, error: error.message };
      }

      console.log(`✅ Comment digest sent to ${to} (${totalComments} comments across ${memryBoxDigests.length} MemryBoxes)`);
      return { success: true, emailId: data?.id };

    } catch (error) {
      console.error('❌ Error sending comment digest:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Generate HTML email template for comment digest
   */
  getCommentDigestHTML({ recipientName, memryBoxDigests, totalComments }) {
    const memryBoxCards = memryBoxDigests.map(mb => {
      const previewComments = mb.previewComments.slice(0, 2).map(c => {
        const commentText = c.isVoice
          ? `<span style="color: #9333ea;">🎤 Voice note</span>`
          : this.escapeHtml(c.text.length > 60 ? c.text.substring(0, 60) + '...' : c.text);
        return `
          <div style="margin-bottom: 8px; font-size: 14px; color: #4b5563;">
            <strong style="color: #1f2937;">${this.escapeHtml(c.commenterName)}:</strong> ${commentText}
          </div>
        `;
      }).join('');

      const moreCount = mb.totalComments - mb.previewComments.slice(0, 2).length;
      const moreText = moreCount > 0
        ? `<div style="font-size: 13px; color: #9ca3af; margin-top: 8px;">+${moreCount} more comment${moreCount > 1 ? 's' : ''}</div>`
        : '';

      // Reference photo (if available)
      const photoHtml = mb.objectPhoto
        ? `<img src="${mb.objectPhoto}" alt="${this.escapeHtml(mb.name)}" style="width: 80px; height: 80px; object-fit: cover; border-radius: 12px; flex-shrink: 0;" />`
        : `<div style="width: 80px; height: 80px; background: linear-gradient(135deg, #f3e8ff 0%, #e9d5ff 100%); border-radius: 12px; display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><span style="font-size: 32px;">🎁</span></div>`;

      return `
        <div style="background-color: #fafafa; border-radius: 16px; padding: 20px; margin-bottom: 16px; border: 1px solid #e5e7eb;">
          <div style="display: flex; gap: 16px; align-items: flex-start;">
            ${photoHtml}
            <div style="flex: 1; min-width: 0;">
              <h3 style="margin: 0 0 4px; font-size: 16px; font-weight: 600; color: #1f2937;">${this.escapeHtml(mb.name)}</h3>
              <p style="margin: 0 0 12px; font-size: 13px; color: #9333ea; font-weight: 500;">${mb.totalComments} new comment${mb.totalComments > 1 ? 's' : ''}</p>
              ${previewComments}
              ${moreText}
            </div>
          </div>
          <a href="${mb.viewUrl}"
             style="display: block; text-align: center; margin-top: 16px; background-color: #9333ea; color: white; text-decoration: none; padding: 12px 20px; border-radius: 10px; font-size: 14px; font-weight: 600;">
            View Comments
          </a>
        </div>
      `;
    }).join('');

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New Comments on Your MemryBoxes</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f3ff;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; border-collapse: collapse; background-color: #ffffff; border-radius: 20px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 24px; text-align: center;">
              <div style="font-size: 48px; margin-bottom: 16px;">💬</div>
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #1f2937;">
                You have new comments!
              </h1>
              <p style="margin: 12px 0 0; font-size: 16px; color: #6b7280;">
                ${totalComments} new comment${totalComments > 1 ? 's' : ''} on your MemryBox${memryBoxDigests.length > 1 ? 'es' : ''}
              </p>
            </td>
          </tr>

          <!-- MemryBox Cards -->
          <tr>
            <td style="padding: 0 40px 32px;">
              ${memryBoxCards}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px 40px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0 0 8px; font-size: 12px; color: #9ca3af;">
                You're receiving this because you have comment notifications enabled.
              </p>
              <p style="margin: 0; font-size: 12px; color: #9ca3af;">
                MemryBox - Preserve your memories forever
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim();
  }

  /**
   * Generate plain text email for comment digest
   */
  getCommentDigestText({ recipientName, memryBoxDigests, totalComments }) {
    const memryBoxSections = memryBoxDigests.map(mb => {
      const comments = mb.previewComments.slice(0, 2).map(c => {
        const text = c.isVoice ? '🎤 Voice note' : c.text.substring(0, 60);
        return `  • ${c.commenterName}: ${text}`;
      }).join('\n');

      const moreCount = mb.totalComments - mb.previewComments.slice(0, 2).length;
      const moreText = moreCount > 0 ? `  +${moreCount} more\n` : '';

      return `
📦 ${mb.name}
${mb.totalComments} new comment${mb.totalComments > 1 ? 's' : ''}

${comments}
${moreText}
View: ${mb.viewUrl}
      `.trim();
    }).join('\n\n---\n\n');

    return `
You have new comments!

${totalComments} new comment${totalComments > 1 ? 's' : ''} on your MemryBox${memryBoxDigests.length > 1 ? 'es' : ''}

${memryBoxSections}

---
You're receiving this because you have comment notifications enabled.
MemryBox - Preserve your memories forever
    `.trim();
  }

  /**
   * Send scan failure notification to MemryBox owner
   * @param {Object} options
   * @param {string} options.to - Owner email
   * @param {string} options.memryBoxName - Name of the MemryBox
   * @param {string} options.memryBoxUrl - URL to view the MemryBox
   */
  async sendScanFailureNotification({ to, memryBoxName, memryBoxUrl }) {
    if (!this.canSendEmail()) {
      console.log(`📧 [MOCK] Would send scan failure notification to ${to}`);
      console.log(`   MemryBox: ${memryBoxName}`);
      return { success: true, mock: true };
    }

    try {
      const { data, error } = await this.resend.emails.send({
        from: this.fromEmail,
        to: [to],
        subject: `Someone had trouble scanning "${memryBoxName}"`,
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
          </head>
          <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 0; background-color: #f9fafb;">
            <div style="max-width: 480px; margin: 0 auto; padding: 40px 20px;">
              <div style="background: white; border-radius: 16px; padding: 32px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                <div style="text-align: center; margin-bottom: 24px;">
                  <span style="font-size: 48px;">📱</span>
                </div>
                <h1 style="font-size: 20px; font-weight: 600; color: #111827; margin: 0 0 16px; text-align: center;">
                  Scanning trouble reported
                </h1>
                <p style="font-size: 15px; color: #6b7280; line-height: 1.6; margin: 0 0 24px; text-align: center;">
                  Someone had trouble scanning <strong style="color: #111827;">"${this.escapeHtml(memryBoxName)}"</strong>.
                  The reference photos may need to be retaken.
                </p>
                <div style="text-align: center;">
                  <a href="${memryBoxUrl}"
                     style="display: inline-block; background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color: white; text-decoration: none; padding: 14px 28px; border-radius: 12px; font-weight: 600; font-size: 15px;">
                    View MemryBox
                  </a>
                </div>
                <p style="font-size: 13px; color: #9ca3af; margin: 24px 0 0; text-align: center;">
                  You can retake reference photos from the MemryBox settings.
                </p>
              </div>
              <p style="font-size: 12px; color: #9ca3af; text-align: center; margin-top: 24px;">
                MemryBox - Preserve your memories forever
              </p>
            </div>
          </body>
          </html>
        `,
        text: `Scanning trouble reported

Someone had trouble scanning "${memryBoxName}". The reference photos may need to be retaken.

View your MemryBox: ${memryBoxUrl}

You can retake reference photos from the MemryBox settings.

---
MemryBox - Preserve your memories forever`
      });

      if (error) {
        console.error('❌ Failed to send scan failure notification:', error);
        return { success: false, error: error.message };
      }

      console.log(`\n📧 EMAIL SENT: Scan Failure Notification`);
      console.log(`   📬 To: ${to}`);
      console.log(`   📦 MemryBox: ${memryBoxName}`);
      console.log(`   🆔 Email ID: ${data?.id}`);
      return { success: true, emailId: data?.id };

    } catch (error) {
      console.error('❌ Error sending scan failure notification:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send notification when MemryBox permissions/mode changes
   * @param {Object} options
   * @param {string} options.recipientEmail - Recipient's email
   * @param {string} options.recipientName - Recipient's name
   * @param {string} options.memryBoxName - Name of the MemryBox
   * @param {string} options.ownerName - Name of the owner
   * @param {string} options.oldMode - Previous visibility mode ('private', 'public', 'social')
   * @param {string} options.newMode - New visibility mode ('private', 'public', 'social')
   * @param {string} options.qrId - MemryBox ID for building view URL
   */
  async sendPermissionChangedNotification({ recipientEmail, recipientName, memryBoxName, ownerName, oldMode, newMode, qrId }) {
    if (!this.canSendEmail()) {
      console.log(`📧 [MOCK] Would send permission changed notification to ${recipientEmail}`);
      console.log(`   MemryBox: ${memryBoxName}, ${oldMode} → ${newMode}`);
      return { success: true, mock: true };
    }

    const appUrl = process.env.APP_URL || 'https://memrybox.co';
    const viewUrl = `${appUrl}/#/memory-gallery/${qrId}`;

    // Mode labels
    const modeLabelMap = {
      'private': 'Personal',
      'public': 'Gallery',
      'social': 'Collaborative'
    };

    const oldModeLabel = modeLabelMap[oldMode] || oldMode;
    const newModeLabel = modeLabelMap[newMode] || newMode;

    // Determine what changed - describe impact on recipient
    let impactDescription = '';
    let impactEmoji = '🔄';

    if (newMode === 'private') {
      impactDescription = 'Your access has been revoked. This MemryBox is now Personal (private).';
      impactEmoji = '🔒';
    } else if (newMode === 'public') {
      impactDescription = 'You now have view-only access. You can view memories but cannot add or edit.';
      impactEmoji = '👁️';
    } else if (newMode === 'social') {
      impactDescription = 'You can now add, edit, and comment on memories in this MemryBox.';
      impactEmoji = '👥';
    } else {
      impactDescription = 'The access settings for this MemryBox have been updated.';
      impactEmoji = '🔄';
    }

    // Show "View MemryBox" button only for non-private modes
    const showViewButton = newMode !== 'private';
    const viewButtonHtml = showViewButton
      ? `
          <div style="text-align: center; margin-top: 24px;">
            <a href="${viewUrl}"
               style="display: inline-block; background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); color: white; text-decoration: none; padding: 14px 28px; border-radius: 12px; font-weight: 600; font-size: 15px;">
              View MemryBox
            </a>
          </div>
        `
      : '';

    try {
      const { data, error } = await this.resend.emails.send({
        from: this.fromEmail,
        to: [recipientEmail],
        subject: `Permission change: "${memryBoxName}" is now ${newModeLabel}`,
        html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 0; background-color: #f9fafb;">
  <div style="max-width: 480px; margin: 0 auto; padding: 40px 20px;">
    <div style="background: white; border-radius: 16px; padding: 32px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
      <div style="text-align: center; margin-bottom: 24px;">
        <span style="font-size: 48px;">${impactEmoji}</span>
      </div>
      <h1 style="font-size: 20px; font-weight: 600; color: #111827; margin: 0 0 16px; text-align: center;">
        Permission Changed
      </h1>
      <p style="font-size: 15px; color: #374151; line-height: 1.6; margin: 0 0 12px;">
        Hi <strong>${this.escapeHtml(recipientName)}</strong>,
      </p>
      <p style="font-size: 15px; color: #6b7280; line-height: 1.6; margin: 0 0 20px; text-align: center;">
        <strong style="color: #111827;">${this.escapeHtml(ownerName)}</strong> changed
        <strong style="color: #6366f1;">"${this.escapeHtml(memryBoxName)}"</strong>
        from <strong>${oldModeLabel}</strong> to <strong>${newModeLabel}</strong> mode.
      </p>

      <div style="background-color: #f0f9ff; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
        <p style="margin: 0; font-size: 14px; color: #0c4a6e; line-height: 1.5;">
          ${impactDescription}
        </p>
      </div>

      ${viewButtonHtml}
    </div>
    <p style="font-size: 12px; color: #9ca3af; text-align: center; margin-top: 24px;">
      MemryBox - Preserve your memories forever
    </p>
  </div>
</body>
</html>
        `.trim(),
        text: `Permission Changed

Hi ${recipientName},

${ownerName} changed "${memryBoxName}" from ${oldModeLabel} to ${newModeLabel} mode.

${impactDescription}

${showViewButton ? `View MemryBox: ${viewUrl}\n\n` : ''}---
MemryBox - Preserve your memories forever`
      });

      if (error) {
        console.error('❌ Failed to send permission changed notification:', error);
        return { success: false, error: error.message };
      }

      console.log(`\n📧 EMAIL SENT: Permission Changed Notification`);
      console.log(`   📬 To: ${recipientEmail}`);
      console.log(`   📦 MemryBox: ${memryBoxName}`);
      console.log(`   🔄 Change: ${oldMode} → ${newMode}`);
      console.log(`   🆔 Email ID: ${data?.id}`);
      return { success: true, emailId: data?.id };

    } catch (error) {
      console.error('❌ Error sending permission changed notification:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send newsletter signup notification to admin
   * @param {string} email - Email that signed up
   * @param {string} timestamp - Signup timestamp
   */
  async sendNewsletterSignupNotification(email, timestamp) {
    if (!this.canSendEmail()) {
      console.warn('⚠️ Email service not configured - skipping newsletter signup notification');
      return { success: false, error: 'Email service not configured' };
    }

    try {
      const data = await this.resend.emails.send({
        from: this.fromEmail,
        to: 'marcus.rein@gmail.com',
        subject: '🎁 New MemryBox Newsletter Signup',
        html: `
          <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <h2 style="color: #2563eb;">New Newsletter Signup</h2>
            <p style="font-size: 16px; line-height: 1.6; color: #334155;">
              Someone just signed up for the MemryBox newsletter!
            </p>

            <div style="background: #f1f5f9; border-radius: 8px; padding: 20px; margin: 20px 0;">
              <p style="margin: 0; color: #475569;"><strong>Email:</strong> ${this.escapeHtml(email)}</p>
              <p style="margin: 10px 0 0 0; color: #475569; font-size: 14px;">
                <strong>Signed up:</strong> ${new Date(timestamp).toLocaleString('en-US', {
                  dateStyle: 'full',
                  timeStyle: 'short'
                })}
              </p>
            </div>

            <p style="font-size: 14px; color: #64748b; margin-top: 30px;">
              You can export all newsletter signups via the admin panel at
              <a href="https://memrybox.co/#/admin" style="color: #2563eb;">memrybox.co/#/admin</a>
            </p>
          </div>
        `
      });

      console.log(`\n📧 EMAIL SENT: Newsletter Signup Notification`);
      console.log(`   📬 To: marcus.rein@gmail.com`);
      console.log(`   👤 Signup: ${email}`);
      console.log(`   🆔 Email ID: ${data?.id}`);
      return { success: true, emailId: data?.id };

    } catch (error) {
      console.error('❌ Error sending newsletter signup notification:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Escape HTML to prevent XSS in email templates
   */
  escapeHtml(text) {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}

// Export singleton instance
const emailService = new EmailService();

module.exports = emailService;

