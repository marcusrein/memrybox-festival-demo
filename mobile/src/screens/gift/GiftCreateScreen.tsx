import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Gift } from 'lucide-react';
import { giftApi } from '../../services/giftApi';
import '../../styles/gift-tokens.css';

export function GiftCreateScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const fingerprintId = location.state?.fingerprintId;

  const [name, setName] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const result = await giftApi.createBox({
        name: name.trim(),
        recipientName: recipientName.trim() || undefined,
        recipientEmail: recipientEmail.trim() || undefined,
        fingerprintId: fingerprintId || undefined,
      });

      if (result.success && result.data) {
        navigate(`/box/${result.data.box.id}/invite`, { 
          state: { inviteUrl: result.data.inviteUrl, boxName: result.data.box.name }
        });
      } else {
        setError(result.error || 'Failed to create gift box');
        setIsSubmitting(false);
      }
    } catch (err) {
      console.error('Failed to create gift box:', err);
      setError('Something went wrong. Please try again.');
      setIsSubmitting(false);
    }
  };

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
          <h1 className="gift-heading text-xl">Create Gift Box</h1>
        </header>

        <main className="flex-1 px-6 py-8">
          <div className="max-w-md mx-auto">
            {/* Icon */}
            <div className="flex justify-center mb-6">
              <div 
                className="w-20 h-20 rounded-full flex items-center justify-center"
                style={{ backgroundColor: 'var(--gift-accent-light)' }}
              >
                <Gift size={36} style={{ color: 'var(--gift-accent)' }} />
              </div>
            </div>

            <h2 className="gift-heading text-2xl text-center mb-2">Name your gift</h2>
            <p className="text-center mb-8" style={{ color: 'var(--gift-text-secondary)' }}>
              This helps contributors know what they're adding memories to.
            </p>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="block text-sm font-medium mb-2">
                  Gift Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Mom's Birthday Necklace"
                  className="gift-input"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  Recipient's Name
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Who is this gift for?"
                  className="gift-input"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  Recipient's Email
                </label>
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="Optional — we'll notify them when ready"
                  className="gift-input"
                />
              </div>

              {/* Pricing */}
              <div 
                className="p-4 rounded-lg text-center"
                style={{ backgroundColor: 'var(--gift-bg-secondary)' }}
              >
                <p className="text-2xl font-semibold" style={{ color: 'var(--gift-accent)' }}>
                  $29
                </p>
                <p className="text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
                  One-time payment • Unlimited memories
                </p>
              </div>

              <button
                type="submit"
                disabled={!name.trim() || isSubmitting}
                className="gift-btn gift-btn-primary w-full disabled:opacity-50"
              >
                {isSubmitting ? 'Creating...' : 'Continue to Payment'}
              </button>
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}
