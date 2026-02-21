/**
 * Cloudflare R2 Storage Provider
 * S3-compatible storage with zero egress fees and global CDN integration
 *
 * Updated: Dec 2025 - Now uses streaming uploads to prevent OOM on large files
 */

const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');
const { Upload } = require('@aws-sdk/lib-storage');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

class CloudflareR2Storage {
  constructor() {
    this.client = null;
    this.bucketName = 'memrybox';
    this.baseUrl = null;
    this.initialized = false;
    this.accountId = null;
  }

  async initialize() {
    try {
      // Check required environment variables
      this.accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
      const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
      const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;

      if (!this.accountId) {
        throw new Error('CLOUDFLARE_ACCOUNT_ID environment variable is required');
      }
      if (!accessKeyId) {
        throw new Error('CLOUDFLARE_R2_ACCESS_KEY_ID environment variable is required');
      }
      if (!secretAccessKey) {
        throw new Error('CLOUDFLARE_R2_SECRET_ACCESS_KEY environment variable is required');
      }

      // Configure S3 client for Cloudflare R2
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${this.accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: accessKeyId,
          secretAccessKey: secretAccessKey,
        },
        forcePathStyle: true
      });

      this.baseUrl = `https://${this.accountId}.r2.cloudflarestorage.com/${this.bucketName}`;
      this.initialized = true;


      // Test connection
      await this.testConnection();

