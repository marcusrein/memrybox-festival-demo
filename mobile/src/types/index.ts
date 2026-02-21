// Core data types for MemryBox Mobile App

// Trigger types for how a MemryBox can be activated
export type TriggerType = 'qr' | 'object' | 'location';

// Visibility modes for MemryBox privacy settings
export type VisibilityMode = 'private' | 'public' | 'social';

/**
 * Emoji Tag - Used for organizing MemryBoxes
 * Each tag has an emoji and optional label
 */
export interface Tag {
  emoji: string;    // Required emoji (e.g., "🎁")
  label: string;    // Optional label (e.g., "gift")
}

/**
 * Recipient info for filter modal
 */
export interface RecipientInfo {
  email: string;
  count: number;
}

/**
 * MemryBox - Primary entity representing a memory box attached to a physical object
 */
export interface MemryBox {
  // Primary identifier
  id: string;                  // Unique ID: "obj_{timestamp}_{random}"

  // Ownership
  ownerAddress?: string;       // Wallet address or email of owner

  // Core properties
  name: string;                // User-given name for the MemryBox
  userDisplayName?: string;    // User's custom display name override
  description?: string;        // Optional description
  photo?: string;              // Base64 thumbnail of physical object

  // Trigger configuration
  triggerType?: TriggerType;

  // Privacy settings
  visibilityMode?: VisibilityMode; // Privacy mode: private, public, social

  // Object trigger specific
  visionProductPath?: string;  // Google Vision product reference
  indexingComplete?: boolean;  // Whether Vision API indexing is done

  // Timestamps
  createdAt?: Date;
  lastAccessedAt?: Date;

  // Stats
  memoryCount: number;

  // Gift features
  giftMessage?: string;        // Message from gift-giver to recipient
  giftFromName?: string;       // Name of gift-giver
  sealedAt?: string;           // ISO timestamp when sealed (after first recipient open)
  sealedBy?: string;           // User ID who opened and sealed
  openedAt?: string;           // ISO timestamp when first opened by recipient
  openedBy?: string;           // User ID who first opened
  isSealed?: boolean;          // Computed: true if sealedAt is set
}

/**
 * Welcome audio message for MemryBox creators
 * Owners can record a 30-second greeting for recipients
 */
export interface WelcomeAudio {
  storageId: string;
  fileName: string;
  fileSize: number;
  duration: number | null;
  createdAt: string;
}

/**
 * Gallery narration - audio narration synchronized with slideshow navigation
 * Gallery creators record narration while navigating through their arranged memories
 */
export interface GalleryNarration {
  id: number;
  memryboxId: number;
  storageId: string;
  fileName: string;
  fileSize: number;
  duration: number;                                  // Duration in seconds
  mimeType: string;                                   // audio/webm, audio/mp4, etc.
  navigationTimeline: Array<{                         // Navigation events during recording
    timestamp: number;                                // Milliseconds from start
    slideIndex: number;                               // Which slide to show
  }>;
  createdBy: string;
  createdAt: string;
  // Draft/Published state
  isPublished: boolean;                               // Is this the live version?
  publishedAt: string | null;                         // When was it published?
  draftVersion: number;                               // Version number (increments on edit)
  version?: number;                                   // Published version number (snapshot system)
}

/**
 * Type alias for backward compatibility during migration.
 * Maps old field names to new MemryBox fields.
 * TODO: Remove after all code migrated to MemryBox
 */
export type QRCodeAssociation = {
  qrId: string;              // Maps to MemryBox.id
  ownerAddress?: string;
  objectName: string;        // Maps to MemryBox.name (original)
  userObjectName?: string;   // Maps to MemryBox.userDisplayName (user's custom name)
  displayName?: string;      // Computed: userObjectName || objectName (use this for UI!)
  objectPhoto?: string;      // Maps to MemryBox.photo
  description?: string;
  activatedAt: Date;         // Maps to MemryBox.createdAt
  lastAccessedAt: Date;
  memoryCount: number;
  triggerType?: TriggerType;
  indexingComplete?: boolean;
  visibilityMode?: VisibilityMode; // Privacy mode: private, public, social
  giftMessage?: string;
  giftFromName?: string;
  sealedAt?: string;
  sealedBy?: string;
  openedAt?: string;
  openedBy?: string;
  testVerifiedAt?: string;  // Timestamp when owner verified detection works via test scan
  scanFailureReportedAt?: string;  // Timestamp when a recipient reported scan failure
  // Organization features
  isFavorited?: boolean;    // Whether this MemryBox is starred/favorited
  tags?: Tag[];             // Emoji tags for categorization
  // Welcome audio message
  welcomeAudio?: WelcomeAudio | null;
  // Gallery narration (Gallery mode only)
  narration?: GalleryNarration | null;
  narrationLocked?: boolean; // When true, memory arrangement is locked
  galleryStatus?: 'none' | 'draft' | 'published' | 'unpublished'; // Gallery lifecycle state
};

