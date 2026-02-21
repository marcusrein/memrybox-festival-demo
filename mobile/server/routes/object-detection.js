import express from 'express';
import { createRequire } from 'module';

// Import CommonJS modules
const require = createRequire(import.meta.url);
const { findMatchingProducts, createProduct, addReferenceImages, getProduct, deleteProduct, listAllProducts, deleteAllProducts } = require('../services/productSearch.cjs');
const { removeBackground, removeBackgrounds, isEnabled: isBgRemovalEnabled } = require('../services/backgroundRemoval.cjs');

// Lazy-load dbService to avoid loading before dotenv.config() runs
let _dbService = null;
function getDbService() {
    if (!_dbService) {
        _dbService = require('../db/DatabaseService.cjs');
    }
    return _dbService;
}

// ═══════════════════════════════════════════════════════════════════════════
// DEBUG MODE CONFIGURATION
// Enable verbose logging and return all matches (including below threshold)
// Toggle via: VISION_DEBUG=true env var OR ?debug=true query param
// ═══════════════════════════════════════════════════════════════════════════
const DEBUG_MODE = process.env.VISION_DEBUG === 'true';
if (DEBUG_MODE) {
    console.log('🔧 [VISION] Debug mode ENABLED via VISION_DEBUG env var');
}

// NOTE: CLIP was previously tested but disabled because it returns ~99.8% similarity
// for all objects, making it not useful for differentiation. Vision API Product Search
// is used instead for actual instance matching. CLIP services remain in services/
// directory for potential future use with different models or approaches.

/**
 * Classify confidence based on score and spread from other matches
 * @param {number} score - The match score (0-1)
 * @param {number} spread - Difference between this score and next best match
 * @param {boolean} isTop - Whether this is the top match
 * @returns {'high' | 'medium' | 'low'}
 */
function classifyConfidence(score, spread, isTop) {
    // High confidence: score >= 0.80 AND clear winner (spread > 0.10)
    if (score >= 0.80 && isTop && spread > 0.10) return 'high';
    // Medium confidence: decent score
    if (score >= 0.65) return 'medium';
    // Low confidence: below 0.65
    return 'low';
}

const router = express.Router();

/**
 * POST /api/object/detect
 * Real-time object detection - finds memryboxes matching the scanned object
 *
 * Request body:
 * - image: base64 encoded image string
 * - threshold: (optional) confidence threshold 0-1, default 0.5
 *
 * Response:
 * - Array of matched objects with confidence scores
 */
