/**
 * Unit Tests for StorageManager
 *
 * Comprehensive tests for the storage abstraction layer including:
 * - Provider configuration and switching
 * - Fallback mechanisms
 * - Environment variable handling
 * - Error scenarios
 * - Integration with both R2 and Walrus providers
 */

import { jest } from '@jest/globals';

// Mock providers
const mockR2Provider = {
  initialize: jest.fn(),
  storeBlob: jest.fn(),
  readBlob: jest.fn(),
  deleteBlob: jest.fn(),
  blobExists: jest.fn(),
  getStorageInfo: jest.fn().mockReturnValue({ provider: 'Cloudflare R2' })
};

const mockWalrusProvider = {
  initialize: jest.fn(),
  storeBlob: jest.fn(),
  readBlob: jest.fn(),
  deleteBlob: jest.fn(),
  blobExists: jest.fn(),
  getStorageInfo: jest.fn().mockReturnValue({ provider: 'Walrus Storage' })
};

// Mock the storage providers
jest.unstable_mockModule('../../services/CloudflareR2Storage.cjs', () => jest.fn(() => mockR2Provider));
jest.unstable_mockModule('../../services/WalrusStorage.cjs', () => jest.fn(() => mockWalrusProvider));

// Import after mocking
const StorageManager = require('../../services/StorageManager.cjs');

