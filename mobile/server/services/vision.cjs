const { ImageAnnotatorClient } = require('@google-cloud/vision');

// Creates a Vision API client
// Supports both GOOGLE_APPLICATION_CREDENTIALS (file) and GOOGLE_APPLICATION_CREDENTIALS_JSON (env var)
const getClientOptions = () => {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) {
    return { credentials: JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) };
  }
  return {}; // Uses GOOGLE_APPLICATION_CREDENTIALS file path
};

const client = new ImageAnnotatorClient(getClientOptions());

/**
 * Analyzes an image using Google Cloud Vision API with multiple detection types
 * @param {string} imageData - Base64 encoded image string
 * @returns {Promise<object>} - Analysis results with labels, objects, landmarks, and text
 */
async function analyzeImage(imageData) {
  try {
    // Prepare the image request with multiple detection types
    const request = {
      image: {
        content: imageData,
      },
      features: [
        { type: 'LABEL_DETECTION', maxResults: 10 },
        { type: 'OBJECT_LOCALIZATION', maxResults: 10 },
        { type: 'LANDMARK_DETECTION', maxResults: 5 },
        { type: 'TEXT_DETECTION' }, // For any text that might be relevant
      ],
    };

    console.log('📸 Sending image to Google Cloud Vision API...');
    const [result] = await client.annotateImage(request);

    // Process and structure the results
    const analysis = {
      labels: result.labelAnnotations?.map(label => ({
        description: label.description,
        confidence: label.score,
      })) || [],
      objects: result.localizedObjectAnnotations?.map(obj => ({
        name: obj.name,
        confidence: obj.score,
        boundingBox: obj.boundingPoly,
      })) || [],
      landmarks: result.landmarkAnnotations?.map(landmark => ({
        name: landmark.description,
        confidence: landmark.score,
        location: landmark.locations?.[0]?.latLng,
      })) || [],
      text: result.textAnnotations?.[0]?.description || '',
    };

    console.log('✅ Vision API analysis complete:', {
      labelCount: analysis.labels.length,
      objectCount: analysis.objects.length,
      landmarkCount: analysis.landmarks.length,
      hasText: !!analysis.text
    });

    return analysis;

  } catch (error) {
    console.error('❌ ERROR analyzing image with Google Vision:', error);
    throw new Error(`Failed to analyze image with Vision API: ${error.message}`);
  }
}

module.exports = {
  analyzeImage,
};