router.post('/detect', async (req, res) => {
    // Generate unique request ID for tracing
    const reqId = Date.now().toString(36) + Math.random().toString(36).substr(2, 4);
    const startTime = Date.now();

    // Check for debug mode: env var OR (query param + authenticated user)
    // Requiring auth for query param debug prevents unauthenticated debug access
    const hasAuth = !!req.headers['x-user-address'];
    const debugEnabled = DEBUG_MODE || (req.query.debug === 'true' && hasAuth);

    try {
        const { image, threshold, forceVision } = req.body;

        // Calculate image size for debug info
        const imageSizeKB = image ? Math.round(image.length * 0.75 / 1024) : 0;

        if (debugEnabled) {
            console.log('═══════════════════════════════════════════════════════');
            console.log(`🔍 [DETECT-${reqId}] Vision API Debug Mode`);
            console.log(`   Timestamp: ${new Date().toISOString()}`);
            console.log(`   Image size: ${imageSizeKB}KB`);
            console.log(`   Threshold: ${threshold || 'default (0.35)'}`);
        } else {
            console.log(`[DETECT-${reqId}] Started - threshold: ${threshold || 'default'}`);
        }

        // Validate image data
        if (!image || typeof image !== 'string' || image.trim() === '') {
            console.log(`[DETECT-${reqId}] Error: Invalid image format`);
            return res.status(400).json({
                success: false,
                error: 'Invalid image format. Expected base64 encoded string.'
            });
        }

        // Parse and clamp threshold between 0-1
        const requestedThreshold = threshold ? parseFloat(threshold) : NaN;
        const SCORE_THRESHOLD = !Number.isNaN(requestedThreshold)
            ? Math.min(Math.max(requestedThreshold, 0), 1)
            : parseFloat(process.env.DETECT_SCORE_THRESHOLD || '0.30');

        const MAX_RESULTS = parseInt(process.env.DETECT_MAX_RESULTS || '5', 10);
        let source = 'google-vision';
        let formattedMatches = [];
        let visionMs = 0;

        // VISION-ONLY: Use Google Vision Product Search (CLIP disabled)
        if (!debugEnabled) {
            console.log(`[DETECT-${reqId}] Using Google Vision (threshold: ${SCORE_THRESHOLD})...`);
        }
        const visionStartTime = Date.now();

        // Track all matches for debug response
        let allRawMatches = [];
        let visionIndexTime = null;

        try {
            // In debug mode, request ALL matches (including below threshold)
            const visionResult = await findMatchingProducts(image, SCORE_THRESHOLD, {
                returnAllMatches: debugEnabled
            });

            visionMs = Date.now() - visionStartTime;

            // Handle both response formats (array for normal, object for debug)
            let productMatches;
            if (debugEnabled && visionResult.allMatches) {
                productMatches = visionResult.matches;
                allRawMatches = visionResult.allMatches;
                visionIndexTime = visionResult.indexTime;
            } else {
                productMatches = Array.isArray(visionResult) ? visionResult : visionResult.matches || [];
            }

            if (debugEnabled) {
                console.log(`   Vision API: ${visionMs}ms`);
                console.log(`   Total candidates: ${allRawMatches.length}`);
                console.log('');
                console.log('   ALL MATCHES (including below threshold):');
                if (allRawMatches.length === 0) {
                    console.log('   (none - objects may still be indexing ~30min)');
                } else {
                    allRawMatches.forEach((m, i) => {
                        const pct = (m.score * 100).toFixed(1);
                        const status = m.passedThreshold ? '✅ PASS' : '❌ FAIL';
                        const isLast = i === allRawMatches.length - 1;
                        const prefix = isLast ? '└──' : '├──';
                        console.log(`   ${prefix} ${m.productId}: ${pct}% ${status}`);
                        console.log(`       "${m.displayName}"`);
                    });
                }
            }

            if (productMatches.length > 0) {
                if (!debugEnabled) {
                    console.log(`[DETECT-${reqId}] Vision: ${visionMs}ms, Found: ${productMatches.length} raw matches`);
                }

                // Filter to only include products that exist in our database
                // Check BOTH object_mappings AND memryboxes table (belt and suspenders)
                // This prevents orphaned Vision API products from appearing after deletion
                const getObjectMapping = req.app.locals.getObjectMapping;
                const validMatches = [];
                for (const match of productMatches) {
                    // First check object_mappings table
                    const mapping = await getObjectMapping?.(match.productId);
                    if (!mapping) {
                        if (debugEnabled) {
                            console.log(`   ⚠️ Orphaned product filtered (no mapping): ${match.productId}`);
                        } else {
                            console.log(`[DETECT-${reqId}] Filtering orphan (no mapping): ${match.productId}`);
                        }
                        continue;
                    }

                    // Also verify the MemryBox actually exists in main table
                    const ownerInfo = await getDbService().findMemryBoxOwner(match.productId);
                    if (!ownerInfo) {
                        if (debugEnabled) {
                            console.log(`   ⚠️ Orphaned product filtered (no memrybox): ${match.productId}`);
                        } else {
                            console.log(`[DETECT-${reqId}] Filtering orphan (no memrybox): ${match.productId}`);
                        }
                        continue;
                    }

                    validMatches.push(match);
                }

                if (!debugEnabled) {
                    console.log(`[DETECT-${reqId}] After filtering: ${validMatches.length} valid matches`);
                }

                if (validMatches.length > 0) {
                    // Calculate spread for confidence classification
                    const topScore = validMatches[0]?.score || 0;
                    const secondScore = validMatches[1]?.score || 0;
                    const spread = topScore - secondScore;

                    formattedMatches = validMatches.slice(0, MAX_RESULTS).map((match, idx) => ({
                        objectId: match.productId,
                        objectName: match.displayName,
                        confidence: match.score,
                        confidencePercent: Math.round(match.score * 100),
                        confidenceRange: classifyConfidence(match.score, spread, idx === 0),
                        isTopMatch: idx === 0,
                        // Note: matchedImage removed - Vision API paths are internal, not public URLs
                        source: 'google-vision',
                        objectPhoto: null  // Will be enriched below
                    }));

                    // Enrich matches with objectPhoto from database (with signed URLs)
                    // Use findMemryBoxOwner since the scanner might not be the owner
                    const { Storage } = require('@google-cloud/storage');
                    const storageOptions = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON
                        ? { credentials: JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) }
                        : {};
                    const storage = new Storage(storageOptions);
                    const bucketName = process.env.GCS_BUCKET_NAME || 'dec25-vision-bucket';

                    for (const match of formattedMatches) {
                        try {
                            // Look up MemryBox owner to get objectPhoto (scanner might not be owner)
                            const ownerInfo = await getDbService().findMemryBoxOwner(match.objectId);
                            const objectPhoto = ownerInfo?.association?.objectPhoto;
                            if (objectPhoto) {
                                // Generate signed URL
                                const urlMatch = objectPhoto.match(/https:\/\/storage\.googleapis\.com\/([^\/]+)\/(.+)/);
                                if (urlMatch) {
                                    const [, , filePath] = urlMatch;
                                    const file = storage.bucket(bucketName).file(filePath);
                                    const [signedUrl] = await file.getSignedUrl({
                                        action: 'read',
                                        expires: Date.now() + (24 * 60 * 60 * 1000),
                                    });
                                    match.objectPhoto = signedUrl;
                                }
                            }
                        } catch (photoErr) {
                            // Silently continue - objectPhoto is optional
                        }
                    }
                }
            } else {
                if (!debugEnabled) {
                    console.log(`[DETECT-${reqId}] Vision: ${visionMs}ms, Found: 0 (objects may still be indexing ~30min)`);
                }
            }
        } catch (visionError) {
            console.error(`[DETECT-${reqId}] Vision error:`, visionError.message);
        }

        const totalMs = Date.now() - startTime;

        if (debugEnabled) {
            console.log('');
            console.log(`   Result: ${formattedMatches.length} matches passed threshold`);
            console.log(`   Total time: ${totalMs}ms`);
            console.log('═══════════════════════════════════════════════════════');
        } else {
            console.log(`[DETECT-${reqId}] Total: ${totalMs}ms - ${formattedMatches.length} matches (${source})`);
        }

        // Build response
        const response = {
            success: true,
            matches: formattedMatches,
            threshold: SCORE_THRESHOLD,
            totalFound: formattedMatches.length,
            returned: formattedMatches.length,
            source: formattedMatches.length > 0 ? formattedMatches[0].source : source,
            timing: { total: totalMs, vision: visionMs },
            requestId: reqId
        };

        // Add debug info if debug mode enabled
        if (debugEnabled) {
            response.allMatches = allRawMatches.map(m => ({
                objectId: m.productId,
                objectName: m.displayName,
                confidence: m.score,
                confidencePercent: Math.round(m.score * 100),
                passedThreshold: m.passedThreshold
            }));
            response.debugInfo = {
                debugMode: true,
                threshold: SCORE_THRESHOLD,
                imageSizeKB: imageSizeKB,
                totalCandidates: allRawMatches.length,
                passedThreshold: formattedMatches.length,
                visionIndexTime: visionIndexTime,
                timing: {
                    vision: visionMs,
                    total: totalMs
                }
            };
        }

        res.json(response);

    } catch (error) {
        const totalMs = Date.now() - startTime;
        console.error(`[DETECT-${reqId}] Error after ${totalMs}ms:`, error.message);
        res.status(500).json({
            success: false,
            error: 'Object detection failed',
            details: error.message,
            requestId: reqId
        });
    }
});

/**
 * POST /api/object/verify-detection
 * Verify detection for a specific target object - used during test scan flow
 * Returns confidence score even if below threshold, with helpful feedback
 *
 * Request body:
 * - image: base64 encoded image string
 * - targetObjectId: the specific object ID to look for
 *
 * Response:
 * - detected: boolean (true if confidence >= threshold)
 * - confidence: actual confidence score (0-1)
 * - threshold: the required threshold
 * - percentageOfThreshold: how close to threshold (e.g., 90 = 90% of way there)
 * - objectName: display name of the target object
 * - message: helpful user-facing message
 */
