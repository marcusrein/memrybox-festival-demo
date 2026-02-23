import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle, Loader2, AlertCircle } from 'lucide-react';
import { api } from '../../services/api';
import '../../styles/gift-tokens.css';

export function GiftCheckoutSuccessScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session_id');

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const verifyPayment = async () => {
      if (!sessionId) {
        setStatus('error');
        setError('No payment session found. Please try again.');
        return;
      }

      try {
        // Poll for payment completion (Stripe webhook may take a moment)
        let attempts = 0;
        const maxAttempts = 10;
        const pollInterval = 2000; // 2 seconds

        const checkStatus = async (): Promise<boolean> => {
          const response = await api.checkPaymentStatus(sessionId);
          
          if (response.success && response.data?.status === 'completed') {
            return true;
          }
          
          if (response.data?.status === 'pending' && attempts < maxAttempts) {
            attempts++;
            await new Promise(resolve => setTimeout(resolve, pollInterval));
            return checkStatus();
          }
          
          return false;
        };

        const isComplete = await checkStatus();

        if (isComplete) {
          setStatus('success');
          
          // Short delay to show success, then navigate to photo capture
          setTimeout(() => {
            // Get pending gift details from session storage
            const pendingGiftStr = sessionStorage.getItem('pendingGift');
            const pendingGift = pendingGiftStr ? JSON.parse(pendingGiftStr) : {};
            
            navigate('/photos', { 
              state: { 
                ...pendingGift,
                paymentSessionId: sessionId,
                paymentVerified: true
              },
              replace: true 
            });
          }, 1500);
        } else {
          // Payment might still be processing, let them continue anyway
          // The backend will verify before creating the box
          console.warn('Payment status not confirmed, proceeding anyway');
          setStatus('success');
          
          setTimeout(() => {
            const pendingGiftStr = sessionStorage.getItem('pendingGift');
            const pendingGift = pendingGiftStr ? JSON.parse(pendingGiftStr) : {};
            
            navigate('/photos', { 
              state: { 
                ...pendingGift,
                paymentSessionId: sessionId,
                paymentVerified: false // Backend will double-check
              },
              replace: true 
            });
          }, 1500);
        }
      } catch (err) {
        console.error('Payment verification error:', err);
        setStatus('error');
        setError('Failed to verify payment. Please contact support if you were charged.');
      }
    };

    verifyPayment();
  }, [sessionId, navigate]);

  return (
    <div className="gift-app">
      <div className="min-h-screen flex flex-col items-center justify-center px-6">
        {status === 'verifying' && (
          <div className="text-center">
            <Loader2 
              className="w-16 h-16 animate-spin mx-auto mb-4" 
              style={{ color: 'var(--gift-accent)' }}
            />
            <h2 className="gift-heading text-xl mb-2">Verifying Payment</h2>
            <p style={{ color: 'var(--gift-text-secondary)' }}>
              Please wait while we confirm your payment...
            </p>
          </div>
        )}

        {status === 'success' && (
          <div className="text-center">
            <div 
              className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4"
              style={{ backgroundColor: '#dcfce7' }}
            >
              <CheckCircle className="w-10 h-10" style={{ color: '#16a34a' }} />
            </div>
            <h2 className="gift-heading text-xl mb-2">Payment Successful!</h2>
            <p style={{ color: 'var(--gift-text-secondary)' }}>
              Now let's photograph your gift...
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="text-center">
            <div 
              className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4"
              style={{ backgroundColor: '#fef2f2' }}
            >
              <AlertCircle className="w-10 h-10" style={{ color: '#dc2626' }} />
            </div>
            <h2 className="gift-heading text-xl mb-2">Payment Issue</h2>
            <p className="mb-6" style={{ color: 'var(--gift-text-secondary)' }}>
              {error || 'Something went wrong with your payment.'}
            </p>
            <div className="space-y-3">
              <button
                onClick={() => navigate('/create')}
                className="gift-btn gift-btn-primary w-full"
              >
                Try Again
              </button>
              <button
                onClick={() => navigate('/')}
                className="gift-btn w-full"
                style={{ 
                  backgroundColor: 'var(--gift-bg-secondary)',
                  color: 'var(--gift-text)'
                }}
              >
                Go Home
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
