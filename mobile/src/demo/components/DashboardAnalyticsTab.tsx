import { motion } from 'framer-motion';
import { DEMO_TRIGGER_BREAKDOWN, DEMO_FUNNEL, DEMO_TOP_CONTENT } from '../demoData';

// ─── Trigger Type Breakdown ───

function TriggerBreakdown() {
  return (
    <div className="bg-white/5 border border-white/10 rounded-xl p-4">
      <h3 className="text-sm font-semibold text-white/70 mb-3">Trigger Type Breakdown</h3>
      <div className="flex flex-col gap-3">
        {DEMO_TRIGGER_BREAKDOWN.map((item) => (
          <div key={item.type} className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/60">{item.type}</span>
              <span className="text-white font-semibold">{item.pct}%</span>
            </div>
            <div className="h-3 w-full rounded-full bg-white/5 overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${item.color}`}
                initial={{ width: 0 }}
                animate={{ width: `${item.pct}%` }}
                transition={{ duration: 1, ease: 'easeOut' }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Engagement Funnel ───

const FUNNEL_COLORS = [
  'bg-violet-500',
  'bg-violet-600',
  'bg-violet-700',
  'bg-violet-800',
  'bg-violet-900',
];

function EngagementFunnel() {
  return (
    <div className="bg-white/5 border border-white/10 rounded-xl p-4">
      <h3 className="text-sm font-semibold text-white/70 mb-3">Engagement Funnel</h3>
      <div className="flex flex-col gap-2">
        {DEMO_FUNNEL.map((step, i) => (
          <div key={step.stage} className="flex items-center gap-3">
            <span className="text-xs text-white/50 w-24 shrink-0 truncate">{step.stage}</span>
            <div className="flex-1 h-5 rounded bg-white/5 overflow-hidden">
              <motion.div
                className={`h-full rounded ${FUNNEL_COLORS[i] ?? 'bg-violet-500'}`}
                initial={{ width: 0 }}
                animate={{ width: `${step.pct}%` }}
                transition={{ duration: 1, delay: i * 0.1, ease: 'easeOut' }}
              />
            </div>
            <span className="text-xs text-white/70 w-20 text-right shrink-0">
              {step.value.toLocaleString()} ({step.pct}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Top Content ───

const TYPE_ICONS: Record<string, string> = {
  video: '\uD83C\uDFAC',  // 🎬
  photo: '\uD83D\uDCF8',  // 📸
  audio: '\uD83D\uDD0A',  // 🔊
  text: '\uD83D\uDCCB',   // 📋
};

function TopContent() {
  return (
    <div className="bg-white/5 border border-white/10 rounded-xl p-4">
      <h3 className="text-sm font-semibold text-white/70 mb-3">Top Content</h3>
      <div className="flex flex-col gap-2">
        {DEMO_TOP_CONTENT.map((item, i) => (
          <div key={item.title} className="flex items-center gap-3 py-1">
            <span className="text-sm font-bold text-white/30 w-5 text-center">{i + 1}</span>
            <span className="text-base w-6 text-center">{TYPE_ICONS[item.type] ?? ''}</span>
            <span className="flex-1 text-sm text-white truncate">{item.title}</span>
            <span className="text-xs text-white/40 shrink-0">{item.views} views</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Bottom Metrics ───

function BottomMetrics() {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="bg-white/5 border border-white/10 rounded-xl p-4 text-center">
        <p className="text-xs text-white/50 uppercase tracking-wide">Avg Session</p>
        <p className="text-xl font-bold text-white mt-1">4m 12s</p>
      </div>
      <div className="bg-white/5 border border-white/10 rounded-xl p-4 text-center">
        <p className="text-xs text-white/50 uppercase tracking-wide">Return Rate</p>
        <p className="text-xl font-bold text-white mt-1">34%</p>
      </div>
    </div>
  );
}

// ─── Main Component ───

export default function DashboardAnalyticsTab() {
  return (
    <div className="flex flex-col gap-4">
      <TriggerBreakdown />
      <EngagementFunnel />
      <TopContent />
      <BottomMetrics />
    </div>
  );
}
