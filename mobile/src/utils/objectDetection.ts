/**
 * Object Detection API utilities
 * Interfaces with backend Vision API for object scanning
 */

import { API_CONFIG } from '../config/constants';

// Get base URL without /api suffix for object detection routes
const API_BASE_URL = API_CONFIG.BASE_URL.replace(/\/api$/, '');

export interface ObjectMatch {
  objectId: string;
  objectName: string;
  confidence: number;
  confidencePercent: number;
  confidenceRange: 'high' | 'medium' | 'low';
  isTopMatch: boolean;
  matchedImage?: string;
  objectPhoto?: string;  // Signed URL for the object's reference photo
}

export interface DetectionResponse {
  success: boolean;
  matches: ObjectMatch[];
  threshold: number;
  totalFound: number;
  returned: number;
  error?: string;
  details?: string;
  // Debug mode fields (only present when debug=true)
  allMatches?: DebugMatch[];
  debugInfo?: DebugInfo;
}

export interface DebugMatch {
  objectId: string;
  objectName: string;
  confidence: number;
  confidencePercent: number;
  passedThreshold: boolean;
}

export interface DebugInfo {
  debugMode: boolean;
  threshold: number;
  imageSizeKB: number;
  totalCandidates: number;
  passedThreshold: number;
  visionIndexTime?: string;
  timing: {
    vision: number;
    total: number;
  };
}

export interface DetectionOptions {
  debug?: boolean;
}

export interface VerifyDetectionResponse {
  success: boolean;
  detected: boolean;
  confidence: number;
  confidencePercent: number;
  threshold: number;
  thresholdPercent: number;
  percentageOfThreshold: number;  // How close to threshold (e.g., 90 = 90% of way there)
  objectName: string;
  targetObjectId: string;
  message: string;
  timing?: {
    total: number;
    vision: number;
  };
  error?: string;
  details?: string;
}

export interface RegisterObjectRequest {
  objectId: string;
  objectName: string;
  referenceImages: string[]; // base64 encoded images
  category?: string;
}

export interface RegisterObjectResponse {
  success: boolean;
  productId: string;
  productPath: string;
  message?: string;
  referenceCount: number;
  nextSteps?: string;
  error?: string;
  details?: string;
}

/**
 * Detect objects in an image using Vision API
 * @param imageBase64 - Base64 encoded image string
 * @param threshold - Optional confidence threshold (0-1), default 0.5
 * @param options - Optional settings like debug mode
 * @returns Detection results with matched objects
 */
export async function detectObjects(
  imageBase64: string,
  threshold?: number,
  options?: DetectionOptions
): Promise<DetectionResponse> {
  try {
    // Build URL with debug query param if enabled
    const url = new URL(`${API_BASE_URL}/api/object/detect`);
    if (options?.debug) {
      url.searchParams.set('debug', 'true');
    }

    const imageSizeKB = Math.round(imageBase64.length * 0.75 / 1024);
    console.log(`[DETECT] Sending to ${url.toString()} | image: ${imageSizeKB}KB | threshold: ${threshold ?? 'default'}`);

    const response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        image: imageBase64,
        threshold,
      }),
    });

    if (!response.ok) {
      let errorMessage = 'Detection failed';
      try {
        const errorData = await response.json();
        errorMessage = errorData.error || errorMessage;
        console.error(`[DETECT] API error ${response.status}:`, errorData);
      } catch {
        console.error(`[DETECT] API error ${response.status}: non-JSON response`);
      }
      throw new Error(errorMessage);
    }

    const result = await response.json();
    console.log(`[DETECT] Response:`, {
      success: result.success,
      matchCount: result.matches?.length ?? 0,
      source: result.source,
      matches: result.matches?.map((m: ObjectMatch) => `${m.objectName} (${(m.confidence * 100).toFixed(1)}%)`),
      // Log full response for debugging
      raw: result
    });
    return result;
  } catch (error) {
    console.error('❌ Object detection error:', error);
    throw error;
  }
}

