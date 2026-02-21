import { useState, useEffect, useCallback } from 'react';
import { DEMO_TRIGGERS, type DemoTriggerCard } from '../demoData';

// ─── Type Icons ───

const TYPE_ICONS: Record<DemoTriggerCard['type'], string> = {
  object: '\uD83C\uDFAF',   // 🎯
  location: '\uD83D\uDCCD', // 📍
  qr: '\uD83D\uDCF1',       // 📱
};

// ─── Trigger Card ───

function TriggerCard({
  trigger,
  onToast,
}: {
  trigger: DemoTriggerCard;
  onToast: (msg: string) => void;
}) {
  const isIndexed = trigger.status === 'INDEXED';

  return (
    <div className="bg-white/5 border border-white/10 rounded-xl p-4 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="text-2xl">{TYPE_ICONS[trigger.type]}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-semibold text-white truncate">{trigger.name}</h4>
            <span
              className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full shrink-0 ${
                isIndexed
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-blue-500/20 text-blue-300'
              }`}
            >
              {trigger.status}
            </span>
          </div>
          <p className="text-xs text-white/50 capitalize mt-0.5">{trigger.type} trigger</p>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <div className="text-xs text-white/40">
          <span className="text-white font-medium">{trigger.scans.toLocaleString()}</span> scans
          <span className="mx-1.5">&middot;</span>
          {trigger.detail}
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onToast('Coming soon in beta')}
          className="flex-1 text-xs font-medium text-white bg-white/10 hover:bg-white/15 rounded-lg py-1.5 transition-colors"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={() => onToast('Coming soon in beta')}
          className="flex-1 text-xs font-medium text-white bg-white/10 hover:bg-white/15 rounded-lg py-1.5 transition-colors"
        >
          Pause
        </button>
      </div>
    </div>
  );
}

// ─── Content Library ───

function ContentLibrary({ onToast }: { onToast: (msg: string) => void }) {
  const usedMB = 847;
  const totalMB = 3072;
  const pct = Math.round((usedMB / totalMB) * 100);

  return (
    <div className="bg-white/5 border border-white/10 rounded-xl p-4 flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-white/70">Content Library</h3>

      <p className="text-xs text-white/50">12 photos &middot; 3 videos &middot; 2 audio</p>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-xs">
          <span className="text-white/50">Storage</span>
          <span className="text-white/70">847 MB / 3 GB</span>
        </div>
        <div className="h-2 w-full rounded-full bg-white/5 overflow-hidden">
          <div
            className="h-full rounded-full bg-violet-500 transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => onToast('Coming soon in beta')}
        className="w-full text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg py-2 transition-colors mt-1"
      >
        + Add New Trigger
      </button>
    </div>
  );
}

// ─── Main Component ───

export default function DashboardManageTab() {
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <div className="flex flex-col gap-4">
      {/* Active Triggers */}
      <h3 className="text-sm font-semibold text-white/70">Active Triggers</h3>
      {DEMO_TRIGGERS.map((trigger) => (
        <TriggerCard key={trigger.id} trigger={trigger} onToast={showToast} />
      ))}

      {/* Content Library */}
      <ContentLibrary onToast={showToast} />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-white/10 backdrop-blur text-white text-sm rounded-xl px-4 py-2 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
