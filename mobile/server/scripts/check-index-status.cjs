#!/usr/bin/env node
/**
 * Check Vision API Product Search indexing status
 * Run: node scripts/check-index-status.cjs
 */
require('dotenv').config();
const { ProductSearchClient, ImageAnnotatorClient } = require('@google-cloud/vision');
const { Storage } = require('@google-cloud/storage');
const fs = require('fs');
const path = require('path');

async function checkStatus() {
  const projectId = process.env.GCP_PROJECT_ID;
  const location = process.env.GCP_LOCATION || 'us-east1';
  const productSetId = 'memrybox_objects_v1';
  const bucketName = process.env.GCS_BUCKET_NAME;

  console.log('\n🔍 Vision API Product Search Status');
  console.log('====================================\n');

  const client = new ProductSearchClient();
  const imageClient = new ImageAnnotatorClient();
  const storage = new Storage();
  const productSetPath = client.productSetPath(projectId, location, productSetId);

  // Get a test image from GCS (one of our reference images)
  console.log('📥 Fetching test image from GCS...');

  let testImage;
  try {
    const [files] = await storage.bucket(bucketName).getFiles({
      prefix: 'objects/',
      maxResults: 1
    });

    if (files.length === 0) {
      console.log('❌ No reference images found in GCS bucket');
      console.log('   Register an object first with /api/object/register-complete');
      return;
    }

    const [buffer] = await files[0].download();
    testImage = buffer.toString('base64');
    console.log('   Using:', files[0].name);
  } catch (e) {
    console.log('❌ Could not fetch test image:', e.message);
    return;
  }

  // Test detection
  console.log('\n🔄 Testing Vision API Product Search...\n');

  const [response] = await imageClient.batchAnnotateImages({
    requests: [{
      image: { content: testImage },
      features: [{ type: 'PRODUCT_SEARCH' }],
      imageContext: {
        productSearchParams: {
          productSet: productSetPath,
          productCategories: ['general-v1', 'toys', 'packaged_goods-v1'],
        },
      },
    }]
  });

  const result = response.responses[0];

  if (result.productSearchResults?.results?.length > 0) {
    console.log('✅ INDEX IS READY!');
    console.log('   Found', result.productSearchResults.results.length, 'matches\n');

    result.productSearchResults.results.slice(0, 3).forEach((match, i) => {
      const productId = match.product.name.split('/').pop();
      console.log(`   ${i + 1}. ${match.product.displayName} (${(match.score * 100).toFixed(1)}%)`);
    });

    console.log('\n🎉 You can now scan objects!\n');
  } else if (result.error) {
    console.log('⏳ INDEX NOT READY YET');
    console.log('   Status:', result.error.message);
    console.log('\n   Vision API is still processing. Try again in 5-10 minutes.\n');
  } else {
    console.log('⏳ INDEX NOT READY YET');
    console.log('   No matches found (indexing still in progress)');
    console.log('\n   Vision API is still processing. Try again in 5-10 minutes.\n');
  }
}

checkStatus().catch(e => {
  console.error('❌ Error:', e.message);
  process.exit(1);
});