router.post('/verify-detection', async (req, res) => {
    const reqId = Date.now().toString(36) + Math.random().toString(36).substr(2, 4);
    const startTime = Date.now();

    try {
        const { image, targetObjectId } = req.body;

        // Validate inputs
        if (!image || typeof image !== 'string' || image.trim() === '') {
            return res.status(400).json({
                success: false,
                error: 'Invalid image format. Expected base64 encoded string.'
            });
        }

        if (!targetObjectId) {
            return res.status(400).json({
                success: false,
                error: 'targetObjectId is required'
            });
        }

        console.log(`🎯 [VERIFY-${reqId}] Verifying detection for: ${targetObjectId}`);

        // Get threshold from env
        const SCORE_THRESHOLD = parseFloat(process.env.DETECT_SCORE_THRESHOLD || '0.30');

        // Get the target object's name from database
        const ownerInfo = await getDbService().findMemryBoxOwner(targetObjectId);
        const objectName = ownerInfo?.association?.userObjectName ||
                          ownerInfo?.association?.objectName ||
                          targetObjectId;

        // Call Vision API with returnAllMatches to get scores below threshold
        const visionStartTime = Date.now();
        const visionResult = await findMatchingProducts(image, SCORE_THRESHOLD, {
            returnAllMatches: true  // Get ALL matches including below threshold
        });
        const visionMs = Date.now() - visionStartTime;

        // Get all matches (including below threshold)
        const allMatches = visionResult.allMatches || [];

        console.log(`   📊 Vision API returned ${allMatches.length} total matches in ${visionMs}ms`);

        // Find the target object in results
        const targetMatch = allMatches.find(m => m.productId === targetObjectId);

        let confidence = 0;
        let detected = false;
        let message = '';

        if (targetMatch) {
            confidence = targetMatch.score;
            detected = confidence >= SCORE_THRESHOLD;

            console.log(`   🎯 Target found: ${(confidence * 100).toFixed(1)}% (threshold: ${(SCORE_THRESHOLD * 100).toFixed(0)}%)`);

            if (detected) {
                message = `Detection successful! Your object scored ${Math.round(confidence * 100)}%.`;
            } else {
                const percentOfThreshold = Math.round((confidence / SCORE_THRESHOLD) * 100);
                if (percentOfThreshold >= 80) {
                    message = `Almost there! Scored ${Math.round(confidence * 100)}% (need ${Math.round(SCORE_THRESHOLD * 100)}%).`;
                } else if (percentOfThreshold >= 50) {
                    message = `Getting closer! Scored ${Math.round(confidence * 100)}% (need ${Math.round(SCORE_THRESHOLD * 100)}%).`;
                } else {
                    message = `Low detection: ${Math.round(confidence * 100)}% (need ${Math.round(SCORE_THRESHOLD * 100)}%).`;
                }
            }
        } else {
            // Target object not found at all
            console.log(`   ❌ Target object not found in any matches`);
            message = 'Object not detected. Make sure you\'re scanning the correct item.';
        }

        const totalMs = Date.now() - startTime;
        console.log(`🎯 [VERIFY-${reqId}] Complete in ${totalMs}ms - detected: ${detected}, confidence: ${(confidence * 100).toFixed(1)}%`);

        res.json({
            success: true,
            detected,
            confidence,
            confidencePercent: Math.round(confidence * 100),
            threshold: SCORE_THRESHOLD,
            thresholdPercent: Math.round(SCORE_THRESHOLD * 100),
            percentageOfThreshold: confidence > 0 ? Math.round((confidence / SCORE_THRESHOLD) * 100) : 0,
            objectName,
            targetObjectId,
            message,
            timing: { total: totalMs, vision: visionMs }
        });

    } catch (error) {
        const totalMs = Date.now() - startTime;
        console.error(`🎯 [VERIFY-${reqId}] Error after ${totalMs}ms:`, error.message);
        res.status(500).json({
            success: false,
            error: 'Verification failed',
            details: error.message
        });
    }
});

/**
 * POST /api/object/process-image
 * Process a single image: remove background and analyze quality
 * Used during photo capture to show user the cleaned image before registration
 *
 * Request body:
 * - image: base64 encoded image string
 * - skipBgRemoval: (optional) skip background removal
 *
 * Response:
 * - original: original image (data URL)
 * - cleaned: background-removed image (data URL)
 * - bgRemovalEnabled: whether BG removal is active
 * - processingTimeMs: how long processing took
 * - quality: image quality analysis
 */
router.post('/process-image', async (req, res) => {
    const startTime = Date.now();
    console.log('🎨 [PROCESS-IMAGE] Processing single image...');

    try {
        const { image, skipBgRemoval } = req.body;

        if (!image || typeof image !== 'string' || image.trim() === '') {
            return res.status(400).json({
                success: false,
                error: 'Invalid image format. Expected base64 encoded string.'
            });
        }

        // Analyze image quality (basic checks)
        const quality = analyzeImageQuality(image);

        // Process background removal if enabled
        let result;
        if (skipBgRemoval || !isBgRemovalEnabled()) {
            // Just return original with quality info
            const imageWithPrefix = image.startsWith('data:') ? image : `data:image/jpeg;base64,${image}`;
            result = {
                original: imageWithPrefix,
                cleaned: imageWithPrefix,
                success: false,
                disabled: true
            };
        } else {
            result = await removeBackground(image);
        }

        const totalMs = Date.now() - startTime;
        console.log(`✅ [PROCESS-IMAGE] Completed in ${totalMs}ms (BG removal: ${result.success ? 'yes' : 'no'})`);

        res.json({
            success: true,
            original: result.original,
            cleaned: result.cleaned,
            bgRemovalEnabled: isBgRemovalEnabled(),
            bgRemovalApplied: result.success,
            processingTimeMs: totalMs,
            quality
        });

    } catch (error) {
        console.error('❌ [PROCESS-IMAGE] Error:', error.message);
        res.status(500).json({
            success: false,
            error: 'Image processing failed',
            details: error.message
        });
    }
});

/**
 * Analyze image quality (basic checks)
 * Returns warnings about potential issues
 */
function analyzeImageQuality(imageBase64) {
    const warnings = [];
    const suggestions = [];

    // Check image size (base64 length is ~4/3 of actual size)
    const estimatedSizeKB = Math.round(imageBase64.length * 0.75 / 1024);

    if (estimatedSizeKB < 5) {
        warnings.push('Image may be too small or compressed');
        suggestions.push('Try getting closer to the object');
    }

    if (estimatedSizeKB > 5000) {
        warnings.push('Image is very large');
        suggestions.push('This is fine, but may process slower');
    }

    // For more sophisticated checks (blur, brightness, etc.), we'd need to
    // decode the image and analyze pixel data. For now, return basic info.

    return {
        estimatedSizeKB,
        warnings,
        suggestions,
        isAcceptable: warnings.length === 0
    };
}

