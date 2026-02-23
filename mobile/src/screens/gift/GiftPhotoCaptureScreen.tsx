import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Camera } from 'lucide-react';
import ReferencePhotoCapture from '../../components/ReferencePhotoCapture';
import type { CapturedPhoto } from '../../types';
import '../../styles/gift-tokens.css';

export function GiftPhotoCaptureScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  
  // Get gift details and payment info from navigation state
  const { 
    name, 
    recipientName, 
    recipientEmail, 
    paymentSessionId,
    paymentVerified,
    // If returning from confirm screen with existing photos
    initialPhotos
  } = location.state || {};

  const [photoInfo, setPhotoInfo] = useState<{
    capturedCount: number;
    hasMinimumPhotos: boolean;
    photos: CapturedPhoto[];
  }>({ capturedCount: 0, hasMinimumPhotos: false, photos: [] });

  // Redirect if no payment info
  useEffect(() => {
    if (!paymentSessionId && !initialPhotos) {
      console.warn('No payment session, redirecting to create');
      navigate('/create', { replace: true });
    }
  }, [paymentSessionId, initialPhotos, navigate]);

  const handleComplete = (photos: CapturedPhoto[]) => {
    // Navigate to confirm screen with all data
    navigate('/confirm', {
      state: {
        name,
        recipientName,
        recipientEmail,
        paymentSessionId,
        paymentVerified,
        photos
      }
    });
  };

  const handleCancel = () => {
    // Go back to home - they've already paid, but we can't easily refund
    // In production, you might want to save their progress
    if (window.confirm('Are you sure? Your payment has been processed. You can come back later to complete setup.')) {
      navigate('/');
    }
  };

  const handleButtonClick = () => {
    if (photoInfo.hasMinimumPhotos) {
      handleComplete(photoInfo.photos);
    }
  };

  // Show loading if no state
  if (!name && !initialPhotos) {
    return (
      <div className="gift-app">
        <div className="min-h-screen flex items-center justify-center">
          <p style={{ color: 'var(--gift-text-secondary)' }}>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="gift-app">
      <div className="min-h-screen flex flex-col">
        {/* Header - Minimal to give camera more space */}
        <header 
          className="flex items-center justify-between px-4 py-3"
          style={{ backgroundColor: 'var(--gift-accent)', color: 'white' }}
        >
          <button 
            onClick={handleCancel}
            className="p-2 rounded-full hover:bg-white/10"
          >
            <ArrowLeft size={24} />
          </button>
          <div className="text-center flex-1">
            <h1 className="font-semibold">Photograph Your Gift</h1>
            <p className="text-xs opacity-80">{name}</p>
          </div>
          <div className="w-10" /> {/* Spacer for alignment */}
        </header>

        {/* Instructions Banner */}
        <div 
          className="px-4 py-3 text-center text-sm"
          style={{ backgroundColor: 'var(--gift-accent-light)', color: 'var(--gift-accent)' }}
        >
          <Camera className="inline-block w-4 h-4 mr-2" />
          Take 5 photos so we can recognize your gift object
        </div>

        {/* Photo Capture Component */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <ReferencePhotoCapture
            onComplete={handleComplete}
            onCancel={handleCancel}
            isReregistration={false}
            hideBottomButton={true}
            onPhotosChange={setPhotoInfo}
            initialPhotos={initialPhotos}
          />
        </div>

        {/* Fixed bottom button */}
        <div 
          className="px-5 py-4 border-t"
          style={{ 
            backgroundColor: 'white',
            borderColor: 'var(--gift-accent-light)'
          }}
        >
          <button
            onClick={handleButtonClick}
            disabled={!photoInfo.hasMinimumPhotos}
            className={`w-full gift-btn gift-btn-primary flex items-center justify-center gap-2 ${
              !photoInfo.hasMinimumPhotos ? 'opacity-50 cursor-not-allowed' : ''
            }`}
          >
            {photoInfo.hasMinimumPhotos ? (
              <>
                Continue
                <ArrowRight className="w-5 h-5" />
              </>
            ) : (
              `Capture ${5 - photoInfo.capturedCount} more photo${5 - photoInfo.capturedCount !== 1 ? 's' : ''}`
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
