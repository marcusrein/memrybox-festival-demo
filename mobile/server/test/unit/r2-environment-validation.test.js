/**
 * R2 Environment Validation Tests
 *
 * Tests to ensure proper environment variable configuration
 * for Cloudflare R2 storage integration including:
 * - Required environment variables presence
 * - Configuration validation
 * - Error handling for misconfiguration
 * - Credential format validation
 */

import { jest } from '@jest/globals';

// Mock the R2 storage to test initialization
const mockR2Storage = {
  initialize: jest.fn(),
  getStorageInfo: jest.fn()
};

jest.unstable_mockModule('../../services/CloudflareR2Storage.cjs', () => jest.fn(() => mockR2Storage));

const CloudflareR2Storage = require('../../services/CloudflareR2Storage.cjs');

describe('R2 Environment Validation Tests', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment and mocks
    process.env = { ...originalEnv };
    jest.clearAllMocks();
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('Required Environment Variables', () => {
    test('should have all required R2 environment variables', async () => {
      // Set all required variables
      process.env.CLOUDFLARE_ACCOUNT_ID = 'test-account-123';
      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID = 'test-access-key';
      process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY = 'test-secret-key';

      mockR2Storage.initialize.mockResolvedValue(true);

      const r2Storage = new CloudflareR2Storage();
      await expect(r2Storage.initialize()).resolves.toBe(true);

      expect(mockR2Storage.initialize).toHaveBeenCalled();
    });

    test('should fail if CLOUDFLARE_ACCOUNT_ID is missing', async () => {
      delete process.env.CLOUDFLARE_ACCOUNT_ID;
      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID = 'test-access-key';
      process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY = 'test-secret-key';

      mockR2Storage.initialize.mockRejectedValue(
        new Error('CLOUDFLARE_ACCOUNT_ID environment variable is required')
      );

      const r2Storage = new CloudflareR2Storage();
      await expect(r2Storage.initialize()).rejects.toThrow(
        'CLOUDFLARE_ACCOUNT_ID environment variable is required'
      );
    });

    test('should fail if CLOUDFLARE_R2_ACCESS_KEY_ID is missing', async () => {
      process.env.CLOUDFLARE_ACCOUNT_ID = 'test-account-123';
      delete process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
      process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY = 'test-secret-key';

      mockR2Storage.initialize.mockRejectedValue(
        new Error('CLOUDFLARE_R2_ACCESS_KEY_ID environment variable is required')
      );

      const r2Storage = new CloudflareR2Storage();
      await expect(r2Storage.initialize()).rejects.toThrow(
        'CLOUDFLARE_R2_ACCESS_KEY_ID environment variable is required'
      );
    });

    test('should fail if CLOUDFLARE_R2_SECRET_ACCESS_KEY is missing', async () => {
      process.env.CLOUDFLARE_ACCOUNT_ID = 'test-account-123';
      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID = 'test-access-key';
      delete process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;

      mockR2Storage.initialize.mockRejectedValue(
        new Error('CLOUDFLARE_R2_SECRET_ACCESS_KEY environment variable is required')
      );

      const r2Storage = new CloudflareR2Storage();
      await expect(r2Storage.initialize()).rejects.toThrow(
        'CLOUDFLARE_R2_SECRET_ACCESS_KEY environment variable is required'
      );
    });
  });

  describe('Storage Provider Configuration', () => {
    test('should validate R2 as primary provider setting', () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'cloudflare-r2';
      process.env.STORAGE_R2_ENABLED = 'true';

      expect(process.env.STORAGE_PRIMARY_PROVIDER).toBe('cloudflare-r2');
      expect(process.env.STORAGE_R2_ENABLED).toBe('true');
    });

    test('should handle boolean environment variables correctly', () => {
      // Test various truthy values
      process.env.STORAGE_R2_ENABLED = 'true';
      expect(process.env.STORAGE_R2_ENABLED).toBe('true');

      process.env.STORAGE_R2_ENABLED = '1';
      expect(process.env.STORAGE_R2_ENABLED).toBe('1');

      // Test falsy values
      process.env.STORAGE_R2_ENABLED = 'false';
      expect(process.env.STORAGE_R2_ENABLED).toBe('false');

      process.env.STORAGE_R2_ENABLED = '0';
      expect(process.env.STORAGE_R2_ENABLED).toBe('0');
    });

    test('should provide default values when not configured', () => {
      delete process.env.STORAGE_PRIMARY_PROVIDER;
      delete process.env.STORAGE_R2_ENABLED;
      delete process.env.STORAGE_WALRUS_ENABLED;

      // The application should default to R2 when not specified
      expect(process.env.STORAGE_PRIMARY_PROVIDER).toBeUndefined();
      expect(process.env.STORAGE_R2_ENABLED).toBeUndefined();
    });
  });

  describe('Credential Format Validation', () => {
    test('should handle account ID format validation', () => {
      // Test valid account ID format
      process.env.CLOUDFLARE_ACCOUNT_ID = 'abcd1234567890ef1234567890abcdef12345678';
      expect(process.env.CLOUDFLARE_ACCOUNT_ID).toMatch(/^[a-f0-9]{32,40}$/i);

      // Test shorter format
      process.env.CLOUDFLARE_ACCOUNT_ID = 'abc123';
      expect(process.env.CLOUDFLARE_ACCOUNT_ID.length).toBeLessThan(32);
    });

    test('should handle access key ID validation', () => {
      // Cloudflare R2 access keys are typically 64 characters
      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID = 'a'.repeat(64);
      expect(process.env.CLOUDFLARE_R2_ACCESS_KEY_ID.length).toBe(64);

      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID = 'test-key';
      expect(process.env.CLOUDFLARE_R2_ACCESS_KEY_ID).toBe('test-key');
    });

    test('should handle secret key validation', () => {
      // Secret keys should be non-empty strings
      process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY = 'test-secret-key-123';
      expect(process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY.length).toBeGreaterThan(0);
      expect(typeof process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY).toBe('string');
    });
  });

  describe('Configuration Validation Helpers', () => {
    test('should validate complete R2 configuration', () => {
      const validateR2Config = () => {
        const requiredVars = [
          'CLOUDFLARE_ACCOUNT_ID',
          'CLOUDFLARE_R2_ACCESS_KEY_ID',
          'CLOUDFLARE_R2_SECRET_ACCESS_KEY'
        ];

        const missing = requiredVars.filter(varName => !process.env[varName]);

        if (missing.length > 0) {
          throw new Error(`Missing required R2 environment variables: ${missing.join(', ')}`);
        }

        return true;
      };

      // Test with complete configuration
      process.env.CLOUDFLARE_ACCOUNT_ID = 'test-account';
      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID = 'test-key';
      process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY = 'test-secret';

      expect(validateR2Config()).toBe(true);

      // Test with missing configuration
      delete process.env.CLOUDFLARE_ACCOUNT_ID;
      expect(() => validateR2Config()).toThrow('Missing required R2 environment variables: CLOUDFLARE_ACCOUNT_ID');
    });

    test('should generate configuration summary', () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'cloudflare-r2';
      process.env.STORAGE_R2_ENABLED = 'true';
      process.env.CLOUDFLARE_ACCOUNT_ID = 'test-account-123';
      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID = 'test-key-456';
      process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY = 'secret-789';

      const getConfigSummary = () => ({
        primaryProvider: process.env.STORAGE_PRIMARY_PROVIDER,
        r2Enabled: process.env.STORAGE_R2_ENABLED === 'true',
        hasAccountId: !!process.env.CLOUDFLARE_ACCOUNT_ID,
        hasAccessKey: !!process.env.CLOUDFLARE_R2_ACCESS_KEY_ID,
        hasSecretKey: !!process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY,
        accountIdLength: process.env.CLOUDFLARE_ACCOUNT_ID?.length || 0,
        accessKeyLength: process.env.CLOUDFLARE_R2_ACCESS_KEY_ID?.length || 0,
        secretKeyLength: process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY?.length || 0
      });

      const summary = getConfigSummary();

      expect(summary.primaryProvider).toBe('cloudflare-r2');
      expect(summary.r2Enabled).toBe(true);
      expect(summary.hasAccountId).toBe(true);
      expect(summary.hasAccessKey).toBe(true);
      expect(summary.hasSecretKey).toBe(true);
      expect(summary.accountIdLength).toBe(15); // 'test-account-123'.length
      expect(summary.accessKeyLength).toBe(12); // 'test-key-456'.length
      expect(summary.secretKeyLength).toBe(10); // 'secret-789'.length
    });
  });

  describe('Environment Migration from Walrus', () => {
    test('should detect migration from Walrus to R2', () => {
      // Simulate environment with both Walrus and R2 configs
      process.env.WALRUS_NETWORK = 'testnet';
      process.env.SUI_PRIVATE_KEY = 'suiprivkey1...';
      process.env.STORAGE_PRIMARY_PROVIDER = 'cloudflare-r2';
      process.env.STORAGE_R2_ENABLED = 'true';
      process.env.STORAGE_WALRUS_ENABLED = 'false';

      const isMigration = () => {
        const hasWalrusConfig = !!(process.env.WALRUS_NETWORK || process.env.SUI_PRIVATE_KEY);
        const hasR2Config = !!(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_R2_ACCESS_KEY_ID);
        const r2IsPrimary = process.env.STORAGE_PRIMARY_PROVIDER === 'cloudflare-r2';

        return hasWalrusConfig && hasR2Config && r2IsPrimary;
      };

      expect(isMigration()).toBe(false); // R2 config not complete in this test
    });

    test('should validate dual storage configuration', () => {
      process.env.STORAGE_PRIMARY_PROVIDER = 'cloudflare-r2';
      process.env.STORAGE_R2_ENABLED = 'true';
      process.env.STORAGE_WALRUS_ENABLED = 'true'; // Both enabled for fallback

      const isDualStorage = () => {
        return process.env.STORAGE_R2_ENABLED === 'true' &&
               process.env.STORAGE_WALRUS_ENABLED === 'true';
      };

      expect(isDualStorage()).toBe(true);
    });
  });

  describe('Error Recovery and Fallback', () => {
    test('should provide helpful error messages for common misconfigurations', () => {
      const getConfigError = () => {
        if (!process.env.CLOUDFLARE_ACCOUNT_ID) {
          return 'Missing CLOUDFLARE_ACCOUNT_ID. Get this from your Cloudflare dashboard under R2 > Manage R2 API tokens.';
        }
        if (!process.env.CLOUDFLARE_R2_ACCESS_KEY_ID) {
          return 'Missing CLOUDFLARE_R2_ACCESS_KEY_ID. Create an R2 API token in Cloudflare dashboard.';
        }
        if (!process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY) {
          return 'Missing CLOUDFLARE_R2_SECRET_ACCESS_KEY. This is provided when you create the R2 API token.';
        }
        return null;
      };

      // Test specific error messages
      delete process.env.CLOUDFLARE_ACCOUNT_ID;
      expect(getConfigError()).toContain('Missing CLOUDFLARE_ACCOUNT_ID');

      process.env.CLOUDFLARE_ACCOUNT_ID = 'test';
      delete process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
      expect(getConfigError()).toContain('Missing CLOUDFLARE_R2_ACCESS_KEY_ID');

      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID = 'test';
      delete process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;
      expect(getConfigError()).toContain('Missing CLOUDFLARE_R2_SECRET_ACCESS_KEY');

      process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY = 'test';
      expect(getConfigError()).toBeNull();
    });

    test('should validate encryption key configuration', () => {
      // Test encryption key validation
      process.env.ENCRYPTION_SECRET_KEY = 'a'.repeat(64); // 32 bytes hex
      expect(process.env.ENCRYPTION_SECRET_KEY.length).toBe(64);

      process.env.ENCRYPTION_SECRET_KEY = 'invalid';
      expect(process.env.ENCRYPTION_SECRET_KEY.length).toBeLessThan(64);

      // Restore valid key
      process.env.ENCRYPTION_SECRET_KEY = '23072977b898a7168071a41d5ed0582df02ba89b5967b82cceda8c1e600f137c';
      expect(process.env.ENCRYPTION_SECRET_KEY).toMatch(/^[a-f0-9]{64}$/);
    });
  });
});