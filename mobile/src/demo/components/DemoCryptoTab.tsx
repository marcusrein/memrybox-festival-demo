import { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  isDemoTokenClaimed,
  claimDemoToken,
  DEMO_RECENT_CLAIMS,
} from '../demoData';

export default function DemoCryptoTab() {
  const [claimed, setClaimed] = useState(isDemoTokenClaimed);
  const [visibleClaims, setVisibleClaims] = useState(0);

  useEffect(() => {
    if (visibleClaims >= DEMO_RECENT_CLAIMS.length) return;

    const timer = setTimeout(() => {
      setVisibleClaims((v) => v + 1);
    }, 2000);

    return () => clearTimeout(timer);
  }, [visibleClaims]);

  const handleClaim = () => {
    confetti({
      particleCount: 120,
      spread: 80,
      origin: { y: 0.65 },
    });
    claimDemoToken();
    setClaimed(true);
  };

  return (
    <>
      <style>{`
        @keyframes shimmer {
          0% { --angle: 0deg; }
          100% { --angle: 360deg; }
        }
        @property --angle {
          syntax: '<angle>';
          initial-value: 135deg;
          inherits: false;
        }
        .holo-border {
          background: linear-gradient(var(--angle, 135deg), #7c3aed, #06b6d4, #f59e0b, #ec4899, #7c3aed);
          animation: shimmer 3s linear infinite;
        }
        @keyframes fadeSlideIn {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <div className="flex flex-col items-center gap-6">
        {/* Section header */}
        <div className="w-full">
          <h2 className="text-xl font-bold text-white">Digital Prizes</h2>
          <p className="text-white/40 text-xs mt-0.5">Exclusive collectibles for attendees.</p>
        </div>

        {/* Holographic card */}
        <div className="holo-border rounded-2xl p-[2px] w-full max-w-xs">
          <div className="bg-zinc-950 rounded-[14px] p-6 flex flex-col items-center gap-4">
            <p className="text-[10px] tracking-[0.3em] text-white/30 uppercase">
              Soundwave 2026
            </p>
            <p className="text-lg font-bold text-white">
              VIP Commemorative Token
            </p>
            <p className="text-sm text-white/30 font-mono">#0042 of 500</p>

            {/* Status */}
            <div className="flex items-center gap-2">
              {claimed ? (
                <>
                  <svg
                    className="w-4 h-4 text-emerald-400"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span className="text-sm text-emerald-400 font-semibold">
                    Claimed
                  </span>
                </>
              ) : (
                <>
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                  </span>
                  <span className="text-sm text-emerald-400 font-semibold">
                    Available to Claim
                  </span>
                </>
              )}
            </div>

            {/* Button */}
            {claimed ? (
              <button
                type="button"
                className="w-full rounded-xl bg-white/5 border border-white/[0.06] py-3 text-sm font-semibold text-white/60 transition-colors hover:bg-white/10"
              >
                View in Wallet
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClaim}
                className="w-full rounded-xl bg-white py-3 text-sm font-bold text-black transition-opacity hover:opacity-90"
              >
                Claim Token
              </button>
            )}
          </div>
        </div>

        {/* Recent claims */}
        <div className="w-full max-w-xs">
          <h4 className="text-xs font-semibold text-white/30 uppercase tracking-wide mb-3">
            Recent Claims
          </h4>
          <div className="space-y-2">
            {DEMO_RECENT_CLAIMS.slice(0, visibleClaims).map((claim, i) => (
              <div
                key={i}
                className="flex items-center justify-between bg-zinc-900/80 border border-white/[0.04] rounded-xl px-4 py-2.5 animate-[fadeSlideIn_0.3s_ease-out]"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm">🎁</span>
                  <span className="text-sm font-medium text-white">
                    {claim.user}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-white/20 font-mono">
                    #{String(claim.tokenNum).padStart(4, '0')}
                  </span>
                  <span className="text-[10px] text-white/25">
                    {claim.timeAgo}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
