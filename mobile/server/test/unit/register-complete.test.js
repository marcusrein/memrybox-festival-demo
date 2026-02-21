/**
 * Unit tests for POST /api/object/register-complete endpoint
 * Tests the complete object registration flow: Vision API + GCS upload + indexing
 * All external services are mocked - no GCP credentials required
 */

import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';

// Mock the Vision API services before importing routes
const mockCreateProduct = jest.fn();
const mockAddReferenceImages = jest.fn();
const mockDeleteProduct = jest.fn();

jest.mock('../../services/productSearch.cjs', () => ({
  createProduct: (...args) => mockCreateProduct(...args),
  addReferenceImages: (...args) => mockAddReferenceImages(...args),
  deleteProduct: (...args) => mockDeleteProduct(...args),
  findMatchingProducts: jest.fn(),
  getProduct: jest.fn(),
  ensureProductSetExists: jest.fn(),
}));

// Mock GCS Storage
const mockSave = jest.fn();
const mockFile = jest.fn(() => ({
  save: mockSave
}));
const mockBucket = jest.fn(() => ({
  file: mockFile
}));
const mockStorage = jest.fn(() => ({
  bucket: mockBucket
}));

jest.mock('@google-cloud/storage', () => ({
  Storage: mockStorage
}));

// Now import the router (after mocks are set up)
const objectDetectionRouter = (await import('../../routes/object-detection.js')).default;

// Create test app
const app = express();
app.use(express.json({ limit: '50mb' }));
app.use('/api/object', objectDetectionRouter);

// Test data
const validRequest = {
  objectId: 'obj_test_123456789',
  objectName: 'Test Coffee Mug',
  referenceImages: [
    'base64image1datastring==',
    'base64image2datastring==',
    'base64image3datastring=='
  ],
  category: 'general-v1'
};

const validRequestWithDataUrl = {
  objectId: 'obj_test_dataurl_123',
  objectName: 'Test Object with Data URL',
  referenceImages: [
    'data:image/jpeg;base64,base64image1==',
    'data:image/jpeg;base64,base64image2==',
    'data:image/jpeg;base64,base64image3=='
  ]
};

const mockProductPath = 'projects/test-project/locations/us-east1/products/obj_test_123456789';

