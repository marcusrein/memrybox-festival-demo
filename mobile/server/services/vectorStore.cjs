/**
 * Vector Store Service (Pinecone)
 * Stores and searches CLIP embeddings for instant object recognition
 *
 * This provides instant indexing as a fallback while Google Vision indexes
 */

const { Pinecone } = require('@pinecone-database/pinecone');

let pineconeClient = null;
let pineconeIndex = null;

const INDEX_NAME = process.env.PINECONE_INDEX || 'memrybox-objects';

/**
 * Initialize Pinecone client lazily
 */
async function getIndex() {
    if (pineconeIndex) return pineconeIndex;

    const apiKey = process.env.PINECONE_API_KEY;
    if (!apiKey) {
        throw new Error('Missing PINECONE_API_KEY environment variable');
    }

    console.log('🔌 [VECTOR] Connecting to Pinecone...');
    pineconeClient = new Pinecone({ apiKey });
    pineconeIndex = pineconeClient.index(INDEX_NAME);
    console.log(`✅ [VECTOR] Connected to index: ${INDEX_NAME}`);

    return pineconeIndex;
}

/**
 * Compute centroid (average) of multiple embeddings
 * @param {number[][]} embeddings - Array of embedding vectors
 * @returns {number[]} - Centroid vector
 */
function computeCentroid(embeddings) {
    if (embeddings.length === 0) return [];
    if (embeddings.length === 1) return embeddings[0];

    const dim = embeddings[0].length;
    const centroid = new Array(dim).fill(0);

    for (const embedding of embeddings) {
        for (let i = 0; i < dim; i++) {
            centroid[i] += embedding[i];
        }
    }

    for (let i = 0; i < dim; i++) {
        centroid[i] /= embeddings.length;
    }

    return centroid;
}

/**
 * Store object embeddings in vector database
 * @param {string} objectId - Unique object identifier
 * @param {number[][]} embeddings - Array of CLIP embeddings (one per reference image)
 * @param {object} metadata - Object metadata (name, description, etc.)
 */
async function storeObject(objectId, embeddings, metadata = {}) {
    const index = await getIndex();

    console.log(`🎁 [VECTOR] Storing ${embeddings.length} vectors for object: ${objectId}`);

    // Store each reference image as a separate vector
    // This improves matching from different angles
    const vectors = embeddings.map((embedding, i) => ({
        id: `${objectId}_ref_${i}`,
        values: embedding,
        metadata: {
            objectId,
            objectName: metadata.objectName || objectId,
            refIndex: i,
            isCentroid: false,
            createdAt: new Date().toISOString(),
            ...metadata
        }
    }));

    // Also store the centroid (average) embedding for more stable matching
    // The centroid smooths out variations from individual reference photos
    const centroid = computeCentroid(embeddings);
    vectors.push({
        id: `${objectId}_centroid`,
        values: centroid,
        metadata: {
            objectId,
            objectName: metadata.objectName || objectId,
            refIndex: -1,
            isCentroid: true,
            createdAt: new Date().toISOString(),
            ...metadata
        }
    });

    await index.upsert(vectors);
    console.log(`✅ [VECTOR] Stored ${vectors.length} vectors (${embeddings.length} refs + 1 centroid) for ${objectId}`);

    return vectors.length;
}

/**
 * Search for matching objects by embedding
 * @param {number[]} queryEmbedding - CLIP embedding of scanned image
 * @param {number} threshold - Minimum similarity score (0-1)
 * @param {number} topK - Maximum unique objects to return
 * @returns {Promise<Array>} - Matched objects with scores
 */
