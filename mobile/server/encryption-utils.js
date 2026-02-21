import crypto from 'crypto'

/**
 * Symmetric Encryption Utility using AES-256-GCM
 * This replaces the SEAL encryption with a simpler, more robust approach
 */
export class SymmetricEncryption {
  constructor() {
    // Get master key from environment or generate one for development
    this.masterKey = this.getMasterKey()
  }

  /**
   * Get or generate master key
   */
  getMasterKey() {
    const envKey = process.env.ENCRYPTION_SECRET_KEY
    
    if (envKey) {
      // Use provided key from environment
      if (envKey.length !== 64) {
        throw new Error('ENCRYPTION_SECRET_KEY must be 64 characters (32 bytes hex)')
      }
      return Buffer.from(envKey, 'hex')
    } else {
      // Generate ephemeral key for development
      const key = crypto.randomBytes(32)

      // CRITICAL: Only warn about ephemeral key, never log the key itself
      if (process.env.NODE_ENV !== 'test') {
        console.error('⚠️ CRITICAL: Using ephemeral encryption key - data will be lost on restart!')
        console.error('⚠️ Set ENCRYPTION_SECRET_KEY environment variable for production')
      }

      return key
    }
  }

  /**
   * Encrypt data using AES-256-GCM
   * @param {Buffer} data - Data to encrypt
   * @returns {Buffer} - Encrypted data with IV and auth tag
   */
  async encrypt(data) {
    try {
      // Generate a random IV for each encryption
      const iv = crypto.randomBytes(12) // 96-bit IV for GCM
      
      // Create cipher
      const cipher = crypto.createCipher('aes-256-gcm', this.masterKey)
      cipher.setAAD(Buffer.from('memrybox-v1')) // Additional authenticated data
      
      // Encrypt the data
      const encrypted = Buffer.concat([
        cipher.update(data),
        cipher.final()
      ])
      
      // Get authentication tag
      const authTag = cipher.getAuthTag()
      
      // Combine IV + authTag + encrypted data
      const result = Buffer.concat([
        iv,           // 12 bytes
        authTag,      // 16 bytes  
        encrypted     // variable length
      ])
      
      return result
      
    } catch (error) {
      // Log error type without details that might contain sensitive data
      console.error('❌ Encryption failed:', error.message)
      throw new Error('Encryption failed')
    }
  }

  /**
   * Decrypt data using AES-256-GCM
   * @param {Buffer} encryptedData - Data to decrypt (IV + authTag + encrypted)
   * @returns {Buffer} - Decrypted data
   */
  async decrypt(encryptedData) {
    try {
      if (encryptedData.length < 28) { // 12 (IV) + 16 (authTag) = minimum 28 bytes
        throw new Error('Encrypted data too short')
      }
      
      // Extract components
      const iv = encryptedData.subarray(0, 12)
      const authTag = encryptedData.subarray(12, 28)
      const encrypted = encryptedData.subarray(28)
      
      // Create decipher
      const decipher = crypto.createDecipher('aes-256-gcm', this.masterKey)
      decipher.setAuthTag(authTag)
      decipher.setAAD(Buffer.from('memrybox-v1'))
      
      // Decrypt the data
      const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final()
      ])
      
      return decrypted
      
    } catch (error) {
      // Log error type without details that might contain sensitive data
      console.error('❌ Decryption failed:', error.message)
      throw new Error('Decryption failed')
    }
  }

  /**
   * Check if data appears to be encrypted with our format
   * @param {Buffer} data 
   * @returns {boolean}
   */
  isEncrypted(data) {
    // Simple heuristic: our encrypted data is always at least 28 bytes
    // and typically much larger than the original for small files
    return data.length >= 28
  }
}

// Export singleton instance
export const symmetricEncryption = new SymmetricEncryption()
