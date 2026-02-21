import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

// Import the R2 storage directly
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const CloudflareR2Storage = require('./services/CloudflareR2Storage.cjs');

async function testR2Simple() {
    console.log('🧪 Testing R2 Storage Directly...');

    try {
        // Initialize R2 storage
        const r2Storage = new CloudflareR2Storage();
        await r2Storage.initialize();

        console.log('✅ R2 Storage initialized');
        console.log('📊 Storage info:', r2Storage.getStorageInfo());

        // Test file upload
        console.log('\n📤 Testing direct upload...');
        const testFilePath = '/tmp/demo_test.txt';

        const uploadResult = await r2Storage.storeBlob(testFilePath, {
            originalName: 'demo_test.txt',
            contentType: 'text/plain',
            metadata: {
                testRun: 'r2-simple-test',
                uploadTime: new Date().toISOString()
            }
        });

        console.log('✅ Upload successful!');
        console.log('📋 Upload result:', uploadResult);

        // Test retrieval
        console.log('\n📥 Testing retrieval...');
        const retrievedData = await r2Storage.readBlob(uploadResult.blobId);

        console.log('✅ Retrieval successful!');
        console.log('📋 Retrieved data size:', retrievedData.data.length, 'bytes');
        console.log('📋 Content type:', retrievedData.contentType);

        // Verify content
        const originalContent = fs.readFileSync(testFilePath);
        const isMatch = Buffer.compare(originalContent, retrievedData.data) === 0;

        console.log('🔍 Content verification:', isMatch ? '✅ MATCH' : '❌ MISMATCH');

        if (isMatch) {
            console.log('\n🎉 R2 Storage Test SUCCESSFUL!');
            console.log('🔗 Blob ID:', uploadResult.blobId);
            console.log('🌐 R2 URL:', uploadResult.url);
            console.log('💰 Estimated cost for 1 year:', r2Storage.calculateStorageCost(originalContent.length, 12));
        } else {
            console.log('\n❌ Content verification FAILED');
        }

        // Clean up test blob
        console.log('\n🧹 Cleaning up test blob...');
        await r2Storage.deleteBlob(uploadResult.blobId);
        console.log('✅ Test blob deleted');

    } catch (error) {
        console.error('❌ Test failed:', error);
        console.error('Stack:', error.stack);
    }
}

testR2Simple();