      return true;

    } catch (error) {
      console.error('❌ Failed to initialize Cloudflare R2 Storage:', error.message);
      this.initialized = false;
      throw error;
    }
  }

  async testConnection() {
    try {
      // Try to list objects (this will fail if credentials are wrong)
      const testKey = `test-${Date.now()}`;
      const testData = Buffer.from('test-connection');

      await this.client.send(new PutObjectCommand({
        Bucket: this.bucketName,
        Key: testKey,
        Body: testData,
      }));

      await this.client.send(new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: testKey
      }));

    } catch (error) {
      console.error('❌ R2 connection test failed:', error.message);
      throw new Error(`R2 connection failed: ${error.message}`);
    }
  }

  /**
   * Store a blob using streaming upload (prevents OOM on large files)
   * @param {string|Buffer} filePath - Path to file or Buffer data
   * @param {object} options - Upload options
   * @param {string} options.contentType - Content type override
   * @param {string} options.originalName - Original filename
   * @param {object} options.metadata - Additional metadata
   * @param {function} options.onProgress - Progress callback ({loaded, total, percent})
   * @returns {Promise<{blobId, url, publicUrl, size, contentType}>}
   */
  async storeBlob(filePath, options = {}) {
    if (!this.initialized) {
      await this.initialize();
    }

    try {
      let fileStream;
      let fileSize;
      let actualFilePath = filePath;

      // Handle Buffer input (for small files or in-memory data)
      if (Buffer.isBuffer(filePath)) {
        // For buffers, use simple PutObjectCommand (usually small)
        const blobId = crypto.randomBytes(32).toString('hex');
        const contentType = options.contentType || 'application/octet-stream';

        const command = new PutObjectCommand({
          Bucket: this.bucketName,
          Key: blobId,
          Body: filePath,
          ContentType: contentType,
          Metadata: this.sanitizeMetadata({
            originalName: options.filename || 'buffer-data',
            uploadedAt: new Date().toISOString(),
            fileSize: filePath.length.toString(),
            ...options.metadata
          })
        });

        await this.client.send(command);

        return {
          blobId: blobId,
          url: `${this.baseUrl}/${blobId}`,
          publicUrl: this.getPublicUrl(blobId),
          size: filePath.length,
          contentType: contentType,
          uploadedAt: new Date().toISOString(),
          provider: 'cloudflare-r2'
        };
      }

      // For file paths, use streaming upload
      const stats = fs.statSync(filePath);
      fileSize = stats.size;

      // Generate unique blob ID (random-based since we can't hash stream)
      const blobId = crypto.randomBytes(32).toString('hex');

      // Determine content type
      const contentType = this.getContentType(filePath) || options.contentType || 'application/octet-stream';

      // Create read stream with optimized chunk size
      // 16MB chunks for good memory efficiency while maintaining upload speed
      fileStream = fs.createReadStream(filePath, {
        highWaterMark: 16 * 1024 * 1024 // 16MB chunks
      });

      console.log(`📤 Streaming upload: ${(fileSize / 1024 / 1024).toFixed(2)}MB to R2`);

      // Use multipart upload for streaming
      const upload = new Upload({
        client: this.client,
        params: {
          Bucket: this.bucketName,
          Key: blobId,
          Body: fileStream,
          ContentType: contentType,
          Metadata: this.sanitizeMetadata({
            originalName: options.originalName || path.basename(filePath),
            uploadedAt: new Date().toISOString(),
            fileSize: fileSize.toString(),
            ...options.metadata
          })
        },
        queueSize: 4, // Concurrent part uploads
        partSize: 10 * 1024 * 1024, // 10MB parts (R2 minimum is 5MB)
        leavePartsOnError: false // Clean up on failure
      });

      // Track upload progress
      upload.on('httpUploadProgress', (progress) => {
        const percent = progress.total ? Math.round((progress.loaded / progress.total) * 100) : 0;
        if (options.onProgress) {
          options.onProgress({
            loaded: progress.loaded,
            total: progress.total || fileSize,
            percent: percent
          });
        }
        // Log progress for large files (>50MB)
        if (fileSize > 50 * 1024 * 1024 && progress.loaded % (50 * 1024 * 1024) < 10 * 1024 * 1024) {
          console.log(`   📊 Upload progress: ${percent}% (${(progress.loaded / 1024 / 1024).toFixed(1)}MB / ${(fileSize / 1024 / 1024).toFixed(1)}MB)`);
        }
      });

      // Execute upload
      await upload.done();

      console.log(`✅ Streaming upload complete: ${blobId.substring(0, 16)}...`);

      return {
        blobId: blobId,
        url: `${this.baseUrl}/${blobId}`,
        publicUrl: this.getPublicUrl(blobId),
        size: fileSize,
        contentType: contentType,
        uploadedAt: new Date().toISOString(),
        provider: 'cloudflare-r2'
      };

    } catch (error) {
      console.error('❌ R2 streaming upload failed:', error);
      throw new Error(`Failed to store blob in R2: ${error.message}`);
    }
  }

  async readBlob(blobId, options = {}) {
    if (!this.initialized) {
      await this.initialize();
    }

    try {

      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: blobId
      });

      const response = await this.client.send(command);

      if (!response.Body) {
        throw new Error(`No data found for blob ${blobId}`);
      }

      // Convert stream to buffer
      const chunks = [];
      for await (const chunk of response.Body) {
        chunks.push(chunk);
      }

      const buffer = Buffer.concat(chunks);

      return {
        data: buffer,
        contentType: response.ContentType,
        lastModified: response.LastModified,
        size: buffer.length,
        metadata: response.Metadata || {}
      };

    } catch (error) {
      console.error('❌ R2 read failed:', error);
      throw new Error(`Failed to read blob from R2: ${error.message}`);
    }
  }

  async deleteBlob(blobId) {
    if (!this.initialized) {
      await this.initialize();
    }

    try {

      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: blobId
      });

      await this.client.send(command);

      return {
        success: true,
        blobId: blobId,
        deletedAt: new Date().toISOString()
      };

    } catch (error) {
      console.error('❌ R2 delete failed:', error);
      throw new Error(`Failed to delete blob from R2: ${error.message}`);
    }
  }

  async blobExists(blobId) {
    if (!this.initialized) {
      await this.initialize();
    }

    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: blobId
      });

      await this.client.send(command);
      return true;
    } catch (error) {
      if (error.name === 'NotFound') {
        return false;
      }
      throw error;
    }
  }

  getContentType(filePath) {
    const ext = path.extname(filePath).toLowerCase().substring(1);
    const contentTypes = {
      // Images
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'webp': 'image/webp',
      'svg': 'image/svg+xml',
      'bmp': 'image/bmp',
      'ico': 'image/x-icon',

      // Videos
      'mp4': 'video/mp4',
      'mov': 'video/quicktime',
      'avi': 'video/x-msvideo',
      'webm': 'video/webm',
      'mkv': 'video/x-matroska',
      'flv': 'video/x-flv',

      // Audio
      'mp3': 'audio/mpeg',
      'wav': 'audio/wav',
      'flac': 'audio/flac',
      'aac': 'audio/aac',
      'm4a': 'audio/mp4',
      'ogg': 'audio/ogg',

      // Documents
      'txt': 'text/plain',
      'json': 'application/json',
      'pdf': 'application/pdf',
      'doc': 'application/msword',
      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'xls': 'application/vnd.ms-excel',
      'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',

      // Archives
      'zip': 'application/zip',
      'rar': 'application/vnd.rar',
      '7z': 'application/x-7z-compressed',
      'tar': 'application/x-tar',
      'gz': 'application/gzip'
    };
    return contentTypes[ext] || 'application/octet-stream';
  }

  // Walrus API compatibility methods
  async writeBlob({ data, filePath }) {
    if (data && !Buffer.isBuffer(data)) {
      data = Buffer.from(data);
    }

    const inputPath = filePath || data;
    const result = await this.storeBlob(inputPath);

    return {
      blobId: result.blobId,
      url: result.url,
      size: result.size
    };
  }

  getPublicUrl(blobId) {
    // Note: This will only work if you set up a custom domain or public access
    // For now, returning the direct R2 URL (requires authentication)
    return `${this.baseUrl}/${blobId}`;
  }

  // Cost calculation (much cheaper than Walrus!)
  calculateStorageCost(fileSizeBytes, durationMonths = 24) {
    const fileSizeGB = fileSizeBytes / (1024 * 1024 * 1024);
    const costPerGBMonth = 0.015; // $0.015 per GB/month
    const totalCost = fileSizeGB * costPerGBMonth * durationMonths;

    return {
      fileSizeGB: fileSizeGB,
      durationMonths: durationMonths,
      costPerGBMonth: costPerGBMonth,
      totalCost: totalCost,
      currency: 'USD',
      freeMonthlyAllowance: {
        storageGB: 10,
        classAOperations: 1000000,
        classBOperations: 10000000,
        egressFees: 0 // Zero egress fees!
      }
    };
  }

  sanitizeMetadata(metadata) {
    // Ensure all metadata values are strings and handle null/undefined values
    const sanitized = {};
    for (const [key, value] of Object.entries(metadata)) {
      if (value !== null && value !== undefined) {
        sanitized[key] = String(value);
      }
    }
    return sanitized;
  }

  getStorageInfo() {
    return {
      provider: 'Cloudflare R2',
      bucketName: this.bucketName,
      baseUrl: this.baseUrl,
      accountId: this.accountId,
      initialized: this.initialized,
      features: [
        'Zero egress fees',
        'S3-compatible API',
        'Global CDN integration',
        '10GB free monthly storage',
        '1M free Class A operations/month',
        '10M free Class B operations/month',
        'No minimum storage duration',
        'No per-request charges for retrieval'
      ],
      pricing: {
        storage: '$0.015 per GB/month',
        classAOperations: '$4.50 per million requests',
        classBOperations: '$0.36 per million requests',
        egress: '$0.00 (FREE)',
        freeMonthlyAllowances: {
          storage: '10 GB',
          classAOps: '1 million requests',
          classBOps: '10 million requests'
        }
      },
      advantages: [
        '98% cheaper than Walrus for same storage duration',
        'No renewal required (permanent until deleted)',
        'Instant global CDN distribution',
        'Better for frequently accessed content',
        'No blockchain transaction fees'
      ]
    };
  }
}

module.exports = CloudflareR2Storage;