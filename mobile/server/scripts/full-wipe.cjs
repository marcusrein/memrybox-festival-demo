#!/usr/bin/env node
/**
 * Full MemryBox Wipe - Clean slate for fresh start
 *
 * Removes ALL:
 * - Local JSON data files (associations, memories, mappings, shares, invites)
 * - Google Vision API products
 * - Pinecone vectors
 * - GCS reference images
 *
 * Usage:
 *   node scripts/full-wipe.cjs                    # Preview what will be deleted
 *   node scripts/full-wipe.cjs --confirm          # Actually delete everything
 *   node scripts/full-wipe.cjs --local-only       # Only clear local JSON files
 */

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const readline = require('readline');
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

// Data directory
let DATA_DIR = path.join(__dirname, '..', 'data');
if (process.env.RAILWAY_VOLUME_MOUNT_PATH) {
    DATA_DIR = process.env.RAILWAY_VOLUME_MOUNT_PATH;
}

// Data files
const DATA_FILES = [
    'qr-associations.json',
    'memories.json',
    'url-mappings.json',
    'object-mappings.json',
    'shares.json',
    'invites.json'
];

async function main() {
    const args = process.argv.slice(2);
    const confirmed = args.includes('--confirm');
    const localOnly = args.includes('--local-only');

    console.log('\n🔥 FULL MEMRYBOX WIPE TOOL');
    console.log('===========================\n');

    if (!confirmed) {
        console.log('⚠️  PREVIEW MODE - No changes will be made');
        console.log('   Add --confirm to actually delete everything\n');
    } else {
        console.log('🚨 CONFIRMED - DELETING EVERYTHING!\n');
    }

    // Gather stats first
    const stats = await gatherStats(localOnly);
    displayStats(stats, localOnly);

    if (!confirmed) {
        console.log('\n📋 To proceed with deletion, run:');
        if (localOnly) {
            console.log('   node scripts/full-wipe.cjs --local-only --confirm\n');
        } else {
            console.log('   node scripts/full-wipe.cjs --confirm\n');
        }
        return;
    }

    // Double-check with user
    const proceed = await askConfirmation();
    if (!proceed) {
        console.log('\n❌ Wipe cancelled.\n');
        return;
    }

    console.log('\n🗑️  Starting wipe...\n');

    // 1. Clear local data files
    await clearLocalData();

    if (!localOnly) {
        // 2. Clear Pinecone
        await clearPinecone();

        // 3. Clear Vision API
        await clearVisionAPI();

        // 4. Clear GCS
        await clearGCS();
    }

    console.log('\n✅ WIPE COMPLETE! Fresh start ready.\n');
}

async function gatherStats(localOnly) {
    const stats = {
        local: {},
        pinecone: null,
        vision: null,
        gcs: null
    };

    // Local files
    console.log('📊 Gathering statistics...\n');
    for (const file of DATA_FILES) {
        const filePath = path.join(DATA_DIR, file);
        if (fs.existsSync(filePath)) {
            try {
                const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                if (Array.isArray(data)) {
                    stats.local[file] = data.length;
                } else if (typeof data === 'object') {
                    stats.local[file] = Object.keys(data).length;
                }
            } catch (e) {
                stats.local[file] = 'Error reading';
            }
        } else {
            stats.local[file] = 0;
        }
    }

    if (!localOnly) {
        // Pinecone
        if (vectorStore.isConfigured()) {
            try {
                const pineconeStats = await vectorStore.getStats();
                stats.pinecone = pineconeStats.totalVectors;
            } catch (e) {
                stats.pinecone = `Error: ${e.message}`;
            }
        } else {
            stats.pinecone = 'Not configured';
        }

        // GCS
        try {
            const storage = new Storage();
            const bucket = storage.bucket(bucketName);
            const [files] = await bucket.getFiles({ prefix: 'objects/' });

            const objectIds = new Set();
            for (const file of files) {
                const match = file.name.match(/^objects\/([^\/]+)\//);
                if (match) objectIds.add(match[1]);
            }
            stats.gcs = { files: files.length, objects: objectIds.size };
        } catch (e) {
            stats.gcs = `Error: ${e.message}`;
        }

        // Vision API (we'll get count during deletion)
        stats.vision = 'Will scan during delete';
    }

    return stats;
}

function displayStats(stats, localOnly) {
    console.log('📁 LOCAL DATA FILES:');
    for (const [file, count] of Object.entries(stats.local)) {
        console.log(`   ${file}: ${count} entries`);
    }

    if (!localOnly) {
        console.log('\n☁️  CLOUD SERVICES:');
        console.log(`   Pinecone vectors: ${stats.pinecone}`);
        if (typeof stats.gcs === 'object') {
            console.log(`   GCS: ${stats.gcs.files} files across ${stats.gcs.objects} objects`);
        } else {
            console.log(`   GCS: ${stats.gcs}`);
        }
        console.log(`   Vision API: ${stats.vision}`);
    }
}

async function askConfirmation() {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });

    return new Promise((resolve) => {
        rl.question('\n⚠️  Type "DELETE" to confirm complete wipe: ', (answer) => {
            rl.close();
            resolve(answer.toUpperCase() === 'DELETE');
        });
    });
}

