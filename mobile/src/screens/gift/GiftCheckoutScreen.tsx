import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, CreditCard, Gift, Loader2, Sparkles } from 'lucide-react';
import { api } from '../../services/api';
import '../../styles/gift-tokens.css';

export function GiftCheckoutScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  
  // Get gift details from navigation state
  const { name, recipientName, recipientEmail } = location.state || {};
  
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCheckout = async () => {
    if (!name) {
      setError('Gift name is required. Please go back and enter a name.');
      return;
    }

    setIsLoading(true);
    setError(null);

    // Store gift details for after payment
    sessionStorage.setItem('pendingGift', JSON.stringify({
      name,
      recipientName,
      recipientEmail,
    }));

    try {
      // Create Stripe checkout session
      // Use gift.html routes for success/cancel
      const baseUrl = window.location.origin;
      const successUrl = `${baseUrl}/gift.html#/checkout-success?session_id={CHECKOUT_SESSION_ID}`;
      const cancelUrl = `${baseUrl}/gift.html#/checkout`;

      const response = await api.createCheckoutSession(successUrl, cancelUrl, 1);

      if (response.success && response.data?.url) {
        // Redirect to Stripe-hosted checkout
        window.location.href = response.data.url;
      } else {
        setError(response.error || 'Failed to create checkout session');
        setIsLoading(false);
      }
    } catch (err) {
      console.error('Checkout error:', err);
      setError('Something went wrong. Please try again.');
      setIsLoading(false);
    }
  };

  // If no gift name, redirect back to create
  if (!name) {
    return (
      <div className="gift-app">
        <div className="min-h-screen flex flex-col items-center justify-center px-6">
          <p className="text-center mb-4" style={{ color: 'var(--gift-text-secondary)' }}>
            Please start by creating a gift first.
          </p>
          <button
            onClick={() => navigate('/create')}
            className="gift-btn gift-btn-primary"
          >
            Create a Gift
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
            onClick={() => navigate('/create', { state: { name, recipientName, recipientEmail } })}
            className="p-2 rounded-full hover:bg-gray-100"
          >
            <ArrowLeft size={24} style={{ color: 'var(--gift-text)' }} />
          </button>
          <h1 className="gift-heading text-xl">Complete Payment</h1>
        </header>

        <main className="flex-1 px-6 py-8">
          <div className="max-w-md mx-auto">
            {/* Gift Icon */}
            <div className="flex justify-center mb-6">
              <div 
                className="w-20 h-20 rounded-full flex items-center justify-center"
                style={{ backgroundColor: 'var(--gift-accent-light)' }}
              >
                <Gift size={36} style={{ color: 'var(--gift-accent)' }} />
              </div>
            </div>

            {/* Gift Summary */}
            <div 
              className="p-4 rounded-xl mb-6"
              style={{ backgroundColor: 'var(--gift-bg-secondary)' }}
            >
              <h3 className="font-semibold mb-2" style={{ color: 'var(--gift-text)' }}>
                {name}
              </h3>
              {recipientName && (
                <p className="text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
                  For: {recipientName}
                </p>
              )}
            </div>

            {/* Price Card */}
            <div 
              className="p-6 rounded-xl mb-6 border"
              style={{ 
                backgroundColor: 'white',
                borderColor: 'var(--gift-accent-light)'
              }}
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-semibold" style={{ color: 'var(--gift-text)' }}>
                    MemryBox Gift
                  </h3>
                  <p className="text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
                    One-time purchase
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-3xl font-bold" style={{ color: 'var(--gift-accent)' }}>
                    $29
                  </p>
                </div>
              </div>

              <div className="border-t pt-4 space-y-2" style={{ borderColor: 'var(--gift-accent-light)' }}>
                <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
                  <Sparkles size={16} style={{ color: 'var(--gift-accent)' }} />
                  <span>Unlimited memories from friends & family</span>
                </div>
                <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
                  <Sparkles size={16} style={{ color: 'var(--gift-accent)' }} />
                  <span>Object recognition technology</span>
                </div>
                <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
                  <Sparkles size={16} style={{ color: 'var(--gift-accent)' }} />
                  <span>Beautiful reveal experience</span>
                </div>
                <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
                  <Sparkles size={16} style={{ color: 'var(--gift-accent)' }} />
                  <span>Forever yours — no subscriptions</span>
                </div>
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div 
                className="p-4 rounded-xl mb-4"
                style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca' }}
              >
                <p className="text-sm" style={{ color: '#dc2626' }}>{error}</p>
              </div>
            )}

            {/* Checkout Button */}
            <button
              onClick={handleCheckout}
              disabled={isLoading}
              className="gift-btn gift-btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Creating checkout...
                </>
              ) : (
                <>
                  <CreditCard className="w-5 h-5" />
                  Pay $29
                </>
              )}
            </button>

            <p 
              className="text-center text-xs mt-4"
              style={{ color: 'var(--gift-text-secondary)' }}
            >
              Secure payment powered by Stripe
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
