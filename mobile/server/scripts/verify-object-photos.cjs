#!/usr/bin/env node
/**
 * Verification script to check if object photos are stored in GCS and indexed in Vision API
 *
 * Usage:
 *   node scripts/verify-object-photos.cjs                    # List all products
 *   node scripts/verify-object-photos.cjs <objectId>         # Check specific object
 *   node scripts/verify-object-photos.cjs --gcs              # List GCS bucket contents
 */

require('dotenv').config();

const { Storage } = require('@google-cloud/storage');
const { ProductSearchClient } = require('@google-cloud/vision');

const projectId = process.env.GCP_PROJECT_ID;
const location = process.env.GCP_LOCATION || 'us-east1';
const bucketName = process.env.GCS_BUCKET_NAME || 'memrybox-reference-images';
const productSetId = 'memrybox_objects_v1';

async function main() {
    const arg = process.argv[2];

    console.log('\n🔍 MemryBox Object Photo Verification');
    console.log('=====================================\n');
    console.log(`📋 Configuration:`);
    console.log(`   Project ID: ${projectId}`);
    console.log(`   Location: ${location}`);
    console.log(`   GCS Bucket: ${bucketName}`);
    console.log(`   Product Set: ${productSetId}\n`);

    if (arg === '--gcs') {
        await listGCSContents();
    } else if (arg) {
        await checkSpecificProduct(arg);
    } else {
        await listAllProducts();
    }
}

async function listGCSContents() {
    console.log('🎁 Google Cloud Storage Contents:');
    console.log('----------------------------------\n');

    try {
        const storage = new Storage();
        const bucket = storage.bucket(bucketName);

        const [files] = await bucket.getFiles({ prefix: 'objects/' });

        if (files.length === 0) {
            console.log('⚠️  No object photos found in GCS bucket.');
            console.log('   Photos should be uploaded to: gs://' + bucketName + '/objects/{objectId}/ref_*.jpg');
            return;
        }

        // Group by objectId
        const byObject = {};
        for (const file of files) {
            const match = file.name.match(/objects\/([^/]+)\//);
            if (match) {
                const objectId = match[1];
                if (!byObject[objectId]) byObject[objectId] = [];
                byObject[objectId].push(file.name);
            }
        }

        console.log(`✅ Found ${files.length} files across ${Object.keys(byObject).length} objects:\n`);

        for (const [objectId, filePaths] of Object.entries(byObject)) {
            console.log(`   📁 ${objectId}`);
            for (const path of filePaths) {
                console.log(`      └─ ${path}`);
            }
            console.log();
        }

    } catch (error) {
        console.error('❌ Error accessing GCS:', error.message);
        console.log('\nTroubleshooting:');
        console.log('  1. Ensure GOOGLE_APPLICATION_CREDENTIALS is set');
        console.log('  2. Check the service account has Storage Object Viewer permissions');
        console.log('  3. Verify the bucket exists: ' + bucketName);
    }
}

async function listAllProducts() {
    console.log('🎁 Vision API Product Search - All Registered Products:');
    console.log('--------------------------------------------------------\n');

    try {
        const client = new ProductSearchClient();
        const productSetPath = client.productSetPath(projectId, location, productSetId);

        // Get product set info
        try {
            const [productSet] = await client.getProductSet({ name: productSetPath });
            console.log(`✅ Product Set Found: ${productSet.displayName}`);
            console.log(`   Path: ${productSetPath}\n`);
        } catch (e) {
            if (e.code === 5) {
                console.log('⚠️  Product Set not found. No objects have been registered yet.');
                return;
            }
            throw e;
        }

        // List all products in the set
        const [products] = await client.listProductsInProductSet({ name: productSetPath });

        if (products.length === 0) {
            console.log('⚠️  No products registered in the Product Set.');
            console.log('   When you click "Scan this photo", products should be created here.');
            return;
        }

        console.log(`📊 Found ${products.length} registered product(s):\n`);

        for (const product of products) {
            const productId = product.name.split('/').pop();
            console.log(`   🏷️  Product: ${product.displayName}`);
            console.log(`      ID: ${productId}`);
            console.log(`      Category: ${product.productCategory}`);

            // Get reference images for this product
            const [refImages] = await client.listReferenceImages({ parent: product.name });
            console.log(`      Reference Images: ${refImages.length}`);

            if (refImages.length > 0) {
                console.log('      ✅ READY FOR OBJECT SCANNING');
                for (const img of refImages) {
                    console.log(`         └─ ${img.uri}`);
                }
            } else {
                console.log('      ⚠️  NO REFERENCE IMAGES - Object scanning will not work!');
            }
            console.log();
        }

        console.log('------------------------------------------');
        console.log('💡 Summary:');
        const readyProducts = [];
        for (const p of products) {
            const [refs] = await client.listReferenceImages({ parent: p.name });
            if (refs.length > 0) readyProducts.push(p.displayName);
        }
        console.log(`   ${readyProducts.length}/${products.length} products ready for object scanning`);
        if (readyProducts.length > 0) {
            console.log(`   Ready objects: ${readyProducts.join(', ')}`);
        }

    } catch (error) {
        console.error('❌ Error accessing Vision API:', error.message);
        console.log('\nTroubleshooting:');
        console.log('  1. Ensure GOOGLE_APPLICATION_CREDENTIALS is set');
        console.log('  2. Check the service account has Vision API permissions');
        console.log('  3. Verify GCP_PROJECT_ID is correct:', projectId);
    }
}

async function checkSpecificProduct(objectId) {
    console.log(`🔍 Checking specific object: ${objectId}`);
    console.log('------------------------------------------\n');

    try {
        const client = new ProductSearchClient();
        const productPath = client.productPath(projectId, location, objectId);

        // Check if product exists
        try {
            const [product] = await client.getProduct({ name: productPath });
            console.log('✅ Product Found in Vision API:');
            console.log(`   Display Name: ${product.displayName}`);
            console.log(`   Category: ${product.productCategory}`);
            console.log(`   Path: ${product.name}\n`);

            // Get reference images
            const [refImages] = await client.listReferenceImages({ parent: productPath });
            console.log(`📸 Reference Images: ${refImages.length}`);

            if (refImages.length > 0) {
                console.log('\n   GCS URIs:');
                for (const img of refImages) {
                    console.log(`      ${img.uri}`);
                }
                console.log('\n✅ THIS OBJECT IS READY FOR SCANNING!');
            } else {
                console.log('\n⚠️  No reference images indexed!');
                console.log('   Photos may be in GCS but not linked to Vision API.');
            }

        } catch (e) {
            if (e.code === 5) {
                console.log('❌ Product NOT found in Vision API');
                console.log('   This object has not been registered for scanning.');
                return;
            }
            throw e;
        }

        // Also check GCS for this object
        console.log('\n🎁 Checking GCS for uploaded photos...');
        const storage = new Storage();
        const bucket = storage.bucket(bucketName);
        const [files] = await bucket.getFiles({ prefix: `objects/${objectId}/` });

        if (files.length > 0) {
            console.log(`   Found ${files.length} files in GCS:`);
            for (const file of files) {
                console.log(`      gs://${bucketName}/${file.name}`);
            }
        } else {
            console.log('   ⚠️  No files found in GCS for this object');
        }

    } catch (error) {
        console.error('❌ Error:', error.message);
    }
}

main().catch(console.error);
