/**
 * Request Validation Middleware
 *
 * Provides Zod-based request validation for API endpoints.
 * Validates body, query, and params with type-safe schemas.
 *
 * Usage:
 *   import { validate, schemas } from './middleware/validation.js';
 *
 *   app.post('/api/v1/memrybox',
 *     authenticate,
 *     validate(schemas.createMemryBox),
 *     handler
 *   );
 */

import { z } from 'zod';

// ============================================
// Common Schema Fragments
// ============================================

const walletAddress = z.string()
  .regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid wallet address format');

const uuid = z.string()
  .uuid('Invalid UUID format');

const qrId = z.string()
  .min(1, 'QR ID is required')
  .max(100, 'QR ID too long');

const email = z.string()
  .email('Invalid email format')
  .max(255, 'Email too long');

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
};

// ============================================
// MemryBox Schemas
// ============================================

const createMemryBox = z.object({
  body: z.object({
    qrId: qrId,
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional(),
    triggerType: z.enum(['QR', 'OBJECT']).default('QR'),
    objectPhotos: z.array(z.string()).max(5).optional(),
    metadata: z.record(z.unknown()).optional(),
  }),
});

const updateMemryBox = z.object({
  params: z.object({
    id: qrId,
  }),
  body: z.object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional(),
    userObjectName: z.string().max(100).optional(),
    metadata: z.record(z.unknown()).optional(),
  }),
});

const getMemryBox = z.object({
  params: z.object({
    id: qrId,
  }),
});

const listMemryBoxes = z.object({
  query: z.object({
    ...pagination,
    status: z.enum(['active', 'archived', 'all']).optional(),
  }),
});

// ============================================
// Memory Schemas
// ============================================

const uploadMemory = z.object({
  params: z.object({
    qrId: qrId,
  }),
  body: z.object({
    name: z.string().max(255).optional(),
    description: z.string().max(1000).optional(),
    type: z.enum(['image', 'video', 'audio', 'text', 'file']).optional(),
  }),
});

const getMemory = z.object({
  params: z.object({
    id: z.string().min(1),
  }),
});

const deleteMemory = z.object({
  params: z.object({
    id: z.string().min(1),
  }),
  query: z.object({
    qrId: qrId,
  }),
});

const bulkDeleteMemories = z.object({
  body: z.object({
    qrId: qrId,
    memoryIds: z.array(z.string()).min(1).max(50),
  }),
});

// ============================================
// Share Schemas
// ============================================

const createShare = z.object({
  body: z.object({
    qrId: qrId,
    recipientEmail: email,
    accessLevel: z.enum(['viewer', 'collaborator', 'editor']).default('viewer'),
    message: z.string().max(500).optional(),
    giftFromName: z.string().max(100).optional(),
    giftMessage: z.string().max(1000).optional(),
    expiresAt: z.string().datetime().optional(),
  }),
});

const acceptShare = z.object({
  body: z.object({
    token: z.string().min(1),
    userId: walletAddress,
  }),
});

const revokeShare = z.object({
  params: z.object({
    qrId: qrId,
    recipientId: walletAddress,
  }),
});

// ============================================
// Object Detection Schemas
// ============================================

const registerObject = z.object({
  body: z.object({
    qrId: qrId,
    photos: z.array(z.string()).min(1).max(5),
    objectName: z.string().max(100).optional(),
    metadata: z.record(z.unknown()).optional(),
  }),
});

const detectObject = z.object({
  body: z.object({
    image: z.string().min(1), // Base64 or URL
    threshold: z.number().min(0).max(1).default(0.7),
    maxResults: z.number().int().min(1).max(10).default(5),
  }),
});

// ============================================
// Auth Schemas
// ============================================

const login = z.object({
  body: z.object({
    address: walletAddress,
    signature: z.string().min(1),
    message: z.string().min(1),
    nonce: z.string().optional(),
  }),
});

const refresh = z.object({
  body: z.object({
    refreshToken: z.string().min(1),
  }),
});

// ============================================
// Invite Schemas
// ============================================

const createInvite = z.object({
  body: z.object({
    email: email,
    qrId: qrId.optional(),
    role: z.enum(['user', 'admin']).default('user'),
    expiresIn: z.number().int().min(1).max(30).default(7), // days
  }),
});

const redeemInvite = z.object({
  body: z.object({
    token: z.string().min(1),
    userId: walletAddress,
  }),
});

// ============================================
// Export All Schemas
// ============================================

export const schemas = {
  // MemryBox
  createMemryBox,
  updateMemryBox,
  getMemryBox,
  listMemryBoxes,

  // Memory
  uploadMemory,
  getMemory,
  deleteMemory,
  bulkDeleteMemories,

  // Share
  createShare,
  acceptShare,
  revokeShare,

  // Object
  registerObject,
  detectObject,

  // Auth
  login,
  refresh,

  // Invite
  createInvite,
  redeemInvite,
};

// ============================================
// Validation Middleware Factory
// ============================================

/**
 * Create validation middleware for a schema
 * @param {z.ZodSchema} schema - Zod schema to validate against
 * @returns {import('express').RequestHandler}
 */
export function validate(schema) {
  return async (req, res, next) => {
    try {
      // Build the object to validate
      const toValidate = {};
      if (schema.shape?.body) toValidate.body = req.body;
      if (schema.shape?.query) toValidate.query = req.query;
      if (schema.shape?.params) toValidate.params = req.params;

      // Validate and transform
      const validated = await schema.parseAsync(toValidate);

      // Replace req properties with validated/transformed values
      if (validated.body) req.body = validated.body;
      if (validated.query) req.query = validated.query;
      if (validated.params) req.params = validated.params;

      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          error: 'Validation failed',
          details: error.errors.map(e => ({
            path: e.path.join('.'),
            message: e.message,
            code: e.code,
          })),
        });
      }

      // Unknown error
      console.error('Validation error:', error);
      return res.status(500).json({
        success: false,
        error: 'Internal validation error',
      });
    }
  };
}

/**
 * Validate a single value against a schema
 * @param {unknown} value - Value to validate
 * @param {z.ZodSchema} schema - Schema to validate against
 * @returns {{ success: true, data: unknown } | { success: false, error: z.ZodError }}
 */
export function validateValue(value, schema) {
  const result = schema.safeParse(value);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, error: result.error };
}

// Default export
export default {
  validate,
  validateValue,
  schemas,
};