/**
 * POST /api/object/register
 * Register a new object trigger with reference images
 *
 * Request body:
 * - objectId: unique identifier (e.g., from smart contract)
 * - objectName: display name for the object
 * - referenceImages: array of base64 encoded images (5 recommended)
 * - category: (optional) product category, default 'general-v1'
 *
 * Response:
 * - productId: Vision API product ID
 * - referenceCount: number of reference images added
 */
router.post('/register', async (req, res) => {
    try {
        const { objectId, objectName, referenceImages, category } = req.body;

        // Validate required fields
        if (!objectId || !objectName) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: objectId and objectName'
            });
        }

        if (!referenceImages || !Array.isArray(referenceImages) || referenceImages.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'At least one reference image is required'
            });
        }

        console.log(`🎁 [OBJECT REGISTER] Registering object: ${objectId} (${objectName})`);
        console.log(`📸 [OBJECT REGISTER] ${referenceImages.length} reference images provided`);

        // Create product in Vision API
        const productPath = await createProduct(
            objectId,
            objectName,
            category || 'general-v1'
        );

        // For now, we'll store base64 images temporarily
        // In production, you'll want to upload these to GCS first
        // TODO: Integrate with your StorageManager.cjs to upload to GCS

        // For MVP, we'll need to convert base64 to GCS URIs
        // This requires uploading to Google Cloud Storage
        console.log('⚠️  [OBJECT REGISTER] Reference image upload to GCS not yet implemented');
        console.log('💡 [OBJECT REGISTER] You need to upload reference images to GCS and pass URIs to addReferenceImages()');

        // Placeholder response - you'll need to implement GCS upload
        res.json({
            success: true,
            productId: objectId,
            productPath: productPath,
            message: 'Product registered. Reference image upload to GCS required.',
            referenceCount: 0, // Will be > 0 after GCS integration
            nextSteps: 'Upload reference images to GCS and call addReferenceImages()'
        });

    } catch (error) {
        console.error('❌ [OBJECT REGISTER] Error:', error);
        res.status(500).json({
            success: false,
            error: 'Object registration failed',
            details: error.message
        });
    }
});

/**
 * POST /api/object/register-complete
 * Complete object registration: upload images to GCS + create Vision API product
 * This is the all-in-one endpoint that handles the full registration flow.
 *
 * Request body:
 * - objectId: unique identifier for the object
 * - objectName: display name for the object
 * - referenceImages: array of base64 encoded images (3-5 recommended)
 * - category: (optional) product category, default 'general-v1'
 *
 * Response:
 * - success: boolean
 * - productId: Vision API product ID
 * - productPath: full product path
 * - referenceCount: number of reference images indexed
 * - gcsUris: array of GCS URIs for uploaded images
 */
