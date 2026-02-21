const { ProductSearchClient, ImageAnnotatorClient } = require('@google-cloud/vision');

// Define Product Set configuration (environment-specific for staging vs production isolation)
const productSetId = process.env.VISION_PRODUCT_SET_ID || 'memrybox_objects_v1';
const productSetDisplayName = 'MemryBox User Objects';

// Lazy-initialized clients and paths (to allow env vars to load first)
let productSearchClient = null;
let imageAnnotatorClient = null;
let locationPath = null;
let productSetPath = null;
let projectId = null;
let location = null;

/**
 * Get client options - supports both file and JSON env var credentials
 */
function getClientOptions() {
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) {
        return { credentials: JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) };
    }
    return {}; // Uses GOOGLE_APPLICATION_CREDENTIALS file path
}

/**
 * Initialize clients and paths (called lazily on first use)
 */
function ensureInitialized() {
    if (productSearchClient) return; // Already initialized

    projectId = process.env.GCP_PROJECT_ID;
    location = process.env.GCP_LOCATION || 'us-east1';

    if (!projectId) {
        throw new Error('Missing environment variable GCP_PROJECT_ID. Please add it to your .env file.');
    }

    const clientOptions = getClientOptions();
    productSearchClient = new ProductSearchClient(clientOptions);
    imageAnnotatorClient = new ImageAnnotatorClient(clientOptions);
    locationPath = productSearchClient.locationPath(projectId, location);
    productSetPath = productSearchClient.productSetPath(projectId, location, productSetId);

    console.log(`✅ Vision API initialized: project=${projectId}, location=${location}`);
}

/**
 * Ensures the Product Set exists, creating it if necessary
 * This is called automatically before any product operations
 */
async function ensureProductSetExists() {
    ensureInitialized();
    try {
        console.log(`🔍 Checking for Product Set: projects/${projectId}/locations/${location}/productSets/${productSetId}`);
        await productSearchClient.getProductSet({ name: productSetPath });
        console.log('✅ Product Set already exists.');
    } catch (error) {
        // Error code 5 = NOT_FOUND
        if (error.code === 5) {
            console.log('🎁 Product Set not found, creating...');
            await productSearchClient.createProductSet({
                parent: locationPath,
                productSetId: productSetId,
                productSet: { displayName: productSetDisplayName },
            });
            console.log(`✅ Product Set created: ${productSetId}`);
        } else {
            console.error('❌ Error checking/creating Product Set:', error);
            throw error;
        }
    }
}

/**
 * Creates a new Product within our Product Set
 * @param {string} productId - Unique ID for the product (e.g., objectId from smart contract)
 * @param {string} displayName - Display name (e.g., "Grandma's Jewelry Box")
 * @param {string} category - Product category (default: 'general-v1' for arbitrary objects)
 * @returns {Promise<string>} - The full path of the created product
 */
async function createProduct(productId, displayName, category = 'general-v1') {
    await ensureProductSetExists();

    console.log(`🎁 Creating Product: ${productId} (${displayName})`);

    try {
        const [createdProduct] = await productSearchClient.createProduct({
            parent: locationPath,
            productId: productId,
            product: {
                displayName: displayName,
                productCategory: category,
            },
        });
        console.log(`✅ Product created: ${createdProduct.name}`);

        // Add the product to our specific set
        await productSearchClient.addProductToProductSet({
            name: productSetPath,
            product: createdProduct.name,
        });
        console.log(`✅ Product ${productId} added to Product Set ${productSetId}`);

        return createdProduct.name;
    } catch (error) {
        if (error.code === 6) { // 6 = ALREADY_EXISTS
            console.log(`⚠️  Product ${productId} already exists, continuing...`);
            return productSearchClient.productPath(projectId, location, productId);
        }
        throw error;
    }
}

/**
 * Adds multiple reference images to a Product
 * @param {string} productId - The ID of the product to add images to
 * @param {string[]} imageUris - Array of GCS URIs (gs://bucket-name/path/to/image.jpg)
 * @returns {Promise<number>} - Number of images successfully added
 */
async function addReferenceImages(productId, imageUris) {
    ensureInitialized();
    const productPath = productSearchClient.productPath(projectId, location, productId);
    console.log(`📸 Adding ${imageUris.length} reference images to Product ${productId}`);

    let successCount = 0;

    for (let i = 0; i < imageUris.length; i++) {
        try {
            const referenceImageId = `${productId}_ref_${i}`;
            await productSearchClient.createReferenceImage({
                parent: productPath,
                referenceImageId: referenceImageId,
                referenceImage: {
                    uri: imageUris[i],
                },
            });
            console.log(`✅ Reference Image ${i + 1}/${imageUris.length} added: ${referenceImageId}`);
            successCount++;
        } catch (error) {
            if (error.code === 6) { // ALREADY_EXISTS
                console.log(`⚠️  Reference image ${i} already exists, skipping...`);
                successCount++;
            } else {
                console.error(`❌ Failed to add reference image ${i}:`, error.message);
            }
        }
    }

    console.log(`✅ Added ${successCount}/${imageUris.length} reference images`);
    return successCount;
}