describe('POST /api/object/register-complete - Unit Tests (No GCP Required)', () => {
  beforeEach(() => {
    // Clear all mocks before each test
    jest.clearAllMocks();

    // Reset mock implementations to success by default
    mockCreateProduct.mockResolvedValue(mockProductPath);
    mockSave.mockResolvedValue(undefined);
    mockAddReferenceImages.mockResolvedValue(3);
    mockDeleteProduct.mockResolvedValue(undefined);
  });

  describe('Input Validation', () => {
    test('should return 400 if objectId is missing', async () => {
      const response = await request(app)
        .post('/api/object/register-complete')
        .send({
          objectName: 'Test Object',
          referenceImages: ['img1', 'img2', 'img3']
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Missing required fields');
    });

    test('should return 400 if objectName is missing', async () => {
      const response = await request(app)
        .post('/api/object/register-complete')
        .send({
          objectId: 'test-123',
          referenceImages: ['img1', 'img2', 'img3']
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Missing required fields');
    });

    test('should return 400 if both objectId and objectName are missing', async () => {
      const response = await request(app)
        .post('/api/object/register-complete')
        .send({
          referenceImages: ['img1', 'img2', 'img3']
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    test('should return 400 if referenceImages is missing', async () => {
      const response = await request(app)
        .post('/api/object/register-complete')
        .send({
          objectId: 'test-123',
          objectName: 'Test Object'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('At least 3 reference images');
    });

    test('should return 400 if referenceImages is empty array', async () => {
      const response = await request(app)
        .post('/api/object/register-complete')
        .send({
          objectId: 'test-123',
          objectName: 'Test Object',
          referenceImages: []
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('At least 3 reference images');
    });

    test('should return 400 if referenceImages has less than 3 images', async () => {
      const response = await request(app)
        .post('/api/object/register-complete')
        .send({
          objectId: 'test-123',
          objectName: 'Test Object',
          referenceImages: ['img1', 'img2']
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('At least 3 reference images');
    });

    test('should return 400 if referenceImages is not an array', async () => {
      const response = await request(app)
        .post('/api/object/register-complete')
        .send({
          objectId: 'test-123',
          objectName: 'Test Object',
          referenceImages: 'not-an-array'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('At least 3 reference images');
    });
  });

  describe('Success Flow', () => {
    test('should create Vision API product with correct parameters', async () => {
      const response = await request(app)
        .post('/api/object/register-complete')
        .send(validRequest);

      expect(response.status).toBe(200);
      expect(mockCreateProduct).toHaveBeenCalledWith(
        validRequest.objectId,
        validRequest.objectName,
        validRequest.category
      );
    });

    test('should use default category if not provided', async () => {
      const requestWithoutCategory = {
        objectId: 'test-456',
        objectName: 'Test Object',
        referenceImages: ['img1', 'img2', 'img3']
      };

      await request(app)
        .post('/api/object/register-complete')
        .send(requestWithoutCategory);

      expect(mockCreateProduct).toHaveBeenCalledWith(
        'test-456',
        'Test Object',
        'general-v1'
      );
    });

    test('should upload all reference images to GCS', async () => {
      const response = await request(app)
        .post('/api/object/register-complete')
        .send(validRequest);

      expect(response.status).toBe(200);
      // Should create a file for each reference image
      expect(mockFile).toHaveBeenCalledTimes(3);
      expect(mockSave).toHaveBeenCalledTimes(3);
    });

    test('should call addReferenceImages with GCS URIs', async () => {
      const response = await request(app)
        .post('/api/object/register-complete')
        .send(validRequest);

      expect(response.status).toBe(200);
      expect(mockAddReferenceImages).toHaveBeenCalled();

      // First argument should be the objectId
      const [objectId, gcsUris] = mockAddReferenceImages.mock.calls[0];
      expect(objectId).toBe(validRequest.objectId);

      // Second argument should be an array of GCS URIs
      expect(Array.isArray(gcsUris)).toBe(true);
      expect(gcsUris.length).toBe(3);
      gcsUris.forEach(uri => {
        expect(uri).toMatch(/^gs:\/\//);
      });
    });

    test('should return success response with product details', async () => {
      const response = await request(app)
        .post('/api/object/register-complete')
        .send(validRequest);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.productId).toBe(validRequest.objectId);
      expect(response.body.productPath).toBe(mockProductPath);
      expect(response.body.referenceCount).toBe(3);
      expect(response.body.totalUploaded).toBe(3);
      expect(Array.isArray(response.body.gcsUris)).toBe(true);
    });

    test('should handle data URL prefix stripping', async () => {
      const response = await request(app)
        .post('/api/object/register-complete')
        .send(validRequestWithDataUrl);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      // Verify save was called (images were processed)
      expect(mockSave).toHaveBeenCalledTimes(3);
    });

    test('should handle 5 reference images', async () => {
      const requestWith5Images = {
        ...validRequest,
        referenceImages: ['img1', 'img2', 'img3', 'img4', 'img5']
      };

      mockAddReferenceImages.mockResolvedValue(5);

      const response = await request(app)
        .post('/api/object/register-complete')
        .send(requestWith5Images);

      expect(response.status).toBe(200);
      expect(mockFile).toHaveBeenCalledTimes(5);
      expect(mockSave).toHaveBeenCalledTimes(5);
    });
  });

  describe('Error Handling', () => {
    test('should return 500 if Vision API product creation fails', async () => {
      mockCreateProduct.mockRejectedValue(new Error('Vision API product creation failed'));

      const response = await request(app)
        .post('/api/object/register-complete')
        .send(validRequest);

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Object registration failed');
    });

    test('should clean up product if GCS upload fails completely', async () => {
      // All GCS uploads fail
      mockSave.mockRejectedValue(new Error('GCS upload failed'));

      const response = await request(app)
        .post('/api/object/register-complete')
        .send(validRequest);

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      // Should attempt to delete the created product
      expect(mockDeleteProduct).toHaveBeenCalledWith(validRequest.objectId);
    });

    test('should continue if some GCS uploads fail (partial success)', async () => {
      // First upload succeeds, subsequent fail
      mockSave
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('Upload failed'))
        .mockResolvedValueOnce(undefined);

      mockAddReferenceImages.mockResolvedValue(2); // 2 of 3 succeeded

      const response = await request(app)
        .post('/api/object/register-complete')
        .send(validRequest);

      // Should still succeed with partial uploads
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      // totalUploaded should reflect actual uploads
      expect(response.body.totalUploaded).toBe(2);
    });

    test('should handle Vision API reference indexing failure', async () => {
      mockAddReferenceImages.mockRejectedValue(new Error('Vision API indexing failed'));

      const response = await request(app)
        .post('/api/object/register-complete')
        .send(validRequest);

      // The current implementation doesn't explicitly handle this - it's wrapped in the GCS try block
      // This tests the actual behavior
      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });

    test('should include helpful hints in GCS error response', async () => {
      mockSave.mockRejectedValue(new Error('Permission denied'));

      const response = await request(app)
        .post('/api/object/register-complete')
        .send(validRequest);

      expect(response.status).toBe(500);
      expect(response.body.hint).toBeTruthy();
      expect(response.body.hint).toContain('GCS_BUCKET_NAME');
    });

    test('should handle product cleanup failure gracefully', async () => {
      mockSave.mockRejectedValue(new Error('GCS failed'));
      mockDeleteProduct.mockRejectedValue(new Error('Cleanup failed'));

      const response = await request(app)
        .post('/api/object/register-complete')
        .send(validRequest);

      // Should still return error response even if cleanup fails
      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });
  });

  describe('Edge Cases', () => {
    test('should handle exactly 3 images (minimum)', async () => {
      const minimalRequest = {
        objectId: 'test-min',
        objectName: 'Minimal Test',
        referenceImages: ['img1', 'img2', 'img3']
      };

      const response = await request(app)
        .post('/api/object/register-complete')
        .send(minimalRequest);

      expect(response.status).toBe(200);
      expect(response.body.totalUploaded).toBe(3);
    });

    test('should handle very long objectId', async () => {
      const longIdRequest = {
        objectId: 'obj_' + 'x'.repeat(100),
        objectName: 'Long ID Test',
        referenceImages: ['img1', 'img2', 'img3']
      };

      const response = await request(app)
        .post('/api/object/register-complete')
        .send(longIdRequest);

      expect(response.status).toBe(200);
      expect(mockCreateProduct).toHaveBeenCalled();
    });

    test('should handle special characters in objectName', async () => {
      const specialRequest = {
        objectId: 'test-special',
        objectName: "Test Object with 'quotes' & special <chars>",
        referenceImages: ['img1', 'img2', 'img3']
      };

      const response = await request(app)
        .post('/api/object/register-complete')
        .send(specialRequest);

      expect(response.status).toBe(200);
      expect(mockCreateProduct).toHaveBeenCalledWith(
        'test-special',
        "Test Object with 'quotes' & special <chars>",
        'general-v1'
      );
    });

    test('should handle empty string in referenceImages array', async () => {
      const emptyImageRequest = {
        objectId: 'test-empty',
        objectName: 'Empty Image Test',
        referenceImages: ['', 'img2', 'img3']
      };

      const response = await request(app)
        .post('/api/object/register-complete')
        .send(emptyImageRequest);

      // Should still attempt to process (empty string converts to empty buffer)
      expect(response.status).toBe(200);
    });
  });
});
