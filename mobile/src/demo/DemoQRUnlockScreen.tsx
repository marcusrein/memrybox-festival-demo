import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Camera, CameraOff, Check, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import jsQR from 'jsqr';
import type { Screen } from '../types';
import { DEMO_QR_VALUE, addDemoUnlockedTrigger } from './demoData';

interface DemoQRUnlockScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, unknown>) => void;
}

export default function DemoQRUnlockScreen({ onNavigate }: DemoQRUnlockScreenProps) {
  const [cameraActive, setCameraActive] = useState(false);
  const [success, setSuccess] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopCamera = useCallback(() => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const handleUnlock = useCallback(() => {
    stopCamera();
    addDemoUnlockedTrigger('qr');
    setSuccess(true);
    setTimeout(() => {
      onNavigate('demo-gallery');
    }, 1500);
  }, [stopCamera, onNavigate]);

  const startScanning = useCallback(
    (video: HTMLVideoElement, canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      scanIntervalRef.current = setInterval(() => {
        if (video.readyState < video.HAVE_ENOUGH_DATA) return;

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);

        if (code?.data?.startsWith('memrybox-demo://')) {
          handleUnlock();
        }
      }, 250);
    },
    [handleUnlock]
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraActive(true);

        if (canvasRef.current) {
          startScanning(videoRef.current, canvasRef.current);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Camera access denied';
      setCameraError(message);
      setCameraActive(false);
    }
  }, [startScanning]);

  const toggleCamera = useCallback(() => {
    if (cameraActive) {
      stopCamera();
    } else {
      void startCamera();
    }
  }, [cameraActive, stopCamera, startCamera]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (scanIntervalRef.current) {
        clearInterval(scanIntervalRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="min-h-screen bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-950 text-white"
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-6 pb-4">
        <button
          onClick={() => onNavigate('demo')}
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-semibold">QR Code Unlock</h1>
      </div>

      <div className="px-4 pb-8 space-y-6">
        {/* QR Display Section */}
        <AnimatePresence mode="wait">
          {!success ? (
            <motion.div
              key="qr-flow"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.4 }}
              className="space-y-6"
            >
              <div className="flex flex-col items-center">
                <div className="bg-white rounded-2xl p-5 shadow-lg shadow-emerald-500/10">
                  <QRCodeSVG
                    value={DEMO_QR_VALUE}
                    size={200}
                    bgColor="#FFFFFF"
                    fgColor="#0f172a"
                    level="M"
                  />
                </div>
                <div className="flex items-center gap-2 mt-4 text-sm text-emerald-300/80">
                  <Smartphone className="w-4 h-4" />
                  <span>Show this on another screen, then scan it below</span>
                </div>
              </div>

              {/* Divider */}
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-xs text-white/40 uppercase tracking-wider">or</span>
                <div className="flex-1 h-px bg-white/10" />
              </div>

              {/* Camera Scanner Section */}
              <div className="space-y-3">
                <button
                  onClick={toggleCamera}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 transition-colors font-medium"
                >
                  {cameraActive ? (
                    <>
                      <CameraOff className="w-5 h-5" />
                      Stop Camera
                    </>
                  ) : (
                    <>
                      <Camera className="w-5 h-5" />
                      Scan QR Code
                    </>
                  )}
                </button>

                {cameraError && (
                  <p className="text-sm text-red-400 text-center">{cameraError}</p>
                )}

                {/* Video Feed */}
                <div
                  className={`overflow-hidden rounded-xl transition-all duration-300 ${
                    cameraActive ? 'max-h-80 opacity-100' : 'max-h-0 opacity-0'
                  }`}
                >
                  <div className="relative bg-black rounded-xl">
                    <video
                      ref={videoRef}
                      className="w-full rounded-xl"
                      playsInline
                      muted
                    />
                    {cameraActive && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-48 h-48 border-2 border-emerald-400/50 rounded-lg" />
                      </div>
                    )}
                  </div>
                </div>

                {/* Offscreen canvas for QR detection */}
                <canvas ref={canvasRef} className="hidden" />
              </div>

              {/* Divider */}
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-xs text-white/40 uppercase tracking-wider">or</span>
                <div className="flex-1 h-px bg-white/10" />
              </div>

              {/* Simulate Button */}
              <button
                onClick={handleUnlock}
                className="w-full py-3 px-4 rounded-xl border border-white/15 text-white/60 hover:text-white hover:border-white/30 hover:bg-white/5 transition-all text-sm"
              >
                Tap to simulate scan
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 200, damping: 20 }}
              className="flex flex-col items-center justify-center py-20 space-y-4"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 15, delay: 0.1 }}
                className="w-20 h-20 rounded-full bg-emerald-500/20 flex items-center justify-center"
              >
                <Check className="w-10 h-10 text-emerald-400" />
              </motion.div>
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="text-xl font-semibold text-emerald-300"
              >
                QR Code Detected!
              </motion.p>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="text-sm text-white/50"
              >
                Opening MemryBox...
              </motion.p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
