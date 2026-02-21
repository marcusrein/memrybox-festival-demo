#!/usr/bin/env node
/**
 * Cleanup test objects from Pinecone, Vision API, and GCS
 *
 * Usage:
 *   node scripts/cleanup-test-objects.cjs                    # List all objects
 *   node scripts/cleanup-test-objects.cjs <objectId>         # Delete specific object
 *   node scripts/cleanup-test-objects.cjs --all-test         # Delete all test_* objects
 *   node scripts/cleanup-test-objects.cjs --dry-run          # Preview without deleting
 */

require('dotenv').config();

const { Storage } = require('@google-cloud/storage');
const vectorStore = require('../services/vectorStore.cjs');

// Lazy load productSearch to avoid initialization errors
let productSearch = null;
function loadProductSearch() {
    if (!productSearch) {
        productSearch = require('../services/productSearch.cjs');
    }
    return productSearch;
}

const projectId = process.env.GCP_PROJECT_ID;
const bucketName = process.env.GCS_BUCKET_NAME || 'memrybox-reference-images';

async function main() {
    const arg = process.argv[2];
    const dryRun = process.argv.includes('--dry-run');

    console.log('\n🧹 MemryBox Object Cleanup Tool');
    console.log('================================\n');

    if (dryRun) {
        console.log('🔍 DRY RUN MODE - No changes will be made\n');
    }

    if (!arg || arg === '--list') {
        await listObjects();
    } else if (arg === '--all-test') {
        await deleteAllTestObjects(dryRun);
    } else if (!arg.startsWith('--')) {
        await deleteObject(arg, dryRun);
    } else {
        console.log('Usage:');
        console.log('  node scripts/cleanup-test-objects.cjs                    # List all objects');
        console.log('  node scripts/cleanup-test-objects.cjs <objectId>         # Delete specific object');
        console.log('  node scripts/cleanup-test-objects.cjs --all-test         # Delete all test_* objects');
        console.log('  node scripts/cleanup-test-objects.cjs --dry-run          # Preview without deleting');
    }
}

async function listObjects() {
    console.log('📋 Listing objects in system:\n');

    // Get Pinecone stats
    if (vectorStore.isConfigured()) {
        try {
            const stats = await vectorStore.getStats();
            console.log(`Pinecone: ${stats.totalVectors} vectors (~${Math.floor(stats.totalVectors / 5)} objects)`);
        } catch (e) {
            console.log(`Pinecone: Error - ${e.message}`);
        }
    } else {
        console.log('Pinecone: Not configured');
    }

    // List GCS objects folder
    try {
        const storage = new Storage();
        const bucket = storage.bucket(bucketName);
        const [files] = await bucket.getFiles({ prefix: 'objects/' });

        // Extract unique objectIds
        const objectIds = new Set();
        for (const file of files) {
            const match = file.name.match(/^objects\/([^\/]+)\//);
            if (match) {
                objectIds.add(match[1]);
            }
        }

        console.log(`GCS (${bucketName}): ${objectIds.size} objects\n`);

        if (objectIds.size > 0) {
            console.log('Objects found in GCS:');
            for (const id of Array.from(objectIds).sort()) {
                const isTest = id.startsWith('test_') || id.startsWith('test-');
                console.log(`  ${isTest ? '🧪' : '🎁'} ${id}${isTest ? ' (test object)' : ''}`);
            }
        }
    } catch (e) {
        console.log(`GCS: Error - ${e.message}`);
    }

    console.log('\nTo delete a specific object:');
    console.log('  node scripts/cleanup-test-objects.cjs <objectId>');
    console.log('\nTo delete all test objects:');
    console.log('  node scripts/cleanup-test-objects.cjs --all-test');
}

async function deleteAllTestObjects(dryRun) {
    console.log('🧹 Finding all test objects...\n');

    // List GCS objects to find test objects
    const storage = new Storage();
    const bucket = storage.bucket(bucketName);
    const [files] = await bucket.getFiles({ prefix: 'objects/' });

    // Extract unique test objectIds
    const testObjectIds = new Set();
    for (const file of files) {
        const match = file.name.match(/^objects\/([^\/]+)\//);
        if (match) {
            const objectId = match[1];
            if (objectId.startsWith('test_') || objectId.startsWith('test-')) {
                testObjectIds.add(objectId);
            }
        }
    }

    if (testObjectIds.size === 0) {
        console.log('✅ No test objects found!');
        return;
    }

    console.log(`Found ${testObjectIds.size} test objects:`);
    for (const id of testObjectIds) {
        console.log(`  🧪 ${id}`);
    }

    if (dryRun) {
        console.log('\n🔍 DRY RUN - Would delete the above objects');
        return;
    }

    console.log('\n🗑️  Deleting test objects...\n');

    for (const objectId of testObjectIds) {
        await deleteObject(objectId, false);
        console.log('');
    }

    console.log(`✅ Cleaned up ${testObjectIds.size} test objects`);
}

async function deleteObject(objectId, dryRun) {
    console.log(`🗑️  ${dryRun ? '[DRY RUN] Would delete' : 'Deleting'}: ${objectId}`);

    // 1. Delete from Pinecone
    if (vectorStore.isConfigured()) {
        try {
            if (dryRun) {
                const exists = await vectorStore.objectExists(objectId);
                console.log(`   Pinecone: ${exists ? 'Would delete vectors' : 'No vectors found'}`);
            } else {
                await vectorStore.deleteObject(objectId);
                console.log('   ✅ Deleted from Pinecone');
            }
        } catch (e) {
            console.log(`   ⚠️  Pinecone: ${e.message}`);
        }
    }

    // 2. Delete from Vision API
    try {
        const ps = loadProductSearch();
        if (dryRun) {
            const product = await ps.getProduct(objectId);
            console.log(`   Vision API: ${product ? 'Would delete product' : 'No product found'}`);
        } else {
            await ps.deleteProduct(objectId);
            console.log('   ✅ Deleted from Vision API');
        }
    } catch (e) {
        console.log(`   ⚠️  Vision API: ${e.message}`);
    }

    // 3. Delete from GCS
    try {
        const storage = new Storage();
        const bucket = storage.bucket(bucketName);
        const prefix = `objects/${objectId}/`;
        const [files] = await bucket.getFiles({ prefix });

        if (files.length === 0) {
            console.log('   ℹ️  GCS: No images found');
        } else if (dryRun) {
            console.log(`   GCS: Would delete ${files.length} images`);
        } else {
            for (const file of files) {
                await file.delete();
            }
            console.log(`   ✅ Deleted ${files.length} images from GCS`);
        }
    } catch (e) {
        console.log(`   ⚠️  GCS: ${e.message}`);
    }

    if (!dryRun) {
        console.log(`   ✅ Cleanup complete for: ${objectId}`);
    }
}

main().catch(console.error);
