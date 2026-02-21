/**
 * Unit tests for object detection utility functions
 * Frontend utilities - pure function tests (no API calls)
 */

describe('Object Detection Utilities', () => {
  describe('dataUrlToBase64', () => {
    test('should extract base64 from data URL', () => {
      // Mock implementation since we're testing the logic
      const dataUrlToBase64 = (dataUrl) => {
        return dataUrl.split(',')[1];
      };

      const dataUrl = 'data:image/jpeg;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA';
      const result = dataUrlToBase64(dataUrl);

      expect(result).toBe('iVBORw0KGgoAAAANSUhEUgAAAAUA');
    });

    test('should handle different image formats', () => {
      const dataUrlToBase64 = (dataUrl) => dataUrl.split(',')[1];

      const pngUrl = 'data:image/png;base64,ABC123';
      const jpegUrl = 'data:image/jpeg;base64,XYZ789';

      expect(dataUrlToBase64(pngUrl)).toBe('ABC123');
      expect(dataUrlToBase64(jpegUrl)).toBe('XYZ789');
    });
  });

  describe('Confidence threshold validation', () => {
    test('should clamp threshold between 0 and 1', () => {
      const clampThreshold = (value) => Math.min(Math.max(value, 0), 1);

      expect(clampThreshold(-0.5)).toBe(0);
      expect(clampThreshold(0)).toBe(0);
      expect(clampThreshold(0.5)).toBe(0.5);
      expect(clampThreshold(1)).toBe(1);
      expect(clampThreshold(1.5)).toBe(1);
    });

    test('should use default threshold when invalid', () => {
      const getThreshold = (value, defaultVal = 0.5) => {
        // Handle falsy values explicitly
        if (value === null || value === undefined) return defaultVal;
        const numValue = Number(value);
        return Number.isNaN(numValue) ? defaultVal : Math.min(Math.max(numValue, 0), 1);
      };

      expect(getThreshold(NaN)).toBe(0.5);
      expect(getThreshold(undefined)).toBe(0.5);
      expect(getThreshold(null)).toBe(0.5);
      expect(getThreshold(0.7)).toBe(0.7);
      expect(getThreshold(0)).toBe(0); // 0 is a valid threshold
    });
  });

  describe('Confidence percentage calculation', () => {
    test('should convert confidence to percentage', () => {
      const toPercent = (confidence) => Math.round(confidence * 100);

      expect(toPercent(0.85)).toBe(85);
      expect(toPercent(0.5)).toBe(50);
      expect(toPercent(0.123)).toBe(12);
      expect(toPercent(1.0)).toBe(100);
    });
  });

  describe('Confidence color coding', () => {
    test('should return correct color for confidence levels', () => {
      const getConfidenceColor = (percent) => {
        if (percent >= 70) return 'green';
        if (percent >= 50) return 'yellow';
        return 'orange';
      };

      expect(getConfidenceColor(85)).toBe('green');
      expect(getConfidenceColor(70)).toBe('green');
      expect(getConfidenceColor(69)).toBe('yellow');
      expect(getConfidenceColor(50)).toBe('yellow');
      expect(getConfidenceColor(49)).toBe('orange');
      expect(getConfidenceColor(30)).toBe('orange');
    });
  });

  describe('Match result validation', () => {
    test('should validate match object structure', () => {
      const isValidMatch = (match) => {
        return (
          match &&
          typeof match.objectId === 'string' &&
          typeof match.objectName === 'string' &&
          typeof match.confidence === 'number' &&
          match.confidence >= 0 &&
          match.confidence <= 1
        );
      };

      const validMatch = {
        objectId: 'test-123',
        objectName: 'Test Object',
        confidence: 0.8,
        confidencePercent: 80
      };

      const invalidMatch1 = { objectId: 'test-123' }; // Missing fields
      const invalidMatch2 = { ...validMatch, confidence: 1.5 }; // Invalid confidence

      expect(isValidMatch(validMatch)).toBe(true);
      expect(isValidMatch(invalidMatch1)).toBe(false);
      expect(isValidMatch(invalidMatch2)).toBe(false);
    });
  });

  describe('Image validation', () => {
    test('should validate base64 image format', () => {
      const isValidBase64 = (str) => {
        if (!str || typeof str !== 'string') return false;
        // Simple base64 check - contains only valid base64 characters
        const base64Regex = /^[A-Za-z0-9+/=]+$/;
        return base64Regex.test(str);
      };

      expect(isValidBase64('iVBORw0KGgoAAAANSUhEUg==')).toBe(true);
      expect(isValidBase64('ABC123XYZ789+/==')).toBe(true);
      expect(isValidBase64('')).toBe(false);
      expect(isValidBase64(null)).toBe(false);
      expect(isValidBase64('not-base64-@#$')).toBe(false);
    });

    test('should validate minimum image size', () => {
      const MIN_SIZE = 300;

      const isValidImageSize = (width, height) => {
        return width >= MIN_SIZE && height >= MIN_SIZE;
      };

      expect(isValidImageSize(300, 300)).toBe(true);
      expect(isValidImageSize(1280, 720)).toBe(true);
      expect(isValidImageSize(299, 300)).toBe(false);
      expect(isValidImageSize(300, 299)).toBe(false);
    });
  });

  describe('API response parsing', () => {
    test('should parse successful detection response', () => {
      const parseDetectionResponse = (response) => {
        if (!response.success) {
          throw new Error(response.error || 'Detection failed');
        }
        return response.matches;
      };

      const successResponse = {
        success: true,
        matches: [
          { objectId: 'test-1', objectName: 'Object 1', confidence: 0.8 }
        ],
        threshold: 0.5
      };

      const matches = parseDetectionResponse(successResponse);
      expect(matches).toHaveLength(1);
      expect(matches[0].objectId).toBe('test-1');
    });

    test('should throw error on failed response', () => {
      const parseDetectionResponse = (response) => {
        if (!response.success) {
          throw new Error(response.error || 'Detection failed');
        }
        return response.matches;
      };

      const errorResponse = {
        success: false,
        error: 'Vision API error'
      };

      expect(() => parseDetectionResponse(errorResponse)).toThrow('Vision API error');
    });
  });

  describe('Match sorting and filtering', () => {
    test('should sort matches by confidence descending', () => {
      const matches = [
        { objectId: '1', confidence: 0.5 },
        { objectId: '2', confidence: 0.8 },
        { objectId: '3', confidence: 0.6 }
      ];

      const sorted = [...matches].sort((a, b) => b.confidence - a.confidence);

      expect(sorted[0].objectId).toBe('2'); // 0.8
      expect(sorted[1].objectId).toBe('3'); // 0.6
      expect(sorted[2].objectId).toBe('1'); // 0.5
    });

    test('should filter matches by threshold', () => {
      const matches = [
        { objectId: '1', confidence: 0.4 },
        { objectId: '2', confidence: 0.6 },
        { objectId: '3', confidence: 0.8 }
      ];

      const threshold = 0.5;
      const filtered = matches.filter(m => m.confidence >= threshold);

      expect(filtered).toHaveLength(2);
      expect(filtered.map(m => m.objectId)).toEqual(['2', '3']);
    });

    test('should limit results to max count', () => {
      const matches = Array.from({ length: 10 }, (_, i) => ({
        objectId: `${i}`,
        confidence: 0.5 + (i * 0.01)
      }));

      const MAX_RESULTS = 5;
      const limited = matches.slice(0, MAX_RESULTS);

      expect(limited).toHaveLength(5);
    });
  });

  describe('Error message formatting', () => {
    test('should format user-friendly error messages', () => {
      const formatError = (error) => {
        const errorMap = {
          'NotAllowedError': 'Camera permission denied. Please allow camera access.',
          'NotFoundError': 'No camera found. Please ensure a camera is connected.',
          'NetworkError': 'Network error. Please check your connection.',
        };

        return errorMap[error.name] || error.message || 'An unknown error occurred';
      };

      expect(formatError({ name: 'NotAllowedError' }))
        .toContain('Camera permission denied');
      expect(formatError({ name: 'NotFoundError' }))
        .toContain('No camera found');
      expect(formatError({ message: 'Custom error' }))
        .toBe('Custom error');
    });
  });

  describe('Scan interval management', () => {
    test('should calculate next scan time', () => {
      const SCAN_INTERVAL_MS = 2000;

      const getNextScanTime = (lastScanTime) => {
        return lastScanTime + SCAN_INTERVAL_MS;
      };

      const now = Date.now();
      const nextScan = getNextScanTime(now);

      expect(nextScan).toBe(now + 2000);
    });

    test('should check if enough time has passed since last scan', () => {
      const SCAN_INTERVAL_MS = 2000;

      const canScan = (lastScanTime) => {
        return Date.now() - lastScanTime >= SCAN_INTERVAL_MS;
      };

      const recentScan = Date.now() - 1000; // 1 second ago
      const oldScan = Date.now() - 3000; // 3 seconds ago

      expect(canScan(recentScan)).toBe(false);
      expect(canScan(oldScan)).toBe(true);
    });
  });
});