// QR Code parsing result
export interface QRCodeData {
  blobId: string;        // Extracted ID from QR
  timestamp: string;     // Legacy field
  isValid: boolean;
}

export interface Memory {
  id: string;              // Unique memory identifier
  memryBoxId?: string;     // Associated MemryBox ID
  qrId?: string;           // Legacy alias for memryBoxId

  // Display name (user-editable)
  name?: string;           // User-given name for the memory (optional)
  displayName?: string;    // Computed: name || fileName (use this for UI!)

  // File info
  fileName: string;
  fileType: 'image' | 'video' | 'audio' | 'text' | 'crypto' | 'document' | 'file';
  fileSize: number;
  
  // Storage
  storageId?: string;      // Storage reference (R2 key)
  blobId?: string;         // Legacy alias for storageId
  thumbnail: string;       // Base64 encoded thumbnail
  contentUrl?: string;     // Direct URL for streaming
  
  // Timestamps & attribution
  uploadedAt: Date;
  uploadedBy?: string;       // User address who uploaded (for collaborative delete)
  uploaderEmail?: string;    // Email of user who uploaded (for collaborative display)
  uploaderName?: string;     // Display name of user who uploaded

  // Legacy blockchain fields (deprecated but kept for compat)
  isEncrypted?: boolean;
  isBlockchainUpload?: boolean;
  txHash?: string;
  etherscanUrl?: string;
  
  // Optional metadata
  metadata?: {
    location?: string;
    description?: string;
  };

  // Audio attachment (for photos with voice notes)
  audioAttachment?: {
    storageId: string;       // R2 storage key for audio file
    fileName: string;        // Original filename
    fileSize: number;        // Size in bytes
    duration?: number;       // Duration in seconds (optional)
  };

  // Crypto gift details (for fileType === 'crypto')
  cryptoGift?: CryptoGiftDetails;

  // Comment count (for showing badge on thumbnails)
  commentCount?: number;

  // Display order (for slideshow feature in Gallery mode)
  displayOrder?: number | null;  // Custom slideshow order (1, 2, 3, ...) or NULL for default
}

/**
 * Crypto gift details for ETH gifts attached to memories
 */
export interface CryptoGiftDetails {
  status: 'pending' | 'deposited' | 'claimed' | 'refunded' | 'expired';
  amountWei: string;
  amountEth: string;
  senderAddress: string;
  recipientAddress?: string;
  depositTxHash?: string;
  claimTxHash?: string;
  depositedAt?: string;
  claimedAt?: string;
  expiresAt?: string;
  isExpired: boolean;
  // Chain information for proper explorer URLs
  chainId?: number;
  network?: string;
  depositExplorerUrl?: string;
  claimExplorerUrl?: string;
}

/**
 * Comment type for photo comments
 */
export type CommentType = 'text' | 'voice';

/**
 * Comment on a photo memory
 */
export interface Comment {
  id: string;
  memoryId: string;
  commentType: CommentType;

  // Text comment
  textContent?: string;

  // Voice comment
  audioStorageId?: string;
  audioFileName?: string;
  audioFileSize?: number;
  audioDuration?: number;

  // Attribution
  commenterId: number;
  commenterAddress?: string;
  commenterEmail?: string;
  commenterName?: string;

  // Timestamps
  createdAt: string;
  updatedAt: string;

  // Computed - whether current user owns this comment
  isOwnComment?: boolean;
}

/**
 * Response from get comments endpoint
 */
export interface CommentsResponse {
  comments: Comment[];
  count: number;
  userRole: ShareRole;
}

