// Centralized URL Service for QR Code Generation
// Supports multiple environments: localhost, Vercel, custom domain
class URLService {
    constructor() {
        this.environment = this.detectEnvironment();
        this.baseUrls = {
            localhost: 'http://localhost:3001',
            vercel: 'https://memrybox.vercel.app',
            custom: 'https://memrybox.app',
            production: 'https://memrybox.app'
        };

        // URL format versions for future migration
        this.urlFormats = {
            v1: {
                // Short mymbx.co format for QR codes (always use this for QR generation)
                qr: (shortId) => `https://www.mymbx.co/${shortId}`,
                // Web redirect URL (changes based on environment)
                web: (shortId) => `${this.getBaseUrl()}/r/${shortId}`,
                // Full app URL
                app: (qrId) => `memrybox://access/${qrId}`
            },
            v2: {
                // Future format examples
                qr: (shortId) => `mem://${shortId}`,
                web: (shortId) => `${this.getBaseUrl()}/memory/${shortId}`,
                app: (qrId) => `memrybox://memory/${qrId}`
            }
        };

        this.currentVersion = 'v1';
    }

    detectEnvironment() {
        const hostname = window.location.hostname;
        if (hostname === 'localhost' || hostname === '127.0.0.1') {
            return 'localhost';
        } else if (hostname.includes('vercel.app')) {
            return 'vercel';
        } else {
            return 'custom';
        }
    }

    getBaseUrl() {
        return this.baseUrls[this.environment];
    }

    // Generate a new QR code URL with proper mapping
    async generateQRUrl(objectName, metadata = {}) {
        try {
            // Step 1: Get a unique short ID from server
            const shortId = await this.fetchShortId();

            // Step 2: Generate a long unique ID for internal tracking
            const longId = this.generateLongId(objectName, metadata);

            // Step 3: Create URL mapping on server
            const mapping = await this.createUrlMapping(shortId, longId, objectName, metadata);

            // Step 4: Return standardized URL data
            return {
                // Always use short m:// format for QR codes
                qrUrl: this.urlFormats[this.currentVersion].qr(shortId),
                shortId: shortId,
                longId: longId,
                webUrl: this.urlFormats[this.currentVersion].web(shortId),
                appUrl: this.urlFormats[this.currentVersion].app(longId),
                version: this.currentVersion,
                environment: this.environment,
                mapping: mapping
            };
        } catch (error) {
            console.error('Failed to generate QR URL:', error);
            // Fallback to local generation if server is unavailable
            return this.generateFallbackUrl(objectName, metadata);
        }
    }

    // Fetch short ID from server
    async fetchShortId() {
        const response = await fetch(`${this.getBaseUrl()}/api/short-id`);
        if (!response.ok) {
            throw new Error(`Failed to fetch short ID: ${response.status}`);
        }
        const data = await response.json();
        return data.shortId;
    }

    // Generate long unique ID for internal tracking
    generateLongId(objectName, metadata = {}) {
        const timestamp = Date.now();
        const randomId = Math.random().toString(36).substring(2, 11);
        const prefix = metadata.type || 'obj';
        const suffix = metadata.aiGenerated ? '_ai' : '';
        return `${prefix}_${timestamp}_${randomId}${suffix}`;
    }

    // Create URL mapping on server
    async createUrlMapping(shortId, longId, objectName, metadata = {}) {
        const response = await fetch(`${this.getBaseUrl()}/api/create-url-mapping`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                shortId: shortId,
                qrId: longId,
                objectName: objectName,
                metadata: {
                    ...metadata,
                    version: this.currentVersion,
                    environment: this.environment,
                    createdAt: new Date().toISOString()
                }
            })
        });

        if (!response.ok) {
            throw new Error(`Failed to create URL mapping: ${response.status}`);
        }

        const data = await response.json();
        return data.mapping;
    }

    // Fallback URL generation if server is unavailable
    generateFallbackUrl(objectName, metadata = {}) {
        const timestamp = Date.now();
        const fallbackId = (timestamp % 10000).toString();
        console.warn('Using fallback URL generation:', fallbackId);

        return {
            qrUrl: this.urlFormats[this.currentVersion].qr(fallbackId),
            shortId: fallbackId,
            longId: this.generateLongId(objectName, metadata),
            webUrl: this.urlFormats[this.currentVersion].web(fallbackId),
            appUrl: this.urlFormats[this.currentVersion].app(fallbackId),
            version: this.currentVersion,
            environment: this.environment,
            isFallback: true
        };
    }

    // Expand short URL to full URL
    async expandUrl(shortId) {
        try {
            const response = await fetch(`${this.getBaseUrl()}/api/expand-url/${shortId}`);
            if (!response.ok) {
                throw new Error(`Failed to expand URL: ${response.status}`);
            }
            const data = await response.json();
            return data;
        } catch (error) {
            console.error('Failed to expand URL:', error);
            return null;
        }
    }

    // Check if URL needs migration (for future use)
    needsMigration(urlData) {
        return urlData.version !== this.currentVersion;
    }

    // Migrate URL to new format (for future use)
    migrateUrl(urlData) {
        // Migrating URL to current version
        // Implementation for future migrations
        return {
            ...urlData,
            version: this.currentVersion,
            migrated: true,
            migratedFrom: urlData.version,
            migratedAt: new Date().toISOString()
        };
    }

    // Get redirect URL for QR code scanning
    getRedirectUrl(shortId) {
        // This URL should handle the redirect logic based on device/context
        return `${this.getBaseUrl()}/r/${shortId}`;
    }

    // Validate short ID format
    isValidShortId(shortId) {
        return /^[A-Za-z0-9]{4,12}$/.test(shortId);
    }

    // Parse mymbx.co URL to extract short ID
    parseQRUrl(qrUrl) {
        // Support new mymbx.co format (with or without www)
        let match = qrUrl.match(/^https:\/\/(?:www\.)?mymbx\.co\/([A-Za-z0-9]+)$/);
        if (match) {
            return {
                shortId: match[1],
                isValid: true,
                format: 'mymbx.co'
            };
        }

        // Legacy support for m:// format
        match = qrUrl.match(/^m:\/\/([A-Za-z0-9]+)$/);
        if (match) {
            return {
                shortId: match[1],
                isValid: true,
                format: 'm://'
            };
        }

        return {
            shortId: null,
            isValid: false,
            format: 'unknown'
        };
    }
}

// Export for use in other scripts
window.URLService = URLService;