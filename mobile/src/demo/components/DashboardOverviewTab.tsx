import { useEffect, useRef, useState } from 'react';
import { DEMO_KPIS, DEMO_CHART_DATA, DEMO_TOP_OBJECTS } from '../demoData';

// ─── Helpers ───

function formatValue(value: number): string {
  if (value > 999) {
    return (value / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
  }
  return String(value);
}

// ─── Animated KPI Card ───

function KPICard({ label, value, suffix }: { label: string; value: number; suffix?: string }) {
  const [display, setDisplay] = useState(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const duration = 1500;
    let start: number | null = null;

    function tick(ts: number) {
      if (start === null) start = ts;
      const elapsed = ts - start;
      const progress = Math.min(elapsed / duration, 1);
      // ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(eased * value));

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    }

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value]);

  return (
    <div className="bg-white/5 border border-white/10 rounded-xl p-4 flex flex-col gap-1">
      <span className="text-xs text-white/50 uppercase tracking-wide">{label}</span>
      <span className="text-2xl font-bold text-white">
        {suffix ? display + suffix : formatValue(display)}
      </span>
    </div>
  );
}

// ─── SVG Line Chart ───

function ScansChart() {
  const maxScans = Math.max(...DEMO_CHART_DATA.map((d) => d.scans));
  const padding = { top: 10, bottom: 30, left: 0, right: 0 };
  const chartW = 400;
  const chartH = 150;
  const plotW = chartW - padding.left - padding.right;
  const plotH = chartH - padding.top - padding.bottom;

  const points = DEMO_CHART_DATA.map((d, i) => {
    const x = padding.left + (i / (DEMO_CHART_DATA.length - 1)) * plotW;
    const y = padding.top + plotH - (d.scans / maxScans) * plotH;
    return { x, y };
  });

  const lineStr = points.map((p) => `${p.x},${p.y}`).join(' ');
  const fillStr = [
    `${points[0].x},${padding.top + plotH}`,
    ...points.map((p) => `${p.x},${p.y}`),
    `${points[points.length - 1].x},${padding.top + plotH}`,
  ].join(' ');

  return (
    <div className="bg-white/5 border border-white/10 rounded-xl p-4">
      <h3 className="text-sm font-semibold text-white/70 mb-3">Scans Over Time</h3>
      <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full" preserveAspectRatio="none">
        <defs>
          <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(139,92,246)" stopOpacity="0.2" />
            <stop offset="100%" stopColor="rgb(139,92,246)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={fillStr} fill="url(#chart-fill)" />
        <polyline
          points={lineStr}
          fill="none"
          stroke="rgb(167,139,250)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="3" fill="rgb(167,139,250)" />
        ))}
        {DEMO_CHART_DATA.map((d, i) => {
          const x = padding.left + (i / (DEMO_CHART_DATA.length - 1)) * plotW;
          return (
            <text
              key={i}
              x={x}
              y={chartH - 4}
              textAnchor="middle"
              className="fill-white/40"
              fontSize="9"
            >
              {d.hour}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

// ─── Top Objects ───

const TYPE_BADGE_COLORS: Record<string, string> = {
  object: 'bg-violet-500/20 text-violet-300',
  location: 'bg-blue-500/20 text-blue-300',
  qr: 'bg-emerald-500/20 text-emerald-300',
};

function TopObjects() {
  return (
    <div className="bg-white/5 border border-white/10 rounded-xl p-4">
      <h3 className="text-sm font-semibold text-white/70 mb-3">Top Scanned Objects</h3>
      <div className="flex flex-col gap-3">
        {DEMO_TOP_OBJECTS.map((obj, i) => (
          <div key={obj.name} className="flex items-center gap-3">
            <span className="text-lg font-bold text-white/30 w-6 text-center">{i + 1}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{obj.name}</p>
              <p className="text-xs text-white/40">{formatValue(obj.scans)} scans</p>
            </div>
            <span
              className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${TYPE_BADGE_COLORS[obj.type] ?? ''}`}
            >
              {obj.type}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main Component ───

export default function DashboardOverviewTab() {
  return (
    <div className="flex flex-col gap-4">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {DEMO_KPIS.map((kpi) => (
          <KPICard key={kpi.label} label={kpi.label} value={kpi.value} suffix={kpi.suffix} />
        ))}
      </div>

      {/* Chart */}
      <ScansChart />

      {/* Top Objects */}
      <TopObjects />
    </div>
  );
}