/**
 * Queries the Product Set to find matching products for a given image
 * @param {string} imageBase64 - Base64 encoded image string
 * @param {number} threshold - Minimum confidence score (0.0-1.0), default 0.5
 * @param {object} options - Optional settings
 * @param {boolean} options.returnAllMatches - If true, returns all matches including below threshold
 * @returns {Promise<object>} - { matches: Array, allMatches?: Array, rawResponse?: object }
 */
async function findMatchingProducts(imageBase64, threshold = 0.5, options = {}) {
    await ensureProductSetExists();

    console.log('🔍 Finding matching products...');
    const request = {
        image: { content: imageBase64 },
        features: [{ type: 'PRODUCT_SEARCH', maxResults: options.maxResults || 10 }],
        imageContext: {
            productSearchParams: {
                productSet: productSetPath,
                productCategories: ['general-v1', 'toys', 'packaged_goods-v1'],
            },
        },
    };

    const [response] = await imageAnnotatorClient.batchAnnotateImages({ requests: [request] });

    // Debug: Log raw response structure
    const r0 = response.responses?.[0];
    console.log('🔬 Vision API raw response:', {
        hasResponses: !!response.responses,
        responseCount: response.responses?.length || 0,
        hasProductSearchResults: !!r0?.productSearchResults,
        resultsCount: r0?.productSearchResults?.results?.length || 0,
        indexTime: r0?.productSearchResults?.indexTime,
        error: r0?.error
    });

    if (response.responses && response.responses[0] && response.responses[0].productSearchResults) {
        const results = response.responses[0].productSearchResults.results;
        console.log(`📊 Found ${results.length} potential product matches`);

        // VERBOSE: Log ALL matches with scores for debugging
        console.log('📋 ALL Vision API matches (before threshold filter):');
        results.forEach((result, i) => {
            const productId = result.product.name.split('/').pop();
            const score = (result.score * 100).toFixed(1);
            const passThreshold = result.score >= threshold ? '✅' : '❌';
            console.log(`   ${i + 1}. ${passThreshold} ${productId}: ${score}% (${result.product.displayName})`);
        });

        // Format ALL results (for debug mode)
        const allMatches = results.map(result => ({
            score: result.score,
            productId: result.product.name.split('/').pop(),
            displayName: result.product.displayName,
            image: result.image,
            passedThreshold: result.score >= threshold
        }));

        // Filter by threshold for normal matches
        const matches = allMatches.filter(m => m.passedThreshold);

        console.log(`✅ ${matches.length} matches above threshold (${threshold})`);

        // Return enhanced response if debug mode requested
        if (options.returnAllMatches) {
            return {
                matches,
                allMatches,
                indexTime: response.responses[0].productSearchResults.indexTime,
                totalCandidates: results.length
            };
        }

        return matches;
    } else {
        console.log('ℹ️  No product search results found');

        // Return enhanced response if debug mode requested
        if (options.returnAllMatches) {
            return {
                matches: [],
                allMatches: [],
                indexTime: response.responses?.[0]?.productSearchResults?.indexTime,
                totalCandidates: 0
            };
        }

        return [];
    }
}

/**
 * Deletes a Product from Vision API
 * @param {string} productId - The product ID to delete
 */
async function deleteProduct(productId) {
    ensureInitialized();
    const productPath = productSearchClient.productPath(projectId, location, productId);
    console.log(`🗑️  Attempting to delete Product: ${productId}`);

    try {
        await productSearchClient.deleteProduct({ name: productPath });
        console.log(`✅ Successfully deleted Product: ${productId}`);
    } catch (error) {
        // Ignore NOT_FOUND errors (code 5) - product already deleted
        if (error.code !== 5) {
            console.error(`❌ Error deleting product ${productId}:`, error);
            throw error;
        }
        console.log(`ℹ️  Product ${productId} was already deleted or not found`);
    }
}

/**
 * Gets details about a product
 * @param {string} productId - The product ID
 * @returns {Promise<object>} - Product details
 */