router.post('/register-complete', async (req, res) => {
    try {
        const { objectId, objectName, referenceImages, cleanedImages, category, skipBgRemoval, visibilityMode } = req.body;

        // Validate required fields
        if (!objectId || !objectName) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: objectId and objectName'
            });
        }

        if (!referenceImages || !Array.isArray(referenceImages) || referenceImages.length < 3) {
            return res.status(400).json({
                success: false,
                error: 'At least 3 reference images are required'
            });
        }

        console.log(`🎁 [REGISTER-COMPLETE] Starting registration for: ${objectId} (${objectName})`);
        console.log(`📸 [REGISTER-COMPLETE] ${referenceImages.length} reference images provided`);

        // Determine which images to use for indexing
        // Priority: cleanedImages (pre-processed) > process with BG removal > original
        let imagesToIndex = referenceImages;
        let bgRemovalApplied = false;

        if (cleanedImages && Array.isArray(cleanedImages) && cleanedImages.length === referenceImages.length) {
            // Use pre-processed cleaned images from frontend
            console.log(`🎨 [REGISTER-COMPLETE] Using ${cleanedImages.length} pre-cleaned images from frontend`);
            imagesToIndex = cleanedImages;
            bgRemovalApplied = true;
        } else if (!skipBgRemoval && isBgRemovalEnabled()) {
            // Process images with background removal on the fly
            console.log(`🎨 [REGISTER-COMPLETE] Processing ${referenceImages.length} images with background removal...`);
            const processedResults = await removeBackgrounds(referenceImages);
            imagesToIndex = processedResults.map(r => r.cleaned);
            bgRemovalApplied = processedResults.some(r => r.success);
            console.log(`✅ [REGISTER-COMPLETE] Background removal: ${bgRemovalApplied ? 'applied' : 'skipped/failed'}`);
        } else {
            console.log(`📸 [REGISTER-COMPLETE] Using original images (BG removal disabled or skipped)`);
        }

        // 1. Create product in Vision API
        const productPath = await createProduct(
            objectId,
            objectName,
            category || 'general-v1'
        );
        console.log(`✅ [REGISTER-COMPLETE] Product created: ${productPath}`);

        // 2. Upload images to GCS
        const gcsUris = [];
        const bucketName = process.env.GCS_BUCKET_NAME || 'dec25-vision-bucket';

        try {
            const { Storage } = require('@google-cloud/storage');
            // Get credentials from JSON env var (same pattern as Vision API)
            const storageOptions = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON
                ? { credentials: JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) }
                : {};
            const storage = new Storage(storageOptions);
            const bucket = storage.bucket(bucketName);

            for (let i = 0; i < imagesToIndex.length; i++) {
                try {
                    // Strip data URL prefix if present
                    let imageData = imagesToIndex[i];
                    if (imageData.includes(',')) {
                        imageData = imageData.split(',')[1];
                    }

                    const imageBuffer = Buffer.from(imageData, 'base64');
                    // Use .png extension if background removal was applied (transparent)
                    const ext = bgRemovalApplied ? 'png' : 'jpg';
                    const fileName = `objects/${objectId}/ref_${i}_${Date.now()}.${ext}`;
                    const file = bucket.file(fileName);

                    await file.save(imageBuffer, {
                        contentType: bgRemovalApplied ? 'image/png' : 'image/jpeg',
                        metadata: {
                            objectId,
                            referenceIndex: i.toString(),
                            bgRemovalApplied: bgRemovalApplied.toString()
                        }
                    });

                    // Explicitly make file public (works even with uniform bucket-level access)
                    try {
                        await file.makePublic();
                        console.log(`🔓 [REGISTER-COMPLETE] Made image ${i + 1} public`);
                    } catch (publicErr) {
                        console.warn(`⚠️ [REGISTER-COMPLETE] Could not make image ${i + 1} public: ${publicErr.message}`);
                        // If makePublic fails, the bucket might have uniform access - check bucket settings
                    }

                    const gcsUri = `gs://${bucketName}/${fileName}`;
                    gcsUris.push(gcsUri);
                    console.log(`📤 [REGISTER-COMPLETE] Uploaded image ${i + 1}/${imagesToIndex.length}: ${gcsUri}`);
                } catch (uploadError) {
                    console.error(`❌ [REGISTER-COMPLETE] Failed to upload image ${i}:`, uploadError.message);
                    // Continue with other images
                }
            }

            if (gcsUris.length === 0) {
                throw new Error('Failed to upload any images to GCS. Check GCS bucket permissions.');
            }

            console.log(`✅ [REGISTER-COMPLETE] Uploaded ${gcsUris.length}/${referenceImages.length} images to GCS`);

            // 3. Add reference images to Vision API product
            const successCount = await addReferenceImages(objectId, gcsUris);
            console.log(`✅ [REGISTER-COMPLETE] Indexed ${successCount} reference images in Vision API`);

            // Vision API indexing takes ~30 minutes
            console.log(`⏳ [REGISTER-COMPLETE] Object will be searchable via Vision API in ~30 minutes`);

            // 4. Create MemryBox record in database FIRST (required for foreign key)
            // Then save object-to-MemryBox mapping for scanning lookup
            const userAddress = req.headers['x-user-address'];

            // Construct objectPhoto URL with detailed logging
            const bucketForPhoto = process.env.GCS_BUCKET_NAME || 'dec25-vision-bucket';
            const gcsUri = gcsUris[0];
            let objectPhotoUrl = null;

            if (gcsUri) {
                const gcsPrefix = `gs://${bucketForPhoto}/`;
                const fileName = gcsUri.replace(gcsPrefix, '');
                objectPhotoUrl = `https://storage.googleapis.com/${bucketForPhoto}/${fileName}`;

                console.log(`🖼️ [REGISTER-COMPLETE] objectPhoto construction:`);
                console.log(`   GCS_BUCKET_NAME env: ${process.env.GCS_BUCKET_NAME || '(not set, using default)'}`);
                console.log(`   bucketForPhoto: ${bucketForPhoto}`);
                console.log(`   gcsUri[0]: ${gcsUri}`);
                console.log(`   gcsPrefix to remove: ${gcsPrefix}`);
                console.log(`   fileName after replace: ${fileName}`);
                console.log(`   Final objectPhotoUrl: ${objectPhotoUrl}`);
            } else {
                console.log(`⚠️ [REGISTER-COMPLETE] No gcsUris available, objectPhoto will be null`);
            }

            try {
                if (userAddress) {
                    // Validate and default visibilityMode to 'social' (matches production behavior)
                    const validModes = ['private', 'public', 'social'];
                    const finalVisibilityMode = validModes.includes(visibilityMode) ? visibilityMode : 'social';

                    if (visibilityMode && !validModes.includes(visibilityMode)) {
                        console.log(`⚠️ [REGISTER-COMPLETE] Invalid visibilityMode "${visibilityMode}", defaulting to "social"`);
                    }

                    // Create the memrybox record first
                    await getDbService().setMemryBox(userAddress, objectId, {
                        objectName,
                        triggerType: 'object',
                        objectPhoto: objectPhotoUrl,
                        createdAt: new Date(),
                        indexingComplete: false,
                        visibilityMode: finalVisibilityMode
                    });
                    console.log(`✅ [REGISTER-COMPLETE] Created MemryBox record: ${objectId} with objectPhoto: ${objectPhotoUrl ? 'SET' : 'NULL'}, visibilityMode: ${finalVisibilityMode}`);
                }

                // Now save object mapping (foreign key constraint satisfied)
                if (req.app.locals.setObjectMapping) {
                    await req.app.locals.setObjectMapping(objectId, objectId, objectName);
                    console.log(`✅ [REGISTER-COMPLETE] Saved object mapping: ${objectId} -> ${objectId}`);
                }
            } catch (dbError) {
                console.error('❌ [REGISTER-COMPLETE] Database Error:', dbError);

                // Rollback: Clean up Vision API product and GCS images
                try {
                    await deleteProduct(objectId);
                    console.log('🧹 [REGISTER-COMPLETE] Rolled back Vision API product after DB failure');

                    // Also clean up GCS images
                    const bucket = storage.bucket(bucketName);
                    for (const gcsUri of gcsUris) {
                        const fileName = gcsUri.replace(`gs://${bucketName}/`, '');
                        try {
                            await bucket.file(fileName).delete();
                        } catch (deleteErr) {
                            console.warn(`⚠️ Could not delete ${fileName}:`, deleteErr.message);
                        }
                    }
                    console.log('🧹 [REGISTER-COMPLETE] Rolled back GCS images after DB failure');
                } catch (cleanupError) {
                    console.error('⚠️  [REGISTER-COMPLETE] Failed to cleanup after DB error:', cleanupError.message);
                }

                throw dbError; // Re-throw to trigger error response
            }

            // Use the objectPhotoUrl we already constructed with logging above
            console.log(`🖼️ [REGISTER-COMPLETE] Final response objectPhoto: ${objectPhotoUrl || 'NULL'}`);

            // Generate signed URL for the objectPhoto (bucket has public access prevention)
            let signedObjectPhotoUrl = objectPhotoUrl;
            if (objectPhotoUrl) {
                try {
                    const file = bucket.file(gcsUris[0].replace(`gs://${bucketName}/`, ''));
                    const [signedUrl] = await file.getSignedUrl({
                        action: 'read',
                        expires: Date.now() + (24 * 60 * 60 * 1000), // 24 hours
                    });
                    signedObjectPhotoUrl = signedUrl;
                    console.log(`🔐 [REGISTER-COMPLETE] Generated signed URL for objectPhoto`);
                } catch (signErr) {
                    console.warn(`⚠️ [REGISTER-COMPLETE] Could not generate signed URL: ${signErr.message}`);
                    // Fallback to unsigned URL
                }
            }

            res.json({
                success: true,
                productId: objectId,
                productPath: productPath,
                referenceCount: successCount,
                totalUploaded: gcsUris.length,
                gcsUris: gcsUris,
                qrId: objectId,  // Include qrId for frontend to use with memory-gallery
                objectPhoto: signedObjectPhotoUrl,  // Include signed objectPhoto so frontend can display thumbnail
                objectName,      // Include objectName for display
                instantSearch: false,  // Vision requires ~30 min indexing
                indexingMessage: 'Object will be searchable in ~30 minutes (Vision API indexing)',
                bgRemovalApplied,
                imagesProcessed: imagesToIndex.length
            });

        } catch (gcsError) {
            console.error('❌ [REGISTER-COMPLETE] GCS Error:', gcsError);

            // Product was created but GCS upload failed
            // Clean up the product
            try {
                await deleteProduct(objectId);
                console.log('🧹 [REGISTER-COMPLETE] Cleaned up product after GCS failure');
            } catch (cleanupError) {
                console.error('⚠️  [REGISTER-COMPLETE] Failed to cleanup product:', cleanupError.message);
            }

            res.status(500).json({
                success: false,
                error: 'Failed to upload reference images to GCS',
                details: gcsError.message,
                hint: 'Ensure GCS_BUCKET_NAME is set and the service account has Storage Object Creator permissions'
            });
        }

    } catch (error) {
        console.error('❌ [REGISTER-COMPLETE] Error:', error);
        res.status(500).json({
            success: false,
            error: 'Object registration failed',
            details: error.message
        });
    }
});

