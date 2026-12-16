import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Compass,
  Navigation,
  MapPin,
  LocateFixed,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BD_DISTRICTS } from '../data/districts.js';
import { fetchWithCache } from '../utils/apiCache.js';

// ============================================================================
// Kaaba Coordinates & Spherical Trigonometry Helpers
// ============================================================================
const KAABA_LAT = 21.422487;
const KAABA_LNG = 39.826206;
const EARTH_RADIUS_KM = 6371;
const SMOOTHING_ALPHA = 0.15;
const ALIGN_ENTER_DEG = 3;
const ALIGN_EXIT_DEG = 7;
const VIBRATE_COOLDOWN_MS = 2500;

function normalizeAngle(deg) {
  return ((deg % 360) + 360) % 360;
}

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad) {
  return normalizeAngle((rad * 180) / Math.PI);
}

function computeQiblaBearing(lat, lng) {
  const lat1 = toRadians(lat);
  const lat2 = toRadians(KAABA_LAT);
  const dLng = toRadians(KAABA_LNG - lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  return toDegrees(Math.atan2(y, x));
}

function computeDistanceToKaabaKm(lat, lng) {
  const dLat = toRadians(KAABA_LAT - lat);
  const dLng = toRadians(KAABA_LNG - lng);
  const lat1 = toRadians(lat);
  const lat2 = toRadians(KAABA_LAT);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c);
}

function getCardinalDirectionLabel(bearing) {
  const dirs = [
    'N',
    'NNE',
    'NE',
    'ENE',
    'E',
    'ESE',
    'SE',
    'SSE',
    'S',
    'SSW',
    'SW',
    'WSW',
    'W',
    'WNW',
    'NW',
    'NNW',
  ];
  const idx = Math.round(normalizeAngle(bearing) / 22.5) % 16;
  return dirs[idx];
}