/**
 * Verify detection for a specific target object - used during test scan flow
 * Returns confidence score even if below threshold, with helpful feedback
 * @param imageBase64 - Base64 encoded image string
 * @param targetObjectId - The specific object ID to look for
 * @returns Verification response with confidence and helpful message
 */
export async function verifyObjectDetection(
  imageBase64: string,
  targetObjectId: string
): Promise<VerifyDetectionResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/object/verify-detection`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        image: imageBase64,
        targetObjectId,
      }),
    });

    if (!response.ok) {
      let errorMessage = 'Verification failed';
      try {
        const errorData = await response.json();
        errorMessage = errorData.error || errorMessage;
      } catch {
        // Response wasn't JSON, use default message
      }
      throw new Error(errorMessage);
    }

    return await response.json();
  } catch (error) {
    console.error('❌ Verify detection error:', error);
    throw error;
  }
}

/**
 * Register a new object trigger with reference images
 * @param request - Object registration details
 * @returns Registration response with product ID
 */
export async function registerObject(
  request: RegisterObjectRequest
): Promise<RegisterObjectResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/object/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      let errorMessage = 'Registration failed';
      try {
        const errorData = await response.json();
        errorMessage = errorData.error || errorMessage;
      } catch {
        // Response wasn't JSON, use default message
      }
      throw new Error(errorMessage);
    }

    return await response.json();
  } catch (error) {
    console.error('❌ Object registration error:', error);
    throw error;
  }
}

/**
 * Add reference images to an existing product
 * @param objectId - Product ID
 * @param imageUris - Array of GCS URIs
 */
export async function addReferenceImages(
  objectId: string,
  imageUris: string[]
): Promise<any> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/object/add-references`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        objectId,
        imageUris,
      }),
    });

    if (!response.ok) {
      let errorMessage = 'Failed to add reference images';
      try {
        const errorData = await response.json();
        errorMessage = errorData.error || errorMessage;
      } catch {
        // Response wasn't JSON, use default message
      }
      throw new Error(errorMessage);
    }

    return await response.json();
  } catch (error) {
    console.error('❌ Add reference images error:', error);
    throw error;
  }
}

/**
 * Get product details
 * @param objectId - Product ID
 */
export async function getProduct(objectId: string): Promise<any> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/object/product/${objectId}`);

    if (!response.ok) {
      let errorMessage = 'Failed to get product';
      try {
        const errorData = await response.json();
        errorMessage = errorData.error || errorMessage;
      } catch {
        // Response wasn't JSON, use default message
      }
      throw new Error(errorMessage);
    }

    return await response.json();
  } catch (error) {
    console.error('❌ Get product error:', error);
    throw error;
  }
}

/**
 * Delete a product
 * @param objectId - Product ID
 */
export async function deleteProduct(objectId: string): Promise<any> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/object/product/${objectId}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      let errorMessage = 'Failed to delete product';
      try {
        const errorData = await response.json();
        errorMessage = errorData.error || errorMessage;
      } catch {
        // Response wasn't JSON, use default message
      }
      throw new Error(errorMessage);
    }

    return await response.json();
  } catch (error) {
    console.error('❌ Delete product error:', error);
    throw error;
  }
}

/**
 * Convert a data URL to base64 string (strips the data:image/... prefix)
 * @param dataUrl - Data URL from canvas or webcam
 * @returns Base64 encoded image string
 */
export function dataUrlToBase64(dataUrl: string): string {
  return dataUrl.split(',')[1];
}

/**
 * Capture image from webcam ref and return base64
 * @param webcamRef - React ref to Webcam component
 * @returns Base64 encoded image or null if capture fails
 */
export function captureWebcamImage(webcamRef: React.RefObject<any>): string | null {
  if (!webcamRef.current) {
    console.warn('Webcam ref is null');
    return null;
  }

  const imageSrc = webcamRef.current.getScreenshot();
  if (!imageSrc) {
    console.warn('Failed to capture screenshot');
    return null;
  }

  return dataUrlToBase64(imageSrc);
}
