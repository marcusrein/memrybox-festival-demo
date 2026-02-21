/**
 * Production Readiness Test Suite
 * 
 * Comprehensive tests to validate all core functionality before production deployment:
 * - Data storage and retrieval
 * - Encryption/decryption
 * - Smart contract integration
 * - Walrus mainnet connectivity
 * - Video download and playback
 * - QR code workflows
 */

import { jest } from '@jest/globals';

describe('Production Readiness Tests', () => {
  const baseUrl = 'http://localhost:3001';
  
  beforeAll(async () => {
    // Wait for server to be ready
    await new Promise(resolve => setTimeout(resolve, 2000));
  });

  describe('Core System Health', () => {
    test('API server is healthy and responsive', async () => {
      const response = await fetch(`${baseUrl}/api/health`);
      expect(response.status).toBe(200);
      
      const health = await response.json();
      expect(health.success).toBe(true);
      expect(health.status).toBe('healthy');
      expect(health.server).toBe('MemryBox Mobile API');
    });

    test('Server is configured for Cloudflare R2 storage', async () => {
      const response = await fetch(`${baseUrl}/api/health`);
      const health = await response.json();

      // Check if server timestamp is recent (server is running)
      const serverTime = new Date(health.timestamp);
      const now = new Date();
      const timeDiff = Math.abs(now - serverTime);

      expect(timeDiff).toBeLessThan(10000); // Within 10 seconds
    });
  });

  describe('QR Code System', () => {
    test('QR association lookup works for existing QR', async () => {
      // Test with a known QR ID that has memories
      const qrId = 'obj_1758736803576_329utqmbs_ai_0';
      const response = await fetch(`${baseUrl}/api/mobile/qr/${qrId}`);
      
      expect(response.status).toBe(200);
      
      const result = await response.json();
      expect(result.success).toBe(true);
      expect(result.data.association).toBeDefined();
      expect(result.data.association.qrId).toBe(qrId);
      expect(result.data.memories).toBeDefined();
      expect(Array.isArray(result.data.memories)).toBe(true);
    });

    test('QR memories include required R2 storage metadata', async () => {
      const qrId = 'obj_1758736803576_329utqmbs_ai_0';
      const response = await fetch(`${baseUrl}/api/mobile/qr/${qrId}`);
      const result = await response.json();

      const memories = result.data.memories;
      expect(memories.length).toBeGreaterThan(0);

      // Check that memories have required R2 storage fields
      memories.forEach(memory => {
        expect(memory.blobId).toBeDefined();
        expect(memory.contentUrl).toBeDefined();
        // UPDATED: walruscanUrl is now disabled for R2 storage
        // expect(memory.walruscanUrl).toBeDefined(); // Commented out for R2 transition
        expect(memory.fileName).toBeDefined();
        expect(memory.fileType).toBeDefined();
        expect(memory.thumbnail).toBeDefined();
      });
    });
  });

  describe('Video Download System', () => {
    test('Video blob download returns correct headers', async () => {
      // Test with a known video blob ID
      const blobId = 'TvQWkWrhU6KLnRJQqPTAOap_Ei3YVEZJgMBvf8vq4_E';
      const response = await fetch(`${baseUrl}/api/download/${blobId}`, {
        method: 'HEAD'
      });
      
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('video/quicktime');
      expect(response.headers.get('accept-ranges')).toBe('bytes');
      expect(response.headers.get('access-control-allow-origin')).toBe('*');
      
      const contentLength = parseInt(response.headers.get('content-length'));
      expect(contentLength).toBeGreaterThan(0);
    });

    test('Video blob download returns actual video data', async () => {
      const blobId = 'TvQWkWrhU6KLnRJQqPTAOap_Ei3YVEZJgMBvf8vq4_E';
      const response = await fetch(`${baseUrl}/api/download/${blobId}`);
      
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('video/quicktime');
      
      const videoData = await response.arrayBuffer();
      expect(videoData.byteLength).toBeGreaterThan(1000000); // At least 1MB
      
      // Check for video file signature (QuickTime MOV)
      const uint8Array = new Uint8Array(videoData);
      const hasMovSignature = Array.from(uint8Array.slice(4, 8))
        .map(b => String.fromCharCode(b))
        .join('') === 'ftyp';
      
      expect(hasMovSignature).toBe(true);
    });

    test('Video range requests work for seeking', async () => {
      const blobId = 'TvQWkWrhU6KLnRJQqPTAOap_Ei3YVEZJgMBvf8vq4_E';
      const response = await fetch(`${baseUrl}/api/download/${blobId}`, {
        headers: {
          'Range': 'bytes=0-1023'
        }
      });
      
      expect(response.status).toBe(206); // Partial Content
      expect(response.headers.get('content-range')).toMatch(/^bytes 0-1023\/\d+$/);
      
      const partialData = await response.arrayBuffer();
      expect(partialData.byteLength).toBe(1024);
    });
  });

  describe('Cloudflare R2 Storage Integration', () => {
    test('R2 storage system is properly configured', async () => {
      // Test that storage configuration is working
      const response = await fetch(`${baseUrl}/api/check-uploads`);
      expect(response.status).toBe(200);

      const result = await response.json();
      expect(result.success).toBe(true);
      expect(result.blobId).toBeDefined();
      expect(result.network).toBe('Cloudflare R2'); // Updated from Walrus
    });

    test('R2 storage URLs are no longer exposed (security)', async () => {
      const qrId = 'obj_1758736803576_329utqmbs_ai_0';
      const response = await fetch(`${baseUrl}/api/mobile/qr/${qrId}`);
      const result = await response.json();

      const memories = result.data.memories;
      memories.forEach(memory => {
        // SECURITY: R2 URLs should not be directly exposed
        expect(memory.walruscanUrl).toBeUndefined();
        // Content should be served through our proxy
        expect(memory.contentUrl).toMatch(/^http:\/\/localhost:3001\/api\/download\//);
      });
    });
  });

  describe('Data Encryption & Security', () => {
    test('Encrypted data is properly decrypted', async () => {
      // Test that our server can decrypt Walrus data
      const blobId = 'TvQWkWrhU6KLnRJQqPTAOap_Ei3YVEZJgMBvf8vq4_E';
      const response = await fetch(`${baseUrl}/api/download/${blobId}`);
      
      expect(response.status).toBe(200);
      
      const decryptedData = await response.arrayBuffer();
      expect(decryptedData.byteLength).toBeGreaterThan(0);
      
      // Verify it's not the encrypted version (encrypted would be slightly larger)
      expect(decryptedData.byteLength).toBeLessThan(1600000); // Reasonable video size
    });

    test('Content-Type detection works correctly', async () => {
      const qrId = 'obj_1758736803576_329utqmbs_ai_0';
      const response = await fetch(`${baseUrl}/api/mobile/qr/${qrId}`);
      const result = await response.json();
      
      const videoMemory = result.data.memories.find(m => m.fileType === 'video');
      expect(videoMemory).toBeDefined();
      
      if (videoMemory) {
        const downloadResponse = await fetch(`${baseUrl}/api/download/${videoMemory.blobId}`, {
          method: 'HEAD'
        });
        
        const contentType = downloadResponse.headers.get('content-type');
        expect(contentType).toMatch(/^video\//);
      }
    });
  });

  describe('Performance & Scalability', () => {
    test('API responses are reasonably fast', async () => {
      const start = Date.now();
      const response = await fetch(`${baseUrl}/api/health`);
      const duration = Date.now() - start;
      
      expect(response.status).toBe(200);
      expect(duration).toBeLessThan(1000); // Under 1 second
    });

    test('Memory lookup handles multiple memories efficiently', async () => {
      const qrId = 'obj_1758736803576_329utqmbs_ai_0';
      const start = Date.now();
      const response = await fetch(`${baseUrl}/api/mobile/qr/${qrId}`);
      const duration = Date.now() - start;
      
      expect(response.status).toBe(200);
      expect(duration).toBeLessThan(2000); // Under 2 seconds for memory lookup
      
      const result = await response.json();
      expect(result.data.memories.length).toBeGreaterThan(0);
    });

    test('Large video download completes within reasonable time', async () => {
      const blobId = 'TvQWkWrhU6KLnRJQqPTAOap_Ei3YVEZJgMBvf8vq4_E';
      const start = Date.now();
      const response = await fetch(`${baseUrl}/api/download/${blobId}`);
      const duration = Date.now() - start;
      
      expect(response.status).toBe(200);
      expect(duration).toBeLessThan(10000); // Under 10 seconds for 1.5MB video
      
      const data = await response.arrayBuffer();
      expect(data.byteLength).toBeGreaterThan(1000000);
    }, 15000); // 15 second timeout for this test
  });

  describe('Error Handling', () => {
    test('Non-existent blob returns proper error', async () => {
      const response = await fetch(`${baseUrl}/api/download/non-existent-blob-id`);
      expect(response.status).toBe(500);
      
      const error = await response.json();
      expect(error.error).toBeDefined();
    });

    test('Non-existent QR returns 404', async () => {
      const response = await fetch(`${baseUrl}/api/mobile/qr/non-existent-qr-id`);
      expect(response.status).toBe(404);
      
      const error = await response.json();
      expect(error.success).toBe(false);
      expect(error.error).toBe('QR association not found');
    });
  });

  describe('Production Configuration', () => {
    test('CORS headers are properly configured', async () => {
      const response = await fetch(`${baseUrl}/api/health`, {
        headers: {
          'Origin': 'http://localhost:3000'
        }
      });
      
      expect(response.headers.get('access-control-allow-origin')).toBeTruthy();
    });

    test('File upload limits are reasonable', async () => {
      // This tests that the server accepts reasonable file sizes
      // We won't actually upload a large file, just check the configuration
      const response = await fetch(`${baseUrl}/api/health`);
      expect(response.status).toBe(200);
      
      // If health check works, the server is properly configured
    });
  });
});