describe('StorageManager Unit Tests', () => {
  let storageManager;
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();

    // Reset environment
    process.env = { ...originalEnv };

    storageManager = new StorageManager();
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('Initialization', () => {
    test('should initialize with R2 as primary provider', async () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'cloudflare-r2';
      process.env.STORAGE_R2_ENABLED = 'true';

      mockR2Provider.initialize.mockResolvedValue(true);

      await storageManager.initialize();

      expect(storageManager.isInitialized()).toBe(true);
      expect(storageManager.getPrimaryProvider()).toBe('cloudflare-r2');
      expect(mockR2Provider.initialize).toHaveBeenCalled();
    });

    test('should initialize with Walrus as primary provider', async () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'walrus';
      process.env.STORAGE_WALRUS_ENABLED = 'true';

      mockWalrusProvider.initialize.mockResolvedValue(true);

      await storageManager.initialize();

      expect(storageManager.isInitialized()).toBe(true);
      expect(storageManager.getPrimaryProvider()).toBe('walrus');
      expect(mockWalrusProvider.initialize).toHaveBeenCalled();
    });

    test('should default to R2 if no primary provider specified', async () => {
      delete process.env.STORAGE_PRIMARY_PROVIDER;
      process.env.STORAGE_R2_ENABLED = 'true';

      mockR2Provider.initialize.mockResolvedValue(true);

      await storageManager.initialize();

      expect(storageManager.getPrimaryProvider()).toBe('cloudflare-r2');
    });

    test('should throw error if no providers are enabled', async () => {
      process.env.STORAGE_R2_ENABLED = 'false';
      process.env.STORAGE_WALRUS_ENABLED = 'false';

      await expect(storageManager.initialize()).rejects.toThrow('No storage providers are enabled');
    });

    test('should initialize both providers when both are enabled', async () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'cloudflare-r2';
      process.env.STORAGE_R2_ENABLED = 'true';
      process.env.STORAGE_WALRUS_ENABLED = 'true';

      mockR2Provider.initialize.mockResolvedValue(true);
      mockWalrusProvider.initialize.mockResolvedValue(true);

      await storageManager.initialize();

      expect(mockR2Provider.initialize).toHaveBeenCalled();
      expect(mockWalrusProvider.initialize).toHaveBeenCalled();
      expect(storageManager.getAvailableProviders()).toContain('cloudflare-r2');
      expect(storageManager.getAvailableProviders()).toContain('walrus');
    });
  });

  describe('Storage Operations', () => {
    beforeEach(async () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'cloudflare-r2';
      process.env.STORAGE_R2_ENABLED = 'true';

      mockR2Provider.initialize.mockResolvedValue(true);
      await storageManager.initialize();

      jest.clearAllMocks();
    });

    test('should store blob using primary provider', async () => {
      const mockResult = { blobId: 'test-blob', size: 1024 };
      mockR2Provider.storeBlob.mockResolvedValue(mockResult);

      const result = await storageManager.storeBlob('/test/file.txt', {
        originalName: 'test.txt'
      });

      expect(result).toBe(mockResult);
      expect(mockR2Provider.storeBlob).toHaveBeenCalledWith('/test/file.txt', {
        originalName: 'test.txt'
      });
    });

    test('should read blob using primary provider', async () => {
      const mockResult = { data: Buffer.from('test data'), contentType: 'text/plain' };
      mockR2Provider.readBlob.mockResolvedValue(mockResult);

      const result = await storageManager.readBlob('test-blob-id');

      expect(result).toBe(mockResult);
      expect(mockR2Provider.readBlob).toHaveBeenCalledWith('test-blob-id');
    });

    test('should delete blob using primary provider', async () => {
      const mockResult = { success: true, blobId: 'test-blob-id' };
      mockR2Provider.deleteBlob.mockResolvedValue(mockResult);

      const result = await storageManager.deleteBlob('test-blob-id');

      expect(result).toBe(mockResult);
      expect(mockR2Provider.deleteBlob).toHaveBeenCalledWith('test-blob-id');
    });

    test('should check blob existence using primary provider', async () => {
      mockR2Provider.blobExists.mockResolvedValue(true);

      const result = await storageManager.blobExists('test-blob-id');

      expect(result).toBe(true);
      expect(mockR2Provider.blobExists).toHaveBeenCalledWith('test-blob-id');
    });
  });

  describe('Fallback Mechanisms', () => {
    beforeEach(async () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'cloudflare-r2';
      process.env.STORAGE_R2_ENABLED = 'true';
      process.env.STORAGE_WALRUS_ENABLED = 'true';

      mockR2Provider.initialize.mockResolvedValue(true);
      mockWalrusProvider.initialize.mockResolvedValue(true);

      await storageManager.initialize();
      jest.clearAllMocks();
    });

    test('should fallback to secondary provider on primary failure', async () => {
      const mockError = new Error('R2 connection failed');
      const mockResult = { blobId: 'test-blob', size: 1024 };

      mockR2Provider.storeBlob.mockRejectedValue(mockError);
      mockWalrusProvider.storeBlob.mockResolvedValue(mockResult);

      const result = await storageManager.storeBlob('/test/file.txt');

      expect(result).toBe(mockResult);
      expect(mockR2Provider.storeBlob).toHaveBeenCalled();
      expect(mockWalrusProvider.storeBlob).toHaveBeenCalled();
    });

    test('should fallback on read operations', async () => {
      const mockError = new Error('R2 read failed');
      const mockResult = { data: Buffer.from('test data') };

      mockR2Provider.readBlob.mockRejectedValue(mockError);
      mockWalrusProvider.readBlob.mockResolvedValue(mockResult);

      const result = await storageManager.readBlob('test-blob-id');

      expect(result).toBe(mockResult);
      expect(mockR2Provider.readBlob).toHaveBeenCalled();
      expect(mockWalrusProvider.readBlob).toHaveBeenCalled();
    });

    test('should throw error if all providers fail', async () => {
      const mockError1 = new Error('R2 failed');
      const mockError2 = new Error('Walrus failed');

      mockR2Provider.storeBlob.mockRejectedValue(mockError1);
      mockWalrusProvider.storeBlob.mockRejectedValue(mockError2);

      await expect(storageManager.storeBlob('/test/file.txt')).rejects.toThrow('All storage providers failed');
    });

    test('should not attempt fallback if only one provider is available', async () => {
      // Reinitialize with only R2
      storageManager = new StorageManager();
      process.env.STORAGE_WALRUS_ENABLED = 'false';

      mockR2Provider.initialize.mockResolvedValue(true);
      await storageManager.initialize();

      const mockError = new Error('R2 failed');
      mockR2Provider.storeBlob.mockRejectedValue(mockError);

      await expect(storageManager.storeBlob('/test/file.txt')).rejects.toThrow('R2 failed');
      expect(mockWalrusProvider.storeBlob).not.toHaveBeenCalled();
    });
  });

  describe('Provider Switching', () => {
    beforeEach(async () => {
      process.env.STORAGE_R2_ENABLED = 'true';
      process.env.STORAGE_WALRUS_ENABLED = 'true';

      mockR2Provider.initialize.mockResolvedValue(true);
      mockWalrusProvider.initialize.mockResolvedValue(true);

      await storageManager.initialize();
    });

    test('should switch primary provider at runtime', async () => {
      expect(storageManager.getPrimaryProvider()).toBe('cloudflare-r2');

      await storageManager.switchPrimaryProvider('walrus');

      expect(storageManager.getPrimaryProvider()).toBe('walrus');
    });

    test('should throw error when switching to unavailable provider', async () => {
      await expect(storageManager.switchPrimaryProvider('invalid-provider'))
        .rejects.toThrow('Provider invalid-provider is not available');
    });

    test('should use new primary provider after switching', async () => {
      const mockResult = { blobId: 'test-blob' };
      mockWalrusProvider.storeBlob.mockResolvedValue(mockResult);

      await storageManager.switchPrimaryProvider('walrus');
      const result = await storageManager.storeBlob('/test/file.txt');

      expect(result).toBe(mockResult);
      expect(mockWalrusProvider.storeBlob).toHaveBeenCalled();
      expect(mockR2Provider.storeBlob).not.toHaveBeenCalled();
    });
  });

  describe('Configuration Management', () => {
    test('should parse environment variables correctly', () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'walrus';
      process.env.STORAGE_R2_ENABLED = 'true';
      process.env.STORAGE_WALRUS_ENABLED = 'false';

      const config = StorageManager.parseConfig();

      expect(config.primaryProvider).toBe('walrus');
      expect(config.r2Enabled).toBe(true);
      expect(config.walrusEnabled).toBe(false);
    });

    test('should handle boolean environment variables correctly', () => {
      process.env.STORAGE_R2_ENABLED = '1';
      process.env.STORAGE_WALRUS_ENABLED = '0';

      const config = StorageManager.parseConfig();

      expect(config.r2Enabled).toBe(true);
      expect(config.walrusEnabled).toBe(false);
    });

    test('should provide default values for missing environment variables', () => {
      delete process.env.STORAGE_PRIMARY_PROVIDER;
      delete process.env.STORAGE_R2_ENABLED;
      delete process.env.STORAGE_WALRUS_ENABLED;

      const config = StorageManager.parseConfig();

      expect(config.primaryProvider).toBe('cloudflare-r2');
      expect(config.r2Enabled).toBe(true);
      expect(config.walrusEnabled).toBe(false);
    });
  });

  describe('Storage Information', () => {
    beforeEach(async () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'cloudflare-r2';
      process.env.STORAGE_R2_ENABLED = 'true';
      process.env.STORAGE_WALRUS_ENABLED = 'true';

      mockR2Provider.initialize.mockResolvedValue(true);
      mockWalrusProvider.initialize.mockResolvedValue(true);

      await storageManager.initialize();
    });

    test('should return comprehensive storage information', () => {
      const info = storageManager.getStorageInfo();

      expect(info.primaryProvider).toBe('cloudflare-r2');
      expect(info.availableProviders).toContain('cloudflare-r2');
      expect(info.availableProviders).toContain('walrus');
      expect(info.initialized).toBe(true);
      expect(info.providerDetails).toBeDefined();
      expect(info.providerDetails['cloudflare-r2']).toEqual({ provider: 'Cloudflare R2' });
      expect(info.providerDetails.walrus).toEqual({ provider: 'Walrus Storage' });
    });

    test('should indicate initialization status', () => {
      const uninitializedManager = new StorageManager();
      const info = uninitializedManager.getStorageInfo();

      expect(info.initialized).toBe(false);
      expect(info.primaryProvider).toBeNull();
      expect(info.availableProviders).toEqual([]);
    });
  });

  describe('Error Handling', () => {
    test('should handle provider initialization failures gracefully', async () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'cloudflare-r2';
      process.env.STORAGE_R2_ENABLED = 'true';

      mockR2Provider.initialize.mockRejectedValue(new Error('R2 init failed'));

      await expect(storageManager.initialize()).rejects.toThrow('Failed to initialize storage providers');
    });

    test('should handle operations on uninitialized manager', async () => {
      await expect(storageManager.storeBlob('/test/file.txt'))
        .rejects.toThrow('StorageManager not initialized');

      await expect(storageManager.readBlob('test-blob'))
        .rejects.toThrow('StorageManager not initialized');

      await expect(storageManager.deleteBlob('test-blob'))
        .rejects.toThrow('StorageManager not initialized');
    });

    test('should handle invalid provider configurations', async () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'invalid-provider';
      process.env.STORAGE_R2_ENABLED = 'true';

      mockR2Provider.initialize.mockResolvedValue(true);

      await storageManager.initialize();

      // Should fallback to R2 despite invalid primary provider
      expect(storageManager.getPrimaryProvider()).toBe('cloudflare-r2');
    });
  });

  describe('Performance and Metrics', () => {
    beforeEach(async () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'cloudflare-r2';
      process.env.STORAGE_R2_ENABLED = 'true';

      mockR2Provider.initialize.mockResolvedValue(true);
      await storageManager.initialize();
    });

    test('should track operation metrics', async () => {
      mockR2Provider.storeBlob.mockResolvedValue({ blobId: 'test' });
      mockR2Provider.readBlob.mockResolvedValue({ data: Buffer.from('test') });

      await storageManager.storeBlob('/test/file.txt');
      await storageManager.readBlob('test-blob');

      const metrics = storageManager.getMetrics();

      expect(metrics.totalOperations).toBe(2);
      expect(metrics.successfulOperations).toBe(2);
      expect(metrics.failedOperations).toBe(0);
      expect(metrics.providerUsage['cloudflare-r2']).toBe(2);
    });

    test('should track failed operations', async () => {
      mockR2Provider.storeBlob.mockRejectedValue(new Error('Failed'));

      await expect(storageManager.storeBlob('/test/file.txt')).rejects.toThrow();

      const metrics = storageManager.getMetrics();

      expect(metrics.totalOperations).toBe(1);
      expect(metrics.successfulOperations).toBe(0);
      expect(metrics.failedOperations).toBe(1);
    });
  });
});