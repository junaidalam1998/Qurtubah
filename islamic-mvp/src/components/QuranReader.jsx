// src/components/QuranReader.jsx
import { useEffect, useState } from 'react';
import { BookOpen, Search, AlertCircle, RefreshCw, Volume2 } from 'lucide-react';

const SURAH_LIST_URL = 'https://api.alquran.cloud/v1/surah';
const DB_NAME = 'DeenHubBD_QuranDB';
const DB_VERSION = 1;
const STORE_NAME = 'quran_cache';

const memoryCache = new Map();
let dbPromise = null;

function openQuranDb() {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

async function getCachedQuran(key) {
  if (memoryCache.has(key)) {
    return memoryCache.get(key);
  }

  const db = await openQuranDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);

      req.onsuccess = () => {
        const value = req.result ? req.result.data : null;
        if (value !== null && value !== undefined) {
          memoryCache.set(key, value);
        }
        resolve(value);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function setCachedQuran(key, data) {
  memoryCache.set(key, data);

  const db = await openQuranDb();
  if (!db) return;

  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ key, data, cachedAt: Date.now() });

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function fetchQuranWithCache(key, url) {
  const cached = await getCachedQuran(key);
  if (cached && cached.code === 200 && Array.isArray(cached.data)) {
    return cached;
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Network request failed (${response.status})`);
  }

  const json = await response.json();
  if (!json || json.code !== 200 || !Array.isArray(json.data)) {
    throw new Error('Unexpected Al Quran Cloud response format.');
  }

  await setCachedQuran(key, json);
  return json;
}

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
        const res = await fetchQuranWithCache('surah_list', SURAH_LIST_URL);
        if (!active) return;

        if (res.code !== 200 || !Array.isArray(res.data) || res.data.length === 0) {
          throw new Error('Unable to load the 114-Surah list.');
        }

        setSurahs(res.data);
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

    async function loadSurah() {
      setSurahLoading(true);
      setSurahError('');

      const url = `https://api.alquran.cloud/v1/surah/${surahNum}/editions/quran-uthmani,bn.bengali,ar.alafasy`;
      const cacheKey = `surah_bundle_${surahNum}`;

      try {
        const res = await fetchQuranWithCache(cacheKey, url);
        if (!active) return;

        if (
          res.code !== 200 ||
          !Array.isArray(res.data) ||
          res.data.length < 3 ||
          !Array.isArray(res.data[0]?.ayahs)
        ) {
          throw new Error('Invalid Surah edition payload.');
        }

        setSurahBundle({
          arabicAyahs: res.data[0].ayahs,
          bengaliAyahs: Array.isArray(res.data[1]?.ayahs) ? res.data[1].ayahs : [],
          audioAyahs: Array.isArray(res.data[2]?.ayahs) ? res.data[2].ayahs : [],
        });
      } catch (err) {
        if (!active) return;
        setSurahBundle(null);
        setSurahError(err?.message || 'Failed to load Surah verses.');
      } finally {
        if (active) {
          setSurahLoading(false);
        }
      }
    }

    loadSurah();

    return () => {
      active = false;
    };
  }, [surahNum, retryTick]);

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredSurahs = surahs.filter((s) => {
    if (!normalizedSearch) return true;
    return (
      String(s.number).includes(normalizedSearch) ||
      s.englishName?.toLowerCase().includes(normalizedSearch) ||
      s.name?.toLowerCase().includes(normalizedSearch)
    );
  });

  const dropdownSurahs =
    filteredSurahs.length > 0
      ? filteredSurahs
      : surahs.filter((s) => s.number === surahNum);

  const currentSurahMeta = surahs.find((s) => s.number === surahNum) || null;
  const arabicAyahs = surahBundle?.arabicAyahs || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-stone-200 pb-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold uppercase tracking-wide">
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Al-Quran · IndexedDB Cached</span>
          </div>
          <h2 className="text-xl font-bold text-stone-900 mt-1">
            {currentSurahMeta
              ? `${currentSurahMeta.number}. ${currentSurahMeta.englishName} (${currentSurahMeta.name})`
              : `Surah ${surahNum}`}
          </h2>
          {currentSurahMeta && (
            <p className="text-xs text-stone-500 mt-0.5">
              {currentSurahMeta.numberOfAyahs} Ayahs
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
              aria-label="Search Surah"
              className="w-full rounded-xl border border-stone-300 bg-stone-50 pl-9 pr-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </label>

          <label className="block sm:w-64">
            <span className="sr-only">Select Surah</span>
            <select
              value={surahNum}
              disabled={listLoading && surahs.length === 0}
              onChange={(e) => setSurahNum(Number(e.target.value))}
              aria-label="Select Surah"
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer disabled:opacity-60"
            >
              {dropdownSurahs.length > 0 ? (
                dropdownSurahs.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {s.englishName} ({s.name})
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
            <span>Retry</span>
          </button>
        </div>
      )}

      {!surahLoading && !surahError && arabicAyahs.length > 0 && (
        <div className="space-y-4">
          {arabicAyahs.map((ayah, idx) => {
            const ayahNumber = ayah.numberInSurah ?? idx + 1;
            const bengaliText = surahBundle.bengaliAyahs[idx]?.text || '';
            const audioUrl = surahBundle.audioAyahs[idx]?.audio || '';

            return (
              <article
                key={ayah.number ?? `${surahNum}-${ayahNumber}`}
                className="rounded-2xl border border-stone-200 bg-stone-50/60 p-4 sm:p-5 space-y-4 hover:border-emerald-300/80 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center justify-center rounded-full bg-emerald-900 text-white text-xs font-bold px-3 py-1 tabular-nums">
                    Ayah {ayahNumber}
                  </span>
                  {audioUrl && (
                    <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                      <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>ar.alafasy</span>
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

                {bengaliText && (
                  <p
                    lang="bn"
                    className="text-sm sm:text-base leading-relaxed text-stone-700 border-t border-stone-200/80 pt-3"
                  >
                    {bengaliText}
                  </p>
                )}

                {audioUrl && (
                  <div className="pt-1">
                    <audio
                      controls
                      preload="none"
                      src={audioUrl}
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