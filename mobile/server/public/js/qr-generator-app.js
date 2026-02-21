// Main QR Generator Application Logic
class QRGeneratorApp {
    constructor() {
        this.storage = new StorageUtils();
        this.ui = new UIUtils();
        this.maxBatchSize = 50;
        this.currentBatch = null;

        // Initialize the app
        this.init();
    }

    init() {
        // Initialize UI
        this.ui.switchTab('simple');

        // Set up event listeners for forms
        this.setupEventListeners();

        console.log('🎯 MemryBox QR Generator initialized with local QR generation!');
    }

    setupEventListeners() {
        // Simple form
        const simpleForm = document.getElementById('simpleForm');
        if (simpleForm) {
            simpleForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.generateSimpleQR();
            });
        }

        // Batch form
        const batchForm = document.getElementById('batchForm');
        if (batchForm) {
            batchForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.generateBatchQR();
            });
        }

        // AI form
        const aiForm = document.getElementById('aiForm');
        if (aiForm) {
            aiForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.generateAIQR();
            });
        }

        // Modal close events
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                e.target.classList.remove('show');
            }
        });
    }

    async generateSimpleQR() {
        // Clear previous batch data
        window.currentSimpleQRs = [];

        const quantity = parseInt(document.getElementById('quantity').value);
        const objectName = document.getElementById('objectName').value.trim();
        const description = document.getElementById('description').value.trim();
        const resultsDiv = document.getElementById('simpleResults');

        if (!objectName) {
            this.ui.showError(resultsDiv, 'Please enter an object name');
            return;
        }

        this.ui.showLoading(resultsDiv, 'Generating QR codes...');

        try {
            const qrCodes = [];
            const timestamp = Date.now();

            for (let i = 0; i < quantity; i++) {
                const uniqueId = QRUtils.generateUniqueId('obj', false);

                // Get short ID from server (like AI QR does)
                const shortIdResponse = await fetch('/api/short-id');
                const shortIdData = await shortIdResponse.json();
                const shortId = shortIdData.shortId;
                const shortUrl = shortIdData.shortUrl; // Already formatted as https://www.mymbx.co/abc1234

                // Create URL mapping (like AI QR does)
                await fetch('/api/create-url-mapping', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        shortId: shortId,
                        qrId: uniqueId,
                        objectName: objectName,
                        metadata: {
                            type: 'simple-generated',
                            description: description
                        }
                    })
                });

                // Generate QR code using short URL
                const imageData = await QRUtils.generateMemryBoxQR(shortUrl);

                const qrData = {
                    id: uniqueId,
                    shortId: shortId,
                    type: 'simple',
                    name: objectName,
                    description: description,
                    url: shortUrl,
                    createdAt: new Date().toISOString(),
                    imageData: imageData
                };

                qrCodes.push(qrData);
                this.storage.addQRToHistory(qrData);
            }

            // Store current batch for print filtering
            window.currentSimpleQRs = qrCodes;

            this.ui.displayQRResults(qrCodes, resultsDiv);

            // Reset form
            document.getElementById('simpleForm').reset();

            // Simple QR codes generated successfully
        } catch (error) {
            console.error('❌ Simple QR generation failed:', error);
            resultsDiv.innerHTML = `
                <div style="color: red; padding: 20px; text-align: center;">
                    <strong>Generation Failed:</strong> ${error.message}
                </div>
            `;
        }
    }

    async generateBatchQR() {
        // Clear previous batch data
        this.currentBatch = [];

        const quantity = parseInt(document.getElementById('batchQuantity').value);
        const baseName = document.getElementById('batchName').value.trim();
        const description = document.getElementById('batchDescription').value.trim();
        const resultsDiv = document.getElementById('batchResults');

        if (!baseName) {
            this.ui.showError(resultsDiv, 'Please enter a base name');
            return;
        }

        if (quantity > this.maxBatchSize) {
            this.ui.showError(resultsDiv, `Maximum batch size is ${this.maxBatchSize} QR codes`);
            return;
        }

        this.ui.showLoading(resultsDiv, `Generating ${quantity} different QR codes...`);

        try {
            const qrCodes = [];
            const timestamp = Date.now();

            for (let i = 0; i < quantity; i++) {
                const uniqueId = QRUtils.generateUniqueId('batch', false);
                const name = `${baseName} #${i + 1}`;

                // Get short ID from server (like AI QR does)
                const shortIdResponse = await fetch('/api/short-id');
                const shortIdData = await shortIdResponse.json();
                const shortId = shortIdData.shortId;
                const shortUrl = shortIdData.shortUrl; // Already formatted as https://www.mymbx.co/abc1234

                // Create URL mapping (like AI QR does)
                await fetch('/api/create-url-mapping', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        shortId: shortId,
                        qrId: uniqueId,
                        objectName: name,
                        metadata: {
                            type: 'batch-generated',
                            description: description,
                            batchNumber: i + 1,
                            baseName: baseName
                        }
                    })
                });

                // Generate QR code using short URL
                const imageData = await QRUtils.generateMemryBoxQR(shortUrl);

                const qrData = {
                    id: uniqueId,
                    shortId: shortId,
                    type: 'batch',
                    name: name,
                    baseName: baseName,
                    batchNumber: i + 1,
                    description: description,
                    url: shortUrl,
                    createdAt: new Date().toISOString(),
                    imageData: imageData
                };

                qrCodes.push(qrData);
                this.storage.addQRToHistory(qrData);
            }

            // Store current batch for printing/downloading
            this.currentBatch = qrCodes;

            this.ui.displayBatchResults(qrCodes, resultsDiv);

            // Enable print and download buttons
            document.getElementById('batchPrintBtn').disabled = false;
            document.getElementById('batchDownloadBtn').disabled = false;

            // Reset form
            document.getElementById('batchForm').reset();

            // Batch QR codes generated successfully
        } catch (error) {
            console.error('❌ Batch QR generation failed:', error);
            resultsDiv.innerHTML = `
                <div style="color: red; padding: 20px; text-align: center;">
                    <strong>Batch Generation Failed:</strong> ${error.message}
                </div>
            `;
        }
    }

    async generateAIQR() {
        // Clear previous batch data
        window.currentAIQRs = [];

        const quantity = parseInt(document.getElementById('aiQuantity').value);
        const objectName = document.getElementById('aiObjectName').value.trim();
        const aiPrompt = document.getElementById('aiPrompt').value.trim();
        const resultsDiv = document.getElementById('aiResults');
        const submitButton = document.querySelector('#aiForm button[type="submit"]');

        if (!objectName || !aiPrompt) {
            this.ui.showError(resultsDiv, 'Please fill in all fields');
            return;
        }

        if (quantity > this.maxBatchSize) {
            document.getElementById('aiQuantity').value = this.maxBatchSize;
            return;
        }

        // Disable submit button during generation
        submitButton.disabled = true;

        try {
            const qrCodes = [];
            const baseTimestamp = Date.now();

            // Show initial loading with progress
            resultsDiv.innerHTML = `
                <div class="loading">
                    <div style="margin-bottom: 15px;">🎨 Generating AI QR Codes...</div>
                    <div id="qr-progress" style="background: #f0f0f0; border-radius: 10px; overflow: hidden;">
                        <div id="qr-progress-bar" style="background: linear-gradient(90deg, #667eea, #764ba2); height: 20px; width: 0%; transition: width 0.3s;"></div>
                    </div>
                    <div id="qr-status" style="margin-top: 10px; font-size: 0.9em; color: #666;">
                        Preparing generation... <span id="qr-progress-text">0/${quantity}</span>
                    </div>
                </div>
            `;

            // Generate QR codes one by one with progress updates
            for (let i = 0; i < quantity; i++) {
                const currentNumber = i + 1;
                const progressEl = document.getElementById('qr-progress-text');
                const progressBarEl = document.getElementById('qr-progress-bar');
                const statusEl = document.getElementById('qr-status');

                // Update progress
                if (progressEl) progressEl.textContent = `${currentNumber}/${quantity}`;
                if (progressBarEl) progressBarEl.style.width = `${(currentNumber / quantity) * 100}%`;
                if (statusEl) statusEl.innerHTML = `Generating QR code ${currentNumber}... <span id="qr-progress-text">${currentNumber}/${quantity}</span>`;

                try {
                    const singleQR = await this.generateSingleAIQR(
                        objectName,
                        aiPrompt,
                        baseTimestamp,
                        i
                    );

                    if (singleQR) {
                        qrCodes.push(singleQR);
                        this.storage.addQRToHistory(singleQR);

                        // Update progress
                        if (progressEl) progressEl.textContent = `${currentNumber}/${quantity}`;
                    }
                } catch (error) {
                    console.error(`Failed to generate AI QR ${i + 1}:`, error);
                    // Continue with other QR codes even if one fails
                }

                // Small delay for UI responsiveness
                await new Promise(resolve => setTimeout(resolve, 100));
            }

            // Final success state
            const statusEl = document.getElementById('qr-status');
            const progressBarEl = document.getElementById('qr-progress-bar');
            if (statusEl) statusEl.innerHTML = `🎉 Successfully generated ${qrCodes.length}/${quantity} QR codes!`;
            if (progressBarEl) progressBarEl.style.width = '100%';

            // Store current batch for print filtering
            window.currentAIQRs = qrCodes;

            // Show success message and results after a brief delay
            setTimeout(() => {
                this.ui.displayQRResults(qrCodes, resultsDiv);
            }, 1500);

            // Reset form
            document.getElementById('aiForm').reset();

            // AI QR codes generated successfully

        } catch (error) {
            console.error('🚨 AI QR generation error:', error);
            resultsDiv.innerHTML = `
                <div style="color: red; padding: 20px; background: #fff3cd; border-radius: 8px;">
                    <strong>AI Generation Error:</strong> ${error.message}
                </div>
            `;
        } finally {
            // Re-enable submit button
            submitButton.disabled = false;
        }
    }

    async generateSingleAIQR(objectName, aiPrompt, baseTimestamp, index) {
        const uniqueId = QRUtils.generateUniqueId('obj', true); // AI QRs have 'ai' suffix

        // Get short ID from server (like simple/batch QR does)
        const shortIdResponse = await fetch('/api/short-id');
        const shortIdData = await shortIdResponse.json();
        const shortId = shortIdData.shortId;
        let qrUrl = shortIdData.shortUrl; // Already formatted as https://www.mymbx.co/abc1234

        // Create URL mapping (like simple/batch QR does)
        await fetch('/api/create-url-mapping', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                shortId: shortId,
                qrId: uniqueId,
                objectName: objectName,
                metadata: {
                    type: 'ai-generated',
                    description: aiPrompt
                }
            })
        });

        try {
            // Try multiple API endpoints until one works (prioritize local Flask server)
            const endpoints = [
                'http://localhost:8081/api/ai/generate-qr',  // Local Flask server (PRIORITY)
                'http://localhost:3001/api/ai/generate-qr',  // Mobile server fallback
                'https://madavre-ai-qr-code-generator.hf.space/api/ai/generate-qr'  // Hugging Face fallback
            ];

            let workingEndpoint = null;
            let response = null;

            for (const endpoint of endpoints) {
                try {
                    // Attempting AI endpoint

                    let requestBody;
                    if (endpoint.includes('localhost:8081') || endpoint.includes('localhost:3001')) {
                        // Flask API format - include size parameters to avoid QR size errors
                        requestBody = {
                            prompt: aiPrompt,
                            url: qrUrl,
                            width: 512,
                            height: 512,
                            object_name: objectName,
                            index: index
                        };
                    } else {
                        // Hugging Face format
                        requestBody = {
                            data: [
                                aiPrompt,     // prompt
                                qrUrl,        // qr_code_content
                                512,          // width
                                512           // height
                            ]
                        };
                    }

                    response = await fetch(endpoint, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(requestBody)
                    });

                    if (response.ok) {
                        workingEndpoint = endpoint;
                        // Working AI endpoint found
                        break;
                    } else {
                        // AI endpoint failed
                    }
                } catch (error) {
                    console.log(`❌ AI endpoint error: ${error.message}`);
                    continue;
                }
            }

            if (!response || !response.ok) {
                throw new Error(`All AI API endpoints failed. Using fallback QR generation.`);
            }

            const result = await response.json();
            // AI API response received

            let imageData;

            // Handle different API response formats
            if (workingEndpoint.includes('localhost:8081') || workingEndpoint.includes('localhost:3001')) {
                // Flask API format: { "success": true, "image": "data:image/png;base64,..." }
                if (!result.success || !result.image) {
                    throw new Error(result.error || 'Flask API returned no image');
                }
                imageData = result.image;
            } else {
                // Hugging Face format: { "data": ["data:image/png;base64,..."] }
                if (!result.data || !result.data[0]) {
                    throw new Error('Hugging Face API returned no image data');
                }
                imageData = result.data[0];
            }

            return {
                id: uniqueId,
                type: 'ai',
                name: objectName,
                aiPrompt: aiPrompt,
                url: qrUrl,
                createdAt: new Date().toISOString(),
                imageData: imageData,
                endpoint: workingEndpoint
            };

        } catch (error) {
            console.warn('AI QR generation failed, falling back to standard QR:', error.message);

            // Fallback to standard QR generation
            const imageData = await QRUtils.generateMemryBoxQR(uniqueId);

            return {
                id: uniqueId,
                type: 'ai-fallback',
                name: objectName,
                aiPrompt: aiPrompt,
                url: qrUrl,
                createdAt: new Date().toISOString(),
                imageData: imageData,
                fallbackReason: error.message
            };
        }
    }

    // Print Functions
    printQRCollection(type) {
        const sizeSelector = type === 'simple' ? 'simplePrintSize' : 'aiPrintSize';
        const selectedSize = document.getElementById(sizeSelector).value;

        const codesPerPage = {
            'small': 16,
            'medium': 12,
            'large': 6,
            'xlarge': 4
        };

        let qrCodesToPrint = [];

        // Get ALL current batch QR codes (no artificial limits)
        if (type === 'simple') {
            qrCodesToPrint = window.currentSimpleQRs || [];
        } else if (type === 'ai') {
            qrCodesToPrint = window.currentAIQRs || [];
        } else if (type === 'batch') {
            qrCodesToPrint = this.currentBatch || [];
        }

        if (qrCodesToPrint.length === 0) {
            console.log(`No ${type} QR codes available to print`);
            return;
        }

        this.setupMultiPagePrintLayout(qrCodesToPrint, selectedSize, type, codesPerPage[selectedSize]);

        // Auto-print without confirmation
        setTimeout(() => {
            window.print();
        }, 500);
    }

    setupMultiPagePrintLayout(qrCodes, selectedSize, type, codesPerPage) {
        const printLayout = document.getElementById('printLayout');
        printLayout.className = `multi-page-layout`;

        const totalCodes = qrCodes.length;
        const totalPages = Math.ceil(totalCodes / codesPerPage);

        console.log(`Setting up ${totalPages} page(s) for ${totalCodes} QR codes (${codesPerPage} per page)`);

        let html = '';

        // Create each page
        for (let pageNum = 0; pageNum < totalPages; pageNum++) {
            const startIndex = pageNum * codesPerPage;
            const endIndex = Math.min(startIndex + codesPerPage, totalCodes);
            const pageQRs = qrCodes.slice(startIndex, endIndex);

            // Add page break before each page (except the first)
            const pageBreakClass = pageNum > 0 ? ' page-break' : '';

            html += `
                <div class="print-page sticker-sheet ${selectedSize}${pageBreakClass}">
                    <div class="print-header">
                        <h1>🎯 MemryBox QR Code Sheet</h1>
                        <p>${pageQRs.length} ${type.toUpperCase()} QR codes | Page ${pageNum + 1} of ${totalPages} | Generated ${new Date().toLocaleDateString()}</p>
                    </div>
            `;

            // Add QR codes for this page
            pageQRs.forEach((qr, index) => {
                const imageUrl = qr.imageUrl || qr.imageData;
                html += `
                    <div class="sticker-item">
                        <img src="${imageUrl}" alt="QR Code" loading="eager">
                        <div class="title">${qr.name}</div>
                        <div class="url">${qr.url}</div>
                    </div>
                `;
            });

            html += `
                    <div class="print-footer">
                        MemryBox QR Collection | Page ${pageNum + 1}/${totalPages} | ${totalCodes} total codes | memrybox.app
                    </div>
                </div>
            `;
        }

        printLayout.innerHTML = html;
    }

    setupPrintLayout(qrCodes, selectedSize, type) {
        const printLayout = document.getElementById('printLayout');
        printLayout.className = `sticker-sheet ${selectedSize}`;

        let html = `
            <div class="print-header">
                <h1>🎯 MemryBox QR Code Sheet</h1>
                <p>${qrCodes.length} ${type.toUpperCase()} QR codes | Generated ${new Date().toLocaleDateString()}</p>
            </div>
        `;

        qrCodes.forEach((qr) => {
            const imageUrl = qr.imageUrl || qr.imageData;

            html += `
                <div class="sticker-item">
                    <img src="${imageUrl}" alt="QR Code" loading="eager">
                    <div class="title">${qr.name}</div>
                    <div class="url">${qr.url}</div>
                </div>
            `;
        });

        html += `
            <div class="print-footer">
                MemryBox QR Collection | ${qrCodes.length} codes | memrybox.app
            </div>
        `;

        printLayout.innerHTML = html;
    }

    // Random prompt templates for AI generation
    getRandomPrompt() {
        const prompts = [
            "A mystical forest with glowing mushrooms and fairy lights",
            "Cyberpunk cityscape with neon lights and flying cars",
            "Underwater palace with coral gardens and sea creatures",
            "Steampunk library with brass gears and floating books",
            "Space station orbiting a purple nebula with alien architecture",
            "Medieval castle on a floating island in the clouds",
            "Desert oasis with crystal formations and aurora lights",
            "Futuristic laboratory with holographic displays and robots"
        ];

        const randomPrompt = prompts[Math.floor(Math.random() * prompts.length)];
        document.getElementById('aiPrompt').value = randomPrompt;
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.qrApp = new QRGeneratorApp();
});

// Global functions for HTML onclick events
window.generateSimpleQR = () => window.qrApp.generateSimpleQR();
window.generateBatchQR = () => window.qrApp.generateBatchQR();
window.generateAIQR = () => window.qrApp.generateAIQR();
window.printQRCollection = (type) => window.qrApp.printQRCollection(type);
window.getRandomPrompt = () => window.qrApp.getRandomPrompt();