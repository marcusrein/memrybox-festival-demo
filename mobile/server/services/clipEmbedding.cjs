/**
 * CLIP Embedding Service
 * Generates image embeddings using OpenAI's CLIP model via Replicate
 *
 * Used for instant object indexing (no 20-30 min wait like Google Vision)
 */

const Replicate = require('replicate');

let replicateClient = null;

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
 * Generate CLIP embedding for an image
 * @param {string} imageBase64 - Base64 encoded image (without data URL prefix)
 * @returns {Promise<number[]>} - 512-dimensional embedding vector
 */
async function getEmbedding(imageBase64) {
    const client = getClient();

    // Ensure we have proper data URL format
    let imageInput = imageBase64;
    if (!imageBase64.startsWith('data:')) {
        imageInput = `data:image/jpeg;base64,${imageBase64}`;
    }

    console.log('🧠 [CLIP] Generating embedding...');
    const startTime = Date.now();

    try {
        const output = await client.run(
            "andreasjansson/clip-features:75b33f253f7714a281ad3e9b28f63e3232d583716ef6718f2e46641077ea040a",
            {
                input: {
                    image: imageInput
                }
            }
        );

        // Model returns [{embedding: [...512], input: "..."}, ...] - extract first embedding
        const embedding = output?.[0]?.embedding;
        if (!embedding || !Array.isArray(embedding)) {
            throw new Error('Invalid CLIP output format - expected embedding array');
        }

        const elapsed = Date.now() - startTime;
        console.log(`✅ [CLIP] Embedding generated in ${elapsed}ms (${embedding.length} dimensions)`);

        return embedding;
    } catch (error) {
        console.error('❌ [CLIP] Embedding failed:', error.message);
        throw error;
    }
}

/**
 * Generate embeddings for multiple images
 * @param {string[]} imagesBase64 - Array of base64 encoded images
 * @returns {Promise<number[][]>} - Array of embedding vectors
 */
async function getEmbeddings(imagesBase64) {
    console.log(`🧠 [CLIP] Generating ${imagesBase64.length} embeddings...`);
    const startTime = Date.now();

    // Process in parallel for speed
    const embeddings = await Promise.all(
        imagesBase64.map(img => getEmbedding(img))
    );

    const elapsed = Date.now() - startTime;
    console.log(`✅ [CLIP] All ${embeddings.length} embeddings generated in ${elapsed}ms`);

    return embeddings;
}

/**
 * Calculate cosine similarity between two vectors
 * @param {number[]} a - First vector
 * @param {number[]} b - Second vector
 * @returns {number} - Similarity score (0-1)
 */
function cosineSimilarity(a, b) {
    if (a.length !== b.length) {
        throw new Error('Vectors must have same length');
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
        dotProduct += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Check if CLIP service is configured
 * @returns {boolean}
 */
function isConfigured() {
    return !!process.env.REPLICATE_API_TOKEN;
}

module.exports = {
    getEmbedding,
    getEmbeddings,
    cosineSimilarity,
    isConfigured
};
