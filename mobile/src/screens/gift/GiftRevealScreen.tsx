import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { X, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { giftApi, type GiftMemory } from '../../services/giftApi';
import '../../styles/gift-tokens.css';

export function GiftRevealScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [memories, setMemories] = useState<GiftMemory[]>([]);
  const [giftName, setGiftName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    
    giftApi.getReveal(id).then(result => {
      if (result.success && result.data) {
        setGiftName(result.data.box.name);
        setMemories(result.data.memories);
      } else {
        setError(result.error || 'Failed to load memories');
      }
      setLoading(false);
    });
  }, [id]);

  const goNext = useCallback(() => {
    if (currentIndex < memories.length - 1) {
      setCurrentIndex(currentIndex + 1);
    }
  }, [currentIndex, memories.length]);

  const goPrev = useCallback(() => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    }
  }, [currentIndex]);

  // Auto-advance for text memories (Ken Burns style)
  useEffect(() => {
    if (!isPlaying || memories.length === 0) return;
    
    const currentMemory = memories[currentIndex];
    if (!currentMemory) return;
    
    const duration = currentMemory.type === 'text' ? 8000 : (currentMemory.duration || 10) * 1000;
    
    const timer = setTimeout(() => {
      if (currentIndex < memories.length - 1) {
        goNext();
      } else {
        setIsPlaying(false);
      }
    }, duration);

    return () => clearTimeout(timer);
  }, [currentIndex, isPlaying, memories, goNext]);

  // Loading state
  if (loading) {
    return (
      <div className="gift-app fixed inset-0 flex items-center justify-center" style={{ backgroundColor: 'var(--gift-bg)' }}>
        <Loader2 size={48} className="animate-spin" style={{ color: 'var(--gift-accent)' }} />
      </div>
    );
  }

  // Error state
  if (error || memories.length === 0) {
    return (
      <div className="gift-app fixed inset-0 flex items-center justify-center px-6" style={{ backgroundColor: 'var(--gift-bg)' }}>
        <div className="text-center">
          <p className="text-lg mb-4" style={{ color: 'var(--gift-text-secondary)' }}>
            {error || 'No memories to display'}
          </p>
          <button onClick={() => navigate(-1)} className="gift-btn gift-btn-secondary">
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const currentMemory = memories[currentIndex];

  const renderMemory = (memory: GiftMemory) => {
    switch (memory.type) {
      case 'text':
        return (
          <div className="flex items-center justify-center h-full p-8">
            <div className="text-center max-w-lg">
              <p className="text-2xl md:text-3xl leading-relaxed mb-6" style={{ fontFamily: 'var(--gift-font-heading)' }}>
                "{memory.textContent}"
              </p>
              <p className="text-lg" style={{ color: 'var(--gift-text-secondary)' }}>
                — {memory.contributorName}
              </p>
            </div>
          </div>
        );

      case 'video':
        return (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              {/* TODO: Actual video player */}
              <div 
                className="w-64 h-64 rounded-full flex items-center justify-center mb-4 mx-auto"
                style={{ backgroundColor: 'var(--gift-accent-light)' }}
              >
                <span className="text-6xl">🎬</span>
              </div>
              <p className="text-lg">Video from {memory.contributorName}</p>
            </div>
          </div>
        );

      case 'audio':
        return (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              {/* TODO: Actual audio player with waveform */}
              <div 
                className="w-64 h-64 rounded-full flex items-center justify-center mb-4 mx-auto animate-pulse"
                style={{ backgroundColor: 'var(--gift-accent-light)' }}
              >
                <span className="text-6xl">🎙️</span>
              </div>
              <p className="text-lg">Voice note from {memory.contributorName}</p>
            </div>
          </div>
        );

      case 'photo':
        return (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              {/* TODO: Actual photo with Ken Burns */}
              <div 
                className="w-full max-w-md aspect-square rounded-lg mb-4 mx-auto"
                style={{ backgroundColor: 'var(--gift-accent-light)' }}
              >
                <span className="text-6xl flex items-center justify-center h-full">📷</span>
              </div>
              <p className="text-lg">Photo from {memory.contributorName}</p>
            </div>
          </div>
        );
    }
  };

  return (
    <div 
      className="gift-app fixed inset-0 flex flex-col"
      style={{ backgroundColor: 'var(--gift-bg)' }}
    >
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-4">
        <h1 className="gift-heading text-lg">{giftName}</h1>
        <button 
          onClick={() => navigate(-1)}
          className="p-2 rounded-full hover:bg-gray-100"
        >
          <X size={24} style={{ color: 'var(--gift-text)' }} />
        </button>
      </header>

      {/* Main Content */}
      <main 
        className="flex-1 relative"
        onClick={() => setIsPlaying(!isPlaying)}
      >
        {renderMemory(currentMemory)}

        {/* Navigation Arrows */}
        {currentIndex > 0 && (
          <button
            onClick={(e) => { e.stopPropagation(); goPrev(); }}
            className="absolute left-4 top-1/2 -translate-y-1/2 p-2 rounded-full"
            style={{ backgroundColor: 'rgba(255,255,255,0.8)' }}
          >
            <ChevronLeft size={24} style={{ color: 'var(--gift-text)' }} />
          </button>
        )}
        {currentIndex < memories.length - 1 && (
          <button
            onClick={(e) => { e.stopPropagation(); goNext(); }}
            className="absolute right-4 top-1/2 -translate-y-1/2 p-2 rounded-full"
            style={{ backgroundColor: 'rgba(255,255,255,0.8)' }}
          >
            <ChevronRight size={24} style={{ color: 'var(--gift-text)' }} />
          </button>
        )}
      </main>

      {/* Progress Dots */}
      <footer className="px-4 py-6">
        <div className="flex justify-center gap-2">
          {memories.map((_, index) => (
            <button
              key={index}
              onClick={() => setCurrentIndex(index)}
              className="w-2 h-2 rounded-full transition-all"
              style={{ 
                backgroundColor: index === currentIndex 
                  ? 'var(--gift-accent)' 
                  : 'var(--gift-border)',
                width: index === currentIndex ? '24px' : '8px'
              }}
            />
          ))}
        </div>
        <p className="text-center text-sm mt-2" style={{ color: 'var(--gift-text-secondary)' }}>
          {currentIndex + 1} of {memories.length}
        </p>
      </footer>
    </div>
  );
}