// API Response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface UploadResult {
  memryBoxId: string;
  storageId: string;
  contentUrl: string;
  // Legacy fields for compatibility
  blobId?: string;
  tokenId?: string;
  // Full memory object for optimistic UI updates
  memory?: Memory;
  // Storage metadata
  isBlockchainUpload?: boolean;
  storageType?: string;
}

export interface CreateMemryBoxRequest {
  name: string;
  description?: string;
  photo?: string;
  triggerType: TriggerType;
  referenceImages?: string[]; // For object triggers
}

// Backward compat alias
export interface ActivateQRRequest {
  qrId: string;
  qrData?: string;
  objectName: string;
  userObjectName?: string;
  description?: string;
  objectPhoto?: string;
}

// Mock data for testing
export const MOCK_QR_CODES = {
  NEW_QR: 'memrybox://access/mbx_test_new',
  EXISTING_QR: 'memrybox://access/mbx_test_existing',
  INVALID_QR: 'https://example.com/not-a-memrybox'
} as const;

export interface UploadMemoryRequest {
  memryBoxId?: string;
  qrId?: string;  // Legacy alias - used interchangeably with memryBoxId
  file: File;
  name?: string;  // Custom display name for the memory
  metadata?: {
    description?: string;
  };
}

// UI State types
export interface AppState {
  isAuthenticated: boolean;
  user?: {
    address: string;
    email?: string;
  };
  memryBoxes: MemryBox[];
  currentMemryBoxId?: string;
  isLoading: boolean;
  error?: string;
}

export interface ScannerState {
  isScanning: boolean;
  hasPermission: boolean;
  error?: string;
  scannedId?: string;
  scannedQR?: QRCodeData;  // Legacy compat
}

// Camera and file handling
export interface CameraCapture {
  file: File;
  preview: string;
}

export interface CapturedPhoto {
  file: File;
  preview: string;           // Original captured image (data URL)
  cleanedPreview?: string;   // Background-removed image (data URL)
  step: number;
  timestamp: number;
  quality?: {
    estimatedSizeKB: number;
    warnings: string[];
    suggestions: string[];
    isAcceptable: boolean;
  };
  bgRemovalApplied?: boolean;
}

// Object trigger registration
// Note: Gift info (giftFromName, giftMessage) is now collected during Share flow, not creation
export interface RegisterObjectRequest {
  objectId?: string;  // Legacy compat
  name?: string;
  objectName?: string;  // Legacy compat
  description?: string;
  referenceImages: string[];
  category?: string;
  visibilityMode?: VisibilityMode;  // Privacy mode: private, public, social
}

export interface RegisterObjectResponse {
  success: boolean;
  memryBoxId?: string;
  objectId?: string;  // Legacy
  productPath?: string;
  qrId?: string;  // Legacy
  objectPhoto?: string;  // Thumbnail URL from GCS
  objectName?: string;   // Display name
  error?: string;
}

// Navigation types
export type Screen =
  | 'login'
  | 'home'
  | 'scan'
  | 'unified-scan'
  | 'scanner'
  | 'qr-router'
  | 'gallery'
  | 'activation'
  | 'setup-welcome'
  | 'setup-metadata'
  | 'setup-photo'
  | 'setup-confirm'
  | 'memory-gallery'
  | 'memory-detail'
  | 'upload-memory'
  | 'intent-selection'
  | 'trigger-type-selector'
  | 'object-setup-metadata'
  | 'object-photo-capture'
  | 'object-setup-confirm'
  | 'info'
  | 'admin'
  | 'checkout'
  | 'checkout-success'
  | 'profile'
  | 'demo'
  | 'demo-object'
  | 'demo-location'
  | 'demo-qr'
  | 'demo-viewfinder'
  | 'demo-melody'
  | 'demo-gallery'
  | 'demo-dashboard'
  | 'demo-experience';

export interface NavigationState {
  currentScreen: Screen;
  previousScreen?: Screen;
  params?: Record<string, unknown>;
}

// Sharing types
// owner: Full access, viewer: Read-only, editor: Can add/edit/delete own memories
export type ShareRole = 'owner' | 'viewer' | 'editor';

export interface Share {
  shareId: string;
  memryBoxId: string;
  qrId?: string;  // Legacy alias
  ownerAddress: string;
  sharedWith: string;
  role: ShareRole;
  createdAt: string;
  acceptedAt: string | null;
  firstViewedAt?: string | null;  // When they actually scanned/unlocked the MemryBox
  status: 'pending' | 'accepted' | 'revoked' | 'left';
}

