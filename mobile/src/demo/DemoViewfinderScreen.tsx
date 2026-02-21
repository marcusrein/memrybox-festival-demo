import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Camera, Check, RotateCcw, Focus } from 'lucide-react';
import type { Screen } from '../types';
import { addDemoUnlockedTrigger } from './demoData';

interface Props {
  onNavigate: (screen: Screen, params?: Record<string, unknown>) => void;
}

const REF_KEY = 'demo-viewfinder-ref';

function getStoredRef(): string | null {
  return localStorage.getItem(REF_KEY);
}

export default function DemoViewfinderScreen({ onNavigate }: Props) {
  const stored = getStoredRef();
  const [mode, setMode] = useState<'setup' | 'match'>(stored ? 'match' : 'setup');
  const [refImage, setRefImage] = useState<string | null>(stored);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [confidence, setConfidence] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const confidenceTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Start camera
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: 720, height: 960 },
        });
        if (!cancelled) setStream(s);
      } catch {
        // camera denied — handled gracefully
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Attach stream to video
  useEffect(() => {
    if (stream && videoRef.current) {
      videoRef.current.srcObject = stream;
    }
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [stream]);

  // Capture reference photo
  const handleCapture = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const v = videoRef.current;
    const c = canvasRef.current;
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0);
    const dataUrl = c.toDataURL('image/jpeg', 0.7);
    localStorage.setItem(REF_KEY, dataUrl);
    setRefImage(dataUrl);
    setMode('match');
  }, []);

  // Start scanning — confidence ramps up over ~2.5 seconds
  const handleStartScan = useCallback(() => {
    setIsScanning(true);
    setConfidence(0);
    let c = 0;
    confidenceTimer.current = setInterval(() => {
      // Random walk upward, reaching ~90 in ~2.5s
      c += 2.5 + Math.random() * 2;
      if (c >= 92) {
        c = 92;
        if (confidenceTimer.current) clearInterval(confidenceTimer.current);
        setConfidence(c);
        setUnlocked(true);
        addDemoUnlockedTrigger('viewfinder');
        setTimeout(() => onNavigate('demo-gallery', { unlockedBy: 'viewfinder' }), 1800);
        return;
      }
      setConfidence(c);
    }, 80);
  }, [onNavigate]);

  useEffect(() => {
    return () => {
      if (confidenceTimer.current) clearInterval(confidenceTimer.current);
    };
  }, []);

  const handleReset = () => {
    localStorage.removeItem(REF_KEY);
    setRefImage(null);
    setMode('setup');
    setConfidence(0);
    setIsScanning(false);
    if (confidenceTimer.current) clearInterval(confidenceTimer.current);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-amber-950/30 to-slate-950 text-white flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-5 pb-3 relative z-10">
        <button
          onClick={() => onNavigate('demo')}
          className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">
          {mode === 'setup' ? 'Set Reference View' : 'Viewfinder Match'}
        </h1>
      </div>

      {/* Camera viewfinder */}
      <div className="mx-4 rounded-2xl overflow-hidden border border-white/10 relative bg-black" style={{ height: 400 }}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover"
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Ghost overlay of reference image in match mode */}
        {mode === 'match' && refImage && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `url(${refImage})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              opacity: isScanning ? 0.15 : 0.3,
              transition: 'opacity 0.5s',
            }}
          />
        )}

        {/* Crosshair overlay */}
        {mode === 'match' && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-48 h-48 border-2 border-white/30 rounded-lg" />
            <Focus className="absolute w-10 h-10 text-white/20" />
          </div>
        )}

        {/* Confidence bar */}
        {isScanning && (
          <div className="absolute bottom-0 left-0 right-0 p-3">
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${confidence >= 70 ? 'bg-emerald-400' : 'bg-amber-400'}`}
                animate={{ width: `${confidence}%` }}
                transition={{ duration: 0.1 }}
              />
            </div>
            <p className="text-center text-xs mt-1.5 text-white/60">
              Matching... {Math.round(confidence)}%
            </p>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex-1 px-4 pt-5 pb-8 flex flex-col gap-4">
        {mode === 'setup' && (
          <>
            <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
              <p className="text-sm text-white/70 leading-relaxed">
                <strong className="text-white">Step 1:</strong> Point your camera at the scene you want to use as a trigger. This captures the reference view that attendees will need to match.
              </p>
            </div>
            <button
              onClick={handleCapture}
              disabled={!stream}
              className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 font-semibold transition-colors"
            >
              <Camera size={20} />
              Capture Reference View
            </button>
          </>
        )}

        {mode === 'match' && !unlocked && (
          <>
            {!isScanning ? (
              <>
                <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
                  <p className="text-sm text-white/70 leading-relaxed">
                    <strong className="text-white">Line up your view</strong> with the ghost overlay, then tap scan. The AI matches your camera angle to the reference.
                  </p>
                </div>
                <button
                  onClick={handleStartScan}
                  className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl bg-violet-600 hover:bg-violet-500 font-semibold transition-colors"
                >
                  <Focus size={20} />
                  Scan View
                </button>
              </>
            ) : (
              <div className="bg-white/5 rounded-2xl p-4 border border-white/10 text-center">
                <p className="text-sm text-white/60">Hold steady while the AI compares views...</p>
              </div>
            )}

            <button
              onClick={handleReset}
              className="flex items-center justify-center gap-1.5 text-sm text-white/40 hover:text-white/60 transition-colors"
            >
              <RotateCcw size={14} />
              Reset reference photo
            </button>
          </>
        )}

        {/* Thumbnail of reference if set */}
        {refImage && mode === 'match' && (
          <div className="bg-white/5 rounded-2xl p-3 border border-white/10 flex items-center gap-3">
            <img src={refImage} alt="Reference" className="w-16 h-16 rounded-lg object-cover" />
            <div>
              <p className="text-xs text-white/40 uppercase tracking-wider font-semibold">Reference View</p>
              <p className="text-sm text-white/70 mt-0.5">Align your camera to match</p>
            </div>
          </div>
        )}
      </div>

      {/* Success overlay */}
      <AnimatePresence>
        {unlocked && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.15 }}
              className="flex flex-col items-center gap-4"
            >
              <div className="w-20 h-20 rounded-full bg-emerald-500 flex items-center justify-center">
                <Check size={40} strokeWidth={3} />
              </div>
              <p className="text-2xl font-bold text-white">View Matched!</p>
              <p className="text-white/60 text-sm">92% confidence &middot; Opening gallery...</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
