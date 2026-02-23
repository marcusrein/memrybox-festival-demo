import { useNavigate } from 'react-router-dom';
import '../../styles/gift-tokens.css';

export function GiftLandingScreen() {
  const navigate = useNavigate();

  return (
    <div className="gift-app">
      <div className="min-h-screen flex flex-col">
        {/* Hero Section */}
        <main className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
          <h1 className="gift-heading text-4xl md:text-5xl mb-4" style={{ color: 'var(--gift-text)' }}>
            Jewelry that holds<br />their voice
          </h1>
          
          <p className="text-lg mb-8 max-w-md" style={{ color: 'var(--gift-text-secondary)' }}>
            Turn any treasured object into a living memory. Scan it to unlock 
            video messages, photos, and voice notes from loved ones.
          </p>

          <button 
            onClick={() => navigate('/scan')}
            className="gift-btn gift-btn-primary text-lg px-8 py-4"
          >
            Create a Gift — $29
          </button>

          <p className="mt-4 text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
            One-time payment. No subscription.
          </p>
        </main>

        {/* What If Section */}
        <section className="px-6 py-12" style={{ backgroundColor: 'var(--gift-bg-secondary)' }}>
          <h2 className="gift-heading text-2xl text-center mb-8">What if...</h2>
          
          <div className="max-w-lg mx-auto space-y-6">
            <div className="gift-card">
              <h3 className="font-medium mb-2">Your grandmother's necklace</h3>
              <p style={{ color: 'var(--gift-text-secondary)' }}>
                ...could play her voice telling you she loves you?
              </p>
            </div>
            
            <div className="gift-card">
              <h3 className="font-medium mb-2">Your wedding ring</h3>
              <p style={{ color: 'var(--gift-text-secondary)' }}>
                ...held video messages from your wedding day?
              </p>
            </div>
            
            <div className="gift-card">
              <h3 className="font-medium mb-2">A memorial piece</h3>
              <p style={{ color: 'var(--gift-text-secondary)' }}>
                ...let family share memories of someone you've lost?
              </p>
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section className="px-6 py-12">
          <h2 className="gift-heading text-2xl text-center mb-8">How it works</h2>
          
          <div className="max-w-lg mx-auto space-y-4">
            <details className="gift-card">
              <summary className="font-medium cursor-pointer">1. Scan your object</summary>
              <p className="mt-2" style={{ color: 'var(--gift-text-secondary)' }}>
                Our AI recognizes unique features — no stickers or chips needed.
              </p>
            </details>
            
            <details className="gift-card">
              <summary className="font-medium cursor-pointer">2. Invite contributors</summary>
              <p className="mt-2" style={{ color: 'var(--gift-text-secondary)' }}>
                Share a link with family and friends. They record messages — no app download required.
              </p>
            </details>
            
            <details className="gift-card">
              <summary className="font-medium cursor-pointer">3. Gift the reveal</summary>
              <p className="mt-2" style={{ color: 'var(--gift-text-secondary)' }}>
                When they scan the object, all the memories play in a beautiful slideshow.
              </p>
            </details>
          </div>
        </section>

        {/* Footer */}
        <footer className="px-6 py-8 text-center text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
          <p>© 2026 MemryBox. Made with love.</p>
        </footer>
      </div>
    </div>
  );
}
