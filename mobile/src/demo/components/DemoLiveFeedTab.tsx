import { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { DEMO_FEED, type DemoFeedItem } from '../demoData';

interface VisibleItem {
  key: string;
  icon: string;
  text: string;
  appearedAt: number;
}

function relativeTime(appearedAt: number, now: number): string {
  const seconds = Math.floor((now - appearedAt) / 1000);
  if (seconds < 3) return 'Just now';
  if (seconds < 60) return `${seconds}s ago`;
  return `${Math.floor(seconds / 60)}m ago`;
}

export default function DemoLiveFeedTab() {
  const [connectedCount, setConnectedCount] = useState(247);
  const [items, setItems] = useState<VisibleItem[]>([]);
  const [now, setNow] = useState(Date.now);
  const cycleRef = useRef(0);

  // Increment connected counter every 5s
  useEffect(() => {
    const id = setInterval(() => {
      setConnectedCount((c) => c + 1);
    }, 5000);
    return () => clearInterval(id);
  }, []);

  // Tick the relative-time display every second
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Schedule feed items to appear based on delayMs, then loop
  const scheduleCycle = useCallback((cycle: number, feed: DemoFeedItem[]) => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const baseOffset = cycle * (feed[feed.length - 1].delayMs + 3000);

    feed.forEach((item) => {
      const timer = setTimeout(() => {
        if (cycleRef.current < cycle) return;

        const entry: VisibleItem = {
          key: `${item.id}-${cycle}`,
          icon: item.icon,
          text: item.text,
          appearedAt: Date.now(),
        };
        setItems((prev) => [entry, ...prev].slice(0, 20));
      }, baseOffset + item.delayMs);

      timers.push(timer);
    });

    const maxDelay = feed[feed.length - 1].delayMs;
    const nextTimer = setTimeout(() => {
      cycleRef.current = cycle + 1;
      scheduleCycle(cycle + 1, shuffle(feed));
    }, baseOffset + maxDelay + 3000);

    timers.push(nextTimer);
    return timers;
  }, []);

  useEffect(() => {
    const timers = scheduleCycle(0, DEMO_FEED);
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Live Activity</h2>
          <p className="text-white/40 text-xs mt-0.5">Real-time festival activity.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <span className="text-xs text-white/40">
            {connectedCount} online
          </span>
        </div>
      </div>

      {/* Feed */}
      <div className="space-y-2 overflow-y-auto max-h-[60vh]">
        {items.map((item) => (
          <motion.div
            key={item.key}
            initial={{ x: -16, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="flex items-center gap-3 bg-zinc-900/80 border border-white/[0.04] rounded-xl px-4 py-3"
          >
            <span className="text-base shrink-0">{item.icon}</span>
            <span className="text-sm text-white/60 flex-1 min-w-0 truncate">
              {item.text}
            </span>
            <span className="text-[10px] text-white/25 shrink-0">
              {relativeTime(item.appearedAt, now)}
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

/** Fisher-Yates shuffle, returns a new array */
function shuffle<T>(arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