/**
 * POST /api/object/reregister
 * Re-register an existing object with new reference images
 * Used when object detection consistently fails and user needs to take new photos.
 *
 * This endpoint:
 * 1. Deletes old GCS reference images
 * 2. Deletes existing Vision API product
 * 3. Uploads new reference images to GCS
 * 4. Creates new Vision API product
 * 5. Resets test_verified_at (user must re-test)
 *
 * Request body:
 * - objectId: existing object ID to re-register
 * - referenceImages: array of base64 encoded images (3-5 recommended)
 * - cleanedImages: (optional) pre-processed images with background removed
 * - skipBgRemoval: (optional) skip background removal
 *
 * Response:
 * - success: boolean
 * - productId: Vision API product ID
 * - referenceCount: number of reference images indexed
 * - message: status message about re-indexing
 */
router.post('/reregister', async (req, res) => {
    const startTime = Date.now();
    const reqId = Date.now().toString(36) + Math.random().toString(36).substr(2, 4);

    try {
        const { objectId, referenceImages, cleanedImages, skipBgRemoval } = req.body;

        // Validate required fields
        if (!objectId) {
            return res.status(400).json({
                success: false,
                error: 'objectId is required for re-registration'
            });
        }

        if (!referenceImages || !Array.isArray(referenceImages) || referenceImages.length < 3) {
            return res.status(400).json({
                success: false,
                error: 'At least 3 reference images are required'
            });
        }

        console.log(`🔄 [REREGISTER-${reqId}] Starting re-registration for: ${objectId}`);
        console.log(`   📸 ${referenceImages.length} new reference images provided`);

        // 1. Get existing object info from database
        const ownerInfo = await getDbService().findMemryBoxOwner(objectId);
        if (!ownerInfo) {
            return res.status(404).json({
                success: false,
                error: 'Object not found. Cannot re-register non-existent object.'
            });
        }

        const objectName = ownerInfo.association?.userObjectName ||
                          ownerInfo.association?.objectName ||
                          objectId;
        const userAddress = ownerInfo.owner;

        console.log(`   📝 Object name: "${objectName}"`);
        console.log(`   👤 Owner: ${userAddress?.substring(0, 10)}...`);

        // 2. Delete old GCS images
        const bucketName = process.env.GCS_BUCKET_NAME || 'dec25-vision-bucket';
        const { Storage } = require('@google-cloud/storage');
        const storageOptions = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON
            ? { credentials: JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) }
            : {};
        const storage = new Storage(storageOptions);
        const bucket = storage.bucket(bucketName);

        try {
            // List and delete all files in objects/{objectId}/ prefix
            const [files] = await bucket.getFiles({ prefix: `objects/${objectId}/` });
            if (files.length > 0) {
                console.log(`   🗑️ Deleting ${files.length} old reference images from GCS...`);
                await Promise.all(files.map(file => file.delete()));
                console.log(`   ✅ Old images deleted`);
            }
        } catch (gcsDeleteErr) {
            console.warn(`   ⚠️ Error deleting old GCS images: ${gcsDeleteErr.message}`);
            // Continue anyway - old images will just remain orphaned
        }

        // 3. Delete existing Vision API product
        try {
            await deleteProduct(objectId);
            console.log(`   ✅ Old Vision API product deleted`);
        } catch (visionDeleteErr) {
            console.warn(`   ⚠️ Error deleting Vision product: ${visionDeleteErr.message}`);
            // Continue anyway - might not have been indexed yet
        }

        // 4. Process images for indexing (same logic as register-complete)
        let imagesToIndex = referenceImages;
        let bgRemovalApplied = false;

        if (cleanedImages && Array.isArray(cleanedImages) && cleanedImages.length === referenceImages.length) {
            console.log(`   🎨 Using ${cleanedImages.length} pre-cleaned images from frontend`);
            imagesToIndex = cleanedImages;
            bgRemovalApplied = true;
        } else if (!skipBgRemoval && isBgRemovalEnabled()) {
            console.log(`   🎨 Processing images with background removal...`);
            const processedResults = await removeBackgrounds(referenceImages);
            imagesToIndex = processedResults.map(r => r.cleaned);
            bgRemovalApplied = processedResults.some(r => r.success);
        }

        // 5. Create new product in Vision API
        const productPath = await createProduct(
            objectId,
            objectName,
            'general-v1'
        );
        console.log(`   ✅ New Vision API product created: ${productPath}`);

        // 6. Upload new images to GCS
        const gcsUris = [];
        for (let i = 0; i < imagesToIndex.length; i++) {
            try {
                let imageData = imagesToIndex[i];
                if (imageData.includes(',')) {
                    imageData = imageData.split(',')[1];
                }

                const imageBuffer = Buffer.from(imageData, 'base64');
                const ext = bgRemovalApplied ? 'png' : 'jpg';
                const fileName = `objects/${objectId}/ref_${i}_${Date.now()}.${ext}`;
                const file = bucket.file(fileName);

                await file.save(imageBuffer, {
                    contentType: bgRemovalApplied ? 'image/png' : 'image/jpeg',
                    metadata: {
                        objectId,
                        referenceIndex: i.toString(),
                        bgRemovalApplied: bgRemovalApplied.toString(),
                        reregistered: 'true'
                    }
                });

                try {
                    await file.makePublic();
                } catch (publicErr) {
                    // Continue if can't make public
                }

                const gcsUri = `gs://${bucketName}/${fileName}`;
                gcsUris.push(gcsUri);
                console.log(`   📤 Uploaded image ${i + 1}/${imagesToIndex.length}`);
            } catch (uploadError) {
                console.error(`   ❌ Failed to upload image ${i}: ${uploadError.message}`);
            }
        }

        if (gcsUris.length === 0) {
            throw new Error('Failed to upload any images to GCS');
        }

        // 7. Add reference images to Vision API product
        const successCount = await addReferenceImages(objectId, gcsUris);
        console.log(`   ✅ Indexed ${successCount} reference images in Vision API`);

        // 8. Update database with new objectPhoto and reset verification
        const gcsUri = gcsUris[0];
        const fileName = gcsUri.replace(`gs://${bucketName}/`, '');
        const objectPhotoUrl = `https://storage.googleapis.com/${bucketName}/${fileName}`;

        // Generate signed URL
        let signedObjectPhotoUrl = objectPhotoUrl;
        try {
            const file = bucket.file(fileName);
            const [signedUrl] = await file.getSignedUrl({
                action: 'read',
                expires: Date.now() + (24 * 60 * 60 * 1000),
            });
            signedObjectPhotoUrl = signedUrl;
        } catch (signErr) {
            console.warn(`   ⚠️ Could not generate signed URL: ${signErr.message}`);
        }

        // Update the memrybox record
        await getDbService().updateMemryBox(objectId, {
            objectPhoto: objectPhotoUrl,
            indexingComplete: false,
            testVerifiedAt: null,  // Reset verification - user must re-test
            scanFailureReportedAt: null  // Clear any scan failure reports
        });
        console.log(`   ✅ Database updated (verification & scan failure reset)`);

        // 9. Mark indexing email as NOT sent so user gets notified again
        try {
            await getDbService().resetIndexingEmailStatus(objectId);
            console.log(`   ✅ Indexing email status reset`);
        } catch (emailResetErr) {
            console.warn(`   ⚠️ Could not reset email status: ${emailResetErr.message}`);
        }

        const totalMs = Date.now() - startTime;
        console.log(`🔄 [REREGISTER-${reqId}] Complete in ${totalMs}ms - ${successCount} images indexed`);

        res.json({
            success: true,
            productId: objectId,
            productPath: productPath,
            referenceCount: successCount,
            totalUploaded: gcsUris.length,
            objectPhoto: signedObjectPhotoUrl,
            objectName,
            indexingMessage: 'Object will be searchable in ~30 minutes after re-indexing',
            verificationReset: true,
            message: 'Re-registration successful! Your object will need to be verified again after indexing completes.'
        });

    } catch (error) {
        const totalMs = Date.now() - startTime;
        console.error(`🔄 [REREGISTER-${reqId}] Error after ${totalMs}ms:`, error);
        res.status(500).json({
            success: false,
            error: 'Re-registration failed',
            details: error.message
        });
    }
});

