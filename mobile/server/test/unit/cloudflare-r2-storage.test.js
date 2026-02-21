/**
 * Unit Tests for CloudflareR2Storage
 *
 * Comprehensive tests for R2 storage functionality including:
 * - Initialization and configuration
 * - File upload and download
 * - Error handling
 * - Metadata management
 * - Cost calculations
 */

import { jest } from '@jest/globals';

// Mock AWS SDK
const mockSend = jest.fn();
const mockS3Client = jest.fn().mockImplementation(() => ({
  send: mockSend
}));

jest.unstable_mockModule('@aws-sdk/client-s3', () => ({
  S3Client: mockS3Client,
  PutObjectCommand: jest.fn(),
  GetObjectCommand: jest.fn(),
  DeleteObjectCommand: jest.fn(),
  HeadObjectCommand: jest.fn()
}));

// Import after mocking
const CloudflareR2Storage = require('../../services/CloudflareR2Storage.cjs');

describe('CloudflareR2Storage Unit Tests', () => {
  let r2Storage;

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();

    // Mock environment variables
    process.env.CLOUDFLARE_ACCOUNT_ID = 'test-account-id';
    process.env.CLOUDFLARE_R2_ACCESS_KEY_ID = 'test-access-key';
    process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY = 'test-secret-key';

    r2Storage = new CloudflareR2Storage();
  });

  afterEach(() => {
    // Clean up environment
    delete process.env.CLOUDFLARE_ACCOUNT_ID;
    delete process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
    delete process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;
  });

  describe('Initialization', () => {
    test('should initialize with correct configuration', async () => {
      // Mock successful test connection
      mockSend.mockResolvedValueOnce({}) // PUT
        .mockResolvedValueOnce({}); // DELETE

      await r2Storage.initialize();

      expect(r2Storage.initialized).toBe(true);
      expect(r2Storage.accountId).toBe('test-account-id');
      expect(r2Storage.bucketName).toBe('memrybox');
      expect(r2Storage.baseUrl).toBe('https://test-account-id.r2.cloudflarestorage.com/memrybox');
    });

    test('should throw error if required environment variables missing', async () => {
      delete process.env.CLOUDFLARE_ACCOUNT_ID;

      await expect(r2Storage.initialize()).rejects.toThrow('CLOUDFLARE_ACCOUNT_ID environment variable is required');
    });

    test('should throw error if connection test fails', async () => {
      mockSend.mockRejectedValue(new Error('Connection failed'));

      await expect(r2Storage.initialize()).rejects.toThrow('R2 connection failed: Connection failed');
    });
  });

  describe('File Storage Operations', () => {
    beforeEach(async () => {
      // Initialize for each test
      mockSend.mockResolvedValue({});
      await r2Storage.initialize();
      jest.clearAllMocks();
    });

    test('should store blob successfully', async () => {
      const mockFs = {
        readFileSync: jest.fn().mockReturnValue(Buffer.from('test data'))
      };

      // Mock fs module
      jest.unstable_mockModule('fs', () => mockFs);

      mockSend.mockResolvedValue({});

      const result = await r2Storage.storeBlob('/test/file.txt', {
        originalName: 'test.txt',
        contentType: 'text/plain',
        metadata: { test: 'value' }
      });

      expect(result.blobId).toBeDefined();
      expect(result.provider).toBe('cloudflare-r2');
      expect(result.contentType).toBe('text/plain');
      expect(mockSend).toHaveBeenCalledWith(expect.any(Object));
    });

    test('should read blob successfully', async () => {
      const mockStream = {
        async *[Symbol.asyncIterator]() {
          yield Buffer.from('test');
          yield Buffer.from(' data');
        }
      };

      mockSend.mockResolvedValue({
        Body: mockStream,
        ContentType: 'text/plain',
        LastModified: new Date(),
        Metadata: { test: 'value' }
      });

      const result = await r2Storage.readBlob('test-blob-id');

      expect(result.data).toBeInstanceOf(Buffer);
      expect(result.data.toString()).toBe('test data');
      expect(result.contentType).toBe('text/plain');
      expect(result.metadata.test).toBe('value');
    });

    test('should delete blob successfully', async () => {
      mockSend.mockResolvedValue({});

      const result = await r2Storage.deleteBlob('test-blob-id');

      expect(result.success).toBe(true);
      expect(result.blobId).toBe('test-blob-id');
      expect(result.deletedAt).toBeDefined();
    });

    test('should check blob existence', async () => {
      mockSend.mockResolvedValue({});

      const exists = await r2Storage.blobExists('test-blob-id');

      expect(exists).toBe(true);
    });

    test('should return false for non-existent blob', async () => {
      const error = new Error('Not found');
      error.name = 'NotFound';
      mockSend.mockRejectedValue(error);

      const exists = await r2Storage.blobExists('non-existent-blob');

      expect(exists).toBe(false);
    });
  });

  describe('Content Type Detection', () => {
    test('should detect image content types correctly', () => {
      expect(r2Storage.getContentType('image.jpg')).toBe('image/jpeg');
      expect(r2Storage.getContentType('image.png')).toBe('image/png');
      expect(r2Storage.getContentType('image.gif')).toBe('image/gif');
    });

    test('should detect video content types correctly', () => {
      expect(r2Storage.getContentType('video.mp4')).toBe('video/mp4');
      expect(r2Storage.getContentType('video.mov')).toBe('video/quicktime');
      expect(r2Storage.getContentType('video.webm')).toBe('video/webm');
    });

    test('should default to application/octet-stream for unknown types', () => {
      expect(r2Storage.getContentType('unknown.xyz')).toBe('application/octet-stream');
      expect(r2Storage.getContentType('noextension')).toBe('application/octet-stream');
    });
  });

  describe('Cost Calculations', () => {
    test('should calculate storage costs correctly', () => {
      const fileSize = 100 * 1024 * 1024; // 100MB
      const duration = 12; // 12 months

      const cost = r2Storage.calculateStorageCost(fileSize, duration);

      expect(cost.fileSizeGB).toBeCloseTo(0.0953, 3); // ~100MB in GB
      expect(cost.durationMonths).toBe(12);
      expect(cost.costPerGBMonth).toBe(0.015);
      expect(cost.totalCost).toBeGreaterThan(0);
      expect(cost.currency).toBe('USD');
      expect(cost.freeMonthlyAllowance.storageGB).toBe(10);
      expect(cost.freeMonthlyAllowance.egressFees).toBe(0);
    });

    test('should handle small files cost calculation', () => {
      const fileSize = 1024; // 1KB
      const cost = r2Storage.calculateStorageCost(fileSize, 1);

      expect(cost.totalCost).toBeGreaterThan(0);
      expect(cost.fileSizeGB).toBeLessThan(0.001);
    });
  });

  describe('Metadata Sanitization', () => {
    test('should sanitize metadata correctly', () => {
      const metadata = {
        stringValue: 'test',
        numberValue: 123,
        booleanValue: true,
        nullValue: null,
        undefinedValue: undefined,
        objectValue: { nested: 'object' }
      };

      const sanitized = r2Storage.sanitizeMetadata(metadata);

      expect(sanitized.stringValue).toBe('test');
      expect(sanitized.numberValue).toBe('123');
      expect(sanitized.booleanValue).toBe('true');
      expect(sanitized.objectValue).toBe('[object Object]');
      expect(sanitized.nullValue).toBeUndefined();
      expect(sanitized.undefinedValue).toBeUndefined();
    });
  });

  describe('Walrus API Compatibility', () => {
    beforeEach(async () => {
      mockSend.mockResolvedValue({});
      await r2Storage.initialize();
      jest.clearAllMocks();
    });

    test('should support writeBlob compatibility method', async () => {
      const mockFs = {
        readFileSync: jest.fn().mockReturnValue(Buffer.from('test data'))
      };
      jest.unstable_mockModule('fs', () => mockFs);

      mockSend.mockResolvedValue({});

      const result = await r2Storage.writeBlob({
        data: Buffer.from('test data')
      });

      expect(result.blobId).toBeDefined();
      expect(result.url).toBeDefined();
      expect(result.size).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    beforeEach(async () => {
      mockSend.mockResolvedValue({});
      await r2Storage.initialize();
      jest.clearAllMocks();
    });

    test('should handle store blob errors gracefully', async () => {
      mockSend.mockRejectedValue(new Error('Storage error'));

      await expect(r2Storage.storeBlob('/test/file.txt')).rejects.toThrow('Failed to store blob in R2: Storage error');
    });

    test('should handle read blob errors gracefully', async () => {
      mockSend.mockRejectedValue(new Error('Read error'));

      await expect(r2Storage.readBlob('test-blob-id')).rejects.toThrow('Failed to read blob from R2: Read error');
    });

    test('should handle delete blob errors gracefully', async () => {
      mockSend.mockRejectedValue(new Error('Delete error'));

      await expect(r2Storage.deleteBlob('test-blob-id')).rejects.toThrow('Failed to delete blob from R2: Delete error');
    });
  });

  describe('Storage Information', () => {
    test('should return correct storage information', () => {
      const info = r2Storage.getStorageInfo();

      expect(info.provider).toBe('Cloudflare R2');
      expect(info.bucketName).toBe('memrybox');
      expect(info.features).toContain('Zero egress fees');
      expect(info.features).toContain('S3-compatible API');
      expect(info.advantages).toContain('98% cheaper than Walrus for same storage duration');
      expect(info.pricing.storage).toBe('$0.015 per GB/month');
      expect(info.pricing.egress).toBe('$0.00 (FREE)');
    });
  });
});