async function searchObjects(queryEmbedding, threshold = 0.7, topK = 10) {
    const index = await getIndex();

    // Query with higher topK to capture multiple objects before deduplication
    // Each object has ~6 vectors (5 refs + 1 centroid), so we need topK * 10
    // to ensure we see vectors from different objects
    const rawTopK = Math.max(topK * 10, 50);

    console.log(`🔍 [VECTOR] Searching (threshold: ${threshold}, rawTopK: ${rawTopK}, finalTopK: ${topK})...`);

    const results = await index.query({
        vector: queryEmbedding,
        topK: rawTopK,
        includeMetadata: true
    });

    // Debug: Log raw Pinecone results BEFORE deduplication
    console.log(`[VECTOR] Raw Pinecone results (${results.matches.length} vectors):`);
    results.matches.slice(0, 15).forEach((m, i) => {
        console.log(`  ${i + 1}. ${m.id}: ${(m.score * 100).toFixed(1)}% (${m.metadata?.objectName})`);
    });

    // FIXED: Keep BEST match per objectId (not first match)
    // Group by objectId and track highest score for each
    const bestMatches = new Map();

    for (const match of results.matches) {
        if (match.score < threshold) continue;

        const objectId = match.metadata?.objectId;
        if (!objectId) continue;

        const existing = bestMatches.get(objectId);
        if (!existing || match.score > existing.score) {
            bestMatches.set(objectId, {
                objectId,
                objectName: match.metadata?.objectName || objectId,
                score: match.score,
                confidence: match.score,
                source: 'clip',
                vectorId: match.id // Track which vector matched best
            });
        }
    }

    // Convert to array, sort by score, and limit to topK
    const matches = Array.from(bestMatches.values())
        .sort((a, b) => b.score - a.score)
        .slice(0, topK);

    console.log(`✅ [VECTOR] Found ${matches.length} unique objects (from ${results.matches.length} vectors):`);
    matches.forEach((m, i) => {
        console.log(`  ${i + 1}. ${m.objectName}: ${(m.score * 100).toFixed(1)}% (${m.vectorId})`);
    });

    return matches;
}

/**
 * Delete all vectors for an object
 * @param {string} objectId - Object to delete
 */
async function deleteObject(objectId) {
    const index = await getIndex();

    console.log(`🗑️  [VECTOR] Deleting vectors for: ${objectId}`);

    // Delete all reference vectors for this object
    // Pinecone requires listing IDs first
    const results = await index.query({
        vector: new Array(768).fill(0), // Dummy vector (768D for CLIP)
        topK: 100,
        filter: { objectId: { $eq: objectId } },
        includeMetadata: false
    });

    if (results.matches.length > 0) {
        const ids = results.matches.map(m => m.id);
        await index.deleteMany(ids);
        console.log(`✅ [VECTOR] Deleted ${ids.length} vectors`);
    } else {
        console.log(`ℹ️  [VECTOR] No vectors found for ${objectId}`);
    }
}

/**
 * Check if an object exists in vector store
 * @param {string} objectId
 * @returns {Promise<boolean>}
 */
async function objectExists(objectId) {
    const index = await getIndex();

    const results = await index.query({
        vector: new Array(768).fill(0), // 768D for CLIP
        topK: 1,
        filter: { objectId: { $eq: objectId } },
        includeMetadata: false
    });

    return results.matches.length > 0;
}

/**
 * Check if vector store is configured
 * @returns {boolean}
 */
function isConfigured() {
    return !!process.env.PINECONE_API_KEY;
}

/**
 * Get stats about the vector store
 */
async function getStats() {
    const index = await getIndex();
    const stats = await index.describeIndexStats();
    return {
        totalVectors: stats.totalRecordCount,
        dimension: stats.dimension,
        indexName: INDEX_NAME
    };
}

/**
 * Delete ALL vectors from the index (for full wipe)
 * WARNING: This is destructive and deletes everything!
 */
async function deleteAllVectors() {
    const index = await getIndex();

    console.log('🗑️  [VECTOR] Deleting ALL vectors from index...');

    // Pinecone delete all by using deleteAll with namespace
    // For indexes without namespaces, we use deleteAll()
    await index.deleteAll();

    console.log('✅ [VECTOR] All vectors deleted');
}

module.exports = {
    storeObject,
    searchObjects,
    deleteObject,
    deleteAllVectors,
    objectExists,
    isConfigured,
    getStats
};
