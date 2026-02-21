/**
 * QR Creation → Mapping → Scanning Flow Integration Tests
 *
 * This test suite validates the complete QR code lifecycle to prevent
 * the QR ID mismatch issues we just fixed.
 */

import request from 'supertest';
import express from 'express';
import path from 'path';
import { jest } from '@jest/globals';

// Mock the MemryBoxCore since we're testing the API layer
jest.unstable_mockModule('../../prototype/dist/MemryBoxCore.js', () => ({
  MemryBoxCore: {
    create: jest.fn().mockResolvedValue({
      uploadMemory: jest.fn().mockResolvedValue({ id: 'test-memory-id' }),
      retrieveMemory: jest.fn().mockResolvedValue({ content: 'test-content' })
    })
  }
}));

describe('QR Creation → Mapping → Scanning Flow', () => {
  let app;
  let server;

  beforeAll(async () => {
    // Set test environment
    process.env.PORT = '3002';
    process.env.NODE_ENV = 'test';

    // Import and start the server
    const serverModule = await import('../../index.js');
    app = serverModule.default || serverModule.app;

    // Wait for server to be ready
    await new Promise(resolve => setTimeout(resolve, 2000));
  });

  afterAll(() => {
    if (server) {
      server.close();
    }
  });

  describe('Regular QR Code Flow', () => {
    let testQRId;
    let testShortId;
    let testShortUrl;
    let testFullUrl;

    test('Step 1: Create URL mapping for regular QR', async () => {
      // Generate test IDs using same format as QR generator
      const timestamp = Date.now();
      const random = Math.random().toString(36).substring(2, 15);
      testQRId = `obj_${timestamp}_${random}_0_${timestamp}`;
      testShortId = Math.floor(Math.random() * 1000000).toString();

      const response = await request(app)
        .post('/api/create-url-mapping')
        .send({
          shortId: testShortId,
          qrId: testQRId,
          objectName: 'Test Regular QR',
          metadata: { type: 'simple-generated', description: 'Integration test' }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.mapping.qrId).toBe(testQRId);
      expect(response.body.mapping.shortUrl).toBe(`m://${testShortId}`);

      testShortUrl = response.body.mapping.shortUrl;
      testFullUrl = response.body.mapping.fullUrl;

      console.log(`✅ URL mapping created: ${testShortUrl} → ${testQRId}`);
    });

    test('Step 2: Activate QR association with SAME ID', async () => {
      const response = await request(app)
        .post('/api/mobile/activate-qr')
        .send({
          qrId: testQRId, // CRITICAL: Must use same ID as URL mapping
          objectName: 'Test Regular QR',
          objectPhoto: null
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.qrId).toBe(testQRId);

      console.log(`✅ QR association created: ${testQRId}`);
    });

    test('Step 3: Expand short URL (mobile app flow)', async () => {
      const response = await request(app)
        .get(`/api/expand-url/${testShortId}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.fullUrl).toBe(testFullUrl);
      expect(response.body.mapping.qrId).toBe(testQRId);

      console.log(`✅ URL expansion works: ${testShortUrl} → ${testFullUrl}`);
    });

    test('Step 4: Mobile app can find QR association', async () => {
      const response = await request(app)
        .get(`/api/mobile/qr/${testQRId}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.association.qrId).toBe(testQRId);
      expect(response.body.data.association.objectName).toBe('Test Regular QR');

      console.log(`✅ QR association found: ${testQRId} → "Test Regular QR"`);
    });

    test('Step 5: Complete QR scanning simulation', async () => {
      // Simulate the complete mobile app scanning flow:
      // 1. Scan QR code → get short URL
      // 2. Expand short URL → get full memrybox URL
      // 3. Extract QR ID from full URL
      // 4. Look up QR association

      // Step 1: Scan QR (simulated - get the short URL)
      const scannedUrl = testShortUrl;

      // Step 2: Expand short URL
      const expandResponse = await request(app)
        .get(`/api/expand-url/${testShortId}`)
        .expect(200);

      // Step 3: Extract QR ID from full URL
      const fullUrl = expandResponse.body.fullUrl;
      const qrIdFromUrl = expandResponse.body.mapping.qrId;

      // Step 4: Look up QR association
      const lookupResponse = await request(app)
        .get(`/api/mobile/qr/${qrIdFromUrl}`)
        .expect(200);

      // Verify complete flow works
      expect(qrIdFromUrl).toBe(testQRId);
      expect(lookupResponse.body.success).toBe(true);
      expect(lookupResponse.body.data.association.objectName).toBe('Test Regular QR');

      console.log(`🎉 COMPLETE FLOW SUCCESS: ${scannedUrl} → QR association found!`);
    });
  });

  describe('AI QR Code Flow', () => {
    let testQRId;
    let testShortId;
    let testShortUrl;

    test('Step 1: Create URL mapping for AI QR', async () => {
      const timestamp = Date.now();
      const random = Math.random().toString(36).substring(2, 15);
      testQRId = `obj_${timestamp}_${random}_0_${timestamp}`;
      testShortId = Math.floor(Math.random() * 1000000).toString();

      const response = await request(app)
        .post('/api/create-url-mapping')
        .send({
          shortId: testShortId,
          qrId: testQRId,
          objectName: 'Test AI QR',
          metadata: { type: 'ai-generated', description: 'AI test' }
        })
        .expect(200);

      expect(response.body.mapping.qrId).toBe(testQRId);
      testShortUrl = response.body.mapping.shortUrl;

      console.log(`✅ AI URL mapping created: ${testShortUrl} → ${testQRId}`);
    });

    test('Step 2: Activate AI QR association with SAME ID', async () => {
      const response = await request(app)
        .post('/api/mobile/activate-qr')
        .send({
          qrId: testQRId, // Must match URL mapping exactly
          objectName: 'Test AI QR',
          objectPhoto: null
        })
        .expect(200);

      expect(response.body.data.qrId).toBe(testQRId);

      console.log(`✅ AI QR association created: ${testQRId}`);
    });

    test('Step 3: AI QR scanning flow works', async () => {
      // Test complete AI QR scanning flow
      const expandResponse = await request(app)
        .get(`/api/expand-url/${testShortId}`)
        .expect(200);

      const qrIdFromExpansion = expandResponse.body.mapping.qrId;

      const lookupResponse = await request(app)
        .get(`/api/mobile/qr/${qrIdFromExpansion}`)
        .expect(200);

      expect(qrIdFromExpansion).toBe(testQRId);
      expect(lookupResponse.body.data.association.objectName).toBe('Test AI QR');

      console.log(`🎉 AI QR FLOW SUCCESS: AI QR codes work identically to regular QRs!`);
    });
  });

  describe('Batch QR Code Flow', () => {
    let testQRIds = [];
    let testShortIds = [];

    test('Step 1: Create multiple QR codes (batch test)', async () => {
      const timestamp = Date.now();

      for (let i = 0; i < 3; i++) {
        const random = Math.random().toString(36).substring(2, 15);
        const qrId = `obj_${timestamp + i}_${random}_0_${timestamp + i}`;
        const shortId = (Math.floor(Math.random() * 1000000) + i).toString();

        // Create URL mapping
        const mappingResponse = await request(app)
          .post('/api/create-url-mapping')
          .send({
            shortId: shortId,
            qrId: qrId,
            objectName: `Batch QR ${i + 1}`,
            metadata: { type: 'batch-generated', description: `Batch test ${i + 1}` }
          })
          .expect(200);

        // Create QR association
        const associationResponse = await request(app)
          .post('/api/mobile/activate-qr')
          .send({
            qrId: qrId,
            objectName: `Batch QR ${i + 1}`,
            objectPhoto: null
          })
          .expect(200);

        testQRIds.push(qrId);
        testShortIds.push(shortId);

        console.log(`✅ Batch QR ${i + 1} created: ${qrId}`);
      }
    });

    test('Step 2: All batch QRs are scannable', async () => {
      for (let i = 0; i < testQRIds.length; i++) {
        const qrId = testQRIds[i];
        const shortId = testShortIds[i];

        // Test expansion
        const expandResponse = await request(app)
          .get(`/api/expand-url/${shortId}`)
          .expect(200);

        // Test lookup
        const lookupResponse = await request(app)
          .get(`/api/mobile/qr/${qrId}`)
          .expect(200);

        expect(expandResponse.body.mapping.qrId).toBe(qrId);
        expect(lookupResponse.body.data.association.qrId).toBe(qrId);
        expect(lookupResponse.body.data.association.objectName).toBe(`Batch QR ${i + 1}`);

        console.log(`✅ Batch QR ${i + 1} scanning works: ${qrId}`);
      }

      console.log(`🎉 ALL BATCH QRS WORK: ${testQRIds.length} QR codes tested successfully!`);
    });
  });

  describe('Error Cases & Edge Cases', () => {
    test('Non-existent QR ID returns 404', async () => {
      const response = await request(app)
        .get('/api/mobile/qr/non-existent-id')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('QR association not found');
    });

    test('Non-existent short ID returns error', async () => {
      const response = await request(app)
        .get('/api/expand-url/99999999')
        .expect(404);

      expect(response.body.success).toBe(false);
    });

    test('Malformed QR activation request fails gracefully', async () => {
      const response = await request(app)
        .post('/api/mobile/activate-qr')
        .send({
          // Missing required fields
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('QR ID Consistency Validation', () => {
    test('QR ID format consistency across all QR types', async () => {
      const testCases = [
        { type: 'simple-generated', name: 'Simple QR' },
        { type: 'ai-generated', name: 'AI QR' },
        { type: 'batch-generated', name: 'Batch QR' }
      ];

      for (const testCase of testCases) {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substring(2, 15);
        const qrId = `obj_${timestamp}_${random}_0_${timestamp}`;
        const shortId = Math.floor(Math.random() * 1000000).toString();

        // Create mapping
        const mappingResponse = await request(app)
          .post('/api/create-url-mapping')
          .send({
            shortId: shortId,
            qrId: qrId,
            objectName: testCase.name,
            metadata: { type: testCase.type, description: 'Consistency test' }
          })
          .expect(200);

        // Create association
        const associationResponse = await request(app)
          .post('/api/mobile/activate-qr')
          .send({
            qrId: qrId,
            objectName: testCase.name,
            objectPhoto: null
          })
          .expect(200);

        // Verify IDs match exactly
        expect(mappingResponse.body.mapping.qrId).toBe(qrId);
        expect(associationResponse.body.data.qrId).toBe(qrId);

        // Verify scanning works
        const expandResponse = await request(app)
          .get(`/api/expand-url/${shortId}`)
          .expect(200);

        const lookupResponse = await request(app)
          .get(`/api/mobile/qr/${qrId}`)
          .expect(200);

        expect(expandResponse.body.mapping.qrId).toBe(qrId);
        expect(lookupResponse.body.data.association.qrId).toBe(qrId);

        console.log(`✅ ${testCase.type} QR ID consistency verified: ${qrId}`);
      }

      console.log(`🎉 QR ID CONSISTENCY VERIFIED: All QR types use identical ID format!`);
    });

    test('No timestamp duplication in QR IDs', async () => {
      // Test that we don't accidentally add extra timestamps
      const timestamp = Date.now();
      const random = Math.random().toString(36).substring(2, 15);
      const qrId = `obj_${timestamp}_${random}_0_${timestamp}`;

      // Create mapping
      await request(app)
        .post('/api/create-url-mapping')
        .send({
          shortId: '123456',
          qrId: qrId,
          objectName: 'Timestamp Test',
          metadata: { type: 'test', description: 'No extra timestamps' }
        })
        .expect(200);

      // Create association
      const associationResponse = await request(app)
        .post('/api/mobile/activate-qr')
        .send({
          qrId: qrId, // Should be exactly the same - no extra timestamps
          objectName: 'Timestamp Test',
          objectPhoto: null
        })
        .expect(200);

      // Verify the returned ID has no extra timestamps
      const returnedId = associationResponse.body.data.qrId;
      expect(returnedId).toBe(qrId);

      // Count timestamp occurrences (should only be 2: one in main part, one at end)
      const timestampCount = (returnedId.match(new RegExp(timestamp.toString(), 'g')) || []).length;
      expect(timestampCount).toBe(2); // Expected: obj_{timestamp}_{random}_0_{timestamp}

      console.log(`✅ No timestamp duplication: ${returnedId} (${timestampCount} timestamps as expected)`);
    });
  });
});