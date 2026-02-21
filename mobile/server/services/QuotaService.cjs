/**
 * Quota Service
 * Manages storage quotas per MemryBox (3GB default)
 *
 * Created: Dec 2025
 */

const { createRequire } = require('module');

// Default quota: 3GB per MemryBox
const DEFAULT_QUOTA_BYTES = 3 * 1024 * 1024 * 1024; // 3GB

class QuotaService {
  constructor() {
    this.dbService = null;
    this.DEFAULT_QUOTA = DEFAULT_QUOTA_BYTES;

    // In-memory cache for quota data (used when PostgreSQL unavailable)
    this.quotaCache = new Map();
  }

  /**
   * Initialize with database service
   * @param {object} dbService - Database service instance
   */
  setDatabaseService(dbService) {
    this.dbService = dbService;
  }

  /**
   * Get storage usage for a MemryBox
   * @param {string} memryboxId - The MemryBox ID
   * @returns {Promise<{used: number, quota: number, available: number, percentUsed: number}>}
   */
  async getStorageUsage(memryboxId) {
    // Try PostgreSQL first
    if (this.dbService?.isInitialized?.()) {
      try {
        const result = await this.dbService.query(
          'SELECT storage_used, storage_quota FROM memryboxes WHERE id = $1',
          [memryboxId]
        );

        if (result.rows.length > 0) {
          const used = parseInt(result.rows[0].storage_used) || 0;
          const quota = parseInt(result.rows[0].storage_quota) || this.DEFAULT_QUOTA;
          return {
            used,
            quota,
            available: Math.max(quota - used, 0),
            percentUsed: Math.round((used / quota) * 100)
          };
        }
      } catch (err) {
        console.warn(`⚠️ QuotaService DB error: ${err.message}`);
      }
    }

    // Fallback to in-memory cache
    const cached = this.quotaCache.get(memryboxId);
    if (cached) {
      return {
        used: cached.used,
        quota: cached.quota || this.DEFAULT_QUOTA,
        available: Math.max((cached.quota || this.DEFAULT_QUOTA) - cached.used, 0),
        percentUsed: Math.round((cached.used / (cached.quota || this.DEFAULT_QUOTA)) * 100)
      };
    }

    // Default for new/unknown MemryBoxes
    return {
      used: 0,
      quota: this.DEFAULT_QUOTA,
      available: this.DEFAULT_QUOTA,
      percentUsed: 0
    };
  }

  /**
   * Check if upload would exceed quota
   * @param {string} memryboxId - The MemryBox ID
   * @param {number} uploadSizeBytes - Size of file to upload
   * @returns {Promise<{allowed: boolean, reason?: string, used: number, quota: number, available: number}>}
   */
  async checkQuota(memryboxId, uploadSizeBytes) {
    const usage = await this.getStorageUsage(memryboxId);

    if (usage.used + uploadSizeBytes > usage.quota) {
      return {
        allowed: false,
        reason: `Upload would exceed storage quota. Used: ${this.formatBytes(usage.used)} / ${this.formatBytes(usage.quota)}. Upload: ${this.formatBytes(uploadSizeBytes)}. Available: ${this.formatBytes(usage.available)}`,
        ...usage
      };
    }

    return {
      allowed: true,
      ...usage
    };
  }

  /**
   * Record storage increase after successful upload
   * @param {string} memryboxId - The MemryBox ID
   * @param {number} fileSizeBytes - Size of uploaded file
   */
  async recordUpload(memryboxId, fileSizeBytes) {
    if (!fileSizeBytes || fileSizeBytes <= 0) return;

    // Update PostgreSQL
    if (this.dbService?.isInitialized?.()) {
      try {
        await this.dbService.query(
          'UPDATE memryboxes SET storage_used = COALESCE(storage_used, 0) + $1 WHERE id = $2',
          [fileSizeBytes, memryboxId]
        );
      } catch (err) {
        console.warn(`⚠️ QuotaService recordUpload DB error: ${err.message}`);
      }
    }

    // Update in-memory cache
    const cached = this.quotaCache.get(memryboxId) || { used: 0, quota: this.DEFAULT_QUOTA };
    cached.used = (cached.used || 0) + fileSizeBytes;
    this.quotaCache.set(memryboxId, cached);

    console.log(`📊 Storage updated for ${memryboxId}: +${this.formatBytes(fileSizeBytes)} (total: ${this.formatBytes(cached.used)})`);
  }

  /**
   * Record storage decrease after file deletion
   * @param {string} memryboxId - The MemryBox ID
   * @param {number} fileSizeBytes - Size of deleted file
   */
  async recordDelete(memryboxId, fileSizeBytes) {
    if (!fileSizeBytes || fileSizeBytes <= 0) return;

    // Update PostgreSQL
    if (this.dbService?.isInitialized?.()) {
      try {
        await this.dbService.query(
          'UPDATE memryboxes SET storage_used = GREATEST(COALESCE(storage_used, 0) - $1, 0) WHERE id = $2',
          [fileSizeBytes, memryboxId]
        );
      } catch (err) {
        console.warn(`⚠️ QuotaService recordDelete DB error: ${err.message}`);
      }
    }

    // Update in-memory cache
    const cached = this.quotaCache.get(memryboxId) || { used: 0, quota: this.DEFAULT_QUOTA };
    cached.used = Math.max((cached.used || 0) - fileSizeBytes, 0);
    this.quotaCache.set(memryboxId, cached);

    console.log(`📊 Storage updated for ${memryboxId}: -${this.formatBytes(fileSizeBytes)} (total: ${this.formatBytes(cached.used)})`);
  }

  /**
   * Recalculate storage for a MemryBox from its memories
   * Useful for data consistency
   * @param {string} memryboxId - The MemryBox ID
   */
  async recalculateStorage(memryboxId) {
    if (this.dbService?.isInitialized?.()) {
      try {
        const result = await this.dbService.query(
          'SELECT recalculate_memrybox_storage($1)',
          [memryboxId]
        );
        console.log(`📊 Recalculated storage for ${memryboxId}`);
        return result.rows[0]?.recalculate_memrybox_storage;
      } catch (err) {
        console.warn(`⚠️ QuotaService recalculateStorage error: ${err.message}`);
      }
    }
    return null;
  }

  /**
   * Initialize quota cache from memories (for in-memory fallback)
   * @param {Map} userMemories - Map of userId -> Map of qrId -> memories[]
   */
  initializeFromMemories(userMemories) {
    if (!userMemories) return;

    for (const [userId, qrMap] of userMemories) {
      for (const [qrId, memories] of qrMap) {
        let totalSize = 0;
        for (const memory of memories) {
          totalSize += (memory.fileSize || 0) + (memory.audioAttachment?.fileSize || 0);
        }
        this.quotaCache.set(qrId, {
          used: totalSize,
          quota: this.DEFAULT_QUOTA
        });
      }
    }

    console.log(`📊 QuotaService: Initialized cache for ${this.quotaCache.size} MemryBoxes`);
  }

  /**
   * Format bytes to human readable string
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}

// Export singleton instance
const quotaService = new QuotaService();

module.exports = quotaService;
module.exports.QuotaService = QuotaService;
module.exports.DEFAULT_QUOTA_BYTES = DEFAULT_QUOTA_BYTES;
