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
} from 'lucide-react';
import { BD_DISTRICTS } from '../data/districts.js';
import { fetchWithCache } from '../utils/apiCache.js';

// ============================================================================
// Kaaba Coordinates & Spherical Trigonometry Helpers
// ============================================================================
const KAABA_LAT = 21.422487;
const KAABA_LNG = 39.826206;
const EARTH_RADIUS_KM = 6371;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad) {
  return ((rad * 180) / Math.PI + 360) % 360;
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
  const idx = Math.round(((bearing % 360) + 360) % 360 / 22.5) % 16;
  return dirs[idx];
}

function shortestAngleDiff(a, b) {
  let diff = ((a - b + 540) % 360) - 180;
  return diff;
}

// ============================================================================
// Main Component: QiblaCompass
// ============================================================================
export default function QiblaCompass({ selectedDistrict = 'Dhaka' }) {
  // Location Mode: 'district' | 'gps'
  const [locationMode, setLocationMode] = useState('district');
  const [gpsCoords, setGpsCoords] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');

  // Qibla Bearing from API (optional enhancement over spherical math)
  const [apiBearing, setApiBearing] = useState(null);

  // Device Magnetometer / Orientation State
  const [deviceHeading, setDeviceHeading] = useState(null);
  const [hasLiveSensor, setHasLiveSensor] = useState(false);
  const [needsIosPermission, setNeedsIosPermission] = useState(false);
  const [sensorPermissionDenied, setSensorPermissionDenied] = useState(false);

  // Track previous alignment state to avoid repeated vibration spam
  const wasAlignedRef = useRef(false);

  // Resolve District Entry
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

  // Active Coordinates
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

  // Instant Great-Circle Spherical Bearing & Haversine Distance
  const sphericalBearing = useMemo(
    () => computeQiblaBearing(coords.lat, coords.lng),
    [coords.lat, coords.lng]
  );

  const distanceToKaabaKm = useMemo(
    () => computeDistanceToKaabaKm(coords.lat, coords.lng),
    [coords.lat, coords.lng]
  );

  // Sync with AlAdhan Qibla API via fetchWithCache (7 days = 10080 minutes)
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
          setApiBearing(((dir % 360) + 360) % 360);
        }
      })
      .catch(() => {
        // Keep instant spherical calculation silently on offline/network error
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

  // Request Live GPS Location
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

  // Orientation Event Handler (iOS webkitCompassHeading + standard alpha)
  const handleOrientationEvent = useCallback((event) => {
    let heading = null;

    if (typeof event.webkitCompassHeading === 'number' && !Number.isNaN(event.webkitCompassHeading)) {
      heading = ((event.webkitCompassHeading % 360) + 360) % 360;
    } else if (typeof event.alpha === 'number' && !Number.isNaN(event.alpha)) {
      heading = ((360 - event.alpha) % 360 + 360) % 360;
    }

    if (heading !== null) {
      setDeviceHeading(heading);
      setHasLiveSensor(true);
    }
  }, []);

  // Attach Orientation Listeners & Detect iOS Permission Requirement
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const hasRequestPerm =
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function';

    if (hasRequestPerm) {
      setNeedsIosPermission(true);
    }

    window.addEventListener('deviceorientationabsolute', handleOrientationEvent, true);
    window.addEventListener('deviceorientation', handleOrientationEvent, true);

    return () => {
      window.removeEventListener('deviceorientationabsolute', handleOrientationEvent, true);
      window.removeEventListener('deviceorientation', handleOrientationEvent, true);
    };
  }, [handleOrientationEvent]);

  // iOS 13+ Permission Request Button Handler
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
          window.addEventListener('deviceorientationabsolute', handleOrientationEvent, true);
          window.addEventListener('deviceorientation', handleOrientationEvent, true);
        } else {
          setSensorPermissionDenied(true);
        }
      }
    } catch {
      setSensorPermissionDenied(true);
    }
  };

  // Alignment Calculation in Live Sensor Mode
  const effectiveHeading = hasLiveSensor && deviceHeading !== null ? deviceHeading : 0;
  const roseRotation = hasLiveSensor ? -effectiveHeading : 0;
  const needleRotation = hasLiveSensor ? qiblaAngle - effectiveHeading : qiblaAngle;

  const isAlignedWithQibla = useMemo(() => {
    if (!hasLiveSensor || deviceHeading === null) return false;
    const diff = Math.abs(shortestAngleDiff(qiblaAngle, deviceHeading));
    return diff <= 5;
  }, [hasLiveSensor, deviceHeading, qiblaAngle]);

  // Subtle single vibration when entering ±5° alignment
  useEffect(() => {
    if (isAlignedWithQibla && !wasAlignedRef.current) {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(25);
        } catch {
          // Ignore unsupported devices
        }
      }
    }
    wasAlignedRef.current = isAlignedWithQibla;
  }, [isAlignedWithQibla]);

  // Degree tick marks every 15 degrees around SVG circle (center 160, 160, radius 136)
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
          Card Header in Emerald 950 / 900 with Gold Accents
      ===================================================================== */}
      <div className="bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white p-5 sm:p-7 border-b border-emerald-800">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/70 border border-amber-400/30 text-amber-300 text-xs font-semibold mb-2.5">
              <Compass className="w-3.5 h-3.5" />
              <span>Qibla Direction Finder</span>
            </div>

            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-amber-300 shrink-0" />
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                {locationDisplayTitle}
              </h2>
            </div>

            <p className="text-xs text-emerald-200/80 mt-1 tabular-nums">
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
              <span className="text-lg sm:text-xl font-bold text-white tabular-nums">
                ~{distanceToKaabaKm.toLocaleString()} km
              </span>
            </div>
          </div>
        </div>

        {/* Location Mode Switcher Row */}
        <div className="mt-5 pt-4 border-t border-emerald-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUseDistrict}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                locationMode === 'district'
                  ? 'bg-amber-400 text-emerald-950 border-amber-300 shadow-xs'
                  : 'bg-emerald-950/60 text-emerald-100 border-emerald-700/80 hover:bg-emerald-900'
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
                  : 'bg-emerald-950/60 text-emerald-100 border-emerald-700/80 hover:bg-emerald-900'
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
          </div>

          {/* Sensor Mode Status Badge */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-950/80 border border-emerald-700/80 text-emerald-100">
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

      {/* =====================================================================
          SVG Compass Dial & Alignment Status Body
      ===================================================================== */}
      <div className="p-6 sm:p-8 flex flex-col items-center">
        {/* Live Alignment Banner */}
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
                ? 'Aligned with Qibla (±5°)'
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