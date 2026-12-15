// src/components/RamadanCalendar.jsx
import { useEffect, useState } from 'react';
import { Calendar, AlertCircle, RefreshCw, MapPin } from 'lucide-react';
import { fetchWithCache } from '../utils/apiCache';

const HIJRI_YEARS = [1447, 1448];

const HIJRI_MONTHS = [
  { value: 1, name: 'Muharram' },
  { value: 2, name: 'Safar' },
  { value: 3, name: "Rabi' al-Awwal" },
  { value: 4, name: "Rabi' al-Thani" },
  { value: 5, name: 'Jumada al-Awwal' },
  { value: 6, name: 'Jumada al-Thani' },
  { value: 7, name: 'Rajab' },
  { value: 8, name: "Sha'ban" },
  { value: 9, name: 'Ramadan' },
  { value: 10, name: 'Shawwal' },
  { value: 11, name: "Dhu al-Qi'dah" },
  { value: 12, name: 'Dhu al-Hijjah' },
];

function cleanTime(rawTime) {
  if (typeof rawTime !== 'string' || !rawTime.trim()) return '--:--';
  return rawTime.split(' ')[0];
}

export default function RamadanCalendar({ selectedDistrict }) {
  const district = selectedDistrict || 'Dhaka';
  const [hijriYear, setHijriYear] = useState(1448);
  const [hijriMonth, setHijriMonth] = useState(9);

  const [days, setDays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadHijriCalendar() {
      setLoading(true);
      setError('');

      const cacheKey = `hijri_cal_${district}_${hijriYear}_${hijriMonth}`;
      const url = `https://api.aladhan.com/v1/hijriCalendarByCity/${hijriYear}/${hijriMonth}?city=${encodeURIComponent(
        district
      )}&country=Bangladesh&method=1&school=1`;

      try {
        const json = await fetchWithCache(cacheKey, url, 1440);
        if (!active) return;

        const list = Array.isArray(json?.data) ? json.data : [];
        if (list.length === 0) {
          throw new Error('No calendar entries returned for this month.');
        }

        setDays(list);
      } catch (err) {
        if (!active) return;
        setDays([]);
        setError(err?.message || 'Unable to load Hijri calendar.');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadHijriCalendar();

    return () => {
      active = false;
    };
  }, [district, hijriYear, hijriMonth, retryTick]);

  const activeMonthName =
    HIJRI_MONTHS.find((m) => m.value === hijriMonth)?.name || `Month ${hijriMonth}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 border-b border-stone-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold uppercase tracking-wide">
            <Calendar className="w-4 h-4 shrink-0" />
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              {district} · Hanafi (Method 1)
            </span>
          </div>
          <h2 className="text-xl font-bold text-stone-900 mt-1">
            {activeMonthName} {hijriYear} AH Timetable
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Hijri &amp; Gregorian dates with Sehri end (Fajr) and Iftar (Maghrib)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-stone-100 p-1 border border-stone-200">
            {HIJRI_YEARS.map((yr) => {
              const active = hijriYear === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setHijriYear(yr)}
                  aria-pressed={active}
                  className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-emerald-900 text-white shadow-2xs'
                      : 'text-stone-700 hover:text-stone-900'
                  }`}
                >
                  {yr} AH
                </button>
              );
            })}
          </div>

          <label className="block">
            <span className="sr-only">Select Hijri month</span>
            <select
              value={hijriMonth}
              onChange={(e) => setHijriMonth(Number(e.target.value))}
              aria-label="Select Hijri month"
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
            >
              {HIJRI_MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.value}. {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {loading && (
        <div className="rounded-2xl border border-stone-200 bg-stone-50 p-6 animate-pulse space-y-2.5">
          {[1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="h-8 w-full rounded bg-stone-200" />
          ))}
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-red-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {!loading && !error && days.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-stone-200">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-emerald-900 text-emerald-50 text-xs uppercase tracking-wider">
                <th className="py-3 px-4 font-semibold">Hijri Date</th>
                <th className="py-3 px-4 font-semibold">Gregorian Date</th>
                <th className="py-3 px-4 font-semibold">Sehri Ends (Fajr)</th>
                <th className="py-3 px-4 font-semibold">Iftar (Maghrib)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 bg-white">
              {days.map((item, idx) => {
                const h = item?.date?.hijri;
                const g = item?.date?.gregorian;
                const timings = item?.timings || {};

                const hijriLabel = h
                  ? `${h.day ?? ''} ${h.month?.en ?? activeMonthName} ${h.year ?? hijriYear}`.trim()
                  : `Day ${idx + 1}`;

                const gregorianLabel = g
                  ? `${g.day ?? ''} ${g.month?.en ?? ''} ${g.year ?? ''}`.trim()
                  : '--';

                return (
                  <tr
                    key={h?.date || g?.date || idx}
                    className="hover:bg-emerald-50/50 transition"
                  >
                    <td className="py-3 px-4 font-semibold text-stone-900 whitespace-nowrap">
                      {hijriLabel}
                    </td>
                    <td className="py-3 px-4 text-stone-700 whitespace-nowrap">
                      {gregorianLabel}
                    </td>
                    <td className="py-3 px-4 font-medium text-emerald-900 tabular-nums whitespace-nowrap">
                      {cleanTime(timings.Fajr)}
                    </td>
                    <td className="py-3 px-4 font-medium text-stone-900 tabular-nums whitespace-nowrap">
                      {cleanTime(timings.Maghrib)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}