/**
 * Backup Service for MemryBox Data Persistence
 * Ensures user data survives Anvil restarts
 */

const fs = require('fs').promises;
const path = require('path');

class BackupService {
  constructor() {
    this.backupDir = path.join(__dirname, '../backups');
    this.backupFile = path.join(this.backupDir, 'memrybox-data.json');

    // In-memory data structure
    this.data = {
      users: {}, // userAddress → user profile
      accessObjects: {}, // objectId → access object data
      memories: {}, // tokenId → memory data
      userToObjects: {}, // userAddress → [objectIds]
      userToMemories: {}, // userAddress → [tokenIds]
      objectToMemories: {}, // objectId → [tokenIds]
      metadata: {
        lastBackup: null,
        totalUsers: 0,
        totalMemories: 0,
        totalObjects: 0
      }
    };

    console.log('💾 Backup Service initialized');
    console.log('📁 Backup directory:', this.backupDir);
  }

  /**
   * Initialize backup service and load existing data
   */
  async initialize() {
    try {
      // Ensure backup directory exists
      await fs.mkdir(this.backupDir, { recursive: true });

      // Load existing backup if it exists
      await this.loadBackup();

      console.log('✅ Backup Service ready');
      console.log('📊 Current data:', {
        users: Object.keys(this.data.users).length,
        memories: Object.keys(this.data.memories).length,
        objects: Object.keys(this.data.accessObjects).length
      });

      return this.data.metadata;
    } catch (error) {
      console.error('❌ Failed to initialize Backup Service:', error);
      throw error;
    }
  }

  /**
   * Load backup from disk
   */
  async loadBackup() {
    try {
      const backupExists = await fs.access(this.backupFile).then(() => true).catch(() => false);

      if (backupExists) {
        const backupData = await fs.readFile(this.backupFile, 'utf8');
        this.data = JSON.parse(backupData);
        console.log('📂 Loaded existing backup from disk');
      } else {
        console.log('📂 No existing backup found, starting fresh');
      }
    } catch (error) {
      console.error('❌ Failed to load backup:', error);
      // Continue with empty data on error
    }
  }

  /**
   * Save current data to disk
   */
  async saveBackup() {
    try {
      this.data.metadata.lastBackup = new Date().toISOString();
      await fs.writeFile(this.backupFile, JSON.stringify(this.data, null, 2), 'utf8');
      console.log('💾 Backup saved successfully');
    } catch (error) {
      console.error('❌ Failed to save backup:', error);
      throw error;
    }
  }

  /**
   * Record a new user
   */
  async recordUser(userAddress, userData = {}) {
    try {
      if (!this.data.users[userAddress]) {
        this.data.users[userAddress] = {
          address: userAddress,
          createdAt: new Date().toISOString(),
          lastActive: new Date().toISOString(),
          ...userData
        };

        this.data.userToObjects[userAddress] = [];
        this.data.userToMemories[userAddress] = [];
        this.data.metadata.totalUsers = Object.keys(this.data.users).length;

        await this.saveBackup();
      } else {
        // Update last active time
        this.data.users[userAddress].lastActive = new Date().toISOString();
      }

      return this.data.users[userAddress];
    } catch (error) {
      console.error('❌ Failed to record user:', error);
      throw error;
    }
  }

  /**
   * Record a new access object (QR code, etc.)
   */
  async recordAccessObject(objectId, objectData) {
    try {
      const accessObject = {
        objectId: objectId,
        objectName: objectData.objectName,
        accessType: objectData.accessType || 'QR',
        creator: objectData.creator,
        createdAt: new Date().toISOString(),
        txHash: objectData.txHash,
        isActive: true,
        metadata: objectData.metadata || {}
      };

      this.data.accessObjects[objectId] = accessObject;

      // Add to user's objects
      if (!this.data.userToObjects[objectData.creator]) {
        this.data.userToObjects[objectData.creator] = [];
      }
      this.data.userToObjects[objectData.creator].push(objectId);

      // Initialize memory array for this object
      this.data.objectToMemories[objectId] = [];

      this.data.metadata.totalObjects = Object.keys(this.data.accessObjects).length;
      await this.saveBackup();

      console.log('🏷️ Access object recorded:', objectData.objectName);
      return accessObject;
    } catch (error) {
      console.error('❌ Failed to record access object:', error);
      throw error;
    }
  }

