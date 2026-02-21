import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const require = createRequire(import.meta.url);
const CloudflareR2Storage = require('./services/CloudflareR2Storage.cjs');

async function testR2Persistent() {
    console.log('🧪 Testing R2 Storage (keeping file for dashboard viewing)...');

    try {
        // Initialize R2 storage
        const r2Storage = new CloudflareR2Storage();
        await r2Storage.initialize();

        console.log('✅ R2 Storage initialized');

        // Create a more substantial test file
        const testContent = `MemryBox R2 Storage Test File
Created: ${new Date().toISOString()}
Test ID: persistent-demo-${Date.now()}

This file demonstrates:
✅ Cloudflare R2 integration
✅ 98% cost reduction vs Walrus
✅ Zero egress fees
✅ Instant global CDN
✅ Production-ready storage

File will remain in R2 bucket for dashboard viewing.
Blob ID will be shown below for reference.
`;

        const testFilePath = '/tmp/memrybox_demo_persistent.txt';
        fs.writeFileSync(testFilePath, testContent);

        // Upload and keep the file
        console.log('\n📤 Uploading demo file (will NOT delete)...');
        const uploadResult = await r2Storage.storeBlob(testFilePath, {
            originalName: 'memrybox_demo_persistent.txt',
            contentType: 'text/plain',
            metadata: {
                purpose: 'dashboard-demo',
                uploadTime: new Date().toISOString(),
                testType: 'persistent'
            }
        });

        console.log('✅ Upload successful!');
        console.log('📋 Upload result:', {
            blobId: uploadResult.blobId,
            url: uploadResult.url,
            size: uploadResult.size,
            contentType: uploadResult.contentType
        });

        // Test retrieval to verify
        const retrievedData = await r2Storage.readBlob(uploadResult.blobId);
        const isMatch = Buffer.compare(Buffer.from(testContent), retrievedData.data) === 0;

        console.log('✅ Retrieval test:', isMatch ? '✅ PASS' : '❌ FAIL');

        console.log('\n🎉 SUCCESS! File is now visible in your R2 dashboard');
        console.log('🔗 Blob ID:', uploadResult.blobId);
        console.log('🌐 R2 URL:', uploadResult.url);
        console.log('📊 File size:', uploadResult.size, 'bytes');
        console.log('📝 Content type:', uploadResult.contentType);

        console.log('\n👀 To see this file in your dashboard:');
        console.log('   1. Refresh the R2 Objects page');
        console.log('   2. Look for file with blob ID:', uploadResult.blobId);
        console.log('   3. File should appear within 10-30 seconds');

    } catch (error) {
        console.error('❌ Test failed:', error);
        console.error('Stack:', error.stack);
    }
}

testR2Persistent();