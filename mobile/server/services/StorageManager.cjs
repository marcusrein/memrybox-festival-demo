/**
 * Storage Manager - Abstraction layer for multiple storage providers
 * Supports: Cloudflare R2 (primary), Walrus (secondary, disabled by default)
 */

class StorageManager {
  constructor() {
    this.providers = new Map();
    this.activeProvider = null;
    this.initialized = false;

    // Storage provider configuration
    this.config = {
      primaryProvider: process.env.STORAGE_PRIMARY_PROVIDER || 'cloudflare-r2',
      secondaryProvider: process.env.STORAGE_SECONDARY_PROVIDER || 'walrus',
      walrusEnabled: process.env.STORAGE_WALRUS_ENABLED === 'true', // Disabled by default
      r2Enabled: process.env.STORAGE_R2_ENABLED !== 'false', // Enabled by default
      fallbackEnabled: process.env.STORAGE_FALLBACK_ENABLED === 'true'
    };
  }

  async initialize() {
    try {

      // Initialize Cloudflare R2 if enabled
      if (this.config.r2Enabled) {
        try {
          const CloudflareR2Storage = require('./CloudflareR2Storage.cjs');
          const r2Storage = new CloudflareR2Storage();
          await r2Storage.initialize();
          this.providers.set('cloudflare-r2', r2Storage);
        } catch (error) {
          console.error('❌ Failed to initialize Cloudflare R2:', error.message);
          if (this.config.primaryProvider === 'cloudflare-r2') {
          }
        }
      } else {
      }

      // Initialize Walrus if enabled (currently disabled by default)
      if (this.config.walrusEnabled) {
        try {
          // Keep existing Walrus initialization code but make it conditional

          // TODO: Uncomment when needed
          // const WalrusStorage = require('./WalrusStorage.cjs');
          // const walrusStorage = new WalrusStorage();
          // await walrusStorage.initialize();
          // this.providers.set('walrus', walrusStorage);
          // console.log('✅ Walrus Storage initialized');
        } catch (error) {
          console.error('❌ Failed to initialize Walrus:', error.message);
        }
      } else {
      }

      // Set active provider
      this.setActiveProvider();
      this.initialized = true;

      return true;

    } catch (error) {
      console.error('❌ Storage Manager initialization failed:', error);
      throw error;
    }
  }

  setActiveProvider() {
    // Try primary provider first
    if (this.providers.has(this.config.primaryProvider)) {
      this.activeProvider = this.providers.get(this.config.primaryProvider);
      return;
    }

    // Try secondary provider if fallback is enabled
    if (this.config.fallbackEnabled && this.providers.has(this.config.secondaryProvider)) {
      this.activeProvider = this.providers.get(this.config.secondaryProvider);
      return;
    }

    // No providers available
    console.error('❌ No storage providers available');
    throw new Error('No storage providers initialized');
  }

  async switchProvider(providerName) {
    if (!this.providers.has(providerName)) {
      throw new Error(`Provider ${providerName} not available`);
    }

    const oldProvider = this.activeProvider?.constructor.name || 'None';
    this.activeProvider = this.providers.get(providerName);

    return {
      success: true,
      oldProvider: oldProvider,
      newProvider: providerName
    };
  }

  // Core storage operations - delegate to active provider
  async storeBlob(filePath, options = {}) {
    if (!this.initialized || !this.activeProvider) {
      throw new Error('Storage Manager not properly initialized');
    }

    try {
      const result = await this.activeProvider.storeBlob(filePath, options);

      return {
        ...result,
        provider: this.activeProvider.constructor.name,
        providerId: this.getActiveProviderId()
      };
    } catch (error) {
      console.error(`❌ Storage failed via ${this.activeProvider.constructor.name}:`, error.message);

      // Try fallback provider if enabled
      if (this.config.fallbackEnabled && this.providers.size > 1) {
        return await this.tryFallbackStorage(filePath, options, error);
      }

      throw error;
    }
  }

  async readBlob(blobId, options = {}) {
    if (!this.initialized || !this.activeProvider) {
      throw new Error('Storage Manager not properly initialized');
    }


    try {
      const startTime = Date.now();
      const result = await this.activeProvider.readBlob(blobId, options);
      const duration = Date.now() - startTime;


      return result;
    } catch (error) {

      // Try fallback provider if enabled
      if (this.config.fallbackEnabled && this.providers.size > 1) {
        return await this.tryFallbackRead(blobId, options, error);
      }

      throw error;
    }
  }

  async deleteBlob(blobId) {
    if (!this.initialized || !this.activeProvider) {
      throw new Error('Storage Manager not properly initialized');
    }

    console.log(`🗑️  Deleting blob via ${this.activeProvider.constructor.name}`);
    return await this.activeProvider.deleteBlob(blobId);
  }

  // Fallback operations
  async tryFallbackStorage(filePath, options, originalError) {
    const fallbackProviders = Array.from(this.providers.values()).filter(p => p !== this.activeProvider);

    for (const provider of fallbackProviders) {
      try {
        console.log(`🔄 Trying fallback storage via ${provider.constructor.name}`);
        const result = await provider.storeBlob(filePath, options);
        console.log(`✅ Fallback storage successful via ${provider.constructor.name}`);

        return {
          ...result,
          provider: provider.constructor.name,
          providerId: this.getProviderIdByInstance(provider),
          fallback: true,
          originalError: originalError.message
        };
      } catch (fallbackError) {
        console.error(`❌ Fallback storage failed via ${provider.constructor.name}:`, fallbackError.message);
      }
    }

    throw new Error(`All storage providers failed. Original error: ${originalError.message}`);
  }

  async tryFallbackRead(blobId, options, originalError) {
    const fallbackProviders = Array.from(this.providers.values()).filter(p => p !== this.activeProvider);

    for (const provider of fallbackProviders) {
      try {
        console.log(`🔄 Trying fallback read via ${provider.constructor.name}`);
        const result = await provider.readBlob(blobId, options);
        console.log(`✅ Fallback read successful via ${provider.constructor.name}`);
        return result;
      } catch (fallbackError) {
        console.error(`❌ Fallback read failed via ${provider.constructor.name}:`, fallbackError.message);
      }
    }

    throw new Error(`All storage providers failed to read blob. Original error: ${originalError.message}`);
  }

  // Utility methods
  getActiveProviderId() {
    for (const [key, value] of this.providers.entries()) {
      if (value === this.activeProvider) return key;
    }
    return 'unknown';
  }

  getProviderIdByInstance(instance) {
    for (const [key, value] of this.providers.entries()) {
      if (value === instance) return key;
    }
    return 'unknown';
  }

  getStorageInfo() {
    const activeProviderInfo = this.activeProvider?.getStorageInfo?.() || {};

    return {
      initialized: this.initialized,
      config: this.config,
      activeProvider: this.getActiveProviderId(),
      availableProviders: Array.from(this.providers.keys()),
      providerInfo: activeProviderInfo,
      capabilities: {
        fallback: this.config.fallbackEnabled,
        multiProvider: this.providers.size > 1
      }
    };
  }

  // Walrus API compatibility (for existing code)
  async writeBlob(options) {
    return await this.storeBlob(options.filePath || options.data, options);
  }
}

module.exports = StorageManager;