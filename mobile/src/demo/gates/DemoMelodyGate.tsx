import { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Music, Mic, Check, Volume2 } from 'lucide-react';
import type { Gate } from '../demoData';

interface DemoMelodyGateProps {
  gate: Gate;
  onComplete: () => void;
}

// TML-inspired melody pattern
const MELODY_BARS = [0.3, 0.6, 0.8, 0.5, 0.9, 0.4, 0.7, 1.0, 0.6, 0.3, 0.5, 0.8, 0.4, 0.7, 0.9, 0.5];
const NOTES = [262, 330, 392, 330, 440, 294, 349, 523, 330, 262, 294, 392, 262, 349, 440, 330];

export default function DemoMelodyGate({ gate, onComplete }: DemoMelodyGateProps) {
  const [phase, setPhase] = useState<'intro' | 'listening' | 'matched'>('intro');
  const [activeBars, setActiveBars] = useState<boolean[]>(new Array(MELODY_BARS.length).fill(false));
  const [matchProgress, setMatchProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const progressTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Play reference melody
  const playMelody = useCallback(() => {
    setIsPlaying(true);
    const ctx = new AudioContext();
    const noteLength = 0.22;

    const gain = ctx.createGain();
    gain.gain.value = 0.15;
    gain.connect(ctx.destination);

    NOTES.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start(ctx.currentTime + i * noteLength);
      osc.stop(ctx.currentTime + i * noteLength + noteLength * 0.8);

      setTimeout(() => {
        setActiveBars(prev => {
          const next = [...prev];
          next[i] = true;
          return next;
        });
      }, i * noteLength * 1000);
    });

    setTimeout(() => {
      setIsPlaying(false);
      setActiveBars(new Array(MELODY_BARS.length).fill(false));
      ctx.close();
    }, NOTES.length * noteLength * 1000 + 300);
  }, []);

  // Start listening for audio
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

      // Animate bars based on audio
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

      // Progress based on audio detection
      let progress = 0;
      progressTimerRef.current = setInterval(() => {
        analyser.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;

        if (avg > 15) {
          progress += 3 + Math.random() * 2;
        } else {
          progress = Math.max(0, progress - 0.5);
        }

        if (progress >= 100) {
          progress = 100;
          setMatchProgress(100);
          if (progressTimerRef.current) clearInterval(progressTimerRef.current);
          cancelAnimationFrame(rafRef.current);

          setPhase('matched');
          stream.getTracks().forEach(t => t.stop());
          ctx.close();
          setTimeout(onComplete, 1200);
          return;
        }
        setMatchProgress(progress);
      }, 100);
    } catch {
      // Mic denied - auto progress for demo
      let progress = 0;
      progressTimerRef.current = setInterval(() => {
        progress += 1.5;
        if (progress >= 100) {
          setMatchProgress(100);
          if (progressTimerRef.current) clearInterval(progressTimerRef.current);
          setPhase('matched');
          setTimeout(onComplete, 1200);
          return;
        }
        setMatchProgress(progress);
        setActiveBars(MELODY_BARS.map(() => Math.random() > 0.4));
      }, 100);
    }
  }, [onComplete]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach(t => t.stop());
      audioCtxRef.current?.close();
    };
  }, []);

  return (
    <div className="bg-zinc-900 rounded-2xl border border-white/10 p-6">
      <div className="text-center mb-6">
        <div className={`
          inline-flex items-center justify-center w-20 h-20 rounded-2xl mb-4
          ${phase === 'matched' ? 'bg-emerald-500/20' : 'bg-rose-500/20'}
        `}>
          {phase === 'matched' ? (
            <Check size={40} className="text-emerald-400" />
          ) : (
            <Music size={40} className="text-rose-400" />
          )}
        </div>
        
        <h3 className="text-lg !font-bold !font-sans !text-white mb-1">{gate.title}</h3>
        <p className="text-sm text-white/60">{gate.description}</p>
      </div>

      {/* Visualizer */}
      <div className="bg-black/30 rounded-xl p-4 mb-4">
        <div className="flex items-end gap-1 h-16 justify-center">
          {MELODY_BARS.map((height, i) => (
            <motion.div
              key={i}
              className={`w-3 rounded-t-sm transition-colors duration-100 ${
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
        <p className="text-xs text-white/40 text-center mt-3">
          {phase === 'intro' && 'Listen to the melody, then sing it back'}
          {phase === 'listening' && 'Listening... sing or hum the melody'}
          {phase === 'matched' && '✓ Melody matched!'}
        </p>
      </div>

      {/* Progress bar during listening */}
      {phase === 'listening' && (
        <div className="mb-4">
          <div className="h-2 bg-white/10 rounded-full overflow-hidden">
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
      {phase === 'intro' && (
        <div className="space-y-3">
          <button
            onClick={playMelody}
            disabled={isPlaying}
            className="w-full flex items-center justify-center gap-2 py-3 bg-white/10 hover:bg-white/15 disabled:opacity-50 rounded-xl font-medium transition-colors"
          >
            <Volume2 size={18} />
            {isPlaying ? 'Playing...' : 'Play Melody'}
          </button>

          <button
            onClick={startListening}
            className="group relative w-full overflow-hidden rounded-xl font-semibold transition-all active:scale-[0.98]"
          >
            {/* Gradient background */}
            <div className="absolute inset-0 bg-gradient-to-r from-rose-500 via-pink-500 to-orange-500" />
            {/* Shine effect */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
            {/* Content */}
            <div className="relative flex items-center justify-center gap-2 py-4 px-6">
              <Mic size={18} />
              <span>Start Singing</span>
            </div>
          </button>
        </div>
      )}

      {phase === 'listening' && (
        <div className="bg-rose-500/10 rounded-xl p-3 text-center">
          <div className="flex items-center justify-center gap-2 text-rose-400">
            <Mic size={16} className="animate-pulse" />
            <span className="text-sm font-medium">Microphone active</span>
          </div>
          <p className="text-xs text-white/40 mt-1">Sing, hum, or whistle the melody</p>
        </div>
      )}

      {phase === 'matched' && (
        <div className="text-center">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="inline-flex items-center gap-2 text-emerald-400 font-semibold"
          >
            <Check size={20} />
            Melody matched!
          </motion.div>
        </div>
      )}
    </div>
  );
}
