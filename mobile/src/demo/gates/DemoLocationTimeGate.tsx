import { useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { MapPin, Clock, Navigation, Check, Loader2, AlertCircle } from 'lucide-react';
import type { Gate, Experience } from '../demoData';
import { haversineDistance } from '../demoData';

// Location images for visual appeal
const LOCATION_IMAGES: Record<string, string> = {
  'Mainstage': 'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=800&q=80',
  'Freedom Stage': 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=800&q=80',
  'CORE Stage': 'https://images.unsplash.com/photo-1571266028243-e4733b0f0bb0?w=800&q=80',
  'Garden Stage': 'https://images.unsplash.com/photo-1506157786151-b8491531f063?w=800&q=80',
  'Food Village': 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800&q=80',
  'VIP Lounge': 'https://images.unsplash.com/photo-1566417713940-fe7c737a9ef2?w=800&q=80',
  'Main Entrance': 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=800&q=80',
  'default': 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=800&q=80',
};

interface DemoLocationTimeGateProps {
  gate: Gate;
  location?: Experience['location'];
  timeWindow?: Experience['timeWindow'];
  onComplete: () => void;
}

function isWithinTimeWindow(timeWindow?: { start: string; end: string }): boolean {
  if (!timeWindow) return true;
  
  const now = new Date();
  const [startHour, startMin] = timeWindow.start.split(':').map(Number);
  const [endHour, endMin] = timeWindow.end.split(':').map(Number);
  
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const startMinutes = startHour * 60 + startMin;
  const endMinutes = endHour * 60 + endMin;
  
  // Handle overnight windows (e.g., 23:00 - 02:00)
  if (endMinutes < startMinutes) {
    return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
  }
  
  return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
}

export default function DemoLocationTimeGate({ gate, location, timeWindow, onComplete }: DemoLocationTimeGateProps) {
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [distanceInfo, setDistanceInfo] = useState<string | null>(null);
  const [timeInfo, setTimeInfo] = useState<string | null>(null);

  const radius = (gate.config?.radius as number) || 100;
  const withinTime = isWithinTimeWindow(timeWindow);

  const handleCheck = useCallback(async () => {
    setChecking(true);
    setError(null);
    setDistanceInfo(null);
    setTimeInfo(null);

    // Check time first
    if (timeWindow && !isWithinTimeWindow(timeWindow)) {
      setTimeInfo(`Come back between ${timeWindow.start} - ${timeWindow.end}`);
      setChecking(false);
      return;
    }

    // For demo: if no real location set, auto-complete
    if (!location) {
      setCompleted(true);
      setTimeout(onComplete, 800);
      setChecking(false);
      return;
    }

    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
      });

      const distance = haversineDistance(
        location.lat,
        location.lng,
        position.coords.latitude,
        position.coords.longitude
      );

      if (distance <= radius) {
        setCompleted(true);
        setTimeout(onComplete, 800);
      } else {
        setDistanceInfo(`You're ${Math.round(distance)}m away. Get within ${radius}m.`);
      }
    } catch (err) {
      if (err instanceof GeolocationPositionError) {
        setError(err.message);
      } else {
        setError('Failed to get location. Check permissions.');
      }
    } finally {
      setChecking(false);
    }
  }, [location, radius, timeWindow, onComplete]);

  // Demo bypass for testing
  const handleDemoComplete = useCallback(() => {
    setCompleted(true);
    setTimeout(onComplete, 800);
  }, [onComplete]);

  const locationImage = LOCATION_IMAGES[location?.name || ''] || LOCATION_IMAGES['default'];

  return (
    <div className="bg-zinc-900 rounded-2xl border border-white/10 overflow-hidden">
      {/* Hero Image */}
      <div className="relative h-40 overflow-hidden">
        <img 
          src={locationImage} 
          alt={location?.name || 'Location'}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-zinc-900/50 to-transparent" />
        
        {/* Status badge */}
        <div className="absolute top-3 right-3">
          <div className={`
            px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-sm
            ${completed 
              ? 'bg-emerald-500/90 text-white' 
              : 'bg-black/50 text-white/80'
            }
          `}>
            {completed ? '✓ Verified' : 'Check In'}
          </div>
        </div>

        {/* Title overlay */}
        <div className="absolute bottom-0 left-0 right-0 p-4">
          <h3 className="text-xl !font-bold !font-sans !text-white mb-1">{gate.title}</h3>
          <p className="text-sm text-white/70">{gate.description}</p>
        </div>
      </div>

      {/* Content */}
      <div className="p-4">

      {/* Location info */}
      {location && (
        <div className="bg-white/5 rounded-xl p-3 mb-4">
          <div className="flex items-center gap-2 text-sm">
            <MapPin size={14} className="text-blue-400" />
            <span className="text-white/70">{location.name}</span>
            <span className="text-white/40">• within {radius}m</span>
          </div>
        </div>
      )}

      {/* Time window info */}
      {timeWindow && (
        <div className={`rounded-xl p-3 mb-4 ${withinTime ? 'bg-emerald-500/10' : 'bg-amber-500/10'}`}>
          <div className="flex items-center gap-2 text-sm">
            <Clock size={14} className={withinTime ? 'text-emerald-400' : 'text-amber-400'} />
            <span className={withinTime ? 'text-emerald-300' : 'text-amber-300'}>
              {timeWindow.start} - {timeWindow.end}
            </span>
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              withinTime ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }`}>
              {withinTime ? 'Active now' : 'Not yet'}
            </span>
          </div>
        </div>
      )}

      {/* Error/Info messages */}
      {error && (
        <div className="flex items-center gap-2 text-red-400 text-sm bg-red-500/10 rounded-xl p-3 mb-4">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {distanceInfo && (
        <div className="flex items-center gap-2 text-amber-400 text-sm bg-amber-500/10 rounded-xl p-3 mb-4">
          <Navigation size={16} />
          <span>{distanceInfo}</span>
        </div>
      )}

      {timeInfo && (
        <div className="flex items-center gap-2 text-amber-400 text-sm bg-amber-500/10 rounded-xl p-3 mb-4">
          <Clock size={16} />
          <span>{timeInfo}</span>
        </div>
      )}

      {/* Action buttons */}
      {!completed && (
        <div className="space-y-3">
          <button
            onClick={handleCheck}
            disabled={checking}
            className="group relative w-full overflow-hidden rounded-xl font-semibold transition-all active:scale-[0.98] disabled:opacity-50"
          >
            {/* Gradient background */}
            <div className="absolute inset-0 bg-gradient-to-r from-violet-600 via-violet-500 to-fuchsia-500" />
            {/* Shine effect */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
            {/* Content */}
            <div className="relative flex items-center justify-center gap-2 py-4 px-6">
              {checking ? (
                <Loader2 size={20} className="animate-spin" />
              ) : (
                <MapPin size={20} />
              )}
              <span>{checking ? 'Verifying Location...' : 'Verify My Location'}</span>
            </div>
          </button>

          {/* Demo bypass */}
          <button
            onClick={handleDemoComplete}
            className="w-full py-2 text-sm text-white/40 hover:text-white/60 transition-colors"
          >
            Skip for demo →
          </button>
        </div>
      )}

      {completed && (
        <div className="text-center py-2">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="inline-flex items-center gap-2 text-emerald-400 font-semibold"
          >
            <Check size={20} />
            Location verified!
          </motion.div>
        </div>
      )}
      </div>
    </div>
  );
}
