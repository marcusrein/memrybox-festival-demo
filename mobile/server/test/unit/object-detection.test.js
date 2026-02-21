/**
 * Unit tests for object detection routes
 * Tests that DON'T require GCP credentials
 */

import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';

// Mock the Vision API services before importing routes
const mockFindMatchingProducts = jest.fn();
const mockCreateProduct = jest.fn();
const mockAddReferenceImages = jest.fn();
const mockGetProduct = jest.fn();
const mockDeleteProduct = jest.fn();
const mockEnsureProductSetExists = jest.fn();

jest.mock('../../services/productSearch.cjs', () => ({
  findMatchingProducts: (...args) => mockFindMatchingProducts(...args),
  createProduct: (...args) => mockCreateProduct(...args),
  addReferenceImages: (...args) => mockAddReferenceImages(...args),
  getProduct: (...args) => mockGetProduct(...args),
  deleteProduct: (...args) => mockDeleteProduct(...args),
  ensureProductSetExists: (...args) => mockEnsureProductSetExists(...args),
}));

// Now import the router
const objectDetectionRouter = (await import('../../routes/object-detection.js')).default;

// Create test app
const app = express();
app.use(express.json());
app.use('/api/object', objectDetectionRouter);

describe('Object Detection API - Unit Tests (No GCP Required)', () => {
  beforeEach(() => {
    // Clear all mocks before each test
    jest.clearAllMocks();
  });

  describe('POST /api/object/detect', () => {
    test('should return 400 if image is missing', async () => {
      const response = await request(app)
        .post('/api/object/detect')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Invalid image format');
    });

    test('should return 400 if image is empty string', async () => {
      const response = await request(app)
        .post('/api/object/detect')
        .send({ image: '' });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    test('should return 400 if image is not a string', async () => {
      const response = await request(app)
        .post('/api/object/detect')
        .send({ image: 12345 });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    test('should call Vision API with correct threshold', async () => {
      const mockMatches = [
        { productId: 'test-1', displayName: 'Test Object', score: 0.8, image: 'ref-1' }
      ];

      mockFindMatchingProducts.mockResolvedValue(mockMatches);

      const response = await request(app)
        .post('/api/object/detect')
        .send({
          image: 'base64encodedimage',
          threshold: 0.6
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(mockFindMatchingProducts).toHaveBeenCalledWith('base64encodedimage', 0.6);
    });

    test('should use default threshold if not provided', async () => {
      mockFindMatchingProducts.mockResolvedValue([]);

      await request(app)
        .post('/api/object/detect')
        .send({ image: 'base64encodedimage' });

      expect(mockFindMatchingProducts).toHaveBeenCalledWith('base64encodedimage', 0.5);
    });

    test('should format matches correctly', async () => {
      const mockMatches = [
        { productId: 'test-1', displayName: 'Object 1', score: 0.85, image: 'ref-1' },
        { productId: 'test-2', displayName: 'Object 2', score: 0.72, image: 'ref-2' }
      ];

      mockFindMatchingProducts.mockResolvedValue(mockMatches);

      const response = await request(app)
        .post('/api/object/detect')
        .send({ image: 'base64encodedimage' });

      expect(response.status).toBe(200);
      expect(response.body.matches).toHaveLength(2);
      expect(response.body.matches[0]).toMatchObject({
        objectId: 'test-1',
        objectName: 'Object 1',
        confidence: 0.85,
        confidencePercent: 85
      });
    });

    test('should limit results to max 5', async () => {
      const mockMatches = Array.from({ length: 10 }, (_, i) => ({
        productId: `test-${i}`,
        displayName: `Object ${i}`,
        score: 0.5 + (i * 0.01),
        image: `ref-${i}`
      }));

      mockFindMatchingProducts.mockResolvedValue(mockMatches);

      const response = await request(app)
        .post('/api/object/detect')
        .send({ image: 'base64encodedimage' });

      expect(response.status).toBe(200);
      expect(response.body.returned).toBeLessThanOrEqual(5);
    });

    test('should handle Vision API errors gracefully', async () => {
      mockFindMatchingProducts.mockRejectedValue(new Error('Vision API error'));

      const response = await request(app)
        .post('/api/object/detect')
        .send({ image: 'base64encodedimage' });

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Object detection failed');
    });
  });

  describe('POST /api/object/register', () => {
    test('should return 400 if objectId is missing', async () => {
      const response = await request(app)
        .post('/api/object/register')
        .send({
          objectName: 'Test Object',
          referenceImages: ['base64image']
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing required fields');
    });

    test('should return 400 if objectName is missing', async () => {
      const response = await request(app)
        .post('/api/object/register')
        .send({
          objectId: 'test-123',
          referenceImages: ['base64image']
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing required fields');
    });

    test('should return 400 if referenceImages is empty', async () => {
      const response = await request(app)
        .post('/api/object/register')
        .send({
          objectId: 'test-123',
          objectName: 'Test Object',
          referenceImages: []
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('At least one reference image');
    });

    test('should return 400 if referenceImages is not an array', async () => {
      const response = await request(app)
        .post('/api/object/register')
        .send({
          objectId: 'test-123',
          objectName: 'Test Object',
          referenceImages: 'not-an-array'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('At least one reference image');
    });

    test('should call createProduct with correct parameters', async () => {
      mockCreateProduct.mockResolvedValue('projects/test/locations/us-east1/products/test-123');

      const response = await request(app)
        .post('/api/object/register')
        .send({
          objectId: 'test-123',
          objectName: 'Test Object',
          referenceImages: ['base64image1', 'base64image2'],
          category: 'toys'
        });

      expect(response.status).toBe(200);
      expect(mockCreateProduct).toHaveBeenCalledWith('test-123', 'Test Object', 'toys');
    });

    test('should use default category if not provided', async () => {
      mockCreateProduct.mockResolvedValue('projects/test/locations/us-east1/products/test-123');

      await request(app)
        .post('/api/object/register')
        .send({
          objectId: 'test-123',
          objectName: 'Test Object',
          referenceImages: ['base64image']
        });

      expect(mockCreateProduct).toHaveBeenCalledWith('test-123', 'Test Object', 'general-v1');
    });

    test('should return success response', async () => {
      mockCreateProduct.mockResolvedValue('projects/test/locations/us-east1/products/test-123');

      const response = await request(app)
        .post('/api/object/register')
        .send({
          objectId: 'test-123',
          objectName: 'Test Object',
          referenceImages: ['base64image']
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.productId).toBe('test-123');
    });

    test('should handle registration errors gracefully', async () => {
      mockCreateProduct.mockRejectedValue(new Error('Product already exists'));

      const response = await request(app)
        .post('/api/object/register')
        .send({
          objectId: 'test-123',
          objectName: 'Test Object',
          referenceImages: ['base64image']
        });

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/object/add-references', () => {
    test('should return 400 if objectId is missing', async () => {
      const response = await request(app)
        .post('/api/object/add-references')
        .send({ imageUris: ['gs://bucket/image.jpg'] });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing required fields');
    });

    test('should return 400 if imageUris is not an array', async () => {
      const response = await request(app)
        .post('/api/object/add-references')
        .send({
          objectId: 'test-123',
          imageUris: 'not-an-array'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing required fields');
    });

    test('should call addReferenceImages with correct parameters', async () => {
      mockAddReferenceImages.mockResolvedValue(3);

      const imageUris = [
        'gs://bucket/image1.jpg',
        'gs://bucket/image2.jpg',
        'gs://bucket/image3.jpg'
      ];

      const response = await request(app)
        .post('/api/object/add-references')
        .send({
          objectId: 'test-123',
          imageUris
        });

      expect(response.status).toBe(200);
      expect(mockAddReferenceImages).toHaveBeenCalledWith('test-123', imageUris);
      expect(response.body.referenceCount).toBe(3);
    });
  });

  describe('GET /api/object/product/:objectId', () => {
    test('should return 404 if product not found', async () => {
      mockGetProduct.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/object/product/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.error).toContain('Product not found');
    });

    test('should return product details', async () => {
      const mockProduct = {
        productId: 'test-123',
        name: 'projects/test/locations/us-east1/products/test-123',
        displayName: 'Test Object',
        category: 'general-v1',
        referenceImageCount: 5
      };

      mockGetProduct.mockResolvedValue(mockProduct);

      const response = await request(app)
        .get('/api/object/product/test-123');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.product).toMatchObject(mockProduct);
    });
  });

  describe('DELETE /api/object/product/:objectId', () => {
    test('should delete product successfully', async () => {
      mockDeleteProduct.mockResolvedValue(undefined);

      const response = await request(app)
        .delete('/api/object/product/test-123');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(mockDeleteProduct).toHaveBeenCalledWith('test-123');
    });

    test('should handle deletion errors', async () => {
      mockDeleteProduct.mockRejectedValue(new Error('Deletion failed'));

      const response = await request(app)
        .delete('/api/object/product/test-123');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/object/health', () => {
    test('should return success when GCP is configured', async () => {
      mockEnsureProductSetExists.mockResolvedValue(undefined);

      const response = await request(app)
        .get('/api/object/health');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('Vision API connectivity OK');
    });

    test('should return error when GCP is not configured', async () => {
      mockEnsureProductSetExists.mockRejectedValue(new Error('Missing credentials'));

      const response = await request(app)
        .get('/api/object/health');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Vision API connectivity failed');
    });
  });
});