/**
 * POST /api/object/add-references
 * Add reference images to an existing product
 * (Call this after uploading images to GCS)
 *
 * Request body:
 * - objectId: product ID
 * - imageUris: array of GCS URIs (gs://bucket/path/to/image.jpg)
 */
router.post('/add-references', async (req, res) => {
    try {
        const { objectId, imageUris } = req.body;

        if (!objectId || !imageUris || !Array.isArray(imageUris)) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: objectId and imageUris array'
            });
        }

        console.log(`📸 [ADD REFERENCES] Adding ${imageUris.length} references to ${objectId}`);

        const successCount = await addReferenceImages(objectId, imageUris);

        res.json({
            success: true,
            objectId,
            referenceCount: successCount,
            totalProvided: imageUris.length
        });

    } catch (error) {
        console.error('❌ [ADD REFERENCES] Error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to add reference images',
            details: error.message
        });
    }
});

/**
 * GET /api/object/product/:objectId
 * Get details about a registered product
 */
router.get('/product/:objectId', async (req, res) => {
    try {
        const { objectId } = req.params;

        console.log(`🔍 [GET PRODUCT] Fetching details for: ${objectId}`);

        const product = await getProduct(objectId);

        if (!product) {
            return res.status(404).json({
                success: false,
                error: 'Product not found'
            });
        }

        res.json({
            success: true,
            product
        });

    } catch (error) {
        console.error('❌ [GET PRODUCT] Error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get product details',
            details: error.message
        });
    }
});

/**
 * DELETE /api/object/product/:objectId
 * Delete a product from Vision API
 */
router.delete('/product/:objectId', async (req, res) => {
    try {
        const { objectId } = req.params;

        console.log(`🗑️  [DELETE PRODUCT] Deleting: ${objectId}`);

        await deleteProduct(objectId);

        res.json({
            success: true,
            message: 'Product deleted successfully',
            objectId
        });

    } catch (error) {
        console.error('❌ [DELETE PRODUCT] Error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete product',
            details: error.message
        });
    }
});

/**
 * GET /api/object/status/:objectId
 * Check if an object is ACTUALLY indexed in Vision API
 *
 * Uses ProductSet's indexTime compared to product creation time.
 * Auto-triggers reindex if >45 min old and still not indexed.
 * Sends email notification when processing completes.
 */
