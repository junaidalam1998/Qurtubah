// src/components/HadithExplorer.jsx
import { useEffect, useState } from 'react';
import {
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Search,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

const BOOKS = [
  { id: 'bukhari', label: 'Sahih al-Bukhari' },
  { id: 'muslim', label: 'Sahih Muslim' },
];

const LANGUAGES = [
  { code: 'ben', label: 'Bengali' },
  { code: 'eng', label: 'English' },
];

const hadithMemoryCache = new Map();

function readSessionHadith(cacheKey) {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(cacheKey);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeSessionHadith(cacheKey, value) {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(cacheKey, JSON.stringify(value));
  } catch {
    // Ignore sessionStorage quota or privacy mode errors
  }
}

function formatGrade(gradeEntry) {
  if (!gradeEntry || typeof gradeEntry !== 'object') return '';
  const name = typeof gradeEntry.name === 'string' ? gradeEntry.name.trim() : '';
  const grade = typeof gradeEntry.grade === 'string' ? gradeEntry.grade.trim() : '';
  if (name && grade) return `${name}: ${grade}`;
  return grade || name;
}

export default function HadithExplorer() {
  const [book, setBook] = useState('bukhari');
  const [lang, setLang] = useState('ben');
  const [hadithNum, setHadithNum] = useState(1);
  const [jumpInput, setJumpInput] = useState('1');

  const [hadithItem, setHadithItem] = useState(null);
  const [metadata, setMetadata] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const edition = `${lang}-${book}`;

  useEffect(() => {
    setJumpInput(String(hadithNum));
  }, [hadithNum]);

  useEffect(() => {
    let active = true;

    async function loadHadith() {
      setLoading(true);
      setError('');
      setNotFound(false);

      const cacheKey = `hadith_cdn_${edition}_${hadithNum}`;

      if (hadithMemoryCache.has(cacheKey)) {
        const memCached = hadithMemoryCache.get(cacheKey);
        if (!active) return;
        setHadithItem(memCached.hadith);
        setMetadata(memCached.metadata || null);
        setLoading(false);
        return;
      }

      const sessionCached = readSessionHadith(cacheKey);
      if (sessionCached && sessionCached.hadith) {
        hadithMemoryCache.set(cacheKey, sessionCached);
        if (!active) return;
        setHadithItem(sessionCached.hadith);
        setMetadata(sessionCached.metadata || null);
        setLoading(false);
        return;
      }

      const url = `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${edition}/${hadithNum}.min.json`;

      try {
        const response = await fetch(url);
        if (!active) return;

        if (response.status === 404) {
          setHadithItem(null);
          setNotFound(true);
          return;
        }

        if (!response.ok) {
          throw new Error(`Unable to fetch Hadith (HTTP ${response.status}).`);
        }

        const json = await response.json();
        if (!active) return;

        const firstHadith = Array.isArray(json?.hadiths) ? json.hadiths[0] : null;
        if (!firstHadith || typeof firstHadith.text !== 'string' || !firstHadith.text.trim()) {
          setHadithItem(null);
          setNotFound(true);
          return;
        }

        const payloadToCache = {
          hadith: firstHadith,
          metadata: json.metadata || null,
        };

        hadithMemoryCache.set(cacheKey, payloadToCache);
        writeSessionHadith(cacheKey, payloadToCache);

        setHadithItem(firstHadith);
        setMetadata(json.metadata || null);
      } catch (err) {
        if (!active) return;
        setHadithItem(null);
        setError(err?.message || 'Failed to load Hadith.');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadHadith();

    return () => {
      active = false;
    };
  }, [edition, hadithNum, retryTick]);

  function handleJumpSubmit(e) {
    e.preventDefault();
    const parsed = parseInt(jumpInput, 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      setHadithNum(parsed);
      setJumpInput(String(parsed));
    } else {
      setJumpInput(String(hadithNum));
    }
  }

  const currentBookLabel =
    BOOKS.find((b) => b.id === book)?.label || 'Sahih al-Bukhari';
  const currentLangLabel =
    LANGUAGES.find((l) => l.code === lang)?.label || 'Bengali';

  const gradeSummary = Array.isArray(hadithItem?.grades)
    ? hadithItem.grades.map(formatGrade).filter(Boolean).join(' · ')
    : '';

  const refBook = hadithItem?.reference?.book;
  const refHadith = hadithItem?.reference?.hadith;
  const referenceText =
    refBook !== undefined && refHadith !== undefined
      ? `Book ${refBook}, Hadith ${refHadith}`
      : '';

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 border-b border-stone-200 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold uppercase tracking-wide">
            <BookMarked className="w-4 h-4 shrink-0" />
            <span>Hadith Explorer · {edition}</span>
          </div>
          <h2 className="text-xl font-bold text-stone-900 mt-1">
            {currentBookLabel} — #{hadithNum}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            {metadata?.name ? `${metadata.name} · ` : ''}
            {currentLangLabel} · Instant memory &amp; session cache
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-stone-100 p-1 border border-stone-200">
            {BOOKS.map((item) => {
              const isSelected = book === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setBook(item.id)}
                  aria-pressed={isSelected}
                  className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-900 text-white shadow-2xs'
                      : 'text-stone-700 hover:text-stone-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="inline-flex rounded-xl bg-stone-100 p-1 border border-stone-200">
            {LANGUAGES.map((item) => {
              const isSelected = lang === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLang(item.code)}
                  aria-pressed={isSelected}
                  className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-900 text-white shadow-2xs'
                      : 'text-stone-700 hover:text-stone-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-50 border border-stone-200 p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={hadithNum <= 1 || loading}
            onClick={() => setHadithNum((n) => Math.max(1, n - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => setHadithNum((n) => n + 1)}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleJumpSubmit} className="flex items-center gap-2">
          <label htmlFor="hadith-jump-input" className="text-xs font-medium text-stone-600">
            Jump to #
          </label>
          <input
            id="hadith-jump-input"
            type="number"
            min={1}
            value={jumpInput}
            onChange={(e) => setJumpInput(e.target.value)}
            className="w-24 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Go</span>
          </button>
        </form>
      </div>

      {loading && (
        <div className="rounded-2xl border border-stone-200 bg-stone-50 p-6 animate-pulse space-y-3">
          <div className="h-4 w-36 rounded bg-stone-200" />
          <div className="h-4 w-full rounded bg-stone-200" />
          <div className="h-4 w-11/12 rounded bg-stone-200" />
          <div className="h-4 w-4/5 rounded bg-stone-200" />
        </div>
      )}

      {!loading && notFound && (
        <div
          role="status"
          className="rounded-2xl bg-amber-50 border border-amber-200/90 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-amber-950"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="font-medium">
              Hadith #{hadithNum} not found in this edition
            </span>
          </div>
          <button
            type="button"
            onClick={() => setHadithNum((n) => n + 1)}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800 cursor-pointer shrink-0"
          >
            <span>Try #{hadithNum + 1}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {!loading && !notFound && error && (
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

      {!loading && !notFound && !error && hadithItem && (
        <article
          lang={lang === 'ben' ? 'bn' : 'en'}
          className="rounded-2xl border border-stone-200 bg-stone-50/70 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
            <span className="inline-flex items-center rounded-full bg-emerald-900 px-3 py-1 text-xs font-bold text-white tabular-nums">
              {currentBookLabel} · Hadith #{hadithItem.hadithnumber ?? hadithNum}
            </span>
            {referenceText && (
              <span className="text-xs font-medium text-stone-600 tabular-nums">
                {referenceText}
              </span>
            )}
          </div>

          <p className="text-sm sm:text-base leading-relaxed text-stone-800 whitespace-pre-line">
            {hadithItem.text}
          </p>

          {gradeSummary && (
            <div className="pt-3 border-t border-stone-200/80 text-xs text-stone-600">
              <span className="font-semibold text-stone-800">Grading: </span>
              <span>{gradeSummary}</span>
            </div>
          )}
        </article>
      )}
    </div>
  );
}