// Storage Utilities for QR Code History Management (Server-Backed)
class StorageUtils {
    constructor() {
        this.QR_STORAGE_KEY = 'memrybox_qr_history';
        this.SERVER_URL = window.location.origin;
    }

    // Hybrid approach: Try server first, fallback to localStorage
    async getQRHistory() {
        try {
            // Try to get from server first
            const response = await fetch(`${this.SERVER_URL}/api/qr-history`);
            if (response.ok) {
                const data = await response.json();
                if (data.success) {
                    return data.history;
                }
            }
        } catch (error) {
            console.warn('Server unavailable, using localStorage:', error.message);
        }

        // Fallback to localStorage
        try {
            const stored = localStorage.getItem(this.QR_STORAGE_KEY);
            return stored ? JSON.parse(stored) : [];
        } catch (error) {
            console.error('Error loading QR history:', error);
            return [];
        }
    }

    // Save to both server and localStorage
    async saveQRHistory(history) {
        // Save to localStorage immediately (for offline access)
        try {
            localStorage.setItem(this.QR_STORAGE_KEY, JSON.stringify(history));
        } catch (error) {
            console.warn('Error saving to localStorage:', error);
        }

        // Sync to server (optional - don't block if it fails)
        try {
            // Note: This would need individual POST calls for each QR
            // For now, we'll handle this in addQRToHistory
        } catch (error) {
            console.warn('Error syncing to server:', error);
        }
    }

    // Add QR to history (server + localStorage)
    async addQRToHistory(qrData) {
        // Extract only the data we want to store (no images)
        const qrEntry = {
            id: qrData.id,
            url: qrData.url,
            name: qrData.name,
            type: qrData.type,
            createdAt: qrData.createdAt || new Date().toISOString(),
            metadata: {
                aiPrompt: qrData.aiPrompt,
                description: qrData.description,
                endpoint: qrData.endpoint,
                fallbackReason: qrData.fallbackReason
            }
        };

        // Save to server
        try {
            const response = await fetch(`${this.SERVER_URL}/api/qr-history`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(qrEntry)
            });

            if (!response.ok) {
                throw new Error(`Server responded with ${response.status}`);
            }
        } catch (error) {
            console.warn('Failed to save to server, storing locally only:', error.message);
        }

        // Also save to localStorage (include full qrData with images for immediate use)
        const history = await this.getQRHistory();
        history.unshift(qrData);

        // Limit localStorage history to 100 items (to save space)
        if (history.length > 100) {
            history.splice(100);
        }

        try {
            localStorage.setItem(this.QR_STORAGE_KEY, JSON.stringify(history));
        } catch (error) {
            console.error('Error saving QR history to localStorage:', error);
        }
    }

    async removeQRFromHistory(qrId) {
        // Remove from server
        try {
            const response = await fetch(`${this.SERVER_URL}/api/qr-history/${qrId}`, {
                method: 'DELETE'
            });
            if (!response.ok) {
                throw new Error(`Server responded with ${response.status}`);
            }
        } catch (error) {
            console.warn('Failed to remove from server:', error.message);
        }

        // Remove from localStorage
        const history = await this.getQRHistory();
        const filtered = history.filter(qr => qr.id !== qrId);
        await this.saveQRHistory(filtered);
    }

    async clearHistory() {
        // Clear from server
        try {
            const response = await fetch(`${this.SERVER_URL}/api/qr-history`, {
                method: 'DELETE'
            });
            if (!response.ok) {
                throw new Error(`Server responded with ${response.status}`);
            }
        } catch (error) {
            console.warn('Failed to clear server history:', error.message);
        }

        // Clear localStorage
        try {
            localStorage.removeItem(this.QR_STORAGE_KEY);
        } catch (error) {
            console.error('Error clearing localStorage:', error);
        }
    }

    async getQRById(qrId) {
        const history = await this.getQRHistory();
        return history.find(qr => qr.id === qrId);
    }

    async updateQR(qrId, updates) {
        const history = await this.getQRHistory();
        const index = history.findIndex(qr => qr.id === qrId);
        if (index !== -1) {
            history[index] = { ...history[index], ...updates };
            await this.saveQRHistory(history);
        }
    }

    async getStats() {
        // Try to get stats from server first
        try {
            const response = await fetch(`${this.SERVER_URL}/api/qr-history-stats`);
            if (response.ok) {
                const data = await response.json();
                if (data.success) {
                    return data.stats;
                }
            }
        } catch (error) {
            console.warn('Server stats unavailable, calculating from localStorage:', error.message);
        }

        // Fallback to calculating from localStorage
        const history = await this.getQRHistory();
        const total = history.length;
        const byType = history.reduce((acc, qr) => {
            acc[qr.type] = (acc[qr.type] || 0) + 1;
            return acc;
        }, {});

        const today = new Date().toDateString();
        const todayCount = history.filter(qr =>
            new Date(qr.createdAt).toDateString() === today
        ).length;

        return {
            total,
            simple: byType.simple || 0,
            ai: (byType.ai || 0) + (byType['ai-fallback'] || 0),
            batch: byType.batch || 0,
            today: todayCount
        };
    }

    exportHistory() {
        const history = this.getQRHistory();
        const blob = new Blob([JSON.stringify(history, null, 2)], {
            type: 'application/json'
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `memrybox_qr_history_${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    importHistory(jsonData) {
        try {
            const importedHistory = JSON.parse(jsonData);
            if (Array.isArray(importedHistory)) {
                const currentHistory = this.getQRHistory();
                const mergedHistory = [...importedHistory, ...currentHistory];
                this.saveQRHistory(mergedHistory);
                return true;
            }
        } catch (error) {
            console.error('Error importing history:', error);
        }
        return false;
    }
}

window.StorageUtils = StorageUtils;