// Signed shortest angular difference in [-180, 180]
function shortestAngleDiff(targetDeg, currentDeg) {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

function smoothAngleStep(prevDeg, nextDeg, alpha = SMOOTHING_ALPHA) {
  if (prevDeg === null || Number.isNaN(prevDeg)) {
    return normalizeAngle(nextDeg);
  }
  const delta = shortestAngleDiff(nextDeg, prevDeg);
  return normalizeAngle(prevDeg + alpha * delta);
}

function extractCompassHeading(event, sourceType) {
  if (!event) return null;

  // Prefer iOS Safari true/magnetic compass heading when available
  if (
    typeof event.webkitCompassHeading === 'number' &&
    !Number.isNaN(event.webkitCompassHeading) &&
    Number.isFinite(event.webkitCompassHeading)
  ) {
    return normalizeAngle(event.webkitCompassHeading);
  }

  // Android / standard orientation: use deviceorientationabsolute, or deviceorientation when absolute === true
  const isAbsoluteSource =
    sourceType === 'deviceorientationabsolute' || event.absolute === true;

  if (
    isAbsoluteSource &&
    typeof event.alpha === 'number' &&
    !Number.isNaN(event.alpha) &&
    Number.isFinite(event.alpha)
  ) {
    return normalizeAngle(360 - event.alpha);
  }

  return null;
}

// ============================================================================
// Main Component: QiblaCompass
// ============================================================================
export default function QiblaCompass({ selectedDistrict = 'Dhaka' }) {
  const [locationMode, setLocationMode] = useState('district');
  const [gpsCoords, setGpsCoords] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const [apiBearing, setApiBearing] = useState(null);

  const [deviceHeading, setDeviceHeading] = useState(null);
  const [hasLiveSensor, setHasLiveSensor] = useState(false);
  const [needsIosPermission, setNeedsIosPermission] = useState(false);
  const [sensorPermissionDenied, setSensorPermissionDenied] = useState(false);
  const [hapticsMuted, setHapticsMuted] = useState(false);

  const smoothedHeadingRef = useRef(null);
  const inAlignZoneRef = useRef(false);
  const lastVibrateRef = useRef(0);

  const activeDistrictObj = useMemo(() => {
    const query = String(selectedDistrict || 'Dhaka').toLowerCase();
    return (
      BD_DISTRICTS.find(
        (d) =>
          d.name.toLowerCase() === query ||
          d.id.toLowerCase() === query ||
          d.bn === selectedDistrict
      ) ||
      BD_DISTRICTS.find((d) => d.id === 'dhaka') || {
        id: 'dhaka',
        name: 'Dhaka',
        bn: 'ঢাকা',
        division: 'Dhaka',
        lat: 23.8103,
        lng: 90.4125,
      }
    );
  }, [selectedDistrict]);

  const coords = useMemo(() => {
    if (locationMode === 'gps' && gpsCoords) {
      return {
        lat: gpsCoords.lat,
        lng: gpsCoords.lng,
        accuracy: gpsCoords.accuracy,
      };
    }
    return {
      lat: activeDistrictObj.lat,
      lng: activeDistrictObj.lng,
      accuracy: null,
    };
  }, [locationMode, gpsCoords, activeDistrictObj]);

  const sphericalBearing = useMemo(
    () => computeQiblaBearing(coords.lat, coords.lng),
    [coords.lat, coords.lng]
  );

  const distanceToKaabaKm = useMemo(
    () => computeDistanceToKaabaKm(coords.lat, coords.lng),
    [coords.lat, coords.lng]
  );

  useEffect(() => {
    let cancelled = false;
    setApiBearing(null);

    const latFixed = Number(coords.lat).toFixed(4);
    const lngFixed = Number(coords.lng).toFixed(4);
    const cacheKey = 'qibla_' + latFixed + '_' + lngFixed;
    const url = 'https://' + 'api.aladhan.com/v1/qibla/' + coords.lat + '/' + coords.lng;

    fetchWithCache(cacheKey, url, 10080)
      .then((result) => {
        if (cancelled) return;
        const dir = result?.data?.direction;
        if (typeof dir === 'number' && !Number.isNaN(dir) && Number.isFinite(dir)) {
          setApiBearing(normalizeAngle(dir));
        }
      })
      .catch(() => {
        // Keep spherical bearing when offline
      });

    return () => {
      cancelled = true;
    };
  }, [coords.lat, coords.lng]);

  const qiblaAngle = apiBearing !== null ? apiBearing : sphericalBearing;
  const cardinalLabel = useMemo(
    () => getCardinalDirectionLabel(qiblaAngle),
    [qiblaAngle]
  );

  const handleUseGps = useCallback(() => {
    setGpsError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy || 0),
        });
        setLocationMode('gps');
        setGpsLoading(false);
        setGpsError('');
      },
      (err) => {
        setGpsLoading(false);
        if (err?.code === 1) {
          setGpsError('Location permission denied. Using selected District instead.');
        } else if (err?.code === 2) {
          setGpsError('GPS position unavailable. Using selected District instead.');
        } else if (err?.code === 3) {
          setGpsError('GPS request timed out. Using selected District instead.');
        } else {
          setGpsError('Could not retrieve GPS location. Using selected District.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  }, []);

  const handleUseDistrict = useCallback(() => {
    setGpsError('');
    setLocationMode('district');
  }, []);

  const onAbsoluteOrientation = useCallback((event) => {
    const rawHeading = extractCompassHeading(event, 'deviceorientationabsolute');
    if (rawHeading === null) return;
    const nextSmoothed = smoothAngleStep(smoothedHeadingRef.current, rawHeading);
    smoothedHeadingRef.current = nextSmoothed;
    setDeviceHeading(nextSmoothed);
    setHasLiveSensor(true);
  }, []);

  const onStandardOrientation = useCallback((event) => {
    const rawHeading = extractCompassHeading(event, 'deviceorientation');
    if (rawHeading === null) return;
    const nextSmoothed = smoothAngleStep(smoothedHeadingRef.current, rawHeading);
    smoothedHeadingRef.current = nextSmoothed;
    setDeviceHeading(nextSmoothed);
    setHasLiveSensor(true);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const hasRequestPerm =
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function';

    if (hasRequestPerm) {
      setNeedsIosPermission(true);
    }

    window.addEventListener('deviceorientationabsolute', onAbsoluteOrientation, true);
    window.addEventListener('deviceorientation', onStandardOrientation, true);

    return () => {
      window.removeEventListener('deviceorientationabsolute', onAbsoluteOrientation, true);
      window.removeEventListener('deviceorientation', onStandardOrientation, true);
    };
  }, [onAbsoluteOrientation, onStandardOrientation]);

  const handleRequestIosPermission = async () => {
    setSensorPermissionDenied(false);
    try {
      if (
        typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function'
      ) {
        const state = await DeviceOrientationEvent.requestPermission();
        if (state === 'granted') {
          setNeedsIosPermission(false);
          window.removeEventListener('deviceorientationabsolute', onAbsoluteOrientation, true);
          window.removeEventListener('deviceorientation', onStandardOrientation, true);
          window.addEventListener('deviceorientationabsolute', onAbsoluteOrientation, true);
          window.addEventListener('deviceorientation', onStandardOrientation, true);
        } else {
          setSensorPermissionDenied(true);
        }
      }
    } catch {
      setSensorPermissionDenied(true);
    }
  };

  const angularOffset = useMemo(() => {
    if (!hasLiveSensor || deviceHeading === null) return null;
    return Math.abs(shortestAngleDiff(qiblaAngle, deviceHeading));
  }, [hasLiveSensor, deviceHeading, qiblaAngle]);

  const isAlignedWithQibla = useMemo(() => {
    if (angularOffset === null) return false;
    return angularOffset <= ALIGN_ENTER_DEG;
  }, [angularOffset]);

  // Hysteresis (> 7 deg exit) + 2500ms cooldown on vibration
  useEffect(() => {
    if (!hasLiveSensor || angularOffset === null) {
      inAlignZoneRef.current = false;
      return;
    }

    if (angularOffset > ALIGN_EXIT_DEG) {
      inAlignZoneRef.current = false;
      return;
    }

    if (angularOffset <= ALIGN_ENTER_DEG && !inAlignZoneRef.current) {
      inAlignZoneRef.current = true;
      const now = Date.now();
      const cooldownElapsed = now - lastVibrateRef.current >= VIBRATE_COOLDOWN_MS;

      if (
        !hapticsMuted &&
        cooldownElapsed &&
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        try {
          const triggered = navigator.vibrate(40);
          if (triggered !== false) {
            lastVibrateRef.current = now;
          }
        } catch {
          // Ignore unsupported browser vibration calls
        }
      }
    }
  }, [hasLiveSensor, angularOffset, hapticsMuted]);

  const effectiveHeading = hasLiveSensor && deviceHeading !== null ? deviceHeading : 0;
  const roseRotation = hasLiveSensor ? -effectiveHeading : 0;
  const needleRotation = normalizeAngle(
    hasLiveSensor ? qiblaAngle - effectiveHeading : qiblaAngle
  );

  const degreeTicks = useMemo(() => {
    const ticks = [];
    for (let deg = 0; deg < 360; deg += 15) {
      const isMajor = deg % 90 === 0;
      const isMedium = deg % 45 === 0 && !isMajor;
      const outerR = 136;
      const innerR = isMajor ? 116 : isMedium ? 121 : 126;
      const rad = toRadians(deg - 90);

      ticks.push({
        deg,
        isMajor,
        isMedium,
        x1: 160 + innerR * Math.cos(rad),
        y1: 160 + innerR * Math.sin(rad),
        x2: 160 + outerR * Math.cos(rad),
        y2: 160 + outerR * Math.sin(rad),
      });
    }
    return ticks;
  }, []);

  const locationDisplayTitle =
    locationMode === 'gps' && gpsCoords
      ? 'Live GPS Location'
      : `${activeDistrictObj.name} (${activeDistrictObj.bn})`;
      return (
    <section className="rounded-3xl bg-white shadow-sm border border-emerald-100 overflow-hidden">
      {/* =====================================================================
          Card Header in Emerald 800/900/Teal 800 with Gold Accents
      ===================================================================== */}
      <div className="bg-gradient-to-r from-emerald-800 via-emerald-900 to-teal-800 text-white p-5 sm:p-7 border-b border-emerald-800">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/70 border border-amber-400/30 text-amber-300 text-xs font-semibold mb-2.5">
              <Compass className="w-3.5 h-3.5" />
              <span>Qibla Direction Finder</span>
            </div>

            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-amber-300 shrink-0" />
              <h2 className="!text-emerald-50 text-xl sm:text-2xl font-bold tracking-tight">
                {locationDisplayTitle}
              </h2>
            </div>

            <p className="text-xs !text-emerald-50/85 mt-1 tabular-nums">
              {coords.lat.toFixed(4)}° N, {coords.lng.toFixed(4)}° E
              {locationMode === 'gps' && coords.accuracy
                ? ` • ±${coords.accuracy}m accuracy`
                : ` • ${activeDistrictObj.division} Division`}
            </p>
          </div>

          {/* Bearing & Makkah Distance Readouts */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <div className="px-4 py-2.5 rounded-2xl bg-emerald-950/70 border border-amber-400/35 text-right">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
                Qibla Bearing
              </span>
              <span className="text-lg sm:text-xl font-extrabold text-amber-300 tabular-nums">
                {qiblaAngle.toFixed(1)}° {cardinalLabel}
              </span>
            </div>

            <div className="px-4 py-2.5 rounded-2xl bg-emerald-950/70 border border-emerald-700/80 text-right">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
                To Makkah
              </span>
              <span className="text-lg sm:text-xl font-bold !text-emerald-50 tabular-nums">
                ~{distanceToKaabaKm.toLocaleString()} km
              </span>
            </div>
          </div>
        </div>

        {/* Location Mode & Haptic Controls Row */}
        <div className="mt-5 pt-4 border-t border-emerald-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUseDistrict}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                locationMode === 'district'
                  ? 'bg-amber-400 text-emerald-950 border-amber-300 shadow-xs'
                  : 'bg-emerald-950/60 !text-emerald-50 border-emerald-700/80 hover:bg-emerald-900'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Use District ({activeDistrictObj.name})</span>
            </button>

            <button
              type="button"
              onClick={handleUseGps}
              disabled={gpsLoading}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                locationMode === 'gps'
                  ? 'bg-amber-400 text-emerald-950 border-amber-300 shadow-xs'
                  : 'bg-emerald-950/60 !text-emerald-50 border-emerald-700/80 hover:bg-emerald-900'
              } disabled:opacity-60`}
            >
              <LocateFixed className={`w-3.5 h-3.5 ${gpsLoading ? 'animate-spin' : ''}`} />
              <span>{gpsLoading ? 'Locating GPS...' : 'Use My GPS'}</span>
            </button>

            {needsIosPermission && !hasLiveSensor && (
              <button
                type="button"
                onClick={handleRequestIosPermission}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-800 hover:bg-teal-700 text-amber-300 border border-amber-400/40 transition cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Enable Live Compass</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setHapticsMuted((prev) => !prev)}
              aria-pressed={hapticsMuted}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                hapticsMuted
                  ? 'bg-emerald-950/80 text-amber-300/80 border-amber-400/30 hover:bg-emerald-900'
                  : 'bg-emerald-950/60 !text-emerald-50 border-emerald-700/80 hover:bg-emerald-900'
              }`}
            >
              {hapticsMuted ? (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-amber-300" />
                  <span>Haptics Muted</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-amber-300" />
                  <span>Haptics On</span>
                </>
              )}
            </button>
          </div>

          {/* Sensor Mode Status Badge */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-950/80 border border-emerald-700/80 !text-emerald-50">
            {hasLiveSensor ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-300" />
                <span>Live Compass Active</span>
              </>
            ) : (
              <>
                <Compass className="w-3.5 h-3.5 text-amber-300" />
                <span>North-Up Reference (Align N with North)</span>
              </>
            )}
          </div>
        </div>

        {/* GPS or Sensor Error Notice */}
        {(gpsError || sensorPermissionDenied) && (
          <div className="mt-3 px-3.5 py-2 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              {gpsError ||
                'Compass sensor access was declined. Using North-Up reference dial.'}
            </span>
          </div>
        )}
      </div>
      <div className="p-6 sm:p-8 flex flex-col items-center">
        {/* Live Alignment Banner (±3° entry threshold) */}
        {hasLiveSensor && (
          <div
            className={`mb-5 px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-2 border transition ${
              isAlignedWithQibla
                ? 'bg-emerald-50 text-emerald-950 border-emerald-500 ring-2 ring-emerald-400/40'
                : 'bg-stone-100 text-stone-600 border-stone-200'
            }`}
          >
            <Sparkles
              className={`w-3.5 h-3.5 ${
                isAlignedWithQibla ? 'text-amber-500' : 'text-stone-400'
              }`}
            />
            <span>
              {isAlignedWithQibla
                ? 'Aligned with Qibla (±3°)'
                : `Rotate device toward ${cardinalLabel} (${qiblaAngle.toFixed(0)}°)`}
            </span>
          </div>
        )}

        {/* Responsive SVG Compass Container */}
        <div
          className={`relative w-72 h-72 sm:w-80 sm:h-80 rounded-full flex items-center justify-center p-2 transition-all duration-300 ${
            isAlignedWithQibla
              ? 'ring-4 ring-emerald-500/70 bg-emerald-50/40 shadow-xl'
              : 'ring-2 ring-emerald-100 bg-stone-50/70 shadow-md'
          }`}
        >
          <svg
            viewBox="0 0 320 320"
            className="w-full h-full overflow-visible select-none"
            role="img"
            aria-label={`Qibla compass showing Qibla bearing at ${qiblaAngle.toFixed(1)} degrees`}
          >
            {/* Outer Bezel & Dial Face */}
            <circle
              cx="160"
              cy="160"
              r="148"
              fill="#ffffff"
              stroke={isAlignedWithQibla ? '#10b981' : '#d1fae5'}
              strokeWidth="4"
            />
            <circle
              cx="160"
              cy="160"
              r="138"
              fill="#fafaf9"
              stroke="#e7e5e4"
              strokeWidth="1.5"
            />

            {/* Rotating Compass Rose Group (Rotates by -deviceHeading in Live Mode) */}
            <g
              style={{
                transform: `rotate(${roseRotation}deg)`,
                transformOrigin: '160px 160px',
                transition: hasLiveSensor ? 'transform 120ms ease-out' : 'none',
              }}
            >
              {/* 15-Degree Ticks */}
              {degreeTicks.map((tick) => (
                <line
                  key={tick.deg}
                  x1={tick.x1}
                  y1={tick.y1}
                  x2={tick.x2}
                  y2={tick.y2}
                  stroke={
                    tick.deg === 0
                      ? '#f59e0b'
                      : tick.isMajor
                      ? '#064e3b'
                      : tick.isMedium
                      ? '#78716c'
                      : '#d6d3d1'
                  }
                  strokeWidth={tick.isMajor ? '2.5' : tick.isMedium ? '1.8' : '1.2'}
                  strokeLinecap="round"
                />
              ))}

              {/* Cardinal Markers: N (Gold/Amber), E, S, W */}
              <text
                x="160"
                y="34"
                textAnchor="middle"
                dominantBaseline="central"
                fill="#f59e0b"
                fontSize="16"
                fontWeight="800"
              >
                N
              </text>
              <text
                x="286"
                y="160"
                textAnchor="middle"
                dominantBaseline="central"
                fill="#064e3b"
                fontSize="14"
                fontWeight="700"
              >
                E
              </text>
              <text
                x="160"
                y="286"
                textAnchor="middle"
                dominantBaseline="central"
                fill="#064e3b"
                fontSize="14"
                fontWeight="700"
              >
                S
              </text>
              <text
                x="34"
                y="160"
                textAnchor="middle"
                dominantBaseline="central"
                fill="#064e3b"
                fontSize="14"
                fontWeight="700"
              >
                W
              </text>
            </g>

            {/* Qibla Gold Needle & Kaaba Marker Group */}
            <g
              style={{
                transform: `rotate(${needleRotation}deg)`,
                transformOrigin: '160px 160px',
                transition: hasLiveSensor ? 'transform 120ms ease-out' : 'none',
              }}
            >
              {/* Subtle Tail Pointer */}
              <polygon
                points="160,188 154,160 166,160"
                fill="#d6d3d1"
              />

              {/* Prominent Gold Qibla Needle */}
              <polygon
                points="160,46 149,160 171,160"
                fill="#f59e0b"
                stroke="#b45309"
                strokeWidth="1.5"
              />

              {/* Kaaba Emblem Badge at Needle Tip */}
              <g transform="translate(160, 42)">
                <rect
                  x="-11"
                  y="-11"
                  width="22"
                  height="22"
                  rx="4"
                  fill="#022c22"
                  stroke="#fbbf24"
                  strokeWidth="2"
                />
                {/* Gold Kiswah Band on Kaaba Icon */}
                <line
                  x1="-10"
                  y1="-4"
                  x2="10"
                  y2="-4"
                  stroke="#fbbf24"
                  strokeWidth="2"
                />
              </g>
            </g>

            {/* Center Pivot Cap */}
            <circle
              cx="160"
              cy="160"
              r="11"
              fill="#064e3b"
              stroke="#fbbf24"
              strokeWidth="3"
            />
            <circle cx="160" cy="160" r="3.5" fill="#fef3c7" />
          </svg>
        </div>

        {/* Concise Calibration & Usage Note */}
        <div className="mt-6 max-w-lg text-center rounded-2xl bg-stone-100 border border-stone-200/80 px-4 py-3 text-xs text-stone-600 leading-relaxed">
          <div className="inline-flex items-center gap-1.5 font-bold text-emerald-950 mb-0.5">
            <RotateCw className="w-3.5 h-3.5 text-amber-500" />
            <span>Calibration &amp; Usage Tip</span>
          </div>
          <p>
            On mobile devices, move your phone in a gentle figure-8 motion away from
            magnetic cases or metal surfaces to calibrate the magnetometer. On desktop
            or non-sensor devices, rotate the dial mentally so{' '}
            <strong className="text-emerald-950">N</strong> aligns with true North and
            follow the gold Kaaba pointer.
          </p>
        </div>
      </div>
    </section>
  );
}