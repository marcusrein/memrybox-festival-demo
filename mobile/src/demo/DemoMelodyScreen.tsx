import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Mic, Check, Volume2, Music } from 'lucide-react';
import type { Screen } from '../types';
import { addDemoUnlockedTrigger } from './demoData';

interface Props {
  onNavigate: (screen: Screen, params?: Record<string, unknown>) => void;
}

// Simple melody pattern — 8 bars shown as heights (0-1)
const MELODY_BARS = [0.3, 0.6, 0.8, 0.5, 0.9, 0.4, 0.7, 1.0, 0.6, 0.3, 0.5, 0.8, 0.4, 0.7, 0.9, 0.5];

export default function DemoMelodyScreen({ onNavigate }: Props) {
  const [phase, setPhase] = useState<'intro' | 'listening' | 'matched'>('intro');
  const [activeBars, setActiveBars] = useState<boolean[]>(new Array(MELODY_BARS.length).fill(false));
  const [matchProgress, setMatchProgress] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const progressTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Play the reference melody using Web Audio API oscillator
  const playMelody = useCallback(() => {
    setIsPlaying(true);
    const ctx = new AudioContext();
    const notes = [262, 330, 392, 330, 440, 294, 349, 523, 330, 262, 294, 392, 262, 349, 440, 330]; // C major-ish
    const noteLength = 0.22;

    const gain = ctx.createGain();
    gain.gain.value = 0.15;
    gain.connect(ctx.destination);

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start(ctx.currentTime + i * noteLength);
      osc.stop(ctx.currentTime + i * noteLength + noteLength * 0.8);

      // Light up corresponding bar
      setTimeout(() => {
        setActiveBars((prev) => {
          const next = [...prev];
          next[i] = true;
          return next;
        });
      }, i * noteLength * 1000);
    });

    // Reset after melody finishes
    setTimeout(() => {
      setIsPlaying(false);
      setActiveBars(new Array(MELODY_BARS.length).fill(false));
      ctx.close();
    }, notes.length * noteLength * 1000 + 300);
  }, []);

  // Start listening for audio input
  const startListening = useCallback(async () => {
    setPhase('listening');
    setMatchProgress(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyserRef.current = analyser;
      analyser.fftSize = 256;
      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      // Animate bars based on actual audio input
      const animate = () => {
        analyser.getByteFrequencyData(dataArray);
        const newBars = MELODY_BARS.map((_, i) => {
          const idx = Math.floor((i / MELODY_BARS.length) * dataArray.length);
          return dataArray[idx] > 40;
        });
        setActiveBars(newBars);
        rafRef.current = requestAnimationFrame(animate);
      };
      animate();

      // Progress ramps up as long as audio is detected (~3 seconds to match)
      let progress = 0;
      progressTimerRef.current = setInterval(() => {
        analyser.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;

        if (avg > 15) {
          // Audio detected — progress increases
          progress += 3 + Math.random() * 2;
        } else {
          // Silence — progress slowly decreases
          progress = Math.max(0, progress - 0.5);
        }

        if (progress >= 100) {
          progress = 100;
          setMatchProgress(100);
          if (progressTimerRef.current) clearInterval(progressTimerRef.current);
          cancelAnimationFrame(rafRef.current);

          // Success!
          setPhase('matched');
          setUnlocked(true);
          addDemoUnlockedTrigger('melody');
          stream.getTracks().forEach((t) => t.stop());
          ctx.close();
          setTimeout(() => onNavigate('demo-gallery', { unlockedBy: 'melody' }), 1800);
          return;
        }
        setMatchProgress(progress);
      }, 100);
    } catch {
      // Mic denied — fall back to auto-progress after a delay
      setPhase('listening');
      let progress = 0;
      progressTimerRef.current = setInterval(() => {
        progress += 1.5;
        if (progress >= 100) {
          progress = 100;
          setMatchProgress(100);
          if (progressTimerRef.current) clearInterval(progressTimerRef.current);
          setPhase('matched');
          setUnlocked(true);
          addDemoUnlockedTrigger('melody');
          setTimeout(() => onNavigate('demo-gallery', { unlockedBy: 'melody' }), 1800);
          return;
        }
        setMatchProgress(progress);
        // Fake bar animation
        setActiveBars(MELODY_BARS.map(() => Math.random() > 0.4));
      }, 100);
    }
  }, [onNavigate]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close();
    };
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-rose-950/30 to-slate-950 text-white flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-5 pb-3">
        <button
          onClick={() => onNavigate('demo')}
          className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">Sing the Melody</h1>
      </div>

      {/* Melody visualizer */}
      <div className="mx-4 rounded-2xl overflow-hidden border border-white/10 bg-black/40 p-6 flex flex-col items-center justify-center" style={{ height: 280 }}>
        {/* Note icon */}
        <Music className="w-8 h-8 text-rose-400/60 mb-4" />

        {/* Bar visualizer */}
        <div className="flex items-end gap-1.5 h-24 w-full max-w-[280px]">
          {MELODY_BARS.map((height, i) => (
            <motion.div
              key={i}
              className={`flex-1 rounded-t-sm transition-colors duration-100 ${
                activeBars[i]
                  ? 'bg-gradient-to-t from-rose-500 to-amber-400'
                  : 'bg-white/10'
              }`}
              animate={{
                height: activeBars[i] ? `${height * 100}%` : `${height * 30}%`,
              }}
              transition={{ duration: 0.1 }}
            />
          ))}
        </div>

        {/* Status text */}
        <p className="text-sm text-white/40 mt-5">
          {phase === 'intro' && 'Listen to the melody, then sing it back'}
          {phase === 'listening' && 'Listening... sing or hum the melody'}
          {phase === 'matched' && 'Melody matched!'}
        </p>
      </div>

      {/* Progress bar */}
      {phase === 'listening' && (
        <div className="mx-4 mt-4">
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <motion.div
              className={`h-full rounded-full ${matchProgress >= 80 ? 'bg-emerald-400' : 'bg-rose-400'}`}
              animate={{ width: `${matchProgress}%` }}
              transition={{ duration: 0.15 }}
            />
          </div>
          <p className="text-center text-xs mt-1.5 text-white/50">
            {Math.round(matchProgress)}% matched
          </p>
        </div>
      )}

      {/* Controls */}
      <div className="flex-1 px-4 pt-5 pb-8 flex flex-col gap-4">
        {phase === 'intro' && (
          <>
            <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
              <p className="text-sm text-white/70 leading-relaxed">
                <strong className="text-white">How it works:</strong> First listen to the reference melody, then sing or hum it back. The AI matches your voice to the pattern.
              </p>
            </div>

            <button
              onClick={playMelody}
              disabled={isPlaying}
              className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 font-semibold transition-colors disabled:opacity-50"
            >
              <Volume2 size={20} />
              {isPlaying ? 'Playing...' : 'Play Melody'}
            </button>

            <button
              onClick={startListening}
              className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 font-semibold transition-colors"
            >
              <Mic size={20} />
              Start Singing
            </button>
          </>
        )}

        {phase === 'listening' && (
          <div className="bg-white/5 rounded-2xl p-4 border border-white/10 text-center">
            <div className="inline-flex items-center gap-2 text-rose-400">
              <Mic size={18} className="animate-pulse" />
              <span className="text-sm font-medium">Microphone active</span>
            </div>
            <p className="text-xs text-white/40 mt-2">Sing, hum, or whistle the melody</p>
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
              <p className="text-2xl font-bold text-white">Melody Matched!</p>
              <p className="text-white/60 text-sm">Opening gallery...</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
