// UI Utilities for Tab Management, Modals, and UI Interactions
class UIUtils {
    constructor() {
        this.currentPage = 1;
        this.itemsPerPage = 12;
    }

    // Tab Management
    switchTab(tabName) {
        // Hide all tab panes
        const panes = document.querySelectorAll('.tab-pane');
        panes.forEach(pane => pane.classList.remove('active'));

        // Remove active class from all tabs
        const tabs = document.querySelectorAll('.tab');
        tabs.forEach(tab => tab.classList.remove('active'));

        // Show selected pane and activate tab
        const selectedPane = document.getElementById(tabName);
        const selectedTab = document.querySelector(`[onclick="window.ui.switchTab('${tabName}')"]`);

        if (selectedPane) selectedPane.classList.add('active');
        if (selectedTab) selectedTab.classList.add('active');

        // Load tab content if needed
        if (tabName === 'history') {
            this.loadHistoryTab();
        } else if (tabName === 'stats') {
            this.loadStatsTab();
        }
    }

    // Modal Management
    showModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.add('show');
        }
    }

    closeModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.remove('show');
        }
    }

    // Loading State Management
    showLoading(container, message = 'Loading...') {
        if (typeof container === 'string') {
            container = document.getElementById(container);
        }
        if (container) {
            container.innerHTML = `<div class="loading">${message}</div>`;
        }
    }

    // Error State Management
    showError(container, message) {
        if (typeof container === 'string') {
            container = document.getElementById(container);
        }
        if (container) {
            container.innerHTML = `<div style="color: red; padding: 20px; text-align: center; background: #fff3cd; border-radius: 8px; border: 1px solid #ffeaa7;"><strong>⚠️ ${message}</strong></div>`;
        }
    }

    // Display QR Results
    displayQRResults(qrCodes, container) {
        if (typeof container === 'string') {
            container = document.getElementById(container);
        }

        let html = '<h3 style="margin-top: 30px;">✅ Generated Successfully!</h3>';
        html += '<div class="qr-grid">';

        qrCodes.forEach((qr, index) => {
            html += `
                <div class="qr-card">
                    <img src="${qr.imageData}" alt="QR Code" loading="lazy">
                    <h3>${qr.name}</h3>
                    <div class="qr-meta">
                        ${qr.type === 'ai' ? '🎨 AI' : qr.type === 'batch' ? '📄 Batch' : '📱 Simple'} |
                        ${new Date(qr.createdAt).toLocaleDateString()}
                    </div>
                    <div class="qr-actions">
                        <button class="btn btn-small btn-secondary" onclick="window.ui.viewDetails('${qr.id}')">
                            📝 Details
                        </button>
                        <button class="btn btn-small btn-secondary" onclick="window.ui.downloadQR('${qr.id}')">
                            💾 Download
                        </button>
                        <button class="btn btn-small btn-secondary" onclick="window.ui.copyURL('${qr.url}')">
                            🔗 Copy URL
                        </button>
                    </div>
                </div>
            `;
        });

        html += '</div>';
        container.innerHTML = html;
    }

    // Display Batch Results
    displayBatchResults(qrCodes, container) {
        if (typeof container === 'string') {
            container = document.getElementById(container);
        }

        const quantity = qrCodes.length;
        let html = `<h3 style="margin-top: 30px;">✅ Generated ${quantity} Different QR Codes!</h3>`;
        html += '<p style="color: #666; margin-bottom: 20px;">Each QR code has a unique ID and URL. Perfect for printing as stickers.</p>';
        html += '<div class="qr-grid" style="grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 15px;">';

        qrCodes.forEach((qr, index) => {
            html += `
                <div class="qr-card">
                    <img src="${qr.imageData}" alt="QR Code">
                    <h3>${qr.name}</h3>
                    <div class="qr-meta">
                        ${qr.type === 'batch' ? '📄' : '📱'} #${qr.batchNumber || index + 1} |
                        ${new Date(qr.createdAt).toLocaleDateString()}
                    </div>
                    <div class="qr-actions">
                        <button class="btn btn-small btn-secondary" onclick="window.ui.downloadQR('${qr.id}')">
                            💾 Download
                        </button>
                        <button class="btn btn-small btn-secondary" onclick="window.ui.copyURL('${qr.url}')">
                            🔗 Copy URL
                        </button>
                    </div>
                </div>
            `;
        });

        html += '</div>';
        container.innerHTML = html;
    }

    // History Management
    async loadHistoryTab() {
        const storage = new StorageUtils();
        const history = await storage.getQRHistory();

        this.displayHistory(history, 1);
        this.updatePagination(history.length);
    }

    displayHistory(qrHistory, page = 1) {
        const container = document.getElementById('historyContent');
        const startIndex = (page - 1) * this.itemsPerPage;
        const endIndex = startIndex + this.itemsPerPage;
        const pageItems = qrHistory.slice(startIndex, endIndex);

        if (pageItems.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <p>No QR codes generated yet.</p>
                    <p>Create your first QR code using the tabs above!</p>
                </div>
            `;
            return;
        }

        let html = '<div class="qr-grid">';
        pageItems.forEach((qr) => {
            const date = new Date(qr.createdAt).toLocaleDateString();
            html += `
                <div class="qr-card">
                    <img src="${qr.imageUrl || qr.imageData}" alt="QR Code">
                    <h3>${qr.name}</h3>
                    <div class="qr-meta">
                        ${qr.type === 'ai' || qr.type === 'ai-fallback' ? '🎨 AI' : qr.type === 'batch' ? '📄 Batch' : '📱 Simple'} | ${date}
                    </div>
                    <div class="qr-actions">
                        <button class="btn btn-small btn-secondary" onclick="window.ui.viewDetails('${qr.id}')">
                            📝 Details
                        </button>
                        <button class="btn btn-small btn-secondary" onclick="window.ui.downloadQR('${qr.id}')">
                            💾 Download
                        </button>
                        <button class="btn btn-small btn-secondary" onclick="window.ui.copyURL('${qr.url}')">
                            🔗 Copy URL
                        </button>
                        <button class="btn btn-small" style="background: #dc3545; color: white;" onclick="window.ui.deleteQR('${qr.id}')">
                            🗑️ Delete
                        </button>
                    </div>
                </div>
            `;
        });
        html += '</div>';

        container.innerHTML = html;
    }

    // Stats Management
    loadStatsTab() {
        const storage = new StorageUtils();
        const stats = storage.getStats();

        const container = document.getElementById('statsContent');
        container.innerHTML = `
            <div class="stats-grid">
                <div class="stat-card">
                    <div class="stat-value">${stats.total}</div>
                    <div class="stat-label">Total QR Codes</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${stats.simple}</div>
                    <div class="stat-label">Simple QR</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${stats.ai}</div>
                    <div class="stat-label">AI QR</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${stats.today}</div>
                    <div class="stat-label">Today</div>
                </div>
            </div>

            <div style="text-align: center; margin-top: 30px;">
                <button class="btn btn-secondary" onclick="window.ui.exportHistory()">
                    📥 Export History
                </button>
                <button class="btn btn-secondary" onclick="window.ui.clearAllHistory()" style="margin-left: 10px;">
                    🗑️ Clear All
                </button>
            </div>
        `;
    }

    // Pagination
    updatePagination(totalItems) {
        const totalPages = Math.ceil(totalItems / this.itemsPerPage);
        const container = document.getElementById('pagination');

        if (totalPages <= 1) {
            container.innerHTML = '';
            return;
        }

        let html = `
            <button class="page-btn" onclick="window.ui.changePage(${this.currentPage - 1})"
                    ${this.currentPage === 1 ? 'disabled' : ''}>
                ⏮️ Previous
            </button>
        `;

        // Show page numbers (limit to 5 pages around current)
        const start = Math.max(1, this.currentPage - 2);
        const end = Math.min(totalPages, this.currentPage + 2);

        for (let i = start; i <= end; i++) {
            html += `
                <button class="page-btn ${i === this.currentPage ? 'active' : ''}"
                        onclick="window.ui.changePage(${i})">
                    ${i}
                </button>
            `;
        }

        html += `
            <button class="page-btn" onclick="window.ui.changePage(${this.currentPage + 1})"
                    ${this.currentPage === totalPages ? 'disabled' : ''}>
                Next ⏭️
            </button>
        `;

        container.innerHTML = html;
    }

    changePage(page) {
        const storage = new StorageUtils();
        const history = storage.getQRHistory();
        const totalPages = Math.ceil(history.length / this.itemsPerPage);

        if (page < 1 || page > totalPages) return;

        this.currentPage = page;
        this.displayHistory(history, page);
        this.updatePagination(history.length);
    }

    // Action Methods
    viewDetails(qrId) {
        const storage = new StorageUtils();
        const qr = storage.getQRById(qrId);
        if (!qr) return;

        const modalBody = document.getElementById('detailsModalBody');
        modalBody.innerHTML = `
            <div style="text-align: center; margin-bottom: 20px;">
                <img src="${qr.imageUrl || qr.imageData}" alt="QR Code" style="max-width: 300px;">
            </div>
            <div class="form-group">
                <label>Name:</label>
                <input type="text" value="${qr.name}" readonly>
            </div>
            <div class="form-group">
                <label>Type:</label>
                <input type="text" value="${qr.type}" readonly>
            </div>
            <div class="form-group">
                <label>URL:</label>
                <input type="text" value="${qr.url}" readonly>
            </div>
            <div class="form-group">
                <label>Created:</label>
                <input type="text" value="${new Date(qr.createdAt).toLocaleString()}" readonly>
            </div>
            ${qr.description ? `
                <div class="form-group">
                    <label>Description:</label>
                    <textarea readonly>${qr.description}</textarea>
                </div>
            ` : ''}
            ${qr.aiPrompt ? `
                <div class="form-group">
                    <label>AI Prompt:</label>
                    <textarea readonly>${qr.aiPrompt}</textarea>
                </div>
            ` : ''}
        `;

        this.showModal('detailsModal');
    }

    downloadQR(qrId) {
        const storage = new StorageUtils();
        const qr = storage.getQRById(qrId);
        if (!qr) return;

        const link = document.createElement('a');
        link.download = `memrybox_qr_${qr.name}_${qr.id}.png`;
        link.href = qr.imageUrl || qr.imageData;
        link.click();
    }

    copyURL(url) {
        // Attempting URL copy operation

        // Try modern clipboard API first
        if (navigator.clipboard && navigator.clipboard.writeText) {
            // Using modern Clipboard API
            navigator.clipboard.writeText(url).then(() => {
                this.showCopyFeedback('✅ URL copied to clipboard!');
                // URL copy successful
            }).catch(err => {
                console.warn('Clipboard API failed, trying fallback:', err);
                this.fallbackCopyURL(url);
            });
        } else {
            // Fallback for older browsers or non-HTTPS contexts
            // Using fallback copy method
            this.fallbackCopyURL(url);
        }
    }

    fallbackCopyURL(url) {
        try {
            // Create temporary textarea element
            const textarea = document.createElement('textarea');
            textarea.value = url;
            textarea.style.position = 'fixed';
            textarea.style.left = '-999999px';
            textarea.style.top = '-999999px';
            document.body.appendChild(textarea);

            // Select and copy
            textarea.focus();
            textarea.select();

            const successful = document.execCommand('copy');
            document.body.removeChild(textarea);

            if (successful) {
                this.showCopyFeedback('✅ URL copied to clipboard!');
                // URL copy successful (fallback method)
            } else {
                this.showCopyFeedback('❌ Copy failed - please copy manually', url);
            }
        } catch (err) {
            console.error('All copy methods failed:', err);
            this.showCopyFeedback('❌ Copy not supported - please copy manually', url);
        }
    }

    showCopyFeedback(message, url = null) {
        // Create temporary feedback element
        const feedback = document.createElement('div');
        feedback.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #28a745;
            color: white;
            padding: 12px 20px;
            border-radius: 8px;
            font-size: 14px;
            font-weight: 500;
            z-index: 10000;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            max-width: 400px;
            word-break: break-all;
        `;

        if (message.includes('❌')) {
            feedback.style.background = '#dc3545';
            if (url) {
                feedback.innerHTML = `${message}<br><small style="font-size: 12px; opacity: 0.9;">${url}</small>`;
            } else {
                feedback.textContent = message;
            }
        } else {
            feedback.textContent = message;
        }

        document.body.appendChild(feedback);

        // Remove after 3 seconds
        setTimeout(() => {
            if (feedback.parentNode) {
                feedback.parentNode.removeChild(feedback);
            }
        }, 3000);
    }

    async deleteQR(qrId) {
        if (confirm('Are you sure you want to delete this QR code from history?')) {
            const storage = new StorageUtils();
            await storage.removeQRFromHistory(qrId);
            await this.loadHistoryTab(); // Refresh display
        }
    }

    async exportHistory() {
        const storage = new StorageUtils();
        await storage.exportHistory();
    }

    async clearAllHistory() {
        if (confirm('Are you sure you want to clear all QR code history? This cannot be undone.')) {
            const storage = new StorageUtils();
            await storage.clearHistory();
            await this.loadHistoryTab(); // Refresh display
            await this.loadStatsTab(); // Refresh stats
        }
    }
}

window.UIUtils = UIUtils;