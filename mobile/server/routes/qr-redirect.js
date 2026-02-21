import express from 'express';
const router = express.Router();

/**
 * QR Code Redirect Handler for mymbx.co domain
 *
 * This handles short URLs from QR codes:
 * - If user is authenticated: Show content directly
 * - If user is not authenticated: Redirect to main app with login
 */

// Handle QR code short URLs: mymbx.co/abc123
router.get('/:shortId', async (req, res) => {
  try {
    const { shortId } = req.params;
    const mainDomain = process.env.MAIN_DOMAIN || 'https://memrybox.co';

    // Check if this is a valid short ID
    // TODO: Add database lookup for short ID -> full memory ID mapping

    // For now, check if user has authentication token
    const authToken = req.headers.authorization || req.cookies?.auth_token;

    if (authToken) {
      // User is authenticated - redirect to main app with direct access
      const redirectUrl = `${mainDomain}/memory/${shortId}`;
      res.redirect(302, redirectUrl);
    } else {
      // User not authenticated - redirect to login with return URL
      const returnUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
      const loginUrl = `${mainDomain}/login?redirect=${encodeURIComponent(returnUrl)}`;
      res.redirect(302, loginUrl);
    }

  } catch (error) {
    console.error('QR redirect error:', error);

    // Fallback - redirect to main domain
    const mainDomain = process.env.MAIN_DOMAIN || 'https://memrybox.co';
    res.redirect(302, mainDomain);
  }
});

// Health check for mymbx.co
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'qr-redirect',
    domain: req.get('host'),
    timestamp: new Date().toISOString()
  });
});

// Root redirect - if someone goes to mymbx.co directly
router.get('/', (req, res) => {
  const mainDomain = process.env.MAIN_DOMAIN || 'https://memrybox.co';
  res.redirect(301, mainDomain);
});

export default router;