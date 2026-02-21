/**
 * MemryBox Storage Service
 * Simplified storage layer - handles file storage and optional encryption
 * Uses Cloudflare R2 via StorageManager
 *
 * Updated: Dec 2025 - Now uses streaming encryption to prevent OOM on large files
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');
const StorageManager = require('./StorageManager.cjs');

class MemryBoxStorage {
  constructor() {
    this.storageManager = new StorageManager();
    this.encryption = new SymmetricEncryption();
    this.initialized = false;
  }

  async initialize() {
    if (this.initialized) return;
    
    await this.storageManager.initialize();
    this.initialized = true;
    console.log('✅ MemryBox Storage initialized');
  }

  /**
   * Upload a file to storage
   * @param {string} filePath - Path to the file to upload
   * @param {object} options - Upload options
   * @param {boolean} options.encrypt - Whether to encrypt the file (default: false)
   * @param {string} options.contentType - Content type override
   * @param {function} options.onProgress - Progress callback
   * @returns {Promise<{storageId: string, contentUrl: string}>}
   */
  async uploadFile(filePath, options = {}) {
    if (!this.initialized) {
      await this.initialize();
    }

    const { encrypt = false, contentType, onProgress } = options;

    let fileToUpload = filePath;
    let tempFile = null;

    try {
      // Get file size to determine encryption strategy
      const fileSize = fs.statSync(filePath).size;
      const STREAMING_THRESHOLD = 50 * 1024 * 1024; // 50MB

      // Optionally encrypt the file
      if (encrypt) {
        tempFile = path.join('/tmp', `encrypted_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`);

        if (fileSize > STREAMING_THRESHOLD) {
          // Use streaming encryption for large files (>50MB)
          console.log(`🔐 Streaming encryption for large file: ${(fileSize / 1024 / 1024).toFixed(2)}MB`);
          await this.encryption.streamEncryptToFile(filePath, tempFile);
        } else {
          // Use in-memory encryption for smaller files (faster for small files)
          const fileData = fs.readFileSync(filePath);
          const encryptedData = await this.encryption.encrypt(fileData);
          fs.writeFileSync(tempFile, encryptedData);
        }

        fileToUpload = tempFile;
      }

      // Upload to storage (now uses streaming internally)
      const result = await this.storageManager.storeBlob(fileToUpload, {
        contentType,
        onProgress,
        metadata: {
          encrypted: encrypt ? 'true' : 'false',
          originalName: path.basename(filePath)
        }
      });

      return {
        storageId: result.blobId || result.key,
        contentUrl: result.url || result.publicUrl,
        provider: result.provider,
        encrypted: encrypt,
        size: result.size
      };

    } finally {
      // Clean up temp file
      if (tempFile && fs.existsSync(tempFile)) {
        try {
          fs.unlinkSync(tempFile);
        } catch (cleanupError) {
          console.warn('⚠️ Failed to cleanup temp file:', cleanupError.message);
        }
      }
    }
  }

  /**
   * Download a file from storage
   * @param {string} storageId - Storage ID/key
   * @param {object} options - Download options
   * @param {boolean} options.decrypt - Whether to decrypt the file
   * @returns {Promise<Buffer>}
   */
  async downloadFile(storageId, options = {}) {
    if (!this.initialized) {
      await this.initialize();
    }

    const { decrypt = false } = options;

    const result = await this.storageManager.readBlob(storageId);
    // readBlob returns { data, contentType, ... } - extract the buffer
    const data = result?.data || result;

    if (decrypt && data) {
      return await this.encryption.decrypt(data);
    }

    return data;
  }

  /**
   * Delete a file from storage
   * @param {string} storageId - Storage ID/key
   */
  async deleteFile(storageId) {
    if (!this.initialized) {
      await this.initialize();
    }

    return await this.storageManager.deleteBlob(storageId);
  }

  /**
   * Get storage service info
   */
  getInfo() {
    return {
      initialized: this.initialized,
      storage: this.storageManager.getStorageInfo()
    };
  }
}

/**
 * Symmetric Encryption using AES-256-GCM
 * Simple, robust encryption for file storage
 */
class SymmetricEncryption {
  constructor() {
    this.masterKey = this.getMasterKey();
  }