router.get('/status/:objectId', async (req, res) => {
    const { objectId } = req.params;
    const userAddress = req.headers['x-user-address'];

    if (!objectId) {
        return res.status(400).json({
            success: false,
            error: 'objectId is required'
        });
    }

    try {
        const { getProduct, verifyProductSearchable, triggerReindex } = require('../services/productSearch.cjs');

        // Check if product exists
        const product = await getProduct(objectId);
        const productExists = !!(product && product.displayName);

        if (!productExists) {
            return res.json({
                success: true,
                objectId,
                indexed: false,
                productExists: false,
                message: 'Product not found in Vision API'
            });
        }

        // Calculate time since creation from objectId (format: obj_TIMESTAMP_random)
        const parts = objectId.split('_');
        const productCreatedAtMs = parseInt(parts[1]) || 0;
        const minutesSinceCreation = Math.floor((Date.now() - productCreatedAtMs) / 60000);

        // Check if product is actually searchable (most reliable check)
        let indexed = false;
        if (minutesSinceCreation >= 10) {
            const verification = await verifyProductSearchable(objectId);
            indexed = verification.verified;
        }

        // Auto-trigger reindex if >45 min old and still not indexed
        const AUTO_REINDEX_THRESHOLD_MIN = 45;
        let reindexTriggered = false;

        if (!indexed && minutesSinceCreation >= AUTO_REINDEX_THRESHOLD_MIN) {
            console.log(`   ⚠️ Product >45 min old but not indexed - triggering reindex`);
            try {
                await triggerReindex(objectId);
                reindexTriggered = true;
            } catch (e) {
                console.log(`   ❌ Auto-reindex failed: ${e.message}`);
            }
        }

        // Send email notification when indexing just completed
        // Check database to prevent duplicate emails (survives server restarts)
        if (indexed && userAddress) {
            const alreadySent = await getDbService().hasIndexingEmailBeenSent(objectId);

            if (!alreadySent) {
                try {
                    // Mark as sent in database BEFORE sending email (prevents duplicates on restart)
                    await getDbService().markIndexingEmailSent(objectId);

                        const emailService = require('../services/emailService.cjs');
                        const appUrl = process.env.APP_URL || 'https://memrybox.co';

                        // Get user's actual email from database (userAddress is wallet/Dynamic ID, not email)
                        let userEmail = null;
                        try {
                            const user = await getDbService().getUserByAddress(userAddress);
                            userEmail = user?.email;
                        } catch (e) {
                            console.log(`   ⚠️ Could not get user email: ${e.message}`);
                        }

                        // Get the CURRENT MemryBox name from user's associations (may have been renamed)
                        let memryBoxName = product.displayName || 'Your MemryBox';
                        let objectPhoto = null;
                        try {
                            const userBoxes = await getDbService().getUserMemryBoxes(userAddress);
                            if (userBoxes && userBoxes.has(objectId)) {
                                const assoc = userBoxes.get(objectId);
                                // Use user's custom name if set, otherwise original object name
                                memryBoxName = assoc.userObjectName || assoc.objectName || memryBoxName;
                                objectPhoto = assoc.objectPhoto || null;
                                console.log(`   📝 Using association name: "${memryBoxName}"`);
                            }
                        } catch (e) {
                            console.log(`   ⚠️ Could not read association from DB: ${e.message}`);
                        }

                        // Send email only if user has an email address on file
                        if (userEmail) {
                            const result = await emailService.sendProcessingCompleteNotification({
                                to: userEmail,
                                memryBoxName,
                                appUrl
                            });

                            if (result.success) {
                                console.log(`📧 Processing complete email sent to ${userEmail} for ${objectId}`);
                            } else {
                                console.error(`❌ Email send failed for ${objectId}:`, result.error);
                            }
                        } else {
                            console.log(`⚠️ No email on file for user ${userAddress} - skipping email notification`);
                        }

                        // Create in-app notification (uses userAddress for DB lookup)
                        try {
                            await getDbService().createNotification({
                                userAddress,
                                type: 'indexing_complete',
                                title: `"${memryBoxName}" is ready!`,
                                message: 'Your MemryBox can now be scanned. Share it with someone special!',
                                qrId: objectId,
                                objectPhoto
                            });
                            console.log(`🔔 In-app notification created for ${objectId}`);
                        } catch (notifErr) {
                            console.error(`❌ Failed to create notification for ${objectId}:`, notifErr.message);
                        }
                } catch (err) {
                    console.error(`❌ Verification/email error for ${objectId}:`, err.message);
                }
            }
        }

        // Persist indexing completion to database (idempotent - safe to call multiple times)
        // This ensures database is the single source of truth for indexing status
        if (indexed) {
            try {
                await getDbService().updateMemryBox(objectId, { indexingComplete: true });
                console.log(`   ✅ [DB] Marked ${objectId} as indexingComplete=true`);
            } catch (dbErr) {
                console.error(`   ⚠️ [DB] Failed to update indexingComplete for ${objectId}:`, dbErr.message);
            }
        }

        res.json({
            success: true,
            objectId,
            indexed,
            productExists: true,
            productName: product.displayName,
            productCreatedAt: new Date(productCreatedAtMs).toISOString(),
            minutesSinceCreation,
            reindexTriggered,
            message: indexed
                ? 'Object is indexed and searchable'
                : reindexTriggered
                    ? 'Reindex triggered - check again in 30 minutes'
                    : 'Object is still being indexed'
        });
    } catch (error) {
        console.log(`   ❌ [STATUS] Error checking ${objectId}:`, error.message);
        res.status(500).json({
            success: false,
            objectId,
            error: error.message
        });
    }
});

/**
 * GET /api/object/health
 * Health check endpoint to verify Vision API and CLIP connectivity
 */
router.get('/health', async (req, res) => {
    const health = {
        success: true,
        googleVision: { status: 'unknown' },
        clip: { status: 'not_configured' }
    };

    // Check Google Vision
    try {
        const { ensureProductSetExists } = require('../services/productSearch.cjs');
        await ensureProductSetExists();
        health.googleVision = {
            status: 'ok',
            projectId: process.env.GCP_PROJECT_ID,
            location: process.env.GCP_LOCATION || 'us-east1'
        };
    } catch (error) {
        health.googleVision = {
            status: 'error',
            error: error.message
        };
    }

    // Check CLIP + Pinecone (disabled - Vision-only mode)
    health.clip = {
        status: 'disabled',
        reason: 'CLIP returns 99.8% similarity for all objects - not useful for differentiation'
    };

    health.hybridMode = false;
    health.message = health.googleVision.status === 'ok'
        ? 'Google Vision only (CLIP disabled - better accuracy, ~30min indexing)'
        : 'Service degraded';

    const statusCode = health.googleVision.status === 'ok' ? 200 : 500;
    res.status(statusCode).json(health);
});

/**
 * GET /api/object/products
 * List all products registered in Google Vision API
 */
router.get('/products', async (req, res) => {
    console.log('\n📋 [LIST PRODUCTS] Fetching all Vision API products...');
    
    try {
        const products = await listAllProducts();
        
        console.log(`✅ [LIST PRODUCTS] Found ${products.length} products`);
        
        res.json({
            success: true,
            count: products.length,
            products
        });
    } catch (error) {
        console.error('❌ [LIST PRODUCTS] Error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to list products',
            details: error.message
        });
    }
});

/**
 * DELETE /api/object/products/all
 * Delete ALL products from Google Vision API (cleanup endpoint)
 * USE WITH CAUTION - this will remove all registered objects!
 */
router.delete('/products/all', async (req, res) => {
    console.log('\n🗑️  [DELETE ALL PRODUCTS] Starting cleanup of ALL Vision API products...');
    console.log('⚠️  WARNING: This will delete all registered objects!');
    
    try {
        const result = await deleteAllProducts();
        
        console.log(`✅ [DELETE ALL PRODUCTS] Cleanup complete:`, result);
        
        res.json({
            success: true,
            message: 'All products deleted from Vision API',
            ...result
        });
    } catch (error) {
        console.error('❌ [DELETE ALL PRODUCTS] Error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete all products',
            details: error.message
        });
    }
});

export default router;
