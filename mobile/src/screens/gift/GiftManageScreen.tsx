import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Share2, Play, Trash2, GripVertical, Plus, Loader2 } from 'lucide-react';
import { giftApi, type GiftMemory } from '../../services/giftApi';
import '../../styles/gift-tokens.css';

export function GiftManageScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [memories, setMemories] = useState<GiftMemory[]>([]);
  const [giftName, setGiftName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    
    giftApi.getBox(id).then(result => {
      if (result.success && result.data) {
        setGiftName(result.data.box.name);
        setMemories(result.data.memories);
      } else {
        setError(result.error || 'Failed to load gift box');
      }
      setLoading(false);
    });
  }, [id]);

  const handleDelete = async (memoryId: string) => {
    if (confirm('Remove this memory?')) {
      const result = await giftApi.deleteMemory(memoryId);
      if (result.success) {
        setMemories(memories.filter(m => m.id !== memoryId));
      } else {
        alert(result.error || 'Failed to delete memory');
      }
    }
  };

  if (loading) {
    return (
      <div className="gift-app min-h-screen flex items-center justify-center">
        <Loader2 size={48} className="animate-spin" style={{ color: 'var(--gift-accent)' }} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="gift-app min-h-screen flex items-center justify-center px-6">
        <div className="text-center">
          <p className="text-lg mb-4" style={{ color: 'var(--gift-error)' }}>{error}</p>
          <button onClick={() => navigate('/')} className="gift-btn gift-btn-secondary">
            Go Home
          </button>
        </div>
      </div>
    );
  }

  const handlePreview = () => {
    navigate(`/reveal/${id}`);
  };

  const getTypeIcon = (type: GiftMemory['type']) => {
    switch (type) {
      case 'video': return '🎬';
      case 'audio': return '🎙️';
      case 'photo': return '📷';
      case 'text': return '✍️';
    }
  };

  return (
    <div className="gift-app">
      <div className="min-h-screen flex flex-col">
        {/* Header */}
        <header className="flex items-center gap-4 px-4 py-4">
          <button 
            onClick={() => navigate('/')}
            className="p-2 rounded-full hover:bg-gray-100"
          >
            <ArrowLeft size={24} style={{ color: 'var(--gift-text)' }} />
          </button>
          <div className="flex-1">
            <h1 className="gift-heading text-xl">{giftName}</h1>
            <p className="text-sm" style={{ color: 'var(--gift-text-secondary)' }}>
              {memories.length} memories
            </p>
          </div>
          <button
            onClick={() => navigate(`/box/${id}/invite`)}
            className="p-2 rounded-full hover:bg-gray-100"
          >
            <Share2 size={24} style={{ color: 'var(--gift-accent)' }} />
          </button>
        </header>

        <main className="flex-1 px-4 py-4">
          {memories.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-lg mb-4" style={{ color: 'var(--gift-text-secondary)' }}>
                No memories yet
              </p>
              <button
                onClick={() => navigate(`/box/${id}/invite`)}
                className="gift-btn gift-btn-primary"
              >
                <Plus size={18} />
                Invite Contributors
              </button>
            </div>
          ) : (
            <>
              <p className="text-sm mb-4" style={{ color: 'var(--gift-text-secondary)' }}>
                Drag to reorder. This is how they'll play during reveal.
              </p>

              <div className="space-y-3 mb-6">
                {memories.map((memory, index) => (
                  <div 
                    key={memory.id}
                    className="gift-card flex items-center gap-3"
                  >
                    <button className="p-1 cursor-grab active:cursor-grabbing">
                      <GripVertical size={20} style={{ color: 'var(--gift-text-secondary)' }} />
                    </button>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span>{getTypeIcon(memory.type)}</span>
                        <span className="font-medium truncate">{memory.contributorName}</span>
                      </div>
                      {memory.type === 'text' && memory.textContent && (
                        <p className="text-sm truncate" style={{ color: 'var(--gift-text-secondary)' }}>
                          {memory.textContent}
                        </p>
                      )}
                    </div>

                    <button
                      onClick={() => handleDelete(memory.id)}
                      className="p-2 rounded-full hover:bg-gray-100"
                    >
                      <Trash2 size={18} style={{ color: 'var(--gift-error)' }} />
                    </button>
                  </div>
                ))}
              </div>

              <button
                onClick={() => navigate(`/box/${id}/invite`)}
                className="gift-btn gift-btn-secondary w-full mb-3"
              >
                <Plus size={18} />
                Invite More Contributors
              </button>
            </>
          )}
        </main>

        {/* Preview Footer */}
        {memories.length > 0 && (
          <footer className="px-4 py-4 border-t" style={{ borderColor: 'var(--gift-border)' }}>
            <button
              onClick={handlePreview}
              className="gift-btn gift-btn-primary w-full"
            >
              <Play size={18} />
              Preview Reveal
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
