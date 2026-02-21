import { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Smartphone, Check, AlertCircle } from 'lucide-react';
import type { Gate } from '../demoData';

interface DemoShakeGateProps {
  gate: Gate;
  onComplete: () => void;
}

export default function DemoShakeGate({ gate, onComplete }: DemoShakeGateProps) {
  const [shakeProgress, setShakeProgress] = useState(0);
  const [isShaking, setIsShaking] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(false);
  
  const lastShakeTime = useRef(0);
  const shakeCount = useRef(0);
  const progressRef = useRef(0);
  const decayInterval = useRef<ReturnType<typeof setInterval>>();
  const listenerAttached = useRef(false);

  const threshold = (gate.config?.threshold as number) || 15;
  const requiredShakes = (gate.config?.duration as number) ? Math.floor((gate.config.duration as number) / 300) : 10;

  const handleShake = useCallback((event: DeviceMotionEvent) => {
    const { accelerationIncludingGravity } = event;
    if (!accelerationIncludingGravity) return;

    const { x, y, z } = accelerationIncludingGravity;
    if (x === null || y === null || z === null) return;

    const acceleration = Math.sqrt(x * x + y * y + z * z);
    const now = Date.now();

    if (acceleration > threshold && now - lastShakeTime.current > 100) {
      lastShakeTime.current = now;
      shakeCount.current++;
      setIsShaking(true);

      progressRef.current = Math.min(100, (shakeCount.current / requiredShakes) * 100);
      setShakeProgress(progressRef.current);

      setTimeout(() => setIsShaking(false), 100);

      if (shakeCount.current >= requiredShakes && !completed) {
        setCompleted(true);
        setTimeout(onComplete, 800);
      }
    }
  }, [threshold, requiredShakes, completed, onComplete]);

  // Check if DeviceMotionEvent is available (not on desktop/SSR)
  const hasDeviceMotion = typeof window !== 'undefined' && 'DeviceMotionEvent' in window;

  // Request permission for iOS 13+
  const requestPermission = useCallback(async () => {
    if (!hasDeviceMotion) return;
    
    const DME = window.DeviceMotionEvent as any;
    if (typeof DME?.requestPermission === 'function') {
      try {
        const permission = await DME.requestPermission();
        if (permission === 'granted') {
          window.addEventListener('devicemotion', handleShake);
          listenerAttached.current = true;
          setNeedsPermission(false);
        } else {
          setPermissionDenied(true);
        }
      } catch {
        setPermissionDenied(true);
      }
    }
  }, [handleShake, hasDeviceMotion]);

  // Start listening
  useEffect(() => {
    if (!hasDeviceMotion) return;
    
    const DME = window.DeviceMotionEvent as any;
    // Check if we need permission (iOS 13+)
    if (typeof DME?.requestPermission === 'function') {
      setNeedsPermission(true);
    } else {
      window.addEventListener('devicemotion', handleShake);
      listenerAttached.current = true;
    }

    // Decay progress slowly if not shaking
    decayInterval.current = setInterval(() => {
      if (Date.now() - lastShakeTime.current > 500 && progressRef.current > 0) {
        progressRef.current = Math.max(0, progressRef.current - 2);
        setShakeProgress(progressRef.current);
      }
    }, 100);

    return () => {
      if (listenerAttached.current) {
        window.removeEventListener('devicemotion', handleShake);
      }
      if (decayInterval.current) clearInterval(decayInterval.current);
    };
  }, [handleShake, hasDeviceMotion]);

  // Demo fallback for desktop
  const handleDemoClick = useCallback(() => {
    shakeCount.current++;
    progressRef.current = Math.min(100, (shakeCount.current / requiredShakes) * 100);
    setShakeProgress(progressRef.current);
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 100);

    if (shakeCount.current >= requiredShakes && !completed) {
      setCompleted(true);
      setTimeout(onComplete, 800);
    }
  }, [requiredShakes, completed, onComplete]);

  return (
    <div className="bg-zinc-900 rounded-2xl border border-white/10 p-6">
      <div className="text-center mb-6">
        <div className={`
          inline-flex items-center justify-center w-20 h-20 rounded-2xl mb-4 transition-all
          ${completed 
            ? 'bg-emerald-500/20' 
            : isShaking 
              ? 'bg-orange-500/30 scale-110' 
              : 'bg-purple-500/20'
          }
        `}>
          {completed ? (
            <Check size={40} className="text-emerald-400" />
          ) : (
            <motion.div
              animate={isShaking ? { rotate: [-10, 10, -10, 10, 0], scale: 1.1 } : {}}
              transition={{ duration: 0.3 }}
            >
              <Smartphone size={40} className={isShaking ? 'text-orange-400' : 'text-purple-400'} />
            </motion.div>
          )}
        </div>
        
        <h3 className="text-lg !font-bold !font-sans !text-white mb-1">{gate.title}</h3>
        <p className="text-sm text-white/60">{gate.description}</p>
      </div>

      {/* Progress */}
      <div className="mb-4">
        <div className="h-3 bg-white/10 rounded-full overflow-hidden">
          <motion.div
            className={`h-full rounded-full ${
              completed ? 'bg-emerald-500' : 'bg-gradient-to-r from-orange-500 to-pink-500'
            }`}
            animate={{ width: `${shakeProgress}%` }}
            transition={{ duration: 0.1 }}
          />
        </div>
        <p className="text-center text-xs text-white/40 mt-2">
          {completed ? 'Shake detected!' : `${Math.round(shakeProgress)}% - Keep shaking!`}
        </p>
      </div>

      {/* iOS Permission Request */}
      {needsPermission && !permissionDenied && (
        <button
          onClick={requestPermission}
          className="w-full py-3 bg-purple-600 hover:bg-purple-500 rounded-xl font-semibold transition-colors mb-3"
        >
          Enable Motion Detection
        </button>
      )}

      {/* Permission denied warning */}
      {permissionDenied && (
        <div className="flex items-center gap-2 text-amber-400 text-sm bg-amber-500/10 rounded-xl p-3 mb-4">
          <AlertCircle size={16} />
          <span>Motion permission denied. Use tap fallback below.</span>
        </div>
      )}

      {/* Desktop/fallback tap button */}
      <div className="text-center">
        <p className="text-xs text-white/40 mb-3">
          On desktop? Tap rapidly to simulate shaking:
        </p>
        <button
          onClick={handleDemoClick}
          disabled={completed}
          className="group relative overflow-hidden rounded-xl font-semibold transition-all active:scale-95 disabled:opacity-80"
        >
          {/* Gradient background */}
          <div className={`absolute inset-0 ${completed ? 'bg-emerald-500' : 'bg-gradient-to-r from-orange-500 via-pink-500 to-violet-500'}`} />
          {/* Shine effect */}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
          {/* Content */}
          <div className="relative px-8 py-3.5">
            {completed ? '✓ Completed!' : '📳 Tap to Shake'}
          </div>
        </button>
      </div>

      {/* Visual feedback */}
      {isShaking && !completed && (
        <motion.div
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          className="text-center text-orange-400 font-bold mt-4"
        >
          📳 SHAKE!
        </motion.div>
      )}
    </div>
  );
}
