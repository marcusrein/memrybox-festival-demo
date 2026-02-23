import { useState, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { ArrowLeft, Copy, Mail, MessageCircle, Share2, Check } from 'lucide-react';
import { giftApi } from '../../services/giftApi';
import '../../styles/gift-tokens.css';

export function GiftInviteScreen() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const [copied, setCopied] = useState(false);
  
  // Get invite URL from navigation state or construct from box data
  const passedInviteUrl = location.state?.inviteUrl;
  const passedBoxName = location.state?.boxName;
  
  const [inviteUrl, setInviteUrl] = useState(passedInviteUrl || '');
  const [boxName, setBoxName] = useState(passedBoxName || '');
  const [loading, setLoading] = useState(!passedInviteUrl);

  useEffect(() => {
    if (!passedInviteUrl && id) {
      // Fetch box data to get invite code
      giftApi.getBox(id).then(result => {
        if (result.success && result.data) {
          const code = result.data.box.inviteCode;
          setInviteUrl(`${window.location.origin}/gift.html#/contribute/${code}`);
          setBoxName(result.data.box.name);
        }
        setLoading(false);
      });
    }
  }, [id, passedInviteUrl]);

  const shareText = `Add your memory to ${boxName || 'this special gift'}! 🎁`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };

  const handleEmail = () => {
    const subject = encodeURIComponent("You're invited to add a memory!");
    const body = encodeURIComponent(`${shareText}\n\n${inviteUrl}`);
    window.open(`mailto:?subject=${subject}&body=${body}`);
  };

  const handleSMS = () => {
    const body = encodeURIComponent(`${shareText} ${inviteUrl}`);
    window.open(`sms:?body=${body}`);
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Add a Memory',
          text: shareText,
          url: inviteUrl,
        });
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          console.error('Share failed:', error);
        }
      }
    }
  };

  return (
    <div className="gift-app">
      <div className="min-h-screen flex flex-col">
        {/* Header */}
        <header className="flex items-center gap-4 px-4 py-4">
          <button 
            onClick={() => navigate(`/box/${id}`)}
            className="p-2 rounded-full hover:bg-gray-100"
          >
            <ArrowLeft size={24} style={{ color: 'var(--gift-text)' }} />
          </button>
          <h1 className="gift-heading text-xl">Invite Contributors</h1>
        </header>

        <main className="flex-1 px-6 py-8">
          <div className="max-w-md mx-auto">
            <h2 className="gift-heading text-2xl text-center mb-2">
              Share the magic ✨
            </h2>
            <p className="text-center mb-8" style={{ color: 'var(--gift-text-secondary)' }}>
              Anyone with this link can add a memory — no account needed!
            </p>

            {/* Link Box */}
            <div className="gift-card mb-6">
              <p className="text-sm font-medium mb-2">Share Link</p>
              <div 
                className="p-3 rounded-lg mb-3 break-all text-sm"
                style={{ backgroundColor: 'var(--gift-bg-secondary)' }}
              >
                {inviteUrl}
              </div>
              <button
                onClick={handleCopy}
                className="gift-btn gift-btn-primary w-full"
              >
                {copied ? (
                  <>
                    <Check size={18} />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy size={18} />
                    Copy Link
                  </>
                )}
              </button>
            </div>

            {/* Share Options */}
            <div className="space-y-3">
              <button
                onClick={handleEmail}
                className="gift-btn gift-btn-secondary w-full"
              >
                <Mail size={18} />
                Share via Email
              </button>

              <button
                onClick={handleSMS}
                className="gift-btn gift-btn-secondary w-full"
              >
                <MessageCircle size={18} />
                Share via Text
              </button>

              {navigator.share && (
                <button
                  onClick={handleNativeShare}
                  className="gift-btn gift-btn-secondary w-full"
                >
                  <Share2 size={18} />
                  More Options
                </button>
              )}
            </div>

            {/* Manage Link */}
            <div className="mt-8 text-center">
              <button
                onClick={() => navigate(`/box/${id}`)}
                className="text-sm underline"
                style={{ color: 'var(--gift-accent)' }}
              >
                Manage memories →
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