async function clearLocalData() {
    console.log('📁 Clearing local data files...');

    for (const file of DATA_FILES) {
        const filePath = path.join(DATA_DIR, file);
        if (fs.existsSync(filePath)) {
            // Write empty structure based on file type
            let emptyData;
            if (file === 'qr-associations.json' || file === 'memories.json' ||
                file === 'url-mappings.json' || file === 'object-mappings.json') {
                emptyData = {};
            } else {
                emptyData = [];
            }
            fs.writeFileSync(filePath, JSON.stringify(emptyData, null, 2));
            console.log(`   ✅ Cleared: ${file}`);
        } else {
            console.log(`   ℹ️  Not found: ${file}`);
        }
    }
}

async function clearPinecone() {
    console.log('\n🔷 Clearing Pinecone vectors...');

    if (!vectorStore.isConfigured()) {
        console.log('   ⚠️  Pinecone not configured, skipping');
        return;
    }

    try {
        // Get all vectors and delete them
        const stats = await vectorStore.getStats();
        if (stats.totalVectors === 0) {
            console.log('   ℹ️  No vectors to delete');
            return;
        }

        // Delete all vectors by deleting the namespace or all IDs
        // Pinecone doesn't have a "delete all" so we need to delete by namespace
        await vectorStore.deleteAllVectors();
        console.log(`   ✅ Deleted ${stats.totalVectors} vectors`);
    } catch (e) {
        console.log(`   ❌ Error: ${e.message}`);
    }
}

async function clearVisionAPI() {
    console.log('\n👁️  Clearing Vision API products...');

    try {
        const ps = loadProductSearch();
        const products = await ps.listAllProducts();

        if (!products || products.length === 0) {
            console.log('   ℹ️  No products to delete');
            return;
        }

        console.log(`   Found ${products.length} products, deleting...`);

        let deleted = 0;
        for (const product of products) {
            try {
                // Extract product ID from full path
                const productId = product.name.split('/').pop();
                await ps.deleteProduct(productId);
                deleted++;
            } catch (e) {
                console.log(`   ⚠️  Failed to delete: ${product.name}`);
            }
        }

        console.log(`   ✅ Deleted ${deleted}/${products.length} products`);
    } catch (e) {
        console.log(`   ❌ Error: ${e.message}`);
    }
}

async function clearGCS() {
    console.log('\n🗄️  Clearing GCS reference images...');

    try {
        const storage = new Storage();
        const bucket = storage.bucket(bucketName);
        const [files] = await bucket.getFiles({ prefix: 'objects/' });

        if (files.length === 0) {
            console.log('   ℹ️  No files to delete');
            return;
        }

        console.log(`   Found ${files.length} files, deleting...`);

        let deleted = 0;
        let permissionError = false;
        for (const file of files) {
            try {
                await file.delete({ ignoreNotFound: true });
                deleted++;
                process.stdout.write(`\r   Deleting... ${deleted}/${files.length}`);
            } catch (e) {
                if (e.code === 403 && !permissionError) {
                    permissionError = true;
                    console.log('\n   ⚠️  Permission denied! Service account needs storage.objects.delete');
                }
            }
        }

        console.log(''); // New line after progress

        if (deleted > 0) {
            console.log(`   ✅ Deleted ${deleted}/${files.length} files`);
        }

        if (permissionError) {
            console.log('\n   📋 To delete GCS files manually, run:');
            console.log(`      gsutil -m rm -r gs://${bucketName}/objects/`);
            console.log('\n   Or grant permission via GCP Console:');
            console.log('      IAM > Service Account > Add "Storage Object Admin" role');
        }
    } catch (e) {
        console.log(`   ❌ Error: ${e.message}`);
    }
}

main().catch(console.error);
