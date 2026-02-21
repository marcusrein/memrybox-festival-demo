#!/usr/bin/env node
/**
 * Re-index existing objects with CLIP embeddings
 *
 * This script takes objects already registered in Google Vision API
 * and indexes them in Pinecone for instant CLIP-based search.
 *
 * Usage:
 *   node scripts/reindex-clip.cjs                    # Re-index all objects
 *   node scripts/reindex-clip.cjs <objectId>         # Re-index specific object
 *   node scripts/reindex-clip.cjs --dry-run          # Preview without indexing
 *   node scripts/reindex-clip.cjs --status           # Check current Pinecone status
 */

require('dotenv').config();

const { Storage } = require('@google-cloud/storage');
const { ProductSearchClient } = require('@google-cloud/vision');
const clipEmbedding = require('../services/clipEmbedding.cjs');
const vectorStore = require('../services/vectorStore.cjs');

const projectId = process.env.GCP_PROJECT_ID;
const location = process.env.GCP_LOCATION || 'us-east1';
const bucketName = process.env.GCS_BUCKET_NAME || 'memrybox-reference-images';
const productSetId = 'memrybox_objects_v1';

async function main() {
    const arg = process.argv[2];

    console.log('\n🔄 MemryBox CLIP Re-indexing Tool');
    console.log('==================================\n');

    // Check configuration
    if (!clipEmbedding.isConfigured()) {
        console.error('❌ REPLICATE_API_TOKEN not set. CLIP embeddings require Replicate API.');
        process.exit(1);
    }
    if (!vectorStore.isConfigured()) {
        console.error('❌ PINECONE_API_KEY not set. Vector storage requires Pinecone.');
        process.exit(1);
    }

    console.log('📋 Configuration:');
    console.log(`   GCP Project: ${projectId}`);
    console.log(`   GCS Bucket: ${bucketName}`);
    console.log(`   Pinecone Index: ${process.env.PINECONE_INDEX || 'memrybox-objects'}\n`);

    if (arg === '--status') {
        await showStatus();
    } else if (arg === '--dry-run') {
        await reindexAll(true);
    } else if (arg && !arg.startsWith('--')) {
        await reindexObject(arg);
    } else {
        await reindexAll(false);
    }
}

async function showStatus() {
    console.log('📊 Current Status:');
    console.log('------------------\n');

    try {
        // Get Vision API products
        const client = new ProductSearchClient();
        const productSetPath = client.productSetPath(projectId, location, productSetId);

        let visionCount = 0;
        try {
            const [products] = await client.listProductsInProductSet({ name: productSetPath });
            visionCount = products.length;
            console.log(`✅ Google Vision API: ${visionCount} products registered`);
        } catch (e) {
            if (e.code === 5) {
                console.log('⚠️  Google Vision API: No product set found');
            } else {
                throw e;
            }
        }

        // Get Pinecone stats
        const stats = await vectorStore.getStats();
        console.log(`✅ Pinecone: ${stats.totalVectors} vectors (${stats.dimension}D)`);

        // Estimate unique objects in Pinecone (each object has ~5 vectors)
        const estimatedObjects = Math.floor(stats.totalVectors / 5);
        console.log(`   Estimated objects in Pinecone: ~${estimatedObjects}`);

        if (visionCount > 0 && estimatedObjects < visionCount) {
            console.log(`\n⚠️  ${visionCount - estimatedObjects} objects may need re-indexing`);
            console.log('   Run: node scripts/reindex-clip.cjs');
        } else if (visionCount > 0) {
            console.log('\n✅ All objects appear to be indexed in Pinecone');
        }

    } catch (error) {
        console.error('❌ Error checking status:', error.message);
    }
}

