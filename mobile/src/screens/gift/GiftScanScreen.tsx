import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, ArrowLeft } from 'lucide-react';
import '../../styles/gift-tokens.css';

export function GiftScanScreen() {
  const navigate = useNavigate();
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCapture = useCallback(async () => {
    setIsScanning(true);
    setError(null);
    
    try {
      // TODO: Integrate actual object recognition
      // For now, simulate a successful scan
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Navigate to create screen with mock fingerprint
      navigate('/create', { state: { fingerprintId: 'mock-fingerprint-' + Date.now() } });
    } catch (err) {
      setError('Could not recognize the object. Please try again with better lighting.');
      setIsScanning(false);
    }
  }, [navigate]);

  return (
    <div className="gift-app">
      <div className="min-h-screen flex flex-col">
        {/* Header */}
        <header className="flex items-center gap-4 px-4 py-4">
          <button 
            onClick={() => navigate(-1)}
            className="p-2 rounded-full hover:bg-gray-100"
          >
            <ArrowLeft size={24} style={{ color: 'var(--gift-text)' }} />
          </button>
          <h1 className="gift-heading text-xl">Scan Your Object</h1>
        </header>

        {/* Camera Area */}
        <main className="flex-1 flex flex-col items-center justify-center px-6">
          <div 
            className="w-full max-w-sm aspect-square rounded-2xl flex items-center justify-center mb-6"
            style={{ 
              backgroundColor: 'var(--gift-bg-secondary)',
              border: '2px dashed var(--gift-border)'
            }}
          >
            {isScanning ? (
              <div className="text-center">
                <div className="w-12 h-12 border-4 border-t-transparent rounded-full animate-spin mx-auto mb-4" 
                     style={{ borderColor: 'var(--gift-accent)', borderTopColor: 'transparent' }} />
                <p style={{ color: 'var(--gift-text-secondary)' }}>Analyzing object...</p>
              </div>
            ) : (
              <div className="text-center">
                <Camera size={48} style={{ color: 'var(--gift-accent)' }} className="mx-auto mb-4" />
                <p style={{ color: 'var(--gift-text-secondary)' }}>
                  Position the object in frame
                </p>
              </div>
            )}
          </div>

          {error && (
            <p className="text-center mb-4 px-4" style={{ color: 'var(--gift-error)' }}>
              {error}
            </p>
          )}

          <button 
            onClick={handleCapture}
            disabled={isScanning}
            className="gift-btn gift-btn-primary w-full max-w-sm disabled:opacity-50"
          >
            {isScanning ? 'Scanning...' : 'Capture & Recognize'}
          </button>

          <p className="mt-4 text-sm text-center max-w-sm" style={{ color: 'var(--gift-text-secondary)' }}>
            Hold steady and ensure good lighting. Our AI will create a unique fingerprint of your object.
          </p>
        </main>
      </div>
    </div>
  );
}
