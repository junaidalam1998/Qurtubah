// src/components/QuranReader.jsx
import { useEffect, useState } from 'react';
import { BookOpen, Search, AlertCircle, RefreshCw, Volume2 } from 'lucide-react';
import { fetchWithCache } from '../utils/apiCache';

const SURAH_LIST_URL = 'https://api.alquran.cloud/v1/surah';

export default function QuranReader() {
  const [surahs, setSurahs] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [surahNum, setSurahNum] = useState(1);
  const [surahBundle, setSurahBundle] = useState(null);

  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');

  const [surahLoading, setSurahLoading] = useState(true);
  const [surahError, setSurahError] = useState('');
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadSurahList() {
      setListLoading(true);
      setListError('');

      try {
        const json = await fetchWithCache('surah_list', SURAH_LIST_URL, null);
        if (!active) return;

        const list = Array.isArray(json?.data) ? json.data : [];
        if (list.length === 0) {
          throw new Error('Surah index unavailable.');
        }

        setSurahs(list);
      } catch (err) {
        if (!active) return;
        setListError(err?.message || 'Failed to load Surah list.');
      } finally {
        if (active) {
          setListLoading(false);
        }
      }
    }

    loadSurahList();

    return () => {
      active = false;
    };
  }, [retryTick]);

  useEffect(() => {
    let active = true;

    async function loadSurahEditions() {
      setSurahLoading(true);
      setSurahError('');

      const cacheKey = `surah_${surahNum}`;
      const url = `https://api.alquran.cloud/v1/surah/${surahNum}/editions/quran-uthmani,bn.bengali,ar.alafasy`;

      try {
        const json = await fetchWithCache(cacheKey, url, null);
        if (!active) return;

        const editions = Array.isArray(json?.data) ? json.data : [];
        if (editions.length < 3 || !Array.isArray(editions[0]?.ayahs)) {
          throw new Error('Incomplete Surah editions returned.');
        }

        setSurahBundle({
          meta: editions[0],
          arabicAyahs: editions[0].ayahs,
          bengaliAyahs: editions[1]?.ayahs || [],
          audioAyahs: editions[2]?.ayahs || [],
        });
      } catch (err) {
        if (!active) return;
        setSurahError(err?.message || 'Failed to load Surah verses.');
      } finally {
        if (active) {
          setSurahLoading(false);
        }
      }
    }

    loadSurahEditions();

    return () => {
      active = false;
    };
  }, [surahNum, retryTick]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredSurahs = surahs.filter((item) => {
    if (!normalizedQuery) return true;
    return (
      String(item.number).includes(normalizedQuery) ||
      item.englishName?.toLowerCase().includes(normalizedQuery) ||
      item.englishNameTranslation?.toLowerCase().includes(normalizedQuery) ||
      item.name?.toLowerCase().includes(normalizedQuery)
    );
  });

  const selectOptions =
    filteredSurahs.length > 0
      ? filteredSurahs
      : surahs.filter((item) => item.number === surahNum);

  const selectedMeta =
    surahs.find((item) => item.number === surahNum) || surahBundle?.meta || null;

  const ayahs = surahBundle?.arabicAyahs || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-stone-200 pb-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold uppercase tracking-wide">
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Al-Quran · Uthmani + Bengali + Mishary Rashid</span>
          </div>
          <h2 className="text-xl font-bold text-stone-900 mt-1">
            {selectedMeta
              ? `${selectedMeta.number}. ${selectedMeta.englishName} (${selectedMeta.name})`
              : `Surah ${surahNum}`}
          </h2>
          {selectedMeta && (
            <p className="text-xs text-stone-500 mt-0.5">
              {selectedMeta.englishNameTranslation} · {selectedMeta.revelationType} ·{' '}
              {selectedMeta.numberOfAyahs} Ayahs
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
          <label className="relative block sm:w-44">
            <span className="sr-only">Filter Surahs</span>
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Surah..."
              aria-label="Search Surah by name or number"
              className="w-full rounded-xl border border-stone-300 bg-stone-50 pl-9 pr-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </label>

          <label className="block sm:w-64">
            <span className="sr-only">Select Surah</span>
            <select
              value={surahNum}
              disabled={listLoading && surahs.length === 0}
              onChange={(e) => setSurahNum(Number(e.target.value))}
              aria-label="Select Surah from 114 chapters"
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer disabled:opacity-60"
            >
              {selectOptions.length > 0 ? (
                selectOptions.map((item) => (
                  <option key={item.number} value={item.number}>
                    {item.number}. {item.englishName} ({item.name})
                  </option>
                ))
              ) : (
                <option value={surahNum}>
                  {listLoading ? 'Loading Surahs...' : `Surah ${surahNum}`}
                </option>
              )}
            </select>
          </label>
        </div>
      </div>

      {listError && surahs.length === 0 && (
        <div
          role="alert"
          className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-center justify-between gap-3 text-sm text-amber-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{listError}</span>
          </div>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-900 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {surahLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="rounded-2xl border border-stone-200 bg-stone-50 p-5 animate-pulse space-y-3"
            >
              <div className="h-4 w-20 rounded bg-stone-200" />
              <div className="h-8 w-3/4 ml-auto rounded bg-stone-200" />
              <div className="h-4 w-5/6 rounded bg-stone-200" />
            </div>
          ))}
        </div>
      )}

      {!surahLoading && surahError && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-red-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{surahError}</span>
          </div>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Surah</span>
          </button>
        </div>
      )}

      {!surahLoading && !surahError && ayahs.length > 0 && (
        <div className="space-y-4">
          {ayahs.map((ayah, idx) => {
            const bnText = surahBundle.bengaliAyahs[idx]?.text || '';
            const audioSrc = surahBundle.audioAyahs[idx]?.audio || '';
            const ayahNumber = ayah.numberInSurah ?? idx + 1;

            return (
              <article
                key={ayah.number ?? `${surahNum}-${ayahNumber}`}
                className="rounded-2xl border border-stone-200 bg-stone-50/60 p-4 sm:p-5 space-y-4 hover:border-emerald-300/80 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center justify-center rounded-full bg-emerald-900 text-white text-xs font-bold px-3 py-1 tabular-nums">
                    Ayah {ayahNumber}
                  </span>
                  {audioSrc && (
                    <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                      <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Alafasy</span>
                    </span>
                  )}
                </div>

                <p
                  dir="rtl"
                  lang="ar"
                  className="text-right text-2xl sm:text-3xl leading-loose text-stone-900 font-normal"
                >
                  {ayah.text}
                </p>

                {bnText && (
                  <p
                    lang="bn"
                    className="text-sm sm:text-base leading-relaxed text-stone-700 border-t border-stone-200/80 pt-3"
                  >
                    {bnText}
                  </p>
                )}

                {audioSrc && (
                  <div className="pt-1">
                    <audio
                      controls
                      preload="none"
                      src={audioSrc}
                      className="w-full h-10"
                    >
                      Your browser does not support the audio element.
                    </audio>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}