async function reindexAll(dryRun = false) {
    console.log(dryRun ? '🔍 DRY RUN - Previewing objects to re-index:\n' : '🔄 Re-indexing all objects:\n');

    try {
        const client = new ProductSearchClient();
        const productSetPath = client.productSetPath(projectId, location, productSetId);

        // Get all products from Vision API
        let products = [];
        try {
            const [productList] = await client.listProductsInProductSet({ name: productSetPath });
            products = productList;
        } catch (e) {
            if (e.code === 5) {
                console.log('⚠️  No product set found in Vision API. Nothing to re-index.');
                return;
            }
            throw e;
        }

        if (products.length === 0) {
            console.log('⚠️  No products found in Vision API. Nothing to re-index.');
            return;
        }

        console.log(`🎁 Found ${products.length} products in Vision API\n`);

        let indexed = 0;
        let skipped = 0;
        let failed = 0;

        for (const product of products) {
            const objectId = product.name.split('/').pop();
            const displayName = product.displayName || objectId;

            // Check if already in Pinecone
            const exists = await vectorStore.objectExists(objectId);

            if (exists && !dryRun) {
                console.log(`⏭️  ${displayName} (${objectId}) - Already indexed, skipping`);
                skipped++;
                continue;
            }

            if (dryRun) {
                const status = exists ? '(already indexed)' : '(needs indexing)';
                console.log(`   ${displayName} (${objectId}) ${status}`);
                continue;
            }

            // Get reference images from GCS
            console.log(`\n📸 Processing: ${displayName} (${objectId})`);

            try {
                const images = await downloadReferenceImages(objectId);

                if (images.length === 0) {
                    console.log(`   ⚠️  No reference images found in GCS`);
                    failed++;
                    continue;
                }

                console.log(`   Found ${images.length} reference images`);

                // Generate CLIP embeddings
                console.log('   Generating CLIP embeddings...');
                const embeddings = await clipEmbedding.getEmbeddings(images);

                // Store in Pinecone
                console.log('   Storing in Pinecone...');
                await vectorStore.storeObject(objectId, embeddings, {
                    objectName: displayName,
                    reindexed: true,
                    reindexedAt: new Date().toISOString()
                });

                console.log(`   ✅ Indexed successfully`);
                indexed++;

            } catch (error) {
                console.log(`   ❌ Failed: ${error.message}`);
                failed++;
            }
        }

        if (!dryRun) {
            console.log('\n==========================================');
            console.log('📊 Re-indexing Summary:');
            console.log(`   ✅ Indexed: ${indexed}`);
            console.log(`   ⏭️  Skipped (already indexed): ${skipped}`);
            console.log(`   ❌ Failed: ${failed}`);
            console.log(`   🎁 Total: ${products.length}`);
        }

    } catch (error) {
        console.error('❌ Error during re-indexing:', error.message);
    }
}

async function reindexObject(objectId) {
    console.log(`🔄 Re-indexing specific object: ${objectId}\n`);

    try {
        // Verify object exists in Vision API
        const client = new ProductSearchClient();
        const productPath = client.productPath(projectId, location, objectId);

        let displayName = objectId;
        try {
            const [product] = await client.getProduct({ name: productPath });
            displayName = product.displayName || objectId;
            console.log(`✅ Found in Vision API: ${displayName}`);
        } catch (e) {
            if (e.code === 5) {
                console.log('⚠️  Object not found in Vision API, but will try GCS...');
            } else {
                throw e;
            }
        }

        // Get reference images from GCS
        const images = await downloadReferenceImages(objectId);

        if (images.length === 0) {
            console.log('❌ No reference images found in GCS');
            console.log(`   Expected location: gs://${bucketName}/objects/${objectId}/`);
            return;
        }

        console.log(`📸 Found ${images.length} reference images in GCS`);

        // Delete existing vectors (force re-index)
        const exists = await vectorStore.objectExists(objectId);
        if (exists) {
            console.log('🗑️  Removing existing vectors...');
            await vectorStore.deleteObject(objectId);
        }

        // Generate CLIP embeddings
        console.log('🧠 Generating CLIP embeddings...');
        const embeddings = await clipEmbedding.getEmbeddings(images);
        console.log(`   Generated ${embeddings.length} embeddings (${embeddings[0]?.length}D each)`);

        // Store in Pinecone
        console.log('🎁 Storing in Pinecone...');
        const stored = await vectorStore.storeObject(objectId, embeddings, {
            objectName: displayName,
            reindexed: true,
            reindexedAt: new Date().toISOString()
        });

        console.log(`\n✅ Successfully re-indexed ${displayName}`);
        console.log(`   Stored ${stored} vectors in Pinecone`);
        console.log('   Object is now searchable via CLIP!');

    } catch (error) {
        console.error('❌ Error re-indexing object:', error.message);
    }
}

/**
 * Download reference images from GCS as base64
 */
async function downloadReferenceImages(objectId) {
    const storage = new Storage();
    const bucket = storage.bucket(bucketName);

    const [files] = await bucket.getFiles({ prefix: `objects/${objectId}/` });

    // Filter for image files only
    const imageFiles = files.filter(f =>
        f.name.endsWith('.jpg') ||
        f.name.endsWith('.jpeg') ||
        f.name.endsWith('.png')
    );

    if (imageFiles.length === 0) {
        return [];
    }

    const images = [];
    for (const file of imageFiles) {
        try {
            const [contents] = await file.download();
            const base64 = contents.toString('base64');
            images.push(base64);
        } catch (error) {
            console.warn(`   ⚠️  Failed to download ${file.name}: ${error.message}`);
        }
    }

    return images;
}

main().catch(console.error);