async function getProduct(productId) {
    ensureInitialized();
    const productPath = productSearchClient.productPath(projectId, location, productId);
    console.log(`🔍 Getting product details: ${productId}`);

    try {
        const [product] = await productSearchClient.getProduct({ name: productPath });

        // Get reference images
        const [referenceImages] = await productSearchClient.listReferenceImages({
            parent: productPath
        });

        return {
            productId,
            name: product.name,
            displayName: product.displayName,
            category: product.productCategory,
            referenceImageCount: referenceImages.length
        };
    } catch (error) {
        if (error.code === 5) { // NOT_FOUND
            return null;
        }
        throw error;
    }
}

/**
 * Lists all products in the Product Set
 * @returns {Promise<Array<object>>} - Array of product details
 */
async function listAllProducts() {
    await ensureProductSetExists();
    console.log('📋 Listing all products in Vision API...');

    try {
        const [products] = await productSearchClient.listProductsInProductSet({ name: productSetPath });
        
        console.log(`📊 Found ${products.length} products in Product Set`);
        
        const productList = [];
        for (const product of products) {
            const productId = product.name.split('/').pop();
            
            // Get reference images count
            const [refImages] = await productSearchClient.listReferenceImages({ parent: product.name });
            
            productList.push({
                productId,
                displayName: product.displayName,
                category: product.productCategory,
                referenceImageCount: refImages.length,
                referenceImages: refImages.map(img => img.uri)
            });
        }
        
        return productList;
    } catch (error) {
        console.error('❌ Error listing products:', error);
        throw error;
    }
}

/**
 * Deletes all products from the Product Set
 * @returns {Promise<object>} - Summary of deletion results
 */
async function deleteAllProducts() {
    await ensureProductSetExists();
    console.log('🗑️  Deleting ALL products from Vision API...');

    try {
        const [products] = await productSearchClient.listProductsInProductSet({ name: productSetPath });
        
        console.log(`📊 Found ${products.length} products to delete`);
        
        let deleted = 0;
        let failed = 0;
        const errors = [];

        for (const product of products) {
            const productId = product.name.split('/').pop();
            try {
                await productSearchClient.deleteProduct({ name: product.name });
                console.log(`✅ Deleted: ${productId} (${product.displayName})`);
                deleted++;
            } catch (error) {
                console.error(`❌ Failed to delete ${productId}:`, error.message);
                failed++;
                errors.push({ productId, error: error.message });
            }
        }
        
        console.log(`🏁 Deletion complete: ${deleted} deleted, ${failed} failed`);
        
        return { deleted, failed, errors };
    } catch (error) {
        console.error('❌ Error deleting products:', error);
        throw error;
    }
}

/**
 * @deprecated This function is unreliable - ProductSet indexTime doesn't update when products are added.
 * Use verifyProductSearchable() instead, which tests if the product actually appears in search results.
 *
 * Check if a product is indexed in the ProductSet
 * Compares ProductSet's indexTime to product's creation timestamp
 * @param {string} productId - The product ID (format: obj_TIMESTAMP_random)
 * @returns {Promise<object>} - { indexed: boolean, indexTime, productCreatedAt, minutesSinceCreation }
 */
async function checkIndexStatus(productId) {
    await ensureProductSetExists();

    // Get ProductSet's indexTime
    const [productSet] = await productSearchClient.getProductSet({ name: productSetPath });
    const indexTime = Number(productSet.indexTime?.seconds || 0);

    // Extract creation timestamp from product ID (format: obj_TIMESTAMP_random)
    const parts = productId.split('_');
    const productCreatedAtMs = parseInt(parts[1]) || 0;
    const productCreatedAt = productCreatedAtMs / 1000; // ms to seconds

    const isIndexed = indexTime > productCreatedAt;
    const minutesSinceCreation = Math.floor((Date.now() / 1000 - productCreatedAt) / 60);

    console.log(`📊 [INDEX-CHECK] ${productId}:`);
    console.log(`   ProductSet indexTime: ${new Date(indexTime * 1000).toISOString()}`);
    console.log(`   Product createdAt: ${new Date(productCreatedAt * 1000).toISOString()}`);
    console.log(`   Minutes since creation: ${minutesSinceCreation}`);
    console.log(`   Indexed: ${isIndexed ? '✅ YES' : '❌ NO'}`);

    return {
        indexed: isIndexed,
        indexTime: new Date(indexTime * 1000).toISOString(),
        productCreatedAt: new Date(productCreatedAt * 1000).toISOString(),
        minutesSinceCreation
    };
}

/**
 * Verify a product actually appears in search results by testing with its own reference image
 * This is more reliable than just checking indexTime
 * @param {string} productId - The product ID to verify
 * @returns {Promise<object>} - { verified: boolean, score: number, message: string }
 */
