import type { QRCodeData } from '../types'

// MemryBox QR code format: memrybox://access/{blobId}
const MEMRYBOX_QR_PATTERN = /^memrybox:\/\/access\/([A-Za-z0-9_-]+)$/

export function parseQRCode(qrData: string): QRCodeData {
  const match = qrData.match(MEMRYBOX_QR_PATTERN)

  if (!match) {
    return {
      blobId: '',
      timestamp: '',
      isValid: false
    }
  }

  const [, blobId] = match

  return {
    blobId,
    timestamp: '', // No timestamp in new format
    isValid: true
  }
}

export function isMemryBoxQR(qrData: string): boolean {
  // Check for full MemryBox format
  if (MEMRYBOX_QR_PATTERN.test(qrData)) {
    return true;
  }

  // Check for new mymbx.co format (with or without www)
  if (/^https:\/\/(?:www\.)?mymbx\.co\/[A-Za-z0-9]{4,12}$/.test(qrData)) {
    return true;
  }

  // Check for legacy short URL format (m://{shortId}) - support base62 IDs and optional https:// prefix
  if (/^(?:https:\/\/)?m:\/\/[A-Za-z0-9]{4,12}$/.test(qrData)) {
    return true;
  }

  // Check for expanded MemryBox URLs (https://memrybox.app/memory/...)
  if (/^https:\/\/memrybox\.app\/memory\/.+/.test(qrData)) {
    return true;
  }

  return false;
}

export function generateQRId(blobId: string): string {
  return blobId // No timestamp needed in new format
}

// Function to expand short URLs to full MemryBox URLs with mapping data
export async function expandShortUrlWithMapping(shortUrl: string): Promise<{fullUrl: string, mapping: any} | null> {
  
  // Extract short ID from mymbx.co or legacy m:// format
  let match = shortUrl.match(/^https:\/\/(?:www\.)?mymbx\.co\/([A-Za-z0-9]{4,12})$/);

  // Fallback to legacy m:// format
  if (!match) {
    match = shortUrl.match(/^(?:https:\/\/)?m:\/\/([A-Za-z0-9]{4,12})$/);
  }

  if (!match) {
    console.error('❌ Invalid short URL format:', shortUrl);
    console.error('❌ Expected format: https://www.mymbx.co/XXXXXXX or m://XXXXXXX where X is alphanumeric');
    return null;
  }

  const shortId = match[1];

  try {
    let response;

    // Use configured API URL, fallback to production
    const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'https://api.memrybox.co/api';
    const expandUrl = `${apiBaseUrl}/expand-url/${shortId}`;

    try {
      response = await fetch(expandUrl, {
        signal: AbortSignal.timeout(3000)
      });

      if (response.ok) {
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          console.log(`✅ Expanded URL from API`);
        }
      }
    } catch (error) {
      console.log(`⚠️ API unavailable for URL expansion`);
    }

    // Fallback for local development only
    if ((!response || !response.ok) && !import.meta.env.VITE_API_BASE_URL) {
      const testPorts = [3001, 3000];

      for (const port of testPorts) {
        const localUrl = `http://localhost:${port}/api/expand-url/${shortId}`;

        try {
          response = await fetch(localUrl, {
            signal: AbortSignal.timeout(2000)
          });

          if (response.ok) {
            const contentType = response.headers.get('content-type');
            if (contentType && contentType.includes('application/json')) {
              console.log(`✅ Expanded URL from localhost:${port}`);
              break;
            }
          }
        } catch (error) {
          continue;
        }
      }
    }

    if (!response || !response.ok) {
      console.error(`❌ Failed to expand URL: ${expandUrl}`);
      return null;
    }

    const result = await response.json();

    if (result.success) {
      return { fullUrl: result.fullUrl, mapping: result.mapping };
    } else {
      return null;
    }

  } catch (error) {
    console.error(`❌ URL expansion request failed:`, error);
    return null;
  }
}

// Backward compatible function
export async function expandShortUrl(shortUrl: string): Promise<string | null> {
  const result = await expandShortUrlWithMapping(shortUrl);
  return result ? result.fullUrl : null;
}

// Helper function to check if a URL is a short URL
export function isShortUrl(qrData: string): boolean {
  // Check for new mymbx.co format (with or without www)
  if (/^https:\/\/(?:www\.)?mymbx\.co\/[A-Za-z0-9]{4,12}$/.test(qrData)) {
    return true;
  }

  // Handle legacy "m://abc123" and "https://m://abc123" formats (base62)
  return /^(?:https:\/\/)?m:\/\/[A-Za-z0-9]{4,12}$/.test(qrData);
}

export function extractQRId(qrData: string): string | null {
  const parsed = parseQRCode(qrData)
  if (!parsed.isValid) return null

  return generateQRId(parsed.blobId)
}

export function validateQRFormat(qrData: string): {
  isValid: boolean
  error?: string
  data?: QRCodeData
} {
  if (!qrData || typeof qrData !== 'string') {
    return {
      isValid: false,
      error: 'Invalid QR code data'
    }
  }

  if (!qrData.startsWith('memrybox://')) {
    return {
      isValid: false,
      error: 'Not a MemryBox QR code'
    }
  }

  const data = parseQRCode(qrData)

  if (!data.isValid) {
    return {
      isValid: false,
      error: 'Invalid MemryBox QR code format'
    }
  }

  // Validate blob ID format (base64url-like)
  if (!/^[A-Za-z0-9_-]+$/.test(data.blobId)) {
    return {
      isValid: false,
      error: 'Invalid blob ID format'
    }
  }

  // No timestamp validation needed in new format

  return {
    isValid: true,
    data
  }
}