import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Mic, Video, Camera, FileText, ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import { giftApi } from '../../services/giftApi';
import '../../styles/gift-tokens.css';

type Step = 'loading' | 'name' | 'type' | 'record' | 'preview' | 'done' | 'error';
type MemoryType = 'video' | 'audio' | 'photo' | 'text';

export function GiftContributeScreen() {
  const { inviteCode } = useParams<{ inviteCode: string }>();
  const navigate = useNavigate();
  
  const [step, setStep] = useState<Step>('loading');
  const [contributorName, setContributorName] = useState('');
  const [memoryType, setMemoryType] = useState<MemoryType | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [boxId, setBoxId] = useState<string | null>(null);
  const [giftName, setGiftName] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Fetch gift box info from invite code
  useEffect(() => {
    if (!inviteCode) {
      setStep('error');
      setError('Invalid invite link');
      return;
    }

    giftApi.getByInviteCode(inviteCode).then(result => {
      if (result.success && result.data) {
        setBoxId(result.data.box.id);
        setGiftName(result.data.box.name);
        setRecipientName(result.data.box.recipientName || '');
        setStep('name');
      } else {
        setStep('error');
        setError(result.error || 'Invalid or expired invite link');
      }
    });
  }, [inviteCode]);

  const memoryTypes: { type: MemoryType; icon: React.ReactNode; label: string }[] = [
    { type: 'video', icon: <Video size={24} />, label: 'Video Message' },
    { type: 'audio', icon: <Mic size={24} />, label: 'Voice Note' },
    { type: 'photo', icon: <Camera size={24} />, label: 'Photo' },
    { type: 'text', icon: <FileText size={24} />, label: 'Written Note' },
  ];

  const handleSubmit = async () => {
    if (!boxId) return;
    
    setIsSubmitting(true);
    try {
      const result = await giftApi.addMemory(boxId, {
        contributorName,
        type: memoryType!,
        mediaUrl: mediaUrl || undefined,
        textContent: textContent || undefined,
      });

      if (result.success) {
        setStep('done');
      } else {
        setError(result.error || 'Failed to add memory');
      }
    } catch (err) {
      console.error('Failed to submit:', err);
      setError('Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStep = () => {
    switch (step) {
      case 'loading':
        return (
          <div className="text-center">
            <Loader2 size={48} className="animate-spin mx-auto mb-4" style={{ color: 'var(--gift-accent)' }} />
            <p style={{ color: 'var(--gift-text-secondary)' }}>Loading gift...</p>
          </div>
        );

      case 'error':
        return (
          <div className="text-center">
            <div 
              className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6"
              style={{ backgroundColor: 'var(--gift-error)', color: 'white' }}
            >
              <span className="text-3xl">!</span>
            </div>
            <h2 className="gift-heading text-2xl mb-2">Oops!</h2>
            <p className="mb-8" style={{ color: 'var(--gift-text-secondary)' }}>
              {error || 'Something went wrong'}
            </p>
            <button
              onClick={() => navigate('/')}
              className="gift-btn gift-btn-secondary"
            >
              Go Home
            </button>
          </div>
        );

      case 'name':
        return (
          <div className="text-center">
            <h2 className="gift-heading text-2xl mb-2">Add your memory</h2>
            <p className="mb-6" style={{ color: 'var(--gift-text-secondary)' }}>
              Contributing to: <strong>{giftName}</strong>
            </p>
            
            <div className="max-w-sm mx-auto">
              <label className="block text-sm font-medium mb-2 text-left">
                Your Name *
              </label>
              <input
                type="text"
                value={contributorName}
                onChange={(e) => setContributorName(e.target.value)}
                placeholder="How should we display your name?"
                className="gift-input mb-6"
                autoFocus
              />
              <button
                onClick={() => setStep('type')}
                disabled={!contributorName.trim()}
                className="gift-btn gift-btn-primary w-full disabled:opacity-50"
              >
                Continue <ArrowRight size={18} />
              </button>
            </div>
          </div>
        );

      case 'type':
        return (
          <div className="text-center">
            <h2 className="gift-heading text-2xl mb-2">Choose your format</h2>
            <p className="mb-6" style={{ color: 'var(--gift-text-secondary)' }}>
              How would you like to share your memory?
            </p>
            
            <div className="grid grid-cols-2 gap-4 max-w-sm mx-auto mb-6">
              {memoryTypes.map(({ type, icon, label }) => (
                <button
                  key={type}
                  onClick={() => {
                    setMemoryType(type);
                    setStep('record');
                  }}
                  className="gift-card flex flex-col items-center gap-2 p-6 hover:shadow-lg transition-shadow"
                  style={{ 
                    borderColor: memoryType === type ? 'var(--gift-accent)' : 'transparent',
                    borderWidth: '2px'
                  }}
                >
                  <div style={{ color: 'var(--gift-accent)' }}>{icon}</div>
                  <span className="text-sm font-medium">{label}</span>
                </button>
              ))}
            </div>
          </div>
        );

      case 'record':
        return (
          <div className="text-center">
            <h2 className="gift-heading text-2xl mb-2">
              {memoryType === 'text' ? 'Write your note' : `Record your ${memoryType}`}
            </h2>
            <p className="mb-6" style={{ color: 'var(--gift-text-secondary)' }}>
              Take your time. Make it meaningful.
            </p>
            
            <div className="max-w-sm mx-auto">
              {memoryType === 'text' ? (
                <textarea
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  placeholder="Share a memory, wish, or message..."
                  className="gift-input min-h-[200px] resize-none mb-6"
                  autoFocus
                />
              ) : (
                <div 
                  className="aspect-video rounded-lg flex items-center justify-center mb-6"
                  style={{ backgroundColor: 'var(--gift-bg-secondary)' }}
                >
                  {/* TODO: Actual recording UI */}
                  <button
                    onClick={() => {
                      // Mock recording
                      setMediaUrl('mock-media-url');
                      setStep('preview');
                    }}
                    className="w-16 h-16 rounded-full flex items-center justify-center"
                    style={{ backgroundColor: 'var(--gift-error)' }}
                  >
                    {memoryType === 'video' && <Video size={28} color="white" />}
                    {memoryType === 'audio' && <Mic size={28} color="white" />}
                    {memoryType === 'photo' && <Camera size={28} color="white" />}
                  </button>
                </div>
              )}
              
              {memoryType === 'text' && (
                <button
                  onClick={() => setStep('preview')}
                  disabled={!textContent.trim()}
                  className="gift-btn gift-btn-primary w-full disabled:opacity-50"
                >
                  Preview <ArrowRight size={18} />
                </button>
              )}
            </div>
          </div>
        );

      case 'preview':
        return (
          <div className="text-center">
            <h2 className="gift-heading text-2xl mb-2">Looking good! 👀</h2>
            <p className="mb-6" style={{ color: 'var(--gift-text-secondary)' }}>
              Here's what {giftName}'s recipient will see.
            </p>
            
            <div className="max-w-sm mx-auto">
              <div className="gift-card mb-6">
                <p className="text-sm font-medium mb-2">From: {contributorName}</p>
                {memoryType === 'text' ? (
                  <p className="whitespace-pre-wrap">{textContent}</p>
                ) : (
                  <div 
                    className="aspect-video rounded-lg"
                    style={{ backgroundColor: 'var(--gift-bg-secondary)' }}
                  >
                    {/* TODO: Preview media */}
                  </div>
                )}
              </div>
              
              <div className="flex gap-3">
                <button
                  onClick={() => setStep('record')}
                  className="gift-btn gift-btn-secondary flex-1"
                >
                  Re-do
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="gift-btn gift-btn-primary flex-1 disabled:opacity-50"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit'}
                </button>
              </div>
            </div>
          </div>
        );

      case 'done':
        return (
          <div className="text-center">
            <div 
              className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6"
              style={{ backgroundColor: 'var(--gift-success)', color: 'white' }}
            >
              <Check size={40} />
            </div>
            <h2 className="gift-heading text-2xl mb-2">Memory added! 🎉</h2>
            <p className="mb-8" style={{ color: 'var(--gift-text-secondary)' }}>
              Thank you for contributing to {giftName}. Your memory will mean so much.
            </p>
            <button
              onClick={() => {
                // Reset and allow another contribution
                setStep('type');
                setMemoryType(null);
                setMediaUrl(null);
                setTextContent('');
              }}
              className="gift-btn gift-btn-secondary"
            >
              Add Another Memory
            </button>
          </div>
        );
    }
  };

  return (
    <div className="gift-app">
      <div className="min-h-screen flex flex-col">
        {/* Header */}
        {step !== 'done' && (
          <header className="flex items-center gap-4 px-4 py-4">
            <button 
              onClick={() => {
                if (step === 'name') navigate(-1);
                else if (step === 'type') setStep('name');
                else if (step === 'record') setStep('type');
                else if (step === 'preview') setStep('record');
              }}
              className="p-2 rounded-full hover:bg-gray-100"
            >
              <ArrowLeft size={24} style={{ color: 'var(--gift-text)' }} />
            </button>
            <div className="flex-1">
              {/* Progress indicator */}
              <div className="flex gap-1">
                {['name', 'type', 'record', 'preview'].map((s, i) => (
                  <div 
                    key={s}
                    className="h-1 flex-1 rounded-full"
                    style={{ 
                      backgroundColor: ['name', 'type', 'record', 'preview'].indexOf(step) >= i 
                        ? 'var(--gift-accent)' 
                        : 'var(--gift-border)' 
                    }}
                  />
                ))}
              </div>
            </div>
          </header>
        )}

        <main className="flex-1 flex items-center justify-center px-6 py-8">
          {renderStep()}
        </main>
      </div>
    </div>
  );
}
