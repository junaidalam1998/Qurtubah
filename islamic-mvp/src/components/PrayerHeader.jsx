// src/components/PrayerHeader.jsx
import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Clock,
  MapPin,
  Moon,
  Sun,
  Sunrise,
  Sunset,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { BD_DISTRICTS } from '../data/districts';
import { fetchWithCache } from '../utils/apiCache';

function getDateParts(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return {
    yyyyMmDd: `${year}${month}${day}`,
    ddMmYyyy: `${day}-${month}-${year}`,
  };
}

function stripTimeZoneSuffix(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return '';
  return timeStr.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

function parseTimeToMinutes(timeStr) {
  const clean = stripTimeZoneSuffix(timeStr);
  if (!clean) return null;
  const match = clean.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }

  return hours * 60 + minutes;
}

function formatPrayerDisplay(rawTime) {
  const clean = stripTimeZoneSuffix(rawTime);
  if (!clean) return '--:--';
  const match = clean.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return clean;
  return `${String(Number(match[1])).padStart(2, '0')}:${match[2]}`;
}

const FIVE_PRAYERS = [
  { key: 'Fajr', label: 'Fajr', icon: Sunrise },
  { key: 'Dhuhr', label: 'Dhuhr', icon: Sun },
  { key: 'Asr', label: 'Asr', icon: Sun },
  { key: 'Maghrib', label: 'Maghrib', icon: Sunset },
  { key: 'Isha', label: 'Isha', icon: Moon },
];