export interface ShareWithDetails extends Share {
  memryBoxName?: string;
  ownerName?: string;
}

export interface CreateShareRequest {
  email: string;
  role: 'viewer' | 'editor';  // viewer: read-only, editor: can add/edit/delete own
}

export interface CreateShareResponse {
  share: Share;
  inviteToken: string;
  inviteUrl: string;
  memryBoxName: string;
  emailSent: boolean;
}

export interface InviteValidation {
  valid: boolean;
  email: string;
  role: ShareRole;
  memryBoxName: string;
  ownerName: string;
  expiresAt: string;
}

// Shares sent BY the user (outgoing shares)
export interface ShareRecipient {
  shareId: string;
  email: string;
  role: 'viewer' | 'editor';  // viewer: read-only, editor: can add/edit/delete own
  status: 'pending' | 'accepted' | 'revoked' | 'left';
  sharedAt: string;
  acceptedAt?: string | null;   // When they clicked the invite link
  firstViewedAt?: string | null; // When they actually scanned/unlocked the MemryBox
}

export interface SharesSentGroup {
  qrId: string;
  memryBoxName: string;
  objectPhoto?: string;
  recipients: ShareRecipient[];
}

// Unlock/Lock types (24-hour access window)
export interface UnlockData {
  qrId: string;                // MemryBox ID (legacy field name, will migrate to `id`)
  unlockedAt: string;
  expiresAt: string;
  remainingMs: number;
}

export interface UnlockedBox extends UnlockData {
  objectName?: string;         // Original MemryBox name
  userObjectName?: string;     // User's custom name
  displayName: string;         // Computed: userObjectName || objectName (use this for UI!)
  objectPhoto?: string;        // MemryBox photo
  triggerType?: TriggerType;
  memoryCount: number;
  userRole: ShareRole;
  isSharedAccess: boolean;
  // Gift fields
  giftMessage?: string;
  giftFromName?: string;
  isSealed?: boolean;
  sealedAt?: string;
  openedAt?: string;
  // Welcome audio message
  welcomeAudio?: WelcomeAudio | null;
}

export interface UnlockResponse {
  qrId: string;                // MemryBox ID
  unlockedAt: string;
  expiresAt: string;
  association: {
    objectName?: string;       // Original name
    userObjectName?: string;   // User's custom name
    displayName: string;       // Computed: userObjectName || objectName (use this for UI!)
    objectPhoto?: string;
    triggerType?: TriggerType;
    giftMessage?: string;
    giftFromName?: string;
    isSealed?: boolean;
    welcomeAudio?: WelcomeAudio | null;
  };
  userRole: ShareRole;
  isSharedAccess: boolean;
  isFirstOpen?: boolean;       // True if this scan sealed the box
}

export interface LockedError {
  error: 'MEMRYBOX_LOCKED';
  message: string;
  data: {
    qrId: string;              // MemryBox ID
    objectName?: string;       // Original name
    userObjectName?: string;   // User's custom name
    displayName?: string;      // Computed: userObjectName || objectName (use this for UI!)
    objectPhoto?: string;
    triggerType?: TriggerType;
  };
}

// In-app notification types
export type NotificationType = 'indexing_complete' | 'share_received' | 'closing_soon' | 'bypass_request' | 'bypass_enabled' | 'permissions_changed';

export interface Notification {
  id: number;
  userAddress: string;
  type: NotificationType;
  title: string;
  message?: string;
  qrId?: string;           // Related MemryBox if applicable
  objectPhoto?: string;    // Thumbnail for visual context
  readAt?: string;         // ISO timestamp when read
  dismissedAt?: string;    // ISO timestamp when dismissed
  createdAt: string;       // ISO timestamp
}

// Credits and Payment types
export interface CreditPurchase {
  id: number;
  purchasedAt: string;     // ISO timestamp
  amountCents: number;     // Price in cents (e.g., 900 = $9.00)
  status: 'unused' | 'used';
  usedAt: string | null;   // ISO timestamp when credit was consumed
}

export interface CreditsInfo {
  unusedCredits: number;
  purchaseHistory: CreditPurchase[];
}

export interface PaymentCheckResponse {
  hasUnusedPurchase: boolean;
  unusedCredits: number;
}