async function verifyProductSearchable(productId) {
    await ensureProductSetExists();

    console.log(`🔬 [VERIFY] Testing if ${productId} appears in search results...`);

    try {
        // Get reference images for this product
        const productPath = productSearchClient.productPath(projectId, location, productId);
        const [referenceImages] = await productSearchClient.listReferenceImages({ parent: productPath });

        if (!referenceImages || referenceImages.length === 0) {
            console.log(`   ❌ No reference images found`);
            return { verified: false, score: 0, message: 'No reference images found' };
        }

        console.log(`   📷 Testing with ${referenceImages.length} reference images...`);

        // Download helper
        const { Storage } = require('@google-cloud/storage');
        const storageOptions = getClientOptions();
        const storage = new Storage(storageOptions);

        const downloadImage = async (uri) => {
            const gsMatch = uri.match(/^gs:\/\/([^/]+)\/(.+)$/);
            if (!gsMatch) throw new Error(`Invalid GCS URI: ${uri}`);
            const [, bucketName, filePath] = gsMatch;
            const [imageBuffer] = await storage.bucket(bucketName).file(filePath).download();
            return imageBuffer.toString('base64');
        };

        // Test ALL reference images and track best result
        let bestMatch = null;
        const testResults = [];

        for (let i = 0; i < referenceImages.length; i++) {
            const testImageUri = referenceImages[i].uri;
            const imageName = testImageUri.split('/').pop();

            try {
                console.log(`   🔍 Testing ref image ${i + 1}/${referenceImages.length}: ${imageName}`);

                const imageBase64 = await downloadImage(testImageUri);

                // Run detection - request up to 50 results to catch lower-ranked matches
                const matches = await findMatchingProducts(imageBase64, 0.1, { maxResults: 50 });

                // Check if this product appears in results
                const selfMatch = matches.find(m => m.productId === productId);

                if (selfMatch) {
                    const confidence = (selfMatch.score * 100).toFixed(1);
                    console.log(`      ✅ Match found: ${confidence}% confidence`);
                    testResults.push({ imageIndex: i, score: selfMatch.score, imageName });

                    // Track best match
                    if (!bestMatch || selfMatch.score > bestMatch.score) {
                        bestMatch = selfMatch;
                    }
                } else {
                    console.log(`      ❌ No match (found ${matches.length} other products)`);
                    testResults.push({ imageIndex: i, score: 0, imageName });
                }
            } catch (err) {
                console.log(`      ⚠️ Test failed: ${err.message}`);
                testResults.push({ imageIndex: i, score: 0, imageName, error: err.message });
            }
        }

        // Verification passes if ANY reference image matched
        if (bestMatch) {
            const successCount = testResults.filter(r => r.score > 0).length;
            console.log(`   ✅ VERIFIED: ${successCount}/${referenceImages.length} images matched (best: ${(bestMatch.score * 100).toFixed(1)}%)`);
            return {
                verified: true,
                score: bestMatch.score,
                message: `Product verified (${successCount}/${referenceImages.length} images matched)`,
                testResults
            };
        } else {
            console.log(`   ❌ NOT VERIFIED: None of the ${referenceImages.length} reference images matched`);
            console.log(`   💡 This usually means photos are too generic or similar to other objects`);
            return {
                verified: false,
                score: 0,
                message: `No reference images matched - photos may be too generic`,
                testResults
            };
        }
    } catch (error) {
        console.log(`   ❌ Verification failed: ${error.message}`);
        return { verified: false, score: 0, message: error.message };
    }
}

/**
 * Trigger reindex by removing and re-adding product to ProductSet
 * @param {string} productId - The product ID to reindex
 */
async function triggerReindex(productId) {
    await ensureProductSetExists();

    const productPath = productSearchClient.productPath(projectId, location, productId);

    console.log(`🔄 [REINDEX] Triggering reindex for: ${productId}`);

    // Remove from product set
    try {
        await productSearchClient.removeProductFromProductSet({
            name: productSetPath,
            product: productPath
        });
        console.log(`   ✅ Removed from ProductSet`);
    } catch (e) {
        if (e.code !== 5) { // Ignore NOT_FOUND
            console.log(`   ⚠️ Remove failed: ${e.message}`);
        }
    }

    // Re-add to product set
    try {
        await productSearchClient.addProductToProductSet({
            name: productSetPath,
            product: productPath
        });
        console.log(`   ✅ Re-added to ProductSet`);
    } catch (e) {
        console.log(`   ⚠️ Re-add failed: ${e.message}`);
        throw e;
    }

    console.log(`   ⏳ Reindex triggered - will be included in next index batch`);
}

module.exports = {
    createProduct,
    addReferenceImages,
    findMatchingProducts,
    deleteProduct,
    getProduct,
    listAllProducts,
    deleteAllProducts,
    ensureProductSetExists,
    checkIndexStatus,
    verifyProductSearchable,
    triggerReindex,
    productSearchClient,
};
