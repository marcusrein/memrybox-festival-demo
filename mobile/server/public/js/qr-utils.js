// QR Code Utilities - Local Generation using server endpoint
class QRUtils {
    static async generateQR(text, options = {}) {
        try {
            const response = await fetch('/api/qr/generate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    text: text,
                    options: options
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const result = await response.json();

            if (!result.success) {
                throw new Error(result.error || 'Failed to generate QR code');
            }

            return result.qrCode; // Returns base64 data URL
        } catch (error) {
            console.error('QR generation error:', error);
            throw error;
        }
    }

    static generateRandomId() {
        return Math.random().toString(36).substring(2, 11);
    }

    static generateUniqueId(prefix = 'obj', includeAI = false) {
        const timestamp = Date.now();
        const randomId = this.generateRandomId();
        const suffix = includeAI ? '_ai' : '';
        return `${prefix}_${timestamp}_${randomId}${suffix}_${Date.now()}`;
    }

    // REMOVED: createMemryBoxURL - Use server API /api/short-id and /api/create-url-mapping instead
    // This forces all QR generation to use proper short URLs via server

    static async generateMemryBoxQR(qrUrl, options = {}) {
        // qrUrl should already be a short URL like m://abc1234 from server API
        return await this.generateQR(qrUrl, options);
    }
}

window.QRUtils = QRUtils;