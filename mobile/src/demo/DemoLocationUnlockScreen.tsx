import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, MapPin, Navigation, Check, Loader2 } from 'lucide-react';
import type { Screen } from '../types';
import {
  getDemoLocation,
  setDemoLocation,
  haversineDistance,
  addDemoUnlockedTrigger,
} from './demoData';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapContainer, TileLayer, Circle, Marker, useMap } from 'react-leaflet';

// Fix default marker icons for bundled builds
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const blueIcon = new L.Icon({
  iconUrl:
    'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-blue.png',
  shadowUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

interface Props {
  onNavigate: (screen: Screen, params?: Record<string, unknown>) => void;
}

function MapUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(center, map.getZoom(), { duration: 1 });
  }, [map, center]);
  return null;
}

export default function DemoLocationUnlockScreen({ onNavigate }: Props) {
  const saved = getDemoLocation();

  const [mode, setMode] = useState<'setup' | 'unlock'>(saved ? 'unlock' : 'setup');
  const [targetLat, setTargetLat] = useState(saved?.lat ?? 0);
  const [targetLng, setTargetLng] = useState(saved?.lng ?? 0);
  const [radius, setRadius] = useState(saved?.radius ?? 50);
  const [pinDropped, setPinDropped] = useState(false);
  const [userLat, setUserLat] = useState<number | null>(null);
  const [userLng, setUserLng] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [distanceMsg, setDistanceMsg] = useState<string | null>(null);

  const mapCenter: [number, number] =
    targetLat !== 0 || targetLng !== 0
      ? [targetLat, targetLng]
      : [33.7749, -84.2963]; // Default: Decatur, GA

  const fetchPosition = useCallback((): Promise<GeolocationPosition> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by this browser.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      });
    });
  }, []);

  const handleUseMyLocation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const pos = await fetchPosition();
      setTargetLat(pos.coords.latitude);
      setTargetLng(pos.coords.longitude);
      setPinDropped(true);
    } catch (err) {
      const msg = err instanceof GeolocationPositionError
        ? err.message
        : 'Failed to get location. Check permissions.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [fetchPosition]);

  const handleSave = useCallback(() => {
    setDemoLocation({
      lat: targetLat,
      lng: targetLng,
      radius,
      setAt: new Date().toISOString(),
    });
    setMode('unlock');
  }, [targetLat, targetLng, radius]);

  const handleCheckRange = useCallback(async () => {
    setLoading(true);
    setError(null);
    setDistanceMsg(null);
    try {
      const pos = await fetchPosition();
      const uLat = pos.coords.latitude;
      const uLng = pos.coords.longitude;
      setUserLat(uLat);
      setUserLng(uLng);

      const dist = haversineDistance(targetLat, targetLng, uLat, uLng);
      if (dist <= radius) {
        setUnlocked(true);
        addDemoUnlockedTrigger('location');
        setTimeout(() => onNavigate('demo-gallery'), 1800);
      } else {
        setDistanceMsg(`You're ${Math.round(dist)}m away. Get closer!`);
      }
    } catch (err) {
      const msg = err instanceof GeolocationPositionError
        ? err.message
        : 'Failed to get location. Check permissions.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [fetchPosition, targetLat, targetLng, radius, onNavigate]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950 text-white flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-5 pb-3">
        <button
          onClick={() => onNavigate('demo')}
          className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">
          {mode === 'setup' ? 'Set Location Fence' : 'Location Unlock'}
        </h1>
      </div>

      {/* Map */}
      <div className="mx-4 rounded-2xl overflow-hidden border border-white/10 h-[350px]">
        <MapContainer
          center={mapCenter}
          zoom={16}
          className="h-full w-full"
          zoomControl={false}
          attributionControl={false}
        >
          <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
          <MapUpdater center={mapCenter} />

          {/* Target zone circle */}
          {(pinDropped || mode === 'unlock') && (
            <>
              <Circle
                center={[targetLat, targetLng]}
                radius={radius}
                pathOptions={{
                  color: unlocked ? '#8b5cf6' : '#ef4444',
                  fillColor: unlocked ? '#8b5cf6' : '#ef4444',
                  fillOpacity: 0.15,
                  weight: 2,
                }}
              />
              <Marker position={[targetLat, targetLng]} />
            </>
          )}

          {/* User position marker */}
          {userLat !== null && userLng !== null && (
            <Marker position={[userLat, userLng]} icon={blueIcon} />
          )}
        </MapContainer>
      </div>

      {/* Controls */}
      <div className="flex-1 px-4 pt-5 pb-8 flex flex-col gap-4">
        {mode === 'setup' && (
          <>
            {!pinDropped ? (
              <button
                onClick={handleUseMyLocation}
                disabled={loading}
                className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 font-semibold transition-colors"
              >
                {loading ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  <Navigation size={20} />
                )}
                {loading ? 'Getting Location...' : 'Use My Current Location'}
              </button>
            ) : (
              <>
                <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
                  <div className="flex items-center gap-2 mb-1">
                    <MapPin size={16} className="text-violet-400" />
                    <span className="text-sm text-white/60">Pin dropped</span>
                  </div>
                  <p className="text-xs text-white/40 font-mono">
                    {targetLat.toFixed(6)}, {targetLng.toFixed(6)}
                  </p>
                </div>

                <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
                  <label className="text-sm text-white/60 block mb-2">
                    Radius: {radius}m
                  </label>
                  <input
                    type="range"
                    min={10}
                    max={500}
                    step={10}
                    value={radius}
                    onChange={(e) => setRadius(Number(e.target.value))}
                    className="w-full accent-violet-500"
                  />
                  <div className="flex justify-between text-xs text-white/30 mt-1">
                    <span>10m</span>
                    <span>500m</span>
                  </div>
                </div>

                <button
                  onClick={handleSave}
                  className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl bg-violet-600 hover:bg-violet-500 font-semibold transition-colors"
                >
                  <MapPin size={20} />
                  Save Demo Location
                </button>
              </>
            )}
          </>
        )}

        {mode === 'unlock' && !unlocked && (
          <>
            <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
              <div className="flex items-center gap-2 mb-1">
                <MapPin size={16} className="text-red-400" />
                <span className="text-sm text-white/60">Target zone</span>
              </div>
              <p className="text-xs text-white/40 font-mono">
                {targetLat.toFixed(6)}, {targetLng.toFixed(6)} &middot; {radius}m radius
              </p>
            </div>

            <button
              onClick={handleCheckRange}
              disabled={loading}
              className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 font-semibold transition-colors"
            >
              {loading ? (
                <Loader2 size={20} className="animate-spin" />
              ) : (
                <Navigation size={20} />
              )}
              {loading ? 'Checking...' : "Check If I'm In Range"}
            </button>

            {distanceMsg && (
              <p className="text-center text-sm text-amber-400">{distanceMsg}</p>
            )}

            <button
              onClick={() => {
                localStorage.removeItem('demo-location');
                setMode('setup');
                setPinDropped(false);
                setTargetLat(0);
                setTargetLng(0);
                setRadius(50);
                setUserLat(null);
                setUserLng(null);
                setDistanceMsg(null);
              }}
              className="text-sm text-white/40 hover:text-white/60 transition-colors text-center"
            >
              Reset saved location
            </button>
          </>
        )}

        {error && (
          <p className="text-center text-sm text-red-400">{error}</p>
        )}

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
                <p className="text-2xl font-bold">Location Unlocked</p>
                <p className="text-white/60 text-sm">Opening gallery...</p>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