export default function PrayerHeader({ selectedDistrict, onDistrictChange }) {
  const [prayerData, setPrayerData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [clockTick, setClockTick] = useState(() => getDateParts());

  const activeDistrict = selectedDistrict || 'Dhaka';
  const { yyyyMmDd, ddMmYyyy } = clockTick;

  // Keep date & next-prayer highlight accurate without excessive re-renders
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setClockTick(getDateParts());
    }, 60_000);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadTimings() {
      setLoading(true);
      setError('');

      const cacheKey = `prayer_${activeDistrict}_${yyyyMmDd}`;
      const url = `https://api.aladhan.com/v1/timingsByCity/${ddMmYyyy}?city=${encodeURIComponent(
        activeDistrict
      )}&country=Bangladesh&method=1&school=1`;

      try {
        const json = await fetchWithCache(cacheKey, url, 720);
        if (!active) return;

        if (!json || !json.data || !json.data.timings) {
          throw new Error('Invalid prayer timing response');
        }

        setPrayerData(json.data);
      } catch (err) {
        if (!active) return;
        setError(err?.message || 'Unable to load prayer timings right now.');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadTimings();

    return () => {
      active = false;
    };
  }, [activeDistrict, yyyyMmDd, ddMmYyyy, reloadTick]);

  const hijri = prayerData?.date?.hijri;
  const gregorian = prayerData?.date?.gregorian;
  const timings = prayerData?.timings || {};

  const nextPrayerKey = useMemo(() => {
    if (!prayerData?.timings) return 'Fajr';
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    for (const prayer of FIVE_PRAYERS) {
      const prayerMinutes = parseTimeToMinutes(prayerData.timings[prayer.key]);
      if (prayerMinutes !== null && prayerMinutes > currentMinutes) {
        return prayer.key;
      }
    }
    return 'Fajr';
  }, [prayerData, clockTick]);

  const hijriText = hijri
    ? `${hijri.day ?? ''} ${hijri.month?.en ?? ''} ${hijri.year ?? ''} AH`.trim() || 'Hijri Date'
    : 'Hijri Date';

  const gregorianText = gregorian
    ? gregorian.readable ||
      `${gregorian.day ?? ''} ${gregorian.month?.en ?? ''} ${gregorian.year ?? ''}`.trim() ||
      ddMmYyyy
    : ddMmYyyy;

  const fajrDisplay = formatPrayerDisplay(timings.Fajr);
  const maghribDisplay = formatPrayerDisplay(timings.Maghrib);

  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-950 text-stone-50 p-5 sm:p-7 shadow-lg border border-amber-500/40">
      {/* Subtle Cordoban geometric lattice overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: `radial-gradient(circle at 20px 20px, #fcd34d 1.25px, transparent 1.25px), radial-gradient(circle at 0px 0px, #fcd34d 1.25px, transparent 1.25px)`,
          backgroundSize: '40px 40px',
        }}
      />

      {/* Top arch gold accent line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-amber-400/75 to-transparent"
      />

      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between border-b border-amber-500/30 pb-5">
        <div>
          <div className="flex flex-wrap items-baseline gap-3">
            <span
              lang="ar"
              dir="rtl"
              style={{ fontFamily: "'Aref Ruqaa', 'Amiri Quran', 'Scheherazade New', serif" }}
              className="text-3xl sm:text-4xl font-bold text-amber-300 drop-shadow-xs leading-none"
            >
              قُرْطُبَة
            </span>
            <span aria-hidden="true" className="text-amber-400/50 text-lg select-none">
              ✦
            </span>
            <h1
              style={{ fontFamily: "'Amiri', Georgia, serif" }}
              className="text-xl sm:text-2xl font-bold tracking-[0.22em] uppercase text-stone-50"
            >
              QURTUBAH
            </h1>
          </div>

          <div className="flex items-center gap-2 text-amber-200/85 text-xs font-medium tracking-wider uppercase mt-2">
            <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>Bangladesh Public Utility · Hanafi (Method 1)</span>
          </div>
        </div>

        <label className="flex flex-col sm:items-end gap-1.5">
          <span className="text-[11px] uppercase tracking-widest text-amber-300/90 font-semibold">
            District
          </span>
          <select
            value={activeDistrict}
            onChange={(e) => onDistrictChange?.(e.target.value)}
            aria-label="Select Bangladesh district"
            className="rounded-xl bg-emerald-950/90 text-stone-50 border border-amber-500/45 px-3.5 py-2 text-sm font-medium shadow-inner focus:outline-none focus:ring-2 focus:ring-amber-400/80 cursor-pointer transition hover:border-amber-400"
          >
            {BD_DISTRICTS.map((district) => (
              <option key={district.id} value={district.name} className="bg-emerald-950 text-stone-50">
                {district.name} ({district.bn})
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Primary Daily Cards: Hijri, Sehri, Iftar */}
      <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-3.5 mt-5">
        <div className="rounded-xl bg-emerald-950/65 border border-amber-500/30 p-3.5 backdrop-blur-xs">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase tracking-wider">
            <CalendarDays className="w-4 h-4 shrink-0" />
            <span>Hijri &amp; Gregorian</span>
          </div>
          <p className="text-sm sm:text-base font-semibold text-stone-50 mt-1.5">
            {loading ? 'Loading...' : hijriText}
          </p>
          <p className="text-xs text-emerald-200/80 mt-0.5 tabular-nums">
            {loading ? 'Fetching date...' : gregorianText}
          </p>
        </div>

        <div className="rounded-xl bg-emerald-950/65 border border-amber-500/30 p-3.5 backdrop-blur-xs">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase tracking-wider">
            <Clock className="w-4 h-4 shrink-0" />
            <span>Sehri Ends (Fajr)</span>
          </div>
          <p className="text-lg sm:text-xl font-bold text-amber-200 mt-1 tabular-nums">
            {loading ? '--:--' : fajrDisplay}
          </p>
          <p className="text-xs text-emerald-200/80 mt-0.5">{activeDistrict}</p>
        </div>

        <div className="rounded-xl bg-emerald-950/65 border border-amber-500/30 p-3.5 backdrop-blur-xs">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase tracking-wider">
            <Sunset className="w-4 h-4 shrink-0" />
            <span>Iftar (Maghrib)</span>
          </div>
          <p className="text-lg sm:text-xl font-bold text-amber-200 mt-1 tabular-nums">
            {loading ? '--:--' : maghribDisplay}
          </p>
          <p className="text-xs text-emerald-200/80 mt-0.5">{activeDistrict}</p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="relative mt-4 rounded-xl bg-red-950/85 border border-red-600/70 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-red-100 text-sm"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setReloadTick((prev) => prev + 1)}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-800/80 hover:bg-red-700 px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Five Obligatory Prayers with Automatic Next Prayer Highlight */}
      <div className="relative grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4">
        {FIVE_PRAYERS.map(({ key, label, icon: Icon }) => {
          const isNext = !loading && nextPrayerKey === key;
          const displayTime = formatPrayerDisplay(timings[key]);

          return (
            <div
              key={key}
              className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between sm:flex-col sm:items-start sm:gap-1.5 transition ${
                isNext
                  ? 'bg-amber-400/15 border border-amber-400/80 shadow-xs ring-1 ring-amber-300/30'
                  : 'bg-emerald-950/50 border border-amber-500/25'
              }`}
            >
              <div className="flex items-center justify-between w-full gap-1.5">
                <div
                  className={`flex items-center gap-1.5 text-xs font-semibold ${
                    isNext ? 'text-amber-300' : 'text-emerald-200'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isNext ? 'text-amber-300' : 'text-amber-400/80'
                    }`}
                  />
                  <span>{label}</span>
                </div>

                {isNext && (
                  <span className="rounded-full bg-amber-400/25 border border-amber-300/60 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200 leading-none">
                    Next
                  </span>
                )}
              </div>

              <span
                className={`text-sm sm:text-base font-bold tabular-nums ${
                  isNext ? 'text-amber-200' : 'text-stone-50'
                }`}
              >
                {loading ? '--:--' : displayTime}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}