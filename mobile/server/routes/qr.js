const express = require('express');
const QRCode = require('qrcode');
const router = express.Router();

// Generate QR code as base64 data URL
router.post('/generate', async (req, res) => {
    try {
        const { text, options = {} } = req.body;

        if (!text) {
            return res.status(400).json({ error: 'Text parameter is required' });
        }

        // Default options for QR generation
        const qrOptions = {
            width: options.width || 300,
            margin: options.margin || 2,
            color: {
                dark: options.darkColor || '#000000',
                light: options.lightColor || '#FFFFFF'
            },
            errorCorrectionLevel: options.errorLevel || 'M'
        };

        // Generate QR code as data URL
        const qrDataURL = await QRCode.toDataURL(text, qrOptions);

        res.json({
            success: true,
            qrCode: qrDataURL,
            text: text,
            options: qrOptions
        });

    } catch (error) {
        console.error('QR generation error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to generate QR code',
            details: error.message
        });
    }
});

// Generate QR code as PNG buffer for download
router.post('/generate-png', async (req, res) => {
    try {
        const { text, options = {} } = req.body;

        if (!text) {
            return res.status(400).json({ error: 'Text parameter is required' });
        }

        const qrOptions = {
            width: options.width || 300,
            margin: options.margin || 2,
            color: {
                dark: options.darkColor || '#000000',
                light: options.lightColor || '#FFFFFF'
            },
            errorCorrectionLevel: options.errorLevel || 'M'
        };

        // Generate QR code as PNG buffer
        const pngBuffer = await QRCode.toBuffer(text, {
            ...qrOptions,
            type: 'png'
        });

        res.set({
            'Content-Type': 'image/png',
            'Content-Disposition': `attachment; filename="qr-${Date.now()}.png"`
        });

        res.send(pngBuffer);

    } catch (error) {
        console.error('QR PNG generation error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to generate QR code PNG',
            details: error.message
        });
    }
});

module.exports = router;