  getMasterKey() {
    const envKey = process.env.ENCRYPTION_SECRET_KEY;

    // Require encryption key in production
    if (!envKey && process.env.NODE_ENV === 'production') {
      throw new Error('ENCRYPTION_SECRET_KEY environment variable is required in production');
    }

    if (envKey) {
      if (envKey.length !== 64) {
        console.warn('⚠️ ENCRYPTION_SECRET_KEY should be 64 hex chars (32 bytes)');
      }
      return Buffer.from(envKey.padEnd(64, '0').slice(0, 64), 'hex');
    }

    // Generate a key for development only (not persistent!)
    console.warn('⚠️ No ENCRYPTION_SECRET_KEY set - using random key (data will not persist across restarts)');
    return crypto.randomBytes(32);
  }

  async encrypt(data) {
    const iv = crypto.randomBytes(12); // 96-bit IV for GCM
    const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);
    cipher.setAAD(Buffer.from('memrybox-v2'));
    
    const encrypted = Buffer.concat([
      cipher.update(Buffer.isBuffer(data) ? data : Buffer.from(data)),
      cipher.final()
    ]);
    
    const authTag = cipher.getAuthTag();
    
    // Format: IV (12) + AuthTag (16) + EncryptedData
    return Buffer.concat([iv, authTag, encrypted]);
  }

  async decrypt(encryptedData) {
    if (!Buffer.isBuffer(encryptedData)) {
      encryptedData = Buffer.from(encryptedData);
    }

    if (encryptedData.length < 28) {
      throw new Error('Encrypted data too short');
    }

    const iv = encryptedData.subarray(0, 12);
    const authTag = encryptedData.subarray(12, 28);
    const encrypted = encryptedData.subarray(28);

    const decipher = crypto.createDecipheriv('aes-256-gcm', this.masterKey, iv);
    decipher.setAuthTag(authTag);
    decipher.setAAD(Buffer.from('memrybox-v2'));

    return Buffer.concat([
      decipher.update(encrypted),
      decipher.final()
    ]);
  }

  /**
   * Stream-encrypt a file to another file (memory efficient for large files)
   * Format: [IV (12 bytes)] [AuthTag (16 bytes)] [Encrypted data...]
   * @param {string} inputPath - Path to input file
   * @param {string} outputPath - Path to output file
   */
  async streamEncryptToFile(inputPath, outputPath) {
    return new Promise((resolve, reject) => {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);
      cipher.setAAD(Buffer.from('memrybox-v2'));

      const input = fs.createReadStream(inputPath, {
        highWaterMark: 16 * 1024 * 1024 // 16MB chunks for efficiency
      });
      const output = fs.createWriteStream(outputPath);

      // Write IV at the start
      output.write(iv);

      // Reserve 16 bytes for auth tag (write zeros, will update after encryption)
      const authTagPlaceholder = Buffer.alloc(16);
      output.write(authTagPlaceholder);

      // Track errors
      let errorOccurred = false;
      const handleError = (err) => {
        if (!errorOccurred) {
          errorOccurred = true;
          input.destroy();
          output.destroy();
          reject(err);
        }
      };

      input.on('error', handleError);
      cipher.on('error', handleError);
      output.on('error', handleError);

      // Pipe: input -> cipher -> output
      input.pipe(cipher).pipe(output, { end: false });

      cipher.on('end', () => {
        // Get the auth tag after encryption is complete
        const authTag = cipher.getAuthTag();

        // End the output stream
        output.end(() => {
          if (errorOccurred) return;

          try {
            // Write the auth tag to the reserved position (after IV)
            const fd = fs.openSync(outputPath, 'r+');
            fs.writeSync(fd, authTag, 0, 16, 12); // Position 12 = after IV (12 bytes)
            fs.closeSync(fd);
            resolve();
          } catch (err) {
            reject(err);
          }
        });
      });
    });
  }
}

// Singleton instance
let instance = null;

function getStorage() {
  if (!instance) {
    instance = new MemryBoxStorage();
  }
  return instance;
}

module.exports = {
  MemryBoxStorage,
  SymmetricEncryption,
  getStorage
};

