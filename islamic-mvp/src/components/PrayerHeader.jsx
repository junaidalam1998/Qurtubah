// src/components/PrayerHeader.jsx
import { useEffect, useState } from 'react';
import { CalendarDays, Clock, MapPin, Moon, Sun, Sunrise, Sunset, AlertCircle, RefreshCw } from 'lucide-react';
import { BD_DISTRICTS } from '../data/districts';
import { fetchWithCache } from '../utils/apiCache';

function getTodayParts() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return {
    yyyyMmDd: `${year}${month}${day}`,
    ddMmYyyy: `${day}-${month}-${year}`,
  };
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

  const activeDistrict = selectedDistrict || 'Dhaka';
  const { yyyyMmDd, ddMmYyyy } = getTodayParts();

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

  const hijriText = hijri
    ? `${hijri.day ?? ''} ${hijri.month?.en ?? ''} ${hijri.year ?? ''} AH`.trim()
    : 'Hijri Date';

  const gregorianText = gregorian
    ? gregorian.readable || `${gregorian.day ?? ''} ${gregorian.month?.en ?? ''} ${gregorian.year ?? ''}`.trim()
    : ddMmYyyy;

  return (
    <section className="rounded-2xl bg-emerald-900 text-emerald-50 p-5 sm:p-6 shadow-md border border-emerald-800">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-emerald-800/90 pb-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-200 text-xs font-medium tracking-wide uppercase">
            <MapPin className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>DeenHub BD · Hanafi (Method 1)</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white mt-1">
            Prayer &amp; Hijri Overview
          </h1>
        </div>

        <label className="flex flex-col sm:items-end gap-1">
          <span className="text-xs text-emerald-200 font-medium">District</span>
          <select
            value={activeDistrict}
            onChange={(e) => onDistrictChange?.(e.target.value)}
            aria-label="Select Bangladesh district"
            className="rounded-lg bg-emerald-950/90 text-white border border-emerald-700 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-400 cursor-pointer"
          >
            {BD_DISTRICTS.map((district) => (
              <option key={district.id} value={district.name}>
                {district.name} ({district.bn})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
        <div className="rounded-xl bg-emerald-950/60 border border-emerald-800/80 p-3.5">
          <div className="flex items-center gap-2 text-emerald-300 text-xs font-medium">
            <CalendarDays className="w-4 h-4 shrink-0" />
            <span>Hijri &amp; Gregorian</span>
          </div>
          <p className="text-sm sm:text-base font-semibold text-white mt-1.5">
            {loading ? 'Loading...' : hijriText}
          </p>
          <p className="text-xs text-emerald-200/85 mt-0.5">
            {loading ? 'Fetching date...' : gregorianText}
          </p>
        </div>

        <div className="rounded-xl bg-emerald-950/60 border border-emerald-800/80 p-3.5">
          <div className="flex items-center gap-2 text-emerald-300 text-xs font-medium">
            <Clock className="w-4 h-4 shrink-0" />
            <span>Sehri Ends (Fajr)</span>
          </div>
          <p className="text-lg sm:text-xl font-bold text-white mt-1 tabular-nums">
            {loading ? '--:--' : timings.Fajr || '--:--'}
          </p>
          <p className="text-xs text-emerald-200/85 mt-0.5">{activeDistrict}</p>
        </div>

        <div className="rounded-xl bg-emerald-950/60 border border-emerald-800/80 p-3.5">
          <div className="flex items-center gap-2 text-emerald-300 text-xs font-medium">
            <Sunset className="w-4 h-4 shrink-0" />
            <span>Iftar (Maghrib)</span>
          </div>
          <p className="text-lg sm:text-xl font-bold text-white mt-1 tabular-nums">
            {loading ? '--:--' : timings.Maghrib || '--:--'}
          </p>
          <p className="text-xs text-emerald-200/85 mt-0.5">{activeDistrict}</p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl bg-red-950/80 border border-red-700/70 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-red-100 text-sm"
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

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4">
        {FIVE_PRAYERS.map(({ key, label, icon: Icon }) => (
          <div
            key={key}
            className="rounded-xl bg-emerald-800/55 border border-emerald-700/70 px-3 py-2.5 flex items-center justify-between sm:flex-col sm:items-start sm:gap-1"
          >
            <div className="flex items-center gap-1.5 text-emerald-200 text-xs font-medium">
              <Icon className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>{label}</span>
            </div>
            <span className="text-sm sm:text-base font-bold text-white tabular-nums">
              {loading ? '--:--' : timings[key] || '--:--'}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}