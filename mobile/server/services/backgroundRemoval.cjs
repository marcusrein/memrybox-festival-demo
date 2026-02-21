/**
 * Background Removal Service
 * Removes backgrounds from images using Replicate's rembg model
 *
 * Purpose: Clean reference images for better Vision API matching
 * Cost: ~$0.001 per image
 */

const Replicate = require('replicate');

let replicateClient = null;

// Background removal is disabled by default
// Set ENABLE_BG_REMOVAL=true in env to enable
const BG_REMOVAL_ENABLED = process.env.ENABLE_BG_REMOVAL === 'true';

/**
 * Initialize Replicate client lazily
 */
function getClient() {
    if (!replicateClient) {
        const apiToken = process.env.REPLICATE_API_TOKEN;
        if (!apiToken) {
            throw new Error('Missing REPLICATE_API_TOKEN environment variable');
        }
        replicateClient = new Replicate({ auth: apiToken });
    }
    return replicateClient;
}

/**
 * Remove background from an image using rembg
 * @param {string} imageBase64 - Base64 encoded image (with or without data URL prefix)
 * @returns {Promise<{original: string, cleaned: string, success: boolean}>}
 */
async function removeBackground(imageBase64) {
    if (!BG_REMOVAL_ENABLED) {
        console.log('⚠️ [BG-REMOVAL] Disabled - returning original image');
        return {
            original: imageBase64,
            cleaned: imageBase64,
            success: false,
            disabled: true
        };
    }

    const client = getClient();

    // Ensure we have proper data URL format for Replicate
    let imageInput = imageBase64;
    if (!imageBase64.startsWith('data:')) {
        imageInput = `data:image/jpeg;base64,${imageBase64}`;
    }

    console.log('🎨 [BG-REMOVAL] Processing image...');
    const startTime = Date.now();

    try {
        // Use cjwbw/rembg model on Replicate
        // This model removes backgrounds and returns transparent PNG
        const output = await client.run(
            "cjwbw/rembg:fb8af171cfa1616ddcf1242c093f9c46bcada5ad4cf6f2fbe8b81b330ec5c003",
            {
                input: {
                    image: imageInput
                }
            }
        );

        // Output is a URL to the processed image
        // Fetch it and convert to base64
        const response = await fetch(output);
        const arrayBuffer = await response.arrayBuffer();
        const base64 = Buffer.from(arrayBuffer).toString('base64');
        const cleanedImage = `data:image/png;base64,${base64}`;

        const elapsed = Date.now() - startTime;
        console.log(`✅ [BG-REMOVAL] Completed in ${elapsed}ms`);

        return {
            original: imageBase64.startsWith('data:') ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`,
            cleaned: cleanedImage,
            success: true,
            processingTimeMs: elapsed
        };
    } catch (error) {
        console.error('❌ [BG-REMOVAL] Failed:', error.message);
        // Return original on failure
        return {
            original: imageBase64.startsWith('data:') ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`,
            cleaned: imageBase64.startsWith('data:') ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`,
            success: false,
            error: error.message
        };
    }
}

/**
 * Process multiple images in parallel
 * @param {string[]} imagesBase64 - Array of base64 encoded images
 * @returns {Promise<Array<{original: string, cleaned: string, success: boolean}>>}
 */
async function removeBackgrounds(imagesBase64) {
    if (!BG_REMOVAL_ENABLED) {
        console.log(`⚠️ [BG-REMOVAL] Disabled - returning ${imagesBase64.length} original images`);
        return imagesBase64.map(img => ({
            original: img.startsWith('data:') ? img : `data:image/jpeg;base64,${img}`,
            cleaned: img.startsWith('data:') ? img : `data:image/jpeg;base64,${img}`,
            success: false,
            disabled: true
        }));
    }

    console.log(`🎨 [BG-REMOVAL] Processing ${imagesBase64.length} images...`);
    const startTime = Date.now();

    // Process all images in parallel
    const results = await Promise.all(
        imagesBase64.map(img => removeBackground(img))
    );

    const elapsed = Date.now() - startTime;
    const successCount = results.filter(r => r.success).length;
    console.log(`✅ [BG-REMOVAL] Completed ${successCount}/${imagesBase64.length} images in ${elapsed}ms`);

    return results;
}

/**
 * Check if background removal is enabled
 * @returns {boolean}
 */
function isEnabled() {
    return BG_REMOVAL_ENABLED && !!process.env.REPLICATE_API_TOKEN;
}

/**
 * Check if Replicate is configured (for BG removal)
 * @returns {boolean}
 */
function isConfigured() {
    return !!process.env.REPLICATE_API_TOKEN;
}

module.exports = {
    removeBackground,
    removeBackgrounds,
    isEnabled,
    isConfigured
};
