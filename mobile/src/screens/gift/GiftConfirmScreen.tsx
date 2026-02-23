import { useState, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Gift, Loader2, CheckCircle, AlertCircle, Camera } from 'lucide-react';
import { api } from '../../services/api';
import { giftApi } from '../../services/giftApi';
import type { CapturedPhoto } from '../../types';
import '../../styles/gift-tokens.css';

// Generate unique object ID for Vision API
function generateObjectId(): string {
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).substring(2, 8);
  return `gift_${timestamp}_${randomPart}`;
}

export function GiftConfirmScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  
  const { 
    name, 
    recipientName, 
    recipientEmail, 
    paymentSessionId,
    photos = []
  } = location.state || {} as {
    name: string;
    recipientName?: string;
    recipientEmail?: string;
    paymentSessionId: string;
    photos: CapturedPhoto[];
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string>('');

  // Convert photos to base64 for API
  const preparedPhotos = useMemo(() => {
    return photos.map(photo => {
      // Use cleaned preview if available (background removed), otherwise original
      const dataUrl = photo.cleanedPreview || photo.preview;
      // Strip data URL prefix to get raw base64
      return dataUrl.split(',')[1];
    });
  }, [photos]);

  const handleSubmit = async () => {
    if (photos.length < 5) {
      setError('Please capture all 5 photos');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      // Step 1: Register object with Vision API
      setProgress('Registering your gift with object recognition...');
      
      const objectId = generateObjectId();
      
      const registerResponse = await api.registerObjectTrigger({
        objectId,
        objectName: name,
        description: `Gift for ${recipientName || 'someone special'}`,
        referenceImages: preparedPhotos,
        category: 'gift-v1',
        visibilityMode: 'social' // Gift boxes are shareable
      });

      if (!registerResponse.success) {
        throw new Error(registerResponse.error || 'Failed to register object');
      }

      // Step 2: Create the gift box linked to the object
      setProgress('Creating your gift box...');
      
      const createResponse = await giftApi.createBox({
        name,
        recipientName: recipientName || undefined,
        recipientEmail: recipientEmail || undefined,
        objectId, // Link to Vision API object
        paymentSessionId, // For verification
      });

      if (!createResponse.success || !createResponse.data) {
        throw new Error(createResponse.error || 'Failed to create gift box');
      }

      // Step 3: Mark payment as used
      setProgress('Finalizing...');
      await api.markPaymentUsed();

      // Clear pending gift from session storage
      sessionStorage.removeItem('pendingGift');

      // Success! Navigate to invite screen
      navigate(`/box/${createResponse.data.box.id}/invite`, {
        state: {
          inviteUrl: createResponse.data.inviteUrl,
          boxName: createResponse.data.box.name,
          isNewBox: true
        },
        replace: true
      });

    } catch (err) {
      console.error('Gift creation error:', err);
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setIsSubmitting(false);
      setProgress('');
    }
  };

  const handleRetakePhotos = () => {
    navigate('/photos', {
      state: {
        name,
        recipientName,
        recipientEmail,
        paymentSessionId,
        initialPhotos: photos
      }
    });
  };

  // Redirect if missing required data
  if (!name || photos.length === 0) {
    return (
      <div className="gift-app">
        <div className="min-h-screen flex flex-col items-center justify-center px-6">
          <p className="text-center mb-4" style={{ color: 'var(--gift-text-secondary)' }}>
            Missing gift information. Please start over.
          </p>
          <button
            onClick={() => navigate('/create')}
            className="gift-btn gift-btn-primary"
          >
            Start Over
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="gift-app">
      <div className="min-h-screen flex flex-col">
        {/* Header */}
        <header className="flex items-center gap-4 px-4 py-4">
          <button 
            onClick={handleRetakePhotos}
            className="p-2 rounded-full hover:bg-gray-100"
            disabled={isSubmitting}
          >
            <ArrowLeft size={24} style={{ color: 'var(--gift-text)' }} />
          </button>
          <h1 className="gift-heading text-xl">Review & Create</h1>
        </header>

        <main className="flex-1 px-6 py-4 overflow-y-auto">
          <div className="max-w-md mx-auto">
            {/* Gift Summary Card */}
            <div 
              className="p-4 rounded-xl mb-6"
              style={{ backgroundColor: 'var(--gift-bg-secondary)' }}
            >
              <div className="flex items-center gap-3 mb-3">
                <div 
                  className="w-12 h-12 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: 'var(--gift-accent-light)' }}
                >
                  <Gift size={24} style={{ color: 'var(--gift-accent)' }} />
                </div>
                <div>
                  <h3 className="font-semibold" style={{ color: 'var(--gift-text)' }}>
                    {name}
                  </h3>
                  {recipientName && (
                    <p className="text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
                      For {recipientName}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Photo Grid */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-medium" style={{ color: 'var(--gift-text)' }}>
                  Reference Photos ({photos.length}/5)
                </h3>
                <button
                  onClick={handleRetakePhotos}
                  disabled={isSubmitting}
                  className="text-sm flex items-center gap-1 disabled:opacity-50"
                  style={{ color: 'var(--gift-accent)' }}
                >
                  <Camera size={16} />
                  Retake
                </button>
              </div>
              
              <div className="grid grid-cols-5 gap-2">
                {photos.map((photo, index) => (
                  <div
                    key={index}
                    className="aspect-square rounded-lg overflow-hidden border-2"
                    style={{ borderColor: 'var(--gift-accent-light)' }}
                  >
                    <img
                      src={photo.cleanedPreview || photo.preview}
                      alt={`Photo ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>
              
              <p className="text-xs mt-2 text-center" style={{ color: 'var(--gift-text-secondary)' }}>
                These photos train our AI to recognize your gift
              </p>
            </div>

            {/* What Happens Next */}
            <div 
              className="p-4 rounded-xl mb-6 border"
              style={{ 
                backgroundColor: 'white',
                borderColor: 'var(--gift-accent-light)'
              }}
            >
              <h3 className="font-medium mb-3" style={{ color: 'var(--gift-text)' }}>
                What happens next?
              </h3>
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div 
                    className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold"
                    style={{ backgroundColor: 'var(--gift-accent)', color: 'white' }}
                  >
                    1
                  </div>
                  <p className="text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
                    We'll create your MemryBox and learn to recognize your gift
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <div 
                    className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold"
                    style={{ backgroundColor: 'var(--gift-accent)', color: 'white' }}
                  >
                    2
                  </div>
                  <p className="text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
                    You'll get a shareable link to invite friends & family to add memories
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <div 
                    className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold"
                    style={{ backgroundColor: 'var(--gift-accent)', color: 'white' }}
                  >
                    3
                  </div>
                  <p className="text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
                    When ready, the recipient scans the gift to reveal all the memories!
                  </p>
                </div>
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div 
                className="p-4 rounded-xl mb-4 flex items-start gap-3"
                style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca' }}
              >
                <AlertCircle className="w-5 h-5 flex-shrink-0" style={{ color: '#dc2626' }} />
                <p className="text-sm" style={{ color: '#dc2626' }}>{error}</p>
              </div>
            )}

            {/* Progress Message */}
            {isSubmitting && progress && (
              <div 
                className="p-4 rounded-xl mb-4 flex items-center gap-3"
                style={{ backgroundColor: 'var(--gift-accent-light)' }}
              >
                <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--gift-accent)' }} />
                <p className="text-sm" style={{ color: 'var(--gift-accent)' }}>{progress}</p>
              </div>
            )}
          </div>
        </main>

        {/* Bottom Button */}
        <div 
          className="px-6 py-4 border-t"
          style={{ borderColor: 'var(--gift-accent-light)' }}
        >
          <button
            onClick={handleSubmit}
            disabled={isSubmitting || photos.length < 5}
            className="gift-btn gift-btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Creating Gift...
              </>
            ) : (
              <>
                <CheckCircle className="w-5 h-5" />
                Create My Gift Box
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
