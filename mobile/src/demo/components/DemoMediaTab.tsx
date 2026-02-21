import { useState } from 'react';
import { DEMO_MEDIA, type DemoMediaItem } from '../demoData';

function TypeBadge({ type }: { type: DemoMediaItem['type'] }) {
  const label =
    type === 'video' ? '▶ VIDEO' :
    type === 'audio' ? '♫ AUDIO' :
    type === 'text' ? '📄 INFO' : null;

  if (!label) return null;

  return (
    <span className="absolute top-3 right-3 text-[9px] font-bold tracking-wider text-white/80 bg-black/50 backdrop-blur-sm px-2 py-1 rounded-full">
      {label}
    </span>
  );
}

function DetailModal({
  item,
  onClose,
}: {
  item: DemoMediaItem;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-zinc-900 rounded-t-3xl sm:rounded-2xl w-full sm:max-w-sm p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-zinc-700 rounded-full mx-auto mb-5 sm:hidden" />

        <div className={`w-full aspect-video rounded-xl bg-gradient-to-br ${item.gradient} flex items-center justify-center mb-5`}>
          <span className="text-5xl">{item.icon}</span>
        </div>

        <h3 className="text-lg font-bold text-white">{item.title}</h3>
        <p className="text-sm text-white/50 mt-2 leading-relaxed">{item.description}</p>
        <p className="text-xs text-white/30 mt-3">
          {item.uploadedBy} &middot; {item.timestamp}
        </p>

        <button
          type="button"
          onClick={onClose}
          className="w-full mt-5 py-3 rounded-xl bg-white/5 text-sm font-medium text-white/70 hover:bg-white/10 transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  );
}

export default function DemoMediaTab() {
  const [selected, setSelected] = useState<DemoMediaItem | null>(null);

  // First item is the hero / featured card
  const featured = DEMO_MEDIA[0];
  const rest = DEMO_MEDIA.slice(1);

  return (
    <>
      <div className="space-y-4">
        {/* Section header */}
        <div>
          <h2 className="text-xl font-bold text-white">Exclusive Moments</h2>
          <p className="text-white/40 text-xs mt-0.5">Only accessible to wristband holders.</p>
        </div>

        {/* Featured hero card */}
        <button
          type="button"
          onClick={() => setSelected(featured)}
          className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden group"
        >
          <div className={`absolute inset-0 bg-gradient-to-br ${featured.gradient}`} />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-5xl opacity-40 group-hover:scale-110 transition-transform">{featured.icon}</span>
          </div>
          <TypeBadge type={featured.type} />
          <div className="absolute bottom-0 left-0 right-0 p-4">
            <h3 className="text-base font-bold text-white leading-snug">{featured.title}</h3>
            <p className="text-xs text-white/50 mt-1 line-clamp-2">{featured.description}</p>
          </div>
        </button>

        {/* Remaining items — TML-style list cards */}
        <div className="space-y-3">
          {rest.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item)}
              className="w-full flex items-center gap-3 group text-left"
            >
              {/* Thumbnail */}
              <div className={`w-20 h-20 rounded-xl bg-gradient-to-br ${item.gradient} shrink-0 flex items-center justify-center overflow-hidden relative`}>
                <span className="text-2xl opacity-60">{item.icon}</span>
                {item.type === 'video' && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-7 h-7 rounded-full bg-black/50 flex items-center justify-center">
                      <div className="w-0 h-0 border-t-[5px] border-t-transparent border-b-[5px] border-b-transparent border-l-[8px] border-l-white ml-0.5" />
                    </div>
                  </div>
                )}
                {item.type === 'audio' && (
                  <div className="absolute bottom-1 right-1.5 flex items-end gap-[2px] h-3">
                    {[50, 80, 35, 65, 45].map((h, i) => (
                      <div
                        key={i}
                        className="w-[2px] rounded-full bg-white/70"
                        style={{
                          height: `${h}%`,
                          animation: `wave 1.2s ease-in-out ${i * 0.15}s infinite alternate`,
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <h4 className="text-sm font-semibold text-white group-hover:text-white/90 truncate">
                  {item.title}
                </h4>
                <p className="text-xs text-white/40 mt-0.5 line-clamp-2">{item.description}</p>
                <p className="text-[10px] text-white/25 mt-1">{item.uploadedBy} &middot; {item.timestamp}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      <style>{`
        @keyframes wave {
          0% { transform: scaleY(0.4); }
          100% { transform: scaleY(1); }
        }
      `}</style>

      {selected && <DetailModal item={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