  /**
   * Record a new memory NFT
   */
  async recordMemory(tokenId, memoryData) {
    try {
      const memory = {
        tokenId: tokenId,
        objectId: memoryData.objectId,
        blobId: memoryData.blobId,
        walrusUrl: memoryData.walrusUrl,
        fileName: memoryData.fileName,
        fileType: memoryData.fileType,
        fileSize: memoryData.fileSize,
        description: memoryData.description,
        creator: memoryData.creator,
        createdAt: new Date().toISOString(),
        txHash: memoryData.txHash,
        walrusEncryptedId: memoryData.walrusEncryptedId,
        accessHash: memoryData.accessHash,
        thumbnailHash: memoryData.thumbnailHash,
        storageEpochs: memoryData.storageEpochs
      };

      this.data.memories[tokenId] = memory;

      // Add to user's memories
      if (!this.data.userToMemories[memoryData.creator]) {
        this.data.userToMemories[memoryData.creator] = [];
      }
      this.data.userToMemories[memoryData.creator].push(tokenId);

      // Add to object's memories
      if (!this.data.objectToMemories[memoryData.objectId]) {
        this.data.objectToMemories[memoryData.objectId] = [];
      }
      this.data.objectToMemories[memoryData.objectId].push(tokenId);

      this.data.metadata.totalMemories = Object.keys(this.data.memories).length;
      await this.saveBackup();

      console.log('📸 Memory recorded:', memoryData.fileName);
      return memory;
    } catch (error) {
      console.error('❌ Failed to record memory:', error);
      throw error;
    }
  }

  /**
   * Get user's access objects
   */
  getUserAccessObjects(userAddress) {
    const objectIds = this.data.userToObjects[userAddress] || [];
    return objectIds.map(id => this.data.accessObjects[id]).filter(Boolean);
  }

  /**
   * Get user's memories
   */
  getUserMemories(userAddress) {
    const tokenIds = this.data.userToMemories[userAddress] || [];
    return tokenIds.map(id => this.data.memories[id]).filter(Boolean);
  }

  /**
   * Get memories for an access object
   */
  getObjectMemories(objectId) {
    const tokenIds = this.data.objectToMemories[objectId] || [];
    return tokenIds.map(id => this.data.memories[id]).filter(Boolean);
  }

  /**
   * Get access object by ID
   */
  getAccessObject(objectId) {
    return this.data.accessObjects[objectId];
  }

  /**
   * Get memory by token ID
   */
  getMemory(tokenId) {
    return this.data.memories[tokenId];
  }

  /**
   * Check if user can access a memory
   */
  canUserAccessMemory(userAddress, tokenId) {
    const memory = this.data.memories[tokenId];
    if (!memory) return false;

    // Creator can always access
    if (memory.creator === userAddress) return true;

    // Check if user owns the related access object
    const accessObject = this.data.accessObjects[memory.objectId];
    if (accessObject && accessObject.creator === userAddress) return true;

    return false;
  }

  /**
   * Get user profile
   */
  getUser(userAddress) {
    return this.data.users[userAddress];
  }

  /**
   * Get backup statistics
   */
  getStats() {
    return {
      ...this.data.metadata,
      users: Object.keys(this.data.users).length,
      memories: Object.keys(this.data.memories).length,
      objects: Object.keys(this.data.accessObjects).length,
      backupSize: JSON.stringify(this.data).length
    };
  }

  /**
   * Export backup data (for migrations, etc.)
   */
  async exportBackup() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const exportFile = path.join(this.backupDir, `export-${timestamp}.json`);

    const exportData = {
      ...this.data,
      exportedAt: new Date().toISOString(),
      version: '1.0'
    };

    await fs.writeFile(exportFile, JSON.stringify(exportData, null, 2), 'utf8');
    console.log('📤 Data exported to:', exportFile);

    return exportFile;
  }

  /**
   * Search memories by filename or description
   */
  searchMemories(userAddress, query) {
    const userMemories = this.getUserMemories(userAddress);
    const lowerQuery = query.toLowerCase();

    return userMemories.filter(memory =>
      memory.fileName.toLowerCase().includes(lowerQuery) ||
      memory.description.toLowerCase().includes(lowerQuery)
    );
  }

  /**
   * Get recent activity for a user
   */
  getRecentActivity(userAddress, limit = 10) {
    const memories = this.getUserMemories(userAddress);
    return memories
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, limit);
  }
}

module.exports = BackupService;