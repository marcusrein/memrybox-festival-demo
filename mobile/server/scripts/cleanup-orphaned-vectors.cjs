#!/usr/bin/env node
/**
 * Cleanup Orphaned Vectors from Pinecone AND Vision API
 *
 * This script removes vectors/products that no longer have
 * corresponding MemryBox associations in the local data store.
 *
 * Usage: node scripts/cleanup-orphaned-vectors.cjs [--dry-run]
 */

require('dotenv').config();

const fs = require('fs');
const path = require('path');

// Lazy load productSearch
let productSearch = null;
function loadProductSearch() {
    if (!productSearch) {
        productSearch = require('../services/productSearch.cjs');
    }
    return productSearch;
}

// Data files for MemryBox associations
const DATA_DIR = path.join(__dirname, '..', 'data');
const QR_ASSOCIATIONS_FILE = path.join(DATA_DIR, 'qr-associations.json');
const OBJECT_MAPPINGS_FILE = path.join(DATA_DIR, 'object-mappings.json');

async function main() {
  const dryRun = process.argv.includes('--dry-run');

  console.log('🧹 Pinecone Orphan Cleanup');
  console.log('========================');
  if (dryRun) {
    console.log('(DRY RUN - no changes will be made)\n');
  }

  // Load vector store
  const vectorStore = require('../services/vectorStore.cjs');

  if (!vectorStore.isConfigured()) {
    console.error('❌ Pinecone not configured. Set PINECONE_API_KEY.');
    process.exit(1);
  }

  // Get all object IDs from Pinecone
  console.log('📥 Fetching vectors from Pinecone...');
  const stats = await vectorStore.getStats();
  console.log(`   Total vectors: ${stats.totalVectors}`);

  // Get unique object IDs from Pinecone by querying with empty vector
  const { Pinecone } = require('@pinecone-database/pinecone');
  const pinecone = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
  const index = pinecone.index(process.env.PINECONE_INDEX || 'memrybox-objects');

  // Query for all vectors (using dummy query)
  const results = await index.query({
    vector: new Array(768).fill(0), // 768D for CLIP embeddings
    topK: 10000, // Get as many as possible
    includeMetadata: true
  });

  // Extract unique object IDs
  const pineconeObjectIds = new Set();
  for (const match of results.matches) {
    if (match.metadata?.objectId) {
      pineconeObjectIds.add(match.metadata.objectId);
    }
  }
  console.log(`   Unique objects in Pinecone: ${pineconeObjectIds.size}`);

  // Load local data to get valid object IDs from multiple sources
  let validObjectIds = new Set();

  // 1. Check qr-associations.json (user -> qrId mappings)
  if (fs.existsSync(QR_ASSOCIATIONS_FILE)) {
    const qrAssociations = JSON.parse(fs.readFileSync(QR_ASSOCIATIONS_FILE, 'utf8'));
    for (const [userAddress, associations] of Object.entries(qrAssociations)) {
      if (typeof associations === 'object') {
        for (const qrId of Object.keys(associations)) {
          validObjectIds.add(qrId);
        }
      }
    }
  }

  // 2. Check object-mappings.json (objectId -> metadata)
  if (fs.existsSync(OBJECT_MAPPINGS_FILE)) {
    const objectMappings = JSON.parse(fs.readFileSync(OBJECT_MAPPINGS_FILE, 'utf8'));
    for (const objectId of Object.keys(objectMappings)) {
      validObjectIds.add(objectId);
      // Also add the qrId if different from objectId
      const mapping = objectMappings[objectId];
      if (mapping?.qrId) {
        validObjectIds.add(mapping.qrId);
      }
    }
  }

  console.log(`   Valid MemryBoxes in local data: ${validObjectIds.size}`);

  // Find orphaned object IDs
  const orphanedIds = [];
  for (const objectId of pineconeObjectIds) {
    if (!validObjectIds.has(objectId)) {
      orphanedIds.push(objectId);
    }
  }

  console.log(`\n🔍 Found ${orphanedIds.length} orphaned objects:\n`);

  if (orphanedIds.length === 0) {
    console.log('   (none - all vectors are valid)');
    return;
  }

  for (const id of orphanedIds) {
    console.log(`   - ${id}`);
  }

  if (dryRun) {
    console.log('\n⚠️  DRY RUN: No deletions performed.');
    console.log('   Run without --dry-run to delete these orphans.');
    return;
  }

  // Delete orphaned vectors from Pinecone
  console.log('\n🗑️  Deleting orphaned vectors from Pinecone...');
  for (const objectId of orphanedIds) {
    try {
      await vectorStore.deleteObject(objectId);
      console.log(`   ✅ Deleted: ${objectId}`);
    } catch (e) {
      console.error(`   ❌ Failed to delete ${objectId}:`, e.message);
    }
  }

  // Also cleanup Vision API orphans
  console.log('\n👁️  Checking Vision API for orphaned products...');
  await cleanupVisionAPIOrphans(validObjectIds, dryRun);

  console.log('\n✅ Cleanup complete!');
}

async function cleanupVisionAPIOrphans(validObjectIds, dryRun) {
  try {
    const ps = loadProductSearch();
    const products = await ps.listAllProducts();

    if (!products || products.length === 0) {
      console.log('   No products in Vision API');
      return;
    }

    console.log(`   Found ${products.length} products in Vision API`);

    const orphanedProducts = [];
    for (const product of products) {
      const productId = product.name.split('/').pop();
      if (!validObjectIds.has(productId)) {
        orphanedProducts.push(productId);
      }
    }

    console.log(`   Orphaned products: ${orphanedProducts.length}`);

    if (orphanedProducts.length === 0) {
      console.log('   (none - all products are valid)');
      return;
    }

    for (const id of orphanedProducts) {
      console.log(`   - ${id}`);
    }

    if (dryRun) {
      console.log('\n   ⚠️  DRY RUN: No Vision API deletions performed.');
      return;
    }

    console.log('\n   🗑️  Deleting orphaned Vision API products...');
    for (const productId of orphanedProducts) {
      try {
        await ps.deleteProduct(productId);
        console.log(`   ✅ Deleted from Vision API: ${productId}`);
      } catch (e) {
        console.error(`   ❌ Failed to delete ${productId}:`, e.message);
      }
    }
  } catch (e) {
    console.error('   ❌ Vision API cleanup error:', e.message);
  }
}

main().catch(e => {
  console.error('❌ Error:', e);
  process.exit(